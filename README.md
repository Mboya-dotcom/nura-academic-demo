# Nura — academic e-commerce demo

A JavaScript-only storefront and administration dashboard built with semantic HTML, responsive CSS, vanilla JavaScript, Node.js, Express, MongoDB, and Mongoose.

This project is intended for academic assessment and local demonstration, not production commerce. Demo payments never charge real money; if provider integrations are enabled, use test/sandbox credentials only. Do not enter real payment details, customer information, or production secrets.

## Features

- Product catalogue, category browsing, search, sorting, product detail, availability, related items, and verified-purchase reviews
- Local-storage shopping bag; the API rechecks product prices, stock, and delivery fees when orders are placed
- Customer registration, bcrypt-compatible password hashing, JWTs in HTTP-only cookies, profiles, order history, and password changes
- Order placement, cancellation when eligible, inventory reservation, and cash-on-delivery
- Optional simulated demo payments or Stripe test checkout and M-Pesa sandbox integration
- Admin-only product/category, order, customer, payment, and sales/stock management
- Image upload content-type verification, size limits, API validation, CORS, security headers, sanitization, and rate limits
- Contact form messages and newsletter subscriptions are stored in MongoDB

## Requirements

- Node.js 20 or newer
- MongoDB 6 or newer (local or hosted)
- A MongoDB 6+ database (local or hosted); Stripe and M-Pesa credentials are optional

## Local setup (PowerShell)

From the project directory:

```powershell
Copy-Item .env.example .env
```

Edit `.env`. Set a unique `JWT_SECRET` (at least 32 characters), a valid `MONGODB_URI`, and a strong `ADMIN_EMAIL` / `ADMIN_PASSWORD`. Never commit `.env`.
Generate a random JWT secret with:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

### Connect MongoDB Atlas

1. Create an Atlas cluster and a database user with access to the `nura` database.
2. In Atlas **Network Access**, allow the IP address of the machine or server running this backend. Avoid allowing access from all IP addresses (`0.0.0.0/0`) unless you intentionally need it and have secured access another way.
3. In the cluster's **Connect** dialog, choose **Drivers** and copy the Node.js connection string.
4. Put the URI in the root `.env` as `MONGODB_URI`. Replace its username, password, and cluster host with the Atlas values. URL-encode any special characters in the username or password. Keep the URI private and do not commit `.env`.

The backend connects to MongoDB before it starts listening. The same `MONGODB_URI` is used by the seed command. For assessment, use a dedicated database with sample data. The committed `.env.example` contains placeholders; keep real credentials in the ignored local `.env` file.

Install dependencies and seed starter categories/products plus the initial administrator:

```powershell
Set-Location .\backend
npm.cmd install
npm.cmd run seed
npm.cmd run dev
```

Open `http://localhost:3000`. The seed operation is safe to repeat: it adds missing sample records and does not overwrite existing products or administrator accounts. To create the initial admin, provide both administrator environment values before running the seed command.

The storefront serves from the backend, so same-origin development needs no separate frontend server. `FRONTEND_ORIGIN` can be set to a comma-separated allowlist when serving the frontend from another local origin.

### Academic demo mode

The default configuration is for local development (`NODE_ENV=development`, HTTP localhost URLs, and non-secure local cookies). Set `DEMO_PAYMENTS_ENABLED=true` to simulate card and M-Pesa payments: the API records a clearly marked `DEMO-` transaction and advances the order to paid/processing without contacting a provider or charging money. Cash on delivery works without provider credentials. Keep demo mode for assessment only, never for a real store.

When demo mode is off, Stripe is optional and must use a Stripe **test** secret key. To test card checkout locally, set `STRIPE_WEBHOOK_SECRET` to the signing secret created by `stripe listen --forward-to localhost:3000/api/payments/stripe/webhook`; run the Stripe CLI in a separate terminal while testing. Without both Stripe values, card checkout returns a configuration error. Use Stripe's test card numbers only.

When demo mode is off, M-Pesa stays unavailable unless you intentionally configure Daraja sandbox credentials and a reachable HTTPS callback URL. The seeded administrator and products are for demonstration. Do not switch provider credentials to live mode for an assessment.

### Deploy the academic demo to Render

The [Render Blueprint](./render.yaml) deploys the existing Express server and serves the storefront, admin pages, and API from one service. It uses Render's HTTPS URL automatically; set `BASE_URL` only if you later use a custom domain.

1. Keep `.env` out of Git (it is ignored) and push the project root, including `render.yaml`, `backend/`, `frontend/`, and `admin/`, to the GitHub repository connected to Render.
2. In Render, choose **New → Blueprint**, connect the private repository, and apply the Blueprint. Enter `MONGODB_URI` as a secret when prompted. Render generates `JWT_SECRET`.
3. In MongoDB Atlas, allow only the outbound IP addresses shown for the Render service in the Atlas IP access list. Do not use `0.0.0.0/0`.
4. Once deployment completes, open the Render service URL. Check `/api/health` returns `{"status":"ok"}` and the root URL displays the storefront.
5. If deploying to a fresh database, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in Render's environment settings, then run `cd backend && npm run seed` once from the Render Shell. Do not commit credentials.

