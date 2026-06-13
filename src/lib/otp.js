/**
 * lib/otp.js
 * OTP polling - fetch OTP codes from GoMail API.
 *
 * Uses GET /api/v1/emails?alias=... to poll inbox.
 *
 * Flow:
 *  1. Poll inbox every `pollInterval` ms
 *  2. Filter for CapCut / TikTok verification emails
 *  3. Extract 6-digit code from subject/text_body/html_body
 *  4. Stabilize (wait for late-arriving emails)
 *  5. Return code(s)
 */

// ─── HTTP Helper ──────────────────────────────────────────────────────────────

async function getEmails(apiUrl, apiKey, alias, limit = 5) {
  const res = await fetch(
    `${apiUrl}/api/v1/emails?alias=${encodeURIComponent(alias)}&limit=${limit}`,
    { headers: { "X-API-Key": apiKey, Accept: "application/json" } },
  );
  if (!res.ok) throw new Error(`Email API error ${res.status}`);
  const json = await res.json();
  return json.data || [];
}

// ─── OTP Extractor ────────────────────────────────────────────────────────────

function stripHtml(html) {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#\d+;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractOtp(message) {
  const precisePatterns = [
    /verification code[:\s]+(\d{4,6})\b/i,
    /\bcode\s+is[:\s]+(\d{4,6})\b/i,
    /\bcode[:\s]+(\d{4,6})\b/i,
    /(\d{6})\s+is your/i,
    /\bis\s+(\d{4,6})\b/i,
  ];

  const textBody = message.text_body || "";
  const htmlBody = message.html_body || "";
  const cleanHtml = htmlBody ? stripHtml(htmlBody) : "";
  const subject = message.subject || "";

  // Try precise patterns first
  for (const source of [textBody, cleanHtml, subject]) {
    if (!source) continue;
    for (const pat of precisePatterns) {
      const m = source.match(pat);
      if (m) return m[1];
    }
  }

  // Fallback: first standalone 6-digit number in cleaned text (avoid # color codes)
  for (const source of [textBody, cleanHtml]) {
    if (!source) continue;
    const fallback = source.match(/(?<![#\w])(\d{6})(?!\w)/);
    if (fallback) return fallback[1];
  }

  // Last resort: subject
  const fallbackSubject = subject.match(/\b(\d{6})\b/);
  if (fallbackSubject) return fallbackSubject[1];

  return null;
}

// ─── Collect Codes from Messages ──────────────────────────────────────────────

function collectCodes(messages, minDate) {
  const sorted = [...messages].sort(
    (a, b) => new Date(b.received_at || 0) - new Date(a.received_at || 0),
  );

  const codes = [];
  for (const msg of sorted) {
    const from = (msg.from_address || "").toLowerCase();
    const subj = (msg.subject || msg.text_body || "").toLowerCase();
    const isFromCapCut =
      from.includes("capcut") ||
      from.includes("tiktok") ||
      from.includes("bytedance") ||
      from.includes("byteoversea");
    const isOtpSubject = /capcut|verification|verify|code|confirm/i.test(subj);
    const isFresh = new Date(msg.received_at || 0) >= minDate;

    if ((isFromCapCut || isOtpSubject) && isFresh) {
      const otp = extractOtp(msg);
      if (otp && !codes.includes(otp)) codes.push(otp);
    }
  }
  return codes;
}

// ─── Main: Polling OTP ───────────────────────────────────────────────────────

/**
 * Create a configured OTP waiter.
 *
 * @param {{ apiUrl: string, apiKey: string, timeout?: number, pollInterval?: number }} config
 * @returns {(email: string, options?: {after?: Date|number}) => Promise<string[]>}
 */
export function createOtpWaiter(config) {
  const { apiUrl, apiKey, timeout = 90_000, pollInterval = 4_000 } = config;

  return async function waitForOtp(email, options = {}) {
    if (!email || !email.includes("@"))
      throw new Error(`Invalid email format: ${email}`);

    const startTime = Date.now();
    const minDate = options.after
      ? new Date(options.after)
      : new Date(startTime - 30_000);

    while (Date.now() - startTime < timeout) {
      try {
        const messages = await getEmails(apiUrl, apiKey, email, 5);
        if (messages.length > 0) {
          const codes = collectCodes(messages, minDate);
          if (codes.length > 0) {
            // Stabilize: wait for late-arriving emails
            const STABILIZE_MS = 8_000;
            const STABILIZE_POLL = 2_000;
            const stabilizeEnd = Date.now() + STABILIZE_MS;
            let latestCodes = codes;

            while (Date.now() < stabilizeEnd) {
              await new Promise((r) => setTimeout(r, STABILIZE_POLL));
              try {
                const recheck = await getEmails(apiUrl, apiKey, email, 5);
                const newCodes = collectCodes(recheck, minDate);
                if (newCodes.length > 0) latestCodes = newCodes;
              } catch {
                // silent
              }
            }

            return latestCodes;
          }
        }
      } catch {
        // silent retry
      }
      await new Promise((r) => setTimeout(r, pollInterval));
    }

    throw new Error(`OTP not received after ${timeout / 1000}s.`);
  };
}
