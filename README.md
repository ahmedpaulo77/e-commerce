# HeliData Tech — Full-Stack E-Commerce & Merchant Operations Suite

A complete bilingual (English / Arabic, LTR / RTL) commerce platform for **Smart Electronics, Mobile Accessories, Audio Gear and Smart Home Devices**.

- **Storefront:** React 18 + TypeScript + Vite + React Router + Recharts
- **Backend:** Node.js + Express + TypeScript + Prisma ORM (SQLite locally, PostgreSQL on Neon in production)
- **Auth:** JWT access tokens + rotating httpOnly refresh tokens with reuse detection, RBAC (`ADMIN` / `CUSTOMER`), Zod validation, rate limiting on auth / checkout / tracking / coupons
- **Demo safety:** auto-seed on first boot, one-click demo admin login, guarded destructive deletes while `DEMO_MODE=true`
- **Deploy & CI:** one-click Render Blueprint (`render.yaml`), GitHub Actions workflow running API tests + builds

### 🔗 Live demo: [helidata-tech.onrender.com](https://helidata-tech.onrender.com)

| Storefront | Admin dashboard | Order tracking |
| --- | --- | --- |
| [Open store](https://helidata-tech.onrender.com) | [Open admin](https://helidata-tech.onrender.com/admin/login) — click **Enter demo admin dashboard** | [Track `HD-1005`](https://helidata-tech.onrender.com/track?order=HD-1005) — click the demo chip to auto-fill the contact |

> Hosted on Render's free tier with PostgreSQL on Neon. The first request after inactivity can take 30–60 seconds while the service and database wake up.

---

## Quick start

Requirements: Node.js 18+ (tested on Node 22) and npm.

```bash
# from the project root
npm run setup
# 1) installs backend + frontend dependencies
# 2) pushes the Prisma schema, creates backend/prisma/dev.db
# 3) seeds categories, 16 products / 47 variants, orders, coupons, zones, analytics

npm run dev
# Frontend  → http://localhost:5173  (Vite proxy → API on 4000)
# API       → http://localhost:4000/api/health
```

Single-origin production preview (Express serves `frontend/dist`):

```bash
npm run build
npm start
# App + API → http://localhost:4000
```

Other useful commands:

| Command | What it does |
| --- | --- |
| `npm run db:reset` | Force-reset SQLite and re-seed fresh demo data |
| `npm run db:push` | Sync Prisma schema + regenerate client |
| `npm run db:seed` | Seed only if the database is empty |
| `npm run dev:backend` / `npm run dev:frontend` | Run one side only |
| `npm test` | Backend API test suite (Vitest + Supertest) on a throwaway SQLite test database |

> On Windows, if Prisma or Vite reports `spawn EPERM`, run the command from a normal terminal with permission for child processes (the app itself has no native build step beyond Prisma's generated client).

### Environment (`backend/.env`)

```env
PORT=4000
NODE_ENV=development
DATABASE_URL="file:./dev.db"
JWT_ACCESS_SECRET="change-me-access-secret"
JWT_REFRESH_SECRET="change-me-refresh-secret"
ACCESS_TOKEN_TTL="15m"
REFRESH_TOKEN_TTL_DAYS=7
FRONTEND_ORIGIN="http://localhost:5173"
DEMO_MODE=true
```

Copy `backend/.env.example` for a fresh environment. Set `DEMO_MODE=false` to allow destructive deletes (products, variants removed via product edit, coupons, shipping zones) and disable the one-click demo admin endpoint. Create/update workflows always work in demo mode.

When `NODE_ENV=production` the server refuses to start unless `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` are set to strong values (16+ characters) — there are no hard-coded fallbacks in production. `render.yaml` generates both automatically.

### PostgreSQL & the two Prisma schemas

- `backend/prisma/schema.sqlite.prisma` — local development and tests (SQLite, `dev.db` / `test.db`). Used automatically by `npm run dev`, `npm run setup`, the `db:*` scripts and `npm test`.
- `backend/prisma/schema.prisma` — production (PostgreSQL). Used by `build:prod` and `db:deploy`, which `render.yaml` runs.

The models in both files are identical — keep them in sync whenever you change the data model. Local commands and the SQLite preview flow are unchanged.

### Deploy on Render (Blueprint)

1. Push the repository to GitHub.
2. Create a free PostgreSQL project on [Neon](https://console.neon.tech) (region close to Frankfurt, e.g. AWS `eu-central-1`) and copy the **Direct connection** string (not the `-pooler` one, `sslmode=require`).
3. Render Dashboard → **New → Blueprint** → pick this repository. Render reads `render.yaml` and creates the `helidata-tech` web service (Node, free plan, Frankfurt) with the production build, PostgreSQL schema push, seed and a `/api/health` health check, plus generated `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` values. When prompted for `DATABASE_URL` (`sync: false`), paste the Neon Direct connection string.
4. Wait for the first deploy, then open `https://<service-name>.onrender.com` — the API and storefront are served from the same origin (`npm start` serves `frontend/dist`), and that origin is allowed automatically through Render's `RENDER_EXTERNAL_URL`.
5. If you attach a custom domain or a separate frontend origin, add it to `FRONTEND_ORIGIN` (comma-separated).

Notes:
- **`DEMO_MODE=true`** in `render.yaml` lets visitors use “Enter demo admin dashboard” and edit non-destructively while deletes stay locked (the seeded admin credentials in this README also let anyone log in as admin, so do not rely on `DEMO_MODE=false` alone for a public demo). For a real store set it to `false` and change the seeded admin password.
- `DATABASE_URL` is stored only in Render's dashboard (the Blueprint uses `sync: false`), never committed to the repo. Neon's free tier suspends the compute when idle and wakes it on the next connection; `db:deploy` runs `prisma db push` + seed on every deploy, so an empty database is populated automatically.
- Free web services sleep after a period of inactivity, so the first request can take a while.
- Manual alternative without Blueprint: Web Service with build command `npm ci --include=dev && npm --prefix backend ci --include=dev && npm --prefix frontend ci --include=dev && npm --prefix backend run build:prod && npm --prefix frontend run build && npm --prefix backend run db:deploy`, start command `npm start`, plus the environment variables above (`NODE_ENV=production`, `DATABASE_URL`, both JWT secrets, `DEMO_MODE`).

---

## Demo accounts

| Role | Email | Password | Notes |
| --- | --- | --- | --- |
| Merchant admin | `admin@helidata.tech` | `Admin123!` | Or use **“Enter demo admin dashboard”** on `/admin/login` — no password needed when `DEMO_MODE=true` |
| Customer | `demo@helidata.tech` | `Demo1234!` | Has sample orders in “My account” |

Sample order numbers for order tracking: `HD-1001` (New), `HD-1003` (Processing), `HD-1005` (Shipped), `HD-1007` (Delivered), `HD-1010` (Cancelled). Tracking requires the email or phone used on the order — the demo chips fill both fields automatically (fake seeded contacts), or verify manually with `HD-1005` + `mariam.fathy@example.com`.

Active coupons: `WELCOME10` (10% off over $50, max $25), `TECH15` (15% off over $120, max $40). Expired sample: `AUDIO20`. Paused sample: `FLAT10`.

---

## Screenshots

| Storefront (EN) | Catalog |
| --- | --- |
| ![Home page](docs/screenshots/home.png) | ![Shop page](docs/screenshots/shop.png) |

| Product variants | Merchant dashboard |
| --- | --- |
| ![Product page](docs/screenshots/product.png) | ![Admin dashboard](docs/screenshots/admin-dashboard.png) |

| Orders management | Admin in Arabic (RTL) |
| --- | --- |
| ![Admin orders](docs/screenshots/admin-orders.png) | ![Admin dashboard in Arabic](docs/screenshots/admin-ar.png) |

---

## What is included

### 1. Customer storefront (public)

- **Home** — editorial hero with live product price card, five category cards, best sellers, trust badges, `WELCOME10` promo banner with copy button, newsletter, footer.
- **Catalog `/shop`** — URL-driven filters (category, brand, price range + presets, in-stock only), live search with debounce, six sort modes, responsive slide-in filter drawer on mobile.
- **Product `/product/:slug`** — image gallery, badge row, warranty badge, dynamic technical specs table, and an interactive color/configuration selector. Selecting a variant updates **price, compare-at price, SKU, stock status and quantity limit live**.
- **Cart drawer** — slide-over from either side (mirrors in RTL), quantity steppers clamped to each variant's real stock, persisted in `localStorage`, live subtotal.
- **Checkout `/checkout`** — contact + address, city selection with dynamic shipping fee / free-shipping threshold / ETA, server-validated coupons, three payment methods (Cash on Delivery, Bank Transfer, InstaPay with required reference). Orders are created inside a Prisma transaction that re-checks and atomically decrements variant stock with a conditional `updateMany` (`stock >= quantity`), records status history, increments coupon usage and logs activity. Out-of-stock/coupon conflicts return clear errors.
- **Order tracking `/track?order=HD-1005`** — lookup by order number plus the email or phone used on the order, four-step status timeline (New → Processing → Shipped → Delivered or Cancelled), full history with notes/timestamps, items, totals and delivery details. A wrong contact and an unknown order return the same generic 404 (no order-number enumeration), and after checkout the contact is carried over automatically. Demo chips auto-fill both fields for synthetic seeded orders; `/api/orders/demo` never exposes real customer orders or personal data. Updates made in the admin panel are visible immediately.
- **Account `/login`, `/account`** — customer register/login with JWT + refresh session cookies, demo customer shortcut, order history.
- **Bilingual & themes** — complete English/Arabic dictionary, `dir="rtl"` mirroring, Arabic typography (`IBM Plex Sans Arabic`), light/dark toggle persisted locally.

### 2. Merchant operations dashboard (`/admin`)

- **Shell** — slim icon rail (mirrors in RTL, becomes a bottom dock on tablet/mobile) + floating capsule top bar with section tabs, demo badge, language/theme/user controls.
- **Hero row** — Net Profit & Total Sales card, a pure SVG **isometric 3D ring chart** (extruded slice walls, gradient top faces, hover lift + colored glow, dimmed siblings), and a draggable frosted-glass tooltip that stays pinned until closed. Target achievement and 3-month comparison widgets complete the row.
- **6 KPI cards** — Orders, AOV, Conversion Rate, Revenue, Low-Stock Items, Return Rate. Each has a trend delta, animated count-up, and SVG sparkline. Cards are **draggable to swap positions**; the order is stored in `localStorage`.
- **Traffic & conversion funnel** — Recharts area chart, source share bars, five-step funnel with drop-off labels and biggest-leak callout.
- **Inventory health** — four status tiles, low-stock reorder queue with days of cover, one-click **Restock** (adds the variant's reorder quantity to stock and logs activity).
- **Anomaly diagnostics** — severity/category pills, metric values, root cause, window, sparkline and Acknowledge/Resolve actions persisted through the API.
- **Ops suggestions** — priority, impact, effort, and working Apply / Create task / Dismiss actions. Applying a stock suggestion with a target SKU restocks that variant automatically.
- **Top products & activity** — ranked by live variant sales counters, plus recent operational events.
- **Products & inventory CRUD** — create/edit products in a tabbed modal (Basics, Details & specs, Variants & stock). Manage bilingual names/descriptions, brand, category, warranty, featured/best-seller flags, imagery, spec rows and variants (SKU, color hex, capacity/wattage, price, compare-at, stock, threshold, reorder qty, days of cover). Existing variants can't be removed while `DEMO_MODE=true`.
- **Orders** — status tabs, search, pagination, detail drawer with full items/totals/customer/payment/timeline. Update status with an optional note; cancelling returns items to stock and reopening reserves stock again.
- **Coupons** — summary tiles, create/edit modal, table with live/expired/paused state, usage progress, pause/resume switch.
- **Shipping zones** — summary tiles, bilingual city/region, fee, free-above threshold, ETA, sort order, active switch.
- **Exports** — dashboard CSV export and print-friendly report styles.

---

## Project structure

```text
.
├─ backend/
│  ├─ prisma/
│  │  ├─ schema.prisma        # PostgreSQL schema (production on Render)
│  │  ├─ schema.sqlite.prisma # SQLite schema (local dev + tests)
│  │  └─ seed.ts              # CLI seed entry
│  ├─ tests/                  # Vitest + Supertest API tests (auth, tracking, orders, admin, rate limits)
│  ├─ vitest.config.mts
│  └─ src/
│     ├─ index.ts             # Server bootstrap: secret validation, auto-seed, listen, graceful shutdown
│     ├─ app.ts               # Express app: CORS allow-list, helmet, routes, static SPA, error handler
│     ├─ seed.ts              # Idempotent demo data generator
│     ├─ seed-data.ts         # 5 categories + 16 bilingual products / 47 variants
│     ├─ lib/                 # prisma client, HTTP errors, JWT + refresh helpers
│     ├─ middleware/          # optionalAuth / requireAuth / requireAdmin, demo guard, rate limiters
│     ├─ routes/
│     │  ├─ auth.ts           # register, login, demo-admin, refresh rotation + reuse detection, logout, me
│     │  ├─ public.ts         # config, catalog, zones, coupon validation, verified order tracking, orders
│     │  └─ admin/            # analytics, products, orders, coupons, shipping
│     └─ services/
│        ├─ catalog.ts        # product serialization + coupon evaluation
│        ├─ orders.ts         # transactional order create + status transitions
│        └─ analytics.ts      # dashboard aggregation, funnels, KPIs, ring mix
├─ .github/workflows/ci.yml   # API tests + schema validation + production builds on push/PR
├─ render.yaml                # Render Blueprint: web service + generated secrets
└─ frontend/
   └─ src/
      ├─ pages/               # Home, Shop, ProductDetail, Checkout, TrackOrder, Login, Account
      ├─ admin/               # AdminLogin, AdminLayout, AdminDashboard, ... CRUD screens
      ├─ components/          # Header, Footer, CartDrawer, ProductCard, Modal, admin/IsoRingChart, KpiCard
      ├─ context/             # Auth, Cart, Theme, Toast
      ├─ i18n/                # en.ts, ar.ts, language provider
      ├─ lib/                 # fetch wrapper with refresh-and-retry, formatting helpers
      └─ styles/              # tokens, storefront, admin shell/dashboard/CRUD
```

## API overview

| Area | Endpoints |
| --- | --- |
| Auth | `POST /api/auth/register`, `/login`, `/demo-admin`, `/refresh`, `/logout`; `GET /api/auth/me` |
| Storefront | `GET /api/config`, `/categories`, `/products`, `/products/meta`, `/products/:slug`, `/shipping-zones`; `POST /api/coupons/validate`, `/orders`; `GET /api/orders/track/:orderNumber?contact=<email-or-phone>`, `/orders/demo` (synthetic seeded orders only); `GET /api/orders/my` (auth) |
| Admin analytics | `GET /api/admin/analytics/stats?days=7|30|90`; `PATCH /api/admin/analytics/anomalies/:id`, `/suggestions/:id` |
| Admin products | `GET/POST /api/admin/products`; `PUT/DELETE /api/admin/products/:id`; `POST /api/admin/products/variants/:id/restock` |
| Admin orders | `GET /api/admin/orders`; `GET /api/admin/orders/:id`; `PATCH /api/admin/orders/:id/status` |
| Admin coupons | `GET/POST /api/admin/coupons`; `PATCH/DELETE /api/admin/coupons/:id` |
| Admin shipping | `GET/POST /api/admin/shipping-zones`; `PATCH/DELETE /api/admin/shipping-zones/:id` |

Admin routes require a valid access token whose role is `ADMIN`. Access tokens are short-lived; the refresh cookie is rotated atomically on every refresh, replaying an already-used token revokes every active session for that user, and logout revokes the token. In production set `NODE_ENV=production` so refresh cookies are `Secure`.

Rate limits (per IP, JSON `429 RATE_LIMITED` when exceeded): 20 auth requests / 15 min (login, register, refresh), 10 demo-admin / 15 min, 20 checkouts / 10 min, 30 coupon validations / 10 min, 25 tracking lookups / 10 min. Tests run with limiters skipped unless `RATE_LIMIT_DISABLED=false`.

### Tests & CI

```bash
npm test          # Vitest + Supertest API suite (~15s)
```

- Runs against a throwaway `backend/prisma/test.db` (pushed from `schema.sqlite.prisma` and seeded automatically) — your local `dev.db` is never touched.
- 25 tests in 5 files: auth (registration, validation errors, refresh rotation + replay detection, logout, demo-admin guard), tracking (contact verification, identical 404s, no PII in demo chips), catalog / coupons / checkout (atomic stock decrement, oversell rollback, coupon usage-limits, zone validation), admin (401/403 RBAC, analytics, delete guard, cancel/reopen stock restoration), rate limiting (429 responses for login and tracking).
- `.github/workflows/ci.yml` runs the tests, validates the PostgreSQL Prisma schema and builds backend + frontend on every push to `main` and every pull request.

## Demo dataset (auto-seeded when the DB is empty)

- **Categories:** Audio & Headphones, Smartwatches, Chargers & Power Banks, Smart Home, Keyboards & Desk Gear
- **Products:** 16 realistic bilingual products with **47 variants**; each variant has its own SKU, color, optional capacity/wattage, price, compare-at price, stock, low-stock threshold, reorder quantity, days of cover and sold counter
- **Orders:** 11 sample orders across New / Processing / Shipped / Delivered / Cancelled (several items are in low/out-of-stock states)
- **Coupons:** 2 active, 1 expired, 1 paused
- **Shipping zones:** Cairo, Giza, Alexandria, Riyadh, Jeddah with fees, free-above thresholds, ETAs and order counts
- **Analytics:** 190 days of daily traffic/funnel/revenue/profit/return rows, 6 anomaly alerts, 4 ops suggestions, 8 activity events
- **Images:** remote product photography from Unsplash / Alibaba CDN. If an image is unreachable, `SmartImage` renders a branded gradient fallback so layout never breaks.

> All figures in the demo are illustrative. Dashboard revenue/profit use the seeded traffic ledger; new storefront orders increment today's revenue, profit, purchase count and activity feed, and track page status is driven by real order records.

## Verification checklist

- `npm test` — 25 API tests pass (Vitest + Supertest).
- `npm run build` — backend TypeScript compile + frontend TypeScript + Vite production build succeed.
- `npm --prefix backend run build:prod` — PostgreSQL Prisma client generation + compile used by Render.
- API smoke checks: catalog, coupon validation, demo admin login, stats aggregation, verified order tracking, order creation (atomic stock decrement), status updates and demo delete guard; rate-limit headers present.
- UI screenshots live in the local, git-ignored `qa/` folder: storefront home/shop/product, admin login/dashboard/products/orders/coupons/shipping, Arabic RTL. (Move selected shots into a tracked `docs/screenshots/` folder if you want them embedded in the README.)

## Security notes / next steps for real production

Implemented:
- Order tracking requires the email or phone used on the order; wrong contacts and unknown orders return one generic 404, and `/api/orders/demo` only exposes synthetic seeded orders (no customer PII).
- Rate limiting on auth, demo-admin, checkout, coupon validation and tracking endpoints.
- Refresh tokens rotate atomically; replaying a used token revokes every session for that user, and the frontend shares a single in-flight refresh across concurrent 401s.
- Production refuses to start without strong JWT secrets; CORS trusts only configured origins (`localhost` is development-only) and Render's `RENDER_EXTERNAL_URL`.
- Coupon usage limits are claimed atomically inside the checkout transaction.

Still recommended for a real store:
- Connect a real payment provider (Stripe / Paymob) with webhooks; current methods record instructions and references only.
- Move the access token out of `localStorage` (in-memory + refresh cookie) for stronger XSS resistance.
- For multi-instance deployments, move refresh-token revocation and rate-limit state to shared storage (PostgreSQL/Redis).
- Add image upload/storage (S3/Cloudinary), transactional email and password reset.
- Switch from `prisma db push` to versioned `prisma migrate` files once the schema is stable.