The Render Blueprint enables `DEMO_PAYMENTS_ENABLED=true` for assessment; no Stripe or M-Pesa credentials are needed for simulated card/M-Pesa payment processing. Render's free service may sleep when idle, and uploaded files on its local filesystem are not durable; use seeded sample images for the assessment.

### Tests

From `backend/`:

```powershell
npm.cmd test
```

## Configuration

See [`.env.example`](./.env.example). Important values:

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | Random secret of 32+ characters used to sign sessions |
| `COOKIE_SECURE` | Set to `true` when the site is served over HTTPS |
| `BASE_URL` | Public origin used for payment-provider return URLs |
| `FRONTEND_ORIGIN` | Allowed browser origin(s), comma-separated |
| `SHIPPING_FEE_KES` / `FREE_SHIPPING_THRESHOLD_KES` | Server-calculated delivery prices |
| `DEMO_PAYMENTS_ENABLED` | `true` simulates card and M-Pesa payments with no charge; default is `false` |
| `STRIPE_SECRET_KEY` | Stripe secret API key; never put this in frontend code |
| `STRIPE_WEBHOOK_SECRET` | Signing secret for the Stripe webhook |
| `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET` | Safaricom Daraja app credentials |
| `MPESA_SHORTCODE`, `MPESA_PASSKEY` | Daraja STK Push configuration |
| `MPESA_CALLBACK_URL` | Public HTTPS URL ending in `/api/payments/mpesa/callback` |
| `MPESA_ENV` | `sandbox` for testing; use `production` only with approved live credentials |
| `STORE_SUPPORT_EMAIL`, `STORE_SUPPORT_PHONE`, `STORE_LOCATION` | Customer-facing contact information |
| `STORE_INSTAGRAM_URL`, `STORE_PINTEREST_URL` | Optional HTTPS links to the store's social profiles |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Used only by the seed command to create the first administrator |

With `DEMO_PAYMENTS_ENABLED=true`, online card and M-Pesa selections are explicitly labeled as simulated; orders are recorded as paid/processing with a `DEMO-` reference, and no provider is contacted or money charged. Turn this flag off to use provider integrations. Stripe card details are collected on Stripe-hosted Checkout and are never stored by this application. Configure Stripe to send `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, and `checkout.session.expired` events to `/api/payments/stripe/webhook`. For local testing, Stripe CLI can forward events to that URL. Use only provider sandboxes until production credentials and callbacks are verified.

M-Pesa status callbacks are cross-checked against the Daraja STK Push Query API before an order is marked paid. The callback URL must be publicly reachable over HTTPS. Local browser testing alone cannot complete real Daraja sandbox callbacks without a secure public tunnel.

## API outline

- `POST /api/auth/register`, `/api/auth/login`, `/api/auth/logout`
- `GET /api/products`, `/api/products/:id`, `POST/PUT/DELETE /api/products` (writes require an administrator)
- `GET/POST /api/categories` (writes require an administrator)
- `POST /api/orders`, `GET /api/orders`, `GET /api/orders/:id`
- `GET/PUT /api/users/profile`, `PUT /api/users/profile/password`
- `POST /api/payments`, `GET /api/payments/:id`
- `POST /api/contact`, `POST /api/newsletter`
- `/api/admin/*` for role-protected dashboard, products, orders, customers, and payments

The admin seed password must be at least 16 characters and contain uppercase, lowercase, a number, and a symbol. Public registration always creates a customer account; it cannot assign administrator roles.

## Deployment checklist

1. Deploy on a maintained Node.js 20+ runtime and use a managed MongoDB deployment with access restricted to the application.
2. Set production environment variables through the hosting provider's secret manager; never upload `.env`.
3. Use HTTPS, set `COOKIE_SECURE=true`, set `NODE_ENV=production`, and set `BASE_URL` and `FRONTEND_ORIGIN` to the production origin. Set `TRUST_PROXY=true` only when the app is behind one trusted reverse proxy.
4. Configure Stripe's production webhook and the approved Daraja production app/callback. Test success, cancellation, timeout, duplicate callbacks, and failed payments in provider sandboxes before enabling live checkout.
5. Set real support contact details. Contact form messages are persisted in MongoDB; an email delivery service is not configured in this project.
6. Persist `backend/uploads/` or move uploaded media to a private object-storage service before using multiple app instances. Back up MongoDB and uploaded media; monitor logs, rate limits, and low stock.
7. Create the initial admin using a strong temporary secret, then rotate it through a secure account-management process. Do not reuse the seed password elsewhere.
8. Run `npm test` and review the production configuration before launch.

## Project layout

```text
frontend/  Customer pages, shared styles, browser JavaScript, images
backend/   Express API, Mongoose models, authentication, payment services, uploads
admin/     Role-protected store dashboard and management pages
```
