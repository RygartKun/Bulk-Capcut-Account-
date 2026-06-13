/**
 * lib/capcut.js
 * Full CapCut account registration via direct HTTP fetch.
 * No browser required - pure API calls based on HAR analysis.
 *
 * CapCut uses the TikTok "passport" account system. Request bodies are
 * obfuscated with "mix_mode" encoding: each character is XOR-ed with 0x05
 * and emitted as 2-digit lowercase hex.
 *
 * Flow (login-row.www.capcut.com / www.capcut.com):
 *  1. GET  www.capcut.com/                          → bootstrap `ttwid` cookie
 *  2. POST /passport/web/region/                    → `passport_csrf_token` + region domain
 *  3. POST /passport/web/user/check_email_registered → ensure email is free
 *  4. POST /passport/web/email/send_code/  (type=34) → trigger OTP email
 *  5. (poll mailbox for the 6-digit code)
 *  6. POST /passport/web/email/register_verify_login → create account + session cookies
 *  7. GET  /passport/web/account/info/              → confirm account
 */

import { randomBytes, randomUUID } from "crypto";
import {
  CookieJar,
  fetchCookie,
  fetchRedirect,
  USER_AGENT,
} from "./http-client.js";
import {
  CAPCUT_AID,
  CAPCUT_SDK_VERSION,
  CAPCUT_LANGUAGE,
  CAPCUT_REGION,
  CAPCUT_LOGIN_DOMAIN,
} from "../config.js";

export const TOTAL_STEPS = 6;

// ─── mix_mode Encoding (XOR 0x05 → hex) ─────────────────────────────────────────

/** Encode a plaintext value into CapCut/TikTok mix_mode hex. */
export function mixEncode(str) {
  let out = "";
  for (let i = 0; i < str.length; i++) {
    const x = (str.charCodeAt(i) ^ 0x05) & 0xff;
    out += x.toString(16).padStart(2, "0");
  }
  return out;
}

/** Decode mix_mode hex back to plaintext (useful for debugging). */
export function mixDecode(hex) {
  let out = "";
  for (let i = 0; i < hex.length; i += 2) {
    out += String.fromCharCode(parseInt(hex.substr(i, 2), 16) ^ 0x05);
  }
  return out;
}

// ─── Anti-bot fingerprint helpers ───────────────────────────────────────────────

/** Generate a TikTok-style `verifyFp` device fingerprint. */
function genVerifyFp() {
  const chars =
    "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const t = chars.length;
  const r = Date.now().toString(36);
  const o = new Array(36);
  o[8] = o[13] = o[18] = o[23] = "_";
  o[14] = "4";
  for (let i = 0; i < 36; i++) {
    if (!o[i]) {
      const n = Math.floor(Math.random() * t);
      o[i] = chars[i === 19 ? (3 & n) | 8 : n];
    }
  }
  return `verify_${r}_${o.join("")}`;
}

/** Generate a random `msToken` (best-effort; real one is produced by the SDK). */
function genMsToken(len = 107) {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  let out = "";
  const bytes = randomBytes(len);
  for (let i = 0; i < len; i++) out += chars[bytes[i] % chars.length];
  return out;
}

/** Random 32-byte hex device id used as `hashed_id` for the region call. */
function genHashedId() {
  return randomBytes(32).toString("hex");
}

// ─── Date of birth ──────────────────────────────────────────────────────────────

