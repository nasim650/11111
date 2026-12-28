# 🔑 Environment Variables Reference — Khati Khadyo

| Variable | Required | Default / Description | Example |
| :--- | :---: | :--- | :--- |
| `DATABASE_URL` | Yes | SQLite or PostgreSQL connection string | `file:../db/custom.db` or `postgresql://user:pass@host:5432/db` |
| `JWT_SECRET` | Yes | Separate 32+ character secret used to sign authentication JWT tokens | Generate a unique random value |
| `OTP_SECRET` | Required for OTP | Separate 32+ character secret used to hash OTP codes | Generate a unique random value |
| `SMS_GATEWAY_URL` | Required for OTP | SMS provider JSON endpoint. The app sends `{ to, from, message }`. | `https://provider.example/messages` |
| `SMS_GATEWAY_TOKEN` | Required by most SMS providers | Bearer token sent to the SMS gateway | — |
| `SMS_SENDER_ID` | Optional/provider-specific | Registered sender ID | `KHATIKHADYO` |
| `EMAIL_GATEWAY_URL` | For password recovery by email | JSON endpoint accepting `{ to, from, subject, message }` | `https://provider.example/email` |
| `EMAIL_GATEWAY_TOKEN` | Provider-specific | Bearer token for email delivery | — |
| `EMAIL_FROM` | Provider-specific | Verified sender address | — |
| `REDIS_URL` | Required in production | Shared Redis instance for distributed rate limiting/cache | `rediss://...` |
| `NEXTAUTH_SECRET` | Yes | Secret key for NextAuth encryption | `super-secret-nextauth-key-2026` |
| `NEXTAUTH_URL` | Optional | Canonical URL of application | `http://localhost:3000` or `https://khatikhadyo.com` |
| `CLOUDINARY_CLOUD_NAME` | Optional | Cloudinary account cloud name | `khati-khadyo-cloud` |
| `CLOUDINARY_API_KEY` | Optional | Cloudinary API key | `1234567890` |
| `CLOUDINARY_API_SECRET` | Optional | Cloudinary API secret | `abcdef123456789` |
| `SSLCOMMERZ_STORE_ID` | Optional | SSLCOMMERZ Store ID | `khati001live` |
| `SSLCOMMERZ_STORE_PASSWORD` | Optional | SSLCOMMERZ Store Password | `store_password_123` |
| `SSLCOMMERZ_IS_LIVE` | Required for live gateway | Set to `"true"` only after SSLCommerz live approval | `"false"` |

## Customer checkout and account checks

Guest checkout requires a valid delivery phone number and works without an SMS gateway. Staff call the recipient from the pending order and confirm it in Orders. The guest receipt is available in the same browser for seven days. No account is created by a guest purchase.

Registration uses mobile OTP. Recovery uses the registered mobile number or email. Configure the corresponding HTTP gateway to accept JSON POST requests and return a success status only when delivery has been accepted. Verification codes expire after five minutes. Resend is available after one minute.

Run `node scripts/checkout-tests.mjs` from the project root to exercise the checkout and account routes. It creates a disposable SQLite copy of the Prisma schema, intercepts outbound messages, and removes the test database on exit.
