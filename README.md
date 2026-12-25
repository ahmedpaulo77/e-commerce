# HeliData Tech — Full-Stack E-Commerce & Merchant Operations Suite

A complete bilingual (English / Arabic, LTR / RTL) commerce platform for **Smart Electronics, Mobile Accessories, Audio Gear and Smart Home Devices**.

- **Storefront:** React 18 + TypeScript + Vite + React Router + Recharts
- **Backend:** Node.js + Express + TypeScript + Prisma ORM + SQLite (PostgreSQL-ready)
- **Auth:** JWT access tokens + rotating httpOnly refresh tokens, RBAC (`ADMIN` / `CUSTOMER`), Zod validation
- **Demo safety:** auto-seed on first boot, one-click demo admin login, guarded destructive deletes while `DEMO_MODE=true`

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

Copy `backend/.env.example` for a fresh environment. Set `DEMO_MODE=false` to allow destructive deletes (products, variants removed via product edit, coupons, shipping zones). Create/update workflows always work in demo mode.

### PostgreSQL

1. In `backend/prisma/schema.prisma`, change `datasource db { provider = "sqlite" }` to `"postgresql"`.
2. Point `DATABASE_URL` at your PostgreSQL instance.
3. Run `npm --prefix backend run db:push` (or `prisma migrate deploy` in production), then `npm run db:seed`.

The schema uses only portable Prisma types (strings for roles/statuses instead of native enums, JSON stored in text columns).

---

## Demo accounts

| Role | Email | Password | Notes |
| --- | --- | --- | --- |
| Merchant admin | `admin@helidata.tech` | `Admin123!` | Or use **“Enter demo admin dashboard”** on `/admin/login` — no password needed when `DEMO_MODE=true` |
| Customer | `demo@helidata.tech` | `Demo1234!` | Has sample orders in “My account” |

Sample order numbers for order tracking: `HD-1001` (New), `HD-1003` (Processing), `HD-1005` (Shipped), `HD-1007` (Delivered), `HD-1010` (Cancelled). The tracking page also shows one-click demo order chips.

Active coupons: `WELCOME10` (10% off over $50, max $25), `TECH15` (15% off over $120, max $40). Expired sample: `AUDIO20`. Paused sample: `FLAT10`.

---

## What is included

### 1. Customer storefront (public)

- **Home** — editorial hero with live product price card, five category cards, best sellers, trust badges, `WELCOME10` promo banner with copy button, newsletter, footer.
- **Catalog `/shop`** — URL-driven filters (category, brand, price range + presets, in-stock only), live search with debounce, six sort modes, responsive slide-in filter drawer on mobile.
- **Product `/product/:slug`** — image gallery, badge row, warranty badge, dynamic technical specs table, and an interactive color/configuration selector. Selecting a variant updates **price, compare-at price, SKU, stock status and quantity limit live**.
- **Cart drawer** — slide-over from either side (mirrors in RTL), quantity steppers clamped to each variant's real stock, persisted in `localStorage`, live subtotal.
- **Checkout `/checkout`** — contact + address, city selection with dynamic shipping fee / free-shipping threshold / ETA, server-validated coupons, three payment methods (Cash on Delivery, Bank Transfer, InstaPay with required reference). Orders are created inside a Prisma transaction that re-checks and atomically decrements variant stock with a conditional `updateMany` (`stock >= quantity`), records status history, increments coupon usage and logs activity. Out-of-stock/coupon conflicts return clear errors.
- **Order tracking `/track?order=HD-1005`** — public lookup by order number, four-step status timeline (New → Processing → Shipped → Delivered or Cancelled), full history with notes/timestamps, items, totals and delivery details. Updates made in the admin panel are visible immediately.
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
│  │  ├─ schema.prisma        # SQLite/PostgreSQL-ready data model
│  │  └─ seed.ts              # CLI seed entry
│  └─ src/
│     ├─ index.ts             # Express bootstrap, CORS, static SPA, error handling, auto-seed
│     ├─ seed.ts              # Idempotent demo data generator
│     ├─ seed-data.ts         # 5 categories + 16 bilingual products / 47 variants
│     ├─ lib/                 # prisma client, HTTP errors, JWT + refresh helpers
│     ├─ middleware/          # optionalAuth / requireAuth / requireAdmin, demo guard
│     ├─ routes/
│     │  ├─ auth.ts           # register, login, demo-admin, refresh rotation, logout, me
│     │  ├─ public.ts         # config, catalog, zones, coupon validation, orders, tracking
│     │  └─ admin/            # analytics, products, orders, coupons, shipping
│     └─ services/
│        ├─ catalog.ts        # product serialization + coupon evaluation
│        ├─ orders.ts         # transactional order create + status transitions
│        └─ analytics.ts      # dashboard aggregation, funnels, KPIs, ring mix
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
| Storefront | `GET /api/config`, `/categories`, `/products`, `/products/meta`, `/products/:slug`, `/shipping-zones`; `POST /api/coupons/validate`, `/orders`; `GET /api/orders/track/:orderNumber`, `/orders/demo`; `GET /api/orders/my` (auth) |
| Admin analytics | `GET /api/admin/analytics/stats?days=7|30|90`; `PATCH /api/admin/analytics/anomalies/:id`, `/suggestions/:id` |
| Admin products | `GET/POST /api/admin/products`; `PUT/DELETE /api/admin/products/:id`; `POST /api/admin/products/variants/:id/restock` |
| Admin orders | `GET /api/admin/orders`; `GET /api/admin/orders/:id`; `PATCH /api/admin/orders/:id/status` |
| Admin coupons | `GET/POST /api/admin/coupons`; `PATCH/DELETE /api/admin/coupons/:id` |
| Admin shipping | `GET/POST /api/admin/shipping-zones`; `PATCH/DELETE /api/admin/shipping-zones/:id` |

Admin routes require a valid access token whose role is `ADMIN`. Access tokens are short-lived; the refresh cookie is rotated on every refresh and revoked on logout. In production set `NODE_ENV=production` so refresh cookies are `Secure`.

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

- `npm run build` — TypeScript + Vite production build succeeds.
- API: catalog filters, coupon validation, demo admin login, stats aggregation, order tracking, order creation (stock decrement), status updates and demo delete guard.
- UI (see `qa/` screenshots from the QA pass): storefront home/shop/product/cart/checkout/tracking, admin login/dashboard/products/orders/coupons/shipping, Arabic RTL, dark mode, mobile layouts.

## Security notes / next steps for real production

- Replace demo JWT secrets, enforce HTTPS, set secure cookie settings and rotate secrets.
- Add rate limiting / bot protection on auth, coupon and order endpoints.
- Connect a real payment provider for InstaPay / cards; current methods record instructions and references only.
- Add image upload/storage rather than URL fields if you need merchant-uploaded media.
- For a multi-instance deployment, move refresh-token revocation/rate limits to shared storage (PostgreSQL/Redis is already compatible with the model).
