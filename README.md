<div align="center">

<img src="assets/logo.svg" alt="BROM4KER" width="120" />

# BROM4KER

**Premium CLI tool for bulk CapCut account creation via direct HTTP fetch (no browser needed).**

![Version](https://img.shields.io/badge/Version-1.0.0-blueviolet)
![Node](https://img.shields.io/badge/Node.js-v18+-green)
![Runtime](https://img.shields.io/badge/Runtime-Fetch_API-blue)
![License](https://img.shields.io/badge/License-MIT-lightgrey)

[Features](#features) · [Installation](#installation) · [Usage](#usage) · [Structure](#project-structure) · [License](#license)

[Bahasa Indonesia](README.id.md) | **English**

[![WhatsApp Channel](https://img.shields.io/badge/WhatsApp-Channel-25D366?style=for-the-badge&logo=whatsapp&logoColor=white)](https://whatsapp.com/channel/0029Vb7t5E8EKyZR4x25pn2Z)
[![Telegram Community](https://img.shields.io/badge/Telegram-Community-2CA5E0?style=for-the-badge&logo=telegram&logoColor=white)](https://t.me/bromaker_ch)

</div>

---

> **Disclaimer:** This project is created solely for **educational purposes and automation research**. Using this tool to violate CapCut's Terms of Service, abuse the platform, or engage in any illegal activity is entirely the responsibility of the user. The author assumes no liability for any misuse.

---

## Features

- Automated CapCut account creation via **direct HTTP fetch** (no browser required)
- **Much faster** than browser-based approach - pure API calls
- Parallel processing with configurable worker pool (default 5 concurrent)
- **Live progress bar** per-account with real-time ANSI terminal display
- **Dynamic email generation** - domains fetched from API, accounts created on-the-fly
- Automatic OTP verification from email inbox via API polling
- **Auto-resend OTP** - if OTP doesn't arrive within 30s, auto-resend up to 2 times
- **Multi-code OTP** - stabilization logic collects all codes, tries newest first
- **Realistic random names** using faker.js (letters/spaces only, no symbols)
- **Unique emails** - LocalDB ensures no duplicate emails across sessions
- **Optional email suffix** - append custom text to emails (e.g. `johndoecapcut@domain.xyz`)
- Auto-retry on failure (up to 3 attempts per account)
- Results saved to `data/accounts.json` and auto-exported to `data/result.txt`
- **Premium terminal UI** - gradient ASCII banner, live stats, colored progress bars

## Requirements

- Node.js v18 or newer
- GoMail API access (for email generation + OTP retrieval)

## Installation

```bash
git clone https://github.com/brom4ker/capcut-account-maker.git
cd capcut-account-maker
npm install
```

## Configuration

Edit `config.json` in the project root:

```json
{
  "password": "@Brom4ker88",
  "batchSize": 5,
  "otp": {
    "timeout": 90000,
    "pollInterval": 4000
  },
  "account": {
    "apiUrl": "https://mail.gopretstudio.com",
    "apiKey": "GOMAIL-xxxxx"
  },
  "capcut": {
    "aid": "348188",
    "sdkVersion": "2.1.10-tiktok",
    "language": "en",
    "region": "ID",
    "loginDomain": "https://login-row.www.capcut.com"
  },
  "paths": {
    "accounts": "./data/accounts.json",
    "result": "./data/result.txt",
    "emailDb": "./data/email-db.json"
  }
}
```

| Option               | Description                            |
| -------------------- | -------------------------------------- |
| `password`           | Password used for all created accounts |
| `batchSize`          | Max accounts processed in parallel     |
| `otp.timeout`        | OTP polling timeout in milliseconds    |
| `otp.pollInterval`   | Inbox polling interval in milliseconds |
| `account.apiUrl`     | GoMail API base URL                    |
| `account.apiKey`     | GoMail API key                         |
| `capcut.aid`         | CapCut web app id                      |
| `capcut.sdkVersion`  | Passport SDK version string            |
| `capcut.language`    | Account language                       |
| `capcut.region`      | Forced user region (e.g. `ID`)         |
| `capcut.loginDomain` | Regional passport login domain         |

## Usage

### Creating Accounts

```bash
npm run create
```

The system will ask interactively:

```
  ┌─ CONFIGURATION
  | ❯ How many accounts to create? 5
  | ❯ Email suffix (leave empty for none): capcut
```

Then displays a live progress:

```
  ┌─ PROCESSING
  │ ⏱ 00:34  ✓ 5  ✗ 0  ⟳ 0  [5/5]

  01. ◉ johndoecapcut@domain.xyz        │ ━━━━━━━━━━━━━━━━━━━━━━ 100% │ Complete ✓
  02. ◉ emmastonecapcut@domain.xyz      │ ━━━━━━━━━━━━━━━━━━━━━━ 100% │ Complete ✓
```

### Export Accounts

```bash
npm run export
```

> **Note:** Export to `result.txt` is already done automatically after every `npm run create`.

## Project Structure

```
capcut-account-maker/
├── index.js                    # CLI entry point (command router)
├── config.json                 # All configuration centralized
├── package.json
├── assets/
│   └── logo.svg                # Project logo
├── data/
│   ├── accounts.json           # Account results (reset on each create)
│   ├── result.txt              # Export output (reset on each create)
│   └── email-db.json           # LocalDB unique emails (persistent)
└── src/
    ├── config.js               # Config loader
    ├── commands/
    │   ├── create.js           # Account creation (worker pool + live display)
    │   └── export.js           # Export to result.txt
    ├── lib/
    │   ├── http-client.js      # Cookie jar & fetch wrapper (cross-domain)
    │   ├── capcut.js           # 6-step CapCut registration flow + mix_mode encoder
    │   ├── otp.js              # OTP polling with stabilization
    │   ├── email-gen.js        # Email account generator (GoMail API)
    │   └── storage.js          # Read/write accounts + LocalDB email
    └── ui/
        ├── banner.js           # ASCII banner + section helpers
        └── display.js          # Live progress display
```

## Registration Flow

Each account is processed through 6 steps via direct HTTP fetch:

1. **Device Bootstrap** - GET `www.capcut.com/` → obtain `ttwid` device cookie
2. **Region & CSRF** - POST `/passport/web/region/` → get `passport_csrf_token` + regional login domain
3. **Check Email** - POST `/passport/web/user/check_email_registered` → ensure email is free
4. **Send OTP** - POST `/passport/web/email/send_code/` (`type=34`) → dispatch OTP email
5. **Wait OTP** - poll inbox via GoMail API (auto-resend up to 2x)
6. **Verify & Register** - POST `/passport/web/email/register_verify_login/` → create account + session

> Request bodies use CapCut/TikTok **mix_mode** encoding: each character is XOR-ed with `0x05` and emitted as 2-digit hex.

## Output Format

### `data/accounts.json`

```json
[
  {
    "email": "johndoecapcut@domain.xyz",
    "password": "@Brom4ker88",
    "fullName": "John Doe",
    "userId": "7650995453752362001",
    "screenName": "user3881375530057",
    "birthday": "2002-05-14",
    "sessionId": "...",
    "status": "verified",
    "createdAt": "2026-05-18T00:00:00.000Z"
  }
]
```

### `data/result.txt`

```
johndoecapcut@domain.xyz	@Brom4ker88	John Doe
emmastonecapcut@domain.xyz	@Brom4ker88	Emma Stone
```

## Notes

- **No browser required** - all processing via direct HTTP fetch
- On any failure, the system automatically retries (up to 3 attempts)
- OTP is automatically resent if not received within 30 seconds (max 2 resends)
- `data/email-db.json` stores all previously used emails (never deleted)
- Only free accounts are created - no payment or credit card information is used
- Domains are fetched dynamically from the GoMail API
- CapCut applies risk-control. Creating/logging in too many accounts from a single IP may trigger a temporary throttle (`Try again later`). Use proxies and space out requests for larger batches
- **Access your email inbox** at [https://mail.gopretstudio.com](https://mail.gopretstudio.com) - use this to login to your created email accounts, check inbox, or verify anything manually

## Community

Join and discuss with other users:

[![WhatsApp Channel](https://img.shields.io/badge/WhatsApp-Channel-25D366?style=for-the-badge&logo=whatsapp&logoColor=white)](https://whatsapp.com/channel/0029Vb7t5E8EKyZR4x25pn2Z)
[![Telegram Community](https://img.shields.io/badge/Telegram-Community-2CA5E0?style=for-the-badge&logo=telegram&logoColor=white)](https://t.me/bromaker_ch)

## License

[MIT](LICENSE) - free to use and modify with attribution.
