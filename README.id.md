<div align="center">

<img src="assets/logo.svg" alt="BROM4KER" width="120" />

# BROM4KER

**Tool CLI premium untuk pembuatan akun CapCut secara massal via HTTP fetch langsung (tanpa browser).**

![Version](https://img.shields.io/badge/Version-1.0.0-blueviolet)
![Node](https://img.shields.io/badge/Node.js-v18+-green)
![Runtime](https://img.shields.io/badge/Runtime-Fetch_API-blue)
![License](https://img.shields.io/badge/License-MIT-lightgrey)

[Fitur](#fitur) · [Instalasi](#instalasi) · [Penggunaan](#penggunaan) · [Struktur](#struktur-proyek) · [Lisensi](#lisensi)

**Bahasa Indonesia** | [English](README.md)

[![WhatsApp Channel](https://img.shields.io/badge/WhatsApp-Channel-25D366?style=for-the-badge&logo=whatsapp&logoColor=white)](https://whatsapp.com/channel/0029Vb7t5E8EKyZR4x25pn2Z)
[![Telegram Community](https://img.shields.io/badge/Telegram-Community-2CA5E0?style=for-the-badge&logo=telegram&logoColor=white)](https://t.me/bromaker_ch)

</div>

---

> **Disclaimer:** Proyek ini dibuat hanya untuk **tujuan edukasi dan riset otomasi**. Penggunaan tool ini untuk melanggar Terms of Service CapCut, menyalahgunakan platform, atau aktivitas ilegal lainnya sepenuhnya menjadi tanggung jawab pengguna. Penulis tidak bertanggung jawab atas penyalahgunaan apapun.

---

## Fitur

- Pembuatan akun CapCut otomatis via **HTTP fetch langsung** (tanpa browser)
- **Jauh lebih cepat** dari pendekatan browser - murni API calls
- Pemrosesan paralel dengan worker pool yang bisa dikonfigurasi (default 5 bersamaan)
- **Progress bar live** per-akun dengan tampilan terminal ANSI real-time
- **Generasi email dinamis** - domain diambil dari API, akun dibuat on-the-fly
- Verifikasi OTP otomatis dari inbox email via API polling
- **Auto-resend OTP** - jika OTP tidak datang dalam 30 detik, otomatis kirim ulang hingga 2 kali
- **Multi-code OTP** - logika stabilisasi mengumpulkan semua kode, coba yang terbaru dulu
- **Nama random realistis** menggunakan faker.js (hanya huruf/spasi, tanpa simbol)
- **Email unik** - LocalDB memastikan tidak ada email duplikat antar sesi
- **Suffix email opsional** - tambahkan teks kustom ke email (misal: `johndoecapcut@domain.xyz`)
- Auto-retry saat gagal (hingga 3 percobaan per akun)
- Hasil disimpan ke `data/accounts.json` dan otomatis diekspor ke `data/result.txt`
- **Terminal UI premium** - banner ASCII gradient, stats live, progress bar berwarna

## Prasyarat

- Node.js v18 atau lebih baru
- Akses GoMail API (untuk generasi email + pengambilan OTP)

## Instalasi

```bash
git clone https://github.com/brom4ker/capcut-account-maker.git
cd capcut-account-maker
npm install
```

## Konfigurasi

Edit `config.json` di root proyek:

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

| Opsi                 | Keterangan                                |
| -------------------- | ----------------------------------------- |
| `password`           | Password untuk semua akun yang dibuat     |
| `batchSize`          | Maks akun yang diproses bersamaan         |
| `otp.timeout`        | Timeout polling OTP dalam milidetik       |
| `otp.pollInterval`   | Interval polling inbox dalam milidetik    |
| `account.apiUrl`     | Base URL GoMail API                       |
| `account.apiKey`     | API key GoMail                            |
| `capcut.aid`         | App id web CapCut                         |
| `capcut.sdkVersion`  | String versi SDK passport                 |
| `capcut.language`    | Bahasa akun                               |
| `capcut.region`      | Region pengguna yang dipaksa (misal `ID`) |
| `capcut.loginDomain` | Domain login passport regional            |

## Penggunaan

### Membuat Akun

```bash
npm run create
```

Sistem akan bertanya secara interaktif:

```
  ┌─ CONFIGURATION
  | ❯ How many accounts to create? 5
  | ❯ Email suffix (leave empty for none): capcut
```

Kemudian menampilkan progress live:

```
  ┌─ PROCESSING
  │ ⏱ 00:34  ✓ 5  ✗ 0  ⟳ 0  [5/5]

  01. ◉ johndoecapcut@domain.xyz        │ ━━━━━━━━━━━━━━━━━━━━━━ 100% │ Complete ✓
  02. ◉ emmastonecapcut@domain.xyz      │ ━━━━━━━━━━━━━━━━━━━━━━ 100% │ Complete ✓
```

### Ekspor Akun

```bash
npm run export
```

> **Catatan:** Ekspor ke `result.txt` sudah dilakukan otomatis setiap kali `npm run create`.

## Struktur Proyek

```
capcut-account-maker/
├── index.js                    # Entry point CLI (command router)
├── config.json                 # Semua konfigurasi terpusat
├── package.json
├── assets/
│   └── logo.svg                # Logo proyek
├── data/
│   ├── accounts.json           # Hasil akun (reset setiap create)
│   ├── result.txt              # Output ekspor (reset setiap create)
│   └── email-db.json           # LocalDB email unik (persistent)
└── src/
    ├── config.js               # Config loader
    ├── commands/
    │   ├── create.js           # Pembuatan akun (worker pool + live display)
    │   └── export.js           # Ekspor ke result.txt
    ├── lib/
    │   ├── http-client.js      # Cookie jar & fetch wrapper (cross-domain)
    │   ├── capcut.js           # Flow registrasi CapCut 6 langkah + encoder mix_mode
    │   ├── otp.js              # Polling OTP dengan stabilisasi
    │   ├── email-gen.js        # Generator akun email (GoMail API)
    │   └── storage.js          # Baca/tulis akun + LocalDB email
    └── ui/
        ├── banner.js           # Banner ASCII + helper section
        └── display.js          # Tampilan progress live
```

## Alur Registrasi

Setiap akun diproses melalui 6 langkah via HTTP fetch langsung:

1. **Bootstrap Device** - GET `www.capcut.com/` → dapatkan cookie device `ttwid`
2. **Region & CSRF** - POST `/passport/web/region/` → dapat `passport_csrf_token` + domain login regional
3. **Cek Email** - POST `/passport/web/user/check_email_registered` → pastikan email belum dipakai
4. **Kirim OTP** - POST `/passport/web/email/send_code/` (`type=34`) → kirim email OTP
5. **Tunggu OTP** - poll inbox via GoMail API (auto-resend hingga 2x)
6. **Verifikasi & Registrasi** - POST `/passport/web/email/register_verify_login/` → buat akun + session

> Body request menggunakan encoding **mix_mode** CapCut/TikTok: setiap karakter di-XOR dengan `0x05` lalu dijadikan hex 2-digit.

## Format Output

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

## Catatan

- **Tanpa browser** - semua pemrosesan via HTTP fetch langsung
- Saat gagal, sistem otomatis retry (hingga 3 percobaan)
- OTP otomatis dikirim ulang jika tidak diterima dalam 30 detik (maks 2 resend)
- `data/email-db.json` menyimpan semua email yang pernah dipakai (tidak pernah dihapus)
- Hanya akun gratis yang dibuat - tidak ada informasi pembayaran atau kartu kredit
- Domain diambil secara dinamis dari GoMail API
- CapCut menerapkan risk-control. Membuat/login terlalu banyak akun dari satu IP bisa memicu throttle sementara (`Try again later`). Gunakan proxy dan beri jeda antar request untuk batch besar
- **Akses inbox email** di [https://mail.gopretstudio.com](https://mail.gopretstudio.com) - gunakan untuk login ke akun email yang sudah dibuat, cek inbox, atau verifikasi manual

## Komunitas

Bergabung dan diskusi dengan pengguna lain:

[![WhatsApp Channel](https://img.shields.io/badge/WhatsApp-Channel-25D366?style=for-the-badge&logo=whatsapp&logoColor=white)](https://whatsapp.com/channel/0029Vb7t5E8EKyZR4x25pn2Z)
[![Telegram Community](https://img.shields.io/badge/Telegram-Community-2CA5E0?style=for-the-badge&logo=telegram&logoColor=white)](https://t.me/bromaker_ch)

## Lisensi

[MIT](LICENSE) - bebas digunakan dan dimodifikasi dengan atribusi.
