# Adidas Store — Production-Ready Full-Stack E-Commerce Platform

Complete commercial e-commerce platform upgrading the existing **HTML5, CSS3, and Vanilla JavaScript** storefront (preserving all animations, branding, and layouts) with **Node.js, Express.js, Prisma ORM, and Neon PostgreSQL**.

---

## 1. Key Platform Capabilities

- **Dedicated Individual Product Pages (`/products/:slug.html`)**: Every product has its own independent URL (e.g. `/products/adizero-evo.html`, `/products/samba-og.html`) with server-injected SEO (`<title>`, `<meta description>`, canonical, Open Graph, JSON-LD `Product`), multi-image gallery + click-to-zoom, color × size variant selector with per-variant live stock & SKU, size guide, specifications, verified-purchase reviews, Add to Cart, Buy Now, related products, and recently viewed products. Unknown/unpublished products return HTTP `404`.
- **Full Variant & Inventory Engine**: Per-color × per-size SKUs, independent stock tracking, out-of-stock blocking (`409 OUT_OF_STOCK`), oversell protection (`409 INSUFFICIENT_STOCK`), atomic deduction on checkout, automatic restock on cancellation/approved returns, and low-stock admin alerts.
- **Persistent Guest & Customer Cart**: Server-backed cart (`GET/POST/PATCH/DELETE /api/cart*`) using `HttpOnly` guest cart cookie (`adidas_cart_id`) with automatic guest-to-customer merge on login and abandoned cart tracking.
- **Complete Checkout & Order Tracking (`/checkout.html`)**: Full delivery address form, governorate shipping zones (`GET /api/shipping/zones`), promo code validation (`POST /api/coupons/validate`), loyalty points redemption, COD / Visa / Mastercard / Local Wallet payment methods, Paymob-ready signed HMAC webhook verification (`POST /api/payments/webhook` with replay idempotency), unique order numbers (`ADI-2026-XXXX`), and public order tracking (`GET /api/orders/track/:orderNumber`).
- **Customer Accounts, Reviews, Returns & Loyalty**: Argon2id password hashing, `express-session` + `connect-pg-simple`, CSRF protection, verified-purchase reviews, return/size-exchange/color-exchange requests, and adiClub loyalty points awarded once upon delivery.
- **RBAC Admin Dashboard**: Protected by server-side `ADMIN` role verification with Overview KPIs, low-stock alerts, user/role management, product CRUD, 9-state order lifecycle management, return approval/restocking, coupon creation, abandoned cart recovery, store settings, and security audit logs.
- **SEO & Chrome DevTools Network Visibility**: Dynamic `/sitemap.xml`, `/robots.txt`, and standardized REST JSON envelopes (`{ success: true, data, message }` / `{ success: false, message, code }`) using real `fetch()` calls and accurate HTTP status codes (`200`, `201`, `400`, `401`, `403`, `404`, `409`, `415`, `429`, `500`).

---

## 2. REST API Reference (Visible in Chrome DevTools → Network)

| Method | Endpoint | Auth / CSRF | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/products/:slug.html` | Public | Dedicated SEO-rendered product page (`404` if missing) |
| `GET` | `/checkout.html` | Public | Dedicated checkout & order tracking page |
| `GET` | `/sitemap.xml` & `/robots.txt` | Public | Dynamic SEO sitemap & crawler rules |
| `GET` | `/api/products` | Public | Catalog filter (`category`, `brand`, `collection`, `search`, `size`, `color`, `minPrice`, `maxPrice`, `inStockOnly`, `sort`, `page`, `limit`) |
| `GET` | `/api/products/:slug` | Public | Full product details, gallery, variants, reviews & related products |
| `GET` | `/api/brands`, `/api/categories` | Public | Active brands & categories |
| `GET` | `/api/compare?ids=a,b` | Public | Side-by-side product comparison |
| `GET` | `/api/shipping/zones` | Public | Governorate shipping fees, free thresholds & ETAs |
| `POST` | `/api/coupons/validate` | Public | Server-side coupon validation (`STRIPES15`, `SAVE20`, `FREESHIP`) |
| `GET` / `POST` / `PATCH` / `DELETE` | `/api/cart`, `/api/cart/items`, `/api/cart/items/:id` | Guest or Auth | Persistent shopping bag with variant stock checks |
| `POST` | `/api/checkout` | Guest or Auth (+CSRF if Auth) | Full order creation with atomic inventory deduction |
| `POST` | `/api/payments/webhook` | `X-Payment-Signature` HMAC | Verified payment gateway callback (idempotent) |
| `GET` | `/api/orders/track/:orderNumber` | Public | Order status & delivery tracking |
| `GET` / `POST` / `DELETE` | `/api/orders`, `/api/orders/:id` | Auth (+CSRF on writes) | Customer order history, detail (IDOR-safe), cancellation |
| `POST` | `/api/products/:id/reviews` | Auth + CSRF | Submit review (auto-tags `verifiedPurchase`, prevents duplicates) |
| `POST` / `GET` | `/api/orders/:id/returns`, `/api/returns` | Auth (+CSRF on POST) | Request & track returns / size or color exchanges |
| `GET` | `/api/loyalty`, `/api/notifications`, `/api/wishlist` | Auth | Loyalty points, notifications, wishlist |
| `POST` | `/api/auth/register`, `/login`, `/logout`, `/request-reset`, `/reset-password` | Rate-limited | Argon2id + Express Session authentication |
| `GET` / `POST` / `PATCH` / `DELETE` | `/api/admin/dashboard`, `/users`, `/products`, `/orders/:id/status`, `/returns`, `/coupons`, `/abandoned-carts`, `/settings` | Admin RBAC (+CSRF on writes) | Full store administration |

---

## 3. Setup, Migrations & External Services

1. Copy `.env.example` to `.env` and configure:
   - **Neon PostgreSQL**: `DATABASE_URL` (pooled `-pooler` URL) & `DIRECT_URL` (direct URL for migrations).
   - **Secrets**: Generate 64-hex `SESSION_SECRET` and `CSRF_SECRET`.
   - **Payment Gateway (Optional)**: `PAYMOB_API_KEY`, `PAYMOB_INTEGRATION_ID`, `PAYMOB_HMAC_SECRET`.
   - **Cloud Images & Email (Optional)**: `CLOUDINARY_*` and `SMTP_*`.
2. Deploy schema & seed initial catalog:
   ```bash
   npm install
   npm run prisma:generate
   npm run prisma:migrate:deploy
   npm run prisma:seed
   ```
3. Run automated QA & security suite:
   ```bash
   npm test
   ```
4. Start the server:
   ```bash
   npm start
   ```
   *(For plain HTTP localhost testing without a TLS proxy, set `ENFORCE_HTTPS=false` in `.env`.)*