function randomBirthday() {
  const year = 1996 + Math.floor(Math.random() * 8); // 1996..2003
  const month = Math.floor(Math.random() * 12) + 1;
  const day = Math.floor(Math.random() * 28) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// ─── Registration ───────────────────────────────────────────────────────────────

/**
 * Register a CapCut account via fetch (no browser).
 * @param {{ email: string, password: string, fullName: string }} account
 * @param {{ askOtpFn: (email:string, opts?:{after?:number})=>Promise<string[]>, onProgress?: (step:number,msg:string)=>void }} opts
 * @returns {Promise<Object>} account data with passport info
 */
export async function registerAccount(account, opts = {}) {
  const { email, password } = account;
  const { askOtpFn, onProgress } = opts;
  const progress = (step, msg) => onProgress?.(step, msg);

  const jar = new CookieJar();
  const verifyFp = genVerifyFp();
  const msToken = genMsToken();

  let loginDomain = CAPCUT_LOGIN_DOMAIN;

  // Shared query params for passport endpoints.
  const baseQuery = () =>
    new URLSearchParams({
      aid: CAPCUT_AID,
      account_sdk_source: "web",
      sdk_version: CAPCUT_SDK_VERSION,
      language: CAPCUT_LANGUAGE,
      verifyFp,
    });

  const passportHeaders = (csrf) => ({
    Accept: "application/json, text/javascript",
    "Content-Type": "application/x-www-form-urlencoded",
    Origin: "https://www.capcut.com",
    Referer: "https://www.capcut.com/",
    "x-tt-passport-csrf-token": csrf || "",
    "User-Agent": USER_AGENT,
  });

  const post = (path, csrf, bodyParams, extraQuery = {}) => {
    const q = baseQuery();
    for (const [k, v] of Object.entries(extraQuery)) q.set(k, v);
    const url = `${loginDomain}${path}?${q.toString()}`;
    return fetchCookie(jar, url, {
      method: "POST",
      headers: passportHeaders(csrf),
      body: new URLSearchParams(bodyParams).toString(),
    });
  };

  // ── Step 1: Bootstrap device (ttwid) ─────────────────────────────────────
  progress(1, "Bootstrapping device session...");
  try {
    const { response } = await fetchRedirect(jar, "https://www.capcut.com/", {
      headers: {
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        Referer: "https://www.capcut.com/",
      },
    });
    await response.text().catch(() => {});
  } catch {
    // Non-fatal: ttwid may still be issued by the region call.
  }
  progress(1, "Device session ready ✓");

  // ── Step 2: Region → CSRF token + regional login domain ──────────────────
  progress(2, "Resolving region & CSRF token...");
  const regionRes = await post("/passport/web/region/", "", {
    type: "2",
    hashed_id: genHashedId(),
  });
  const regionData = await regionRes.json().catch(() => ({}));
  if (regionData?.data?.domain) loginDomain = regionData.data.domain;
  const csrf = jar.getCookie("passport_csrf_token") || "";
  if (!csrf) throw new Error("Failed to obtain passport CSRF token");
  progress(
    2,
    `CSRF acquired ✓ (region: ${regionData?.data?.country_code || CAPCUT_REGION})`,
  );

  // ── Step 3: Check email availability ─────────────────────────────────────
  progress(3, "Checking email availability...");
  const checkRes = await post(
    "/passport/web/user/check_email_registered",
    csrf,
    {
      mix_mode: "1",
      email: mixEncode(email),
      fixed_mix_mode: "1",
    },
  );
  const checkData = await checkRes.json().catch(() => ({}));
  if (checkData?.data?.is_registered === 1) {
    throw new Error("Email already registered");
  }
  progress(3, "Email available ✓");

  // ── Step 4: Send OTP code ────────────────────────────────────────────────
  // Record timestamp BEFORE triggering OTP (5s skew buffer for the mail server).
  let otpSentAt = Date.now() - 5_000;
  progress(4, "Requesting verification code...");
  const sendRes = await post("/passport/web/email/send_code/", csrf, {
    mix_mode: "1",
    email: mixEncode(email),
    password: mixEncode(password),
    type: "34",
    fixed_mix_mode: "1",
  });
  const sendData = await sendRes.json().catch(() => ({}));
  if (sendData?.message !== "success") {
    const desc =
      sendData?.data?.description || sendData?.data?.error_code || "unknown";
    throw new Error(`send_code failed: ${desc}`);
  }
  progress(4, "Verification code sent ✓");

  // ── Step 5: Wait for OTP (with resend) ───────────────────────────────────
  const OTP_POLL_MS = 30_000;
  const MAX_RESENDS = 2;
  let otpCodes = null;

  for (let attempt = 0; attempt <= MAX_RESENDS; attempt++) {
    if (attempt > 0) {
      otpSentAt = Date.now() - 5_000;
      progress(5, `Resending code (${attempt}/${MAX_RESENDS})...`);
      await post("/passport/web/email/send_code/", csrf, {
        mix_mode: "1",
        email: mixEncode(email),
        password: mixEncode(password),
        type: "34",
        fixed_mix_mode: "1",
      }).catch(() => {});
      await new Promise((r) => setTimeout(r, 2000));
    }

    progress(
      5,
      attempt > 0
        ? `Waiting for code (resend ${attempt})...`
        : "Waiting for verification code...",
    );

    try {
      const result = await Promise.race([
        askOtpFn(email, { after: otpSentAt }),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("timeout")), OTP_POLL_MS),
        ),
      ]);
      otpCodes = Array.isArray(result) ? result : [result];
      if (otpCodes.length > 0) break;
    } catch {
      if (attempt === MAX_RESENDS) {
        throw new Error("OTP not received after 2 resends");
      }
    }
  }

  progress(5, `Code received ✓ (${otpCodes.length}: ${otpCodes.join(", ")})`);

  // ── Step 6: Verify & register (try each code, newest first) ──────────────
  const birthday = randomBirthday();
  let regData = null;

  for (const code of otpCodes) {
    progress(6, `Verifying code (${code})...`);
    const regRes = await post(
      "/passport/web/email/register_verify_login/",
      csrf,
      {
        mix_mode: "1",
        email: mixEncode(email),
        code: mixEncode(code.trim()),
        password: mixEncode(password),
        type: "34",
        birthday,
        force_user_region: CAPCUT_REGION,
        biz_param: "{}",
        fixed_mix_mode: "1",
      },
      { msToken },
    );
    regData = await regRes.json().catch(() => ({}));

    if (regData?.data?.user_id || regData?.message === "success") break;

    const errCode = regData?.data?.error_code;
    progress(6, `Code ${code} rejected (err ${errCode}), trying next...`);
  }

  if (!(regData?.data?.user_id || regData?.message === "success")) {
    const desc = regData?.data?.description || JSON.stringify(regData);
    throw new Error(`Registration failed: ${desc}`);
  }

  const userId = regData.data.user_id_str || String(regData.data.user_id || "");
  const screenName = regData.data.screen_name || regData.data.name || "";
  const sessionId = jar.getCookie("sessionid") || "";

  // ── Confirm account info (best-effort) ───────────────────────────────────
  try {
    const infoUrl = `https://www.capcut.com/passport/web/account/info/?${baseQuery().toString()}`;
    await fetchCookie(jar, infoUrl, {
      headers: passportHeaders(csrf),
    });
  } catch {
    // optional
  }

  const birthdayDisplay = birthday;
  progress(6, `Account created ✓ (uid: ${userId})`);

  return {
    ...account,
    userId,
    screenName,
    birthday: birthdayDisplay,
    sessionId,
    status: "verified",
  };
}
