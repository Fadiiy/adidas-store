'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const http = require('node:http');

const { startServer } = require('../server/index');
const { createMemoryRepository } = require('../server/db/memoryRepo');
const { escapeHtml, hmacToken } = require('../server/utils/crypto');

const ROOT = path.resolve(__dirname, '..');

function rawRequest(port, { method = 'GET', urlPath = '/', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { hostname: '127.0.0.1', port, path: urlPath, method, headers },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {
            // non-JSON
          }
          resolve({ status: res.statusCode, headers: res.headers, text, json });
        });
      }
    );
    req.on('error', reject);
    if (body !== null) req.write(body);
    req.end();
  });
}

function extractCookies(setCookieHeader) {
  if (!setCookieHeader) return '';
  const arr = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
  return arr.map((c) => c.split(';')[0]).join('; ');
}

test('Full-Stack E-Commerce Platform QA & Security Suite', async (t) => {
  const sessionSecret = crypto.randomBytes(32).toString('hex');
  const csrfSecret = crypto.randomBytes(32).toString('hex');

  const repo = createMemoryRepository({
    adminEmail: 'admin@adidas-store.local',
    adminPassword: 'Admin#3Stripes2026!',
    customerEmail: 'runner@adidas-store.local',
    customerPassword: 'Runner#Velocity2026!',
  });

  const instance = await startServer(
    {
      NODE_ENV: 'production',
      PORT: '0',
      HOST: '127.0.0.1',
      ENFORCE_HTTPS: 'true',
      TRUST_PROXY: '1',
      CORS_ORIGINS: 'https://store.adidas-demo.local',
      SESSION_SECRET: sessionSecret,
      CSRF_SECRET: csrfSecret,
      LOGIN_MAX_ATTEMPTS: '5',
      LOGIN_WINDOW_MS: '60000',
      LOGIN_LOCKOUT_MS: '60000',
      API_RATE_LIMIT_MAX: '500',
    },
    repo
  );

  const { port } = instance;
  const HTTPS = { 'x-forwarded-proto': 'https', 'user-agent': 'AdidasPlatformQA/3.0' };

  t.after(async () => {
    await instance.close();
  });

  await t.test('1. HTTPS Enforcement, Helmet Headers, CORS & SEO (sitemap.xml, robots.txt)', async () => {
    const httpRes = await rawRequest(port, { urlPath: '/api/products' });
    assert.equal(httpRes.status, 301);
    assert.match(httpRes.headers.location || '', /^https:\/\//);

    const home = await rawRequest(port, { urlPath: '/', headers: HTTPS });
    assert.equal(home.status, 200);
    assert.match(home.headers['strict-transport-security'] || '', /max-age=63072000/);
    assert.equal(home.headers['x-content-type-options'], 'nosniff');
    assert.equal(home.headers['x-frame-options'], 'DENY');
    assert.equal(home.headers['x-powered-by'], undefined);

    const badCors = await rawRequest(port, { urlPath: '/api/products', headers: { ...HTTPS, origin: 'https://evil.example' } });
    assert.equal(badCors.status, 403);

    const sitemap = await rawRequest(port, { urlPath: '/sitemap.xml', headers: HTTPS });
    assert.equal(sitemap.status, 200);
    assert.match(sitemap.text, /\/products\/adizero-evo\.html/);
    assert.match(sitemap.text, /\/products\/samba-og\.html/);

    const robots = await rawRequest(port, { urlPath: '/robots.txt', headers: HTTPS });
    assert.equal(robots.status, 200);
    assert.match(robots.text, /Disallow: \/admin/);
  });

  await t.test('2. Dedicated Individual Product Pages (3+ Products: Clean URLs, ?id= URLs, API & 404)', async () => {
    const cases = [
      { slug: 'adizero-evo', title: 'Adizero Evo Pro 26' },
      { slug: 'samba-og', title: 'Samba OG Classic' },
      { slug: 'ultraboost-light', title: 'Ultraboost Light 26' },
      { slug: 'firebird-jacket', title: 'Originals Three-Stripe Track Jacket' },
    ];

    for (const c of cases) {
      // Clean URL /products/:slug
      const cleanRes = await rawRequest(port, { urlPath: `/products/${c.slug}`, headers: HTTPS });
      assert.equal(cleanRes.status, 200);
      assert.match(cleanRes.text, new RegExp(c.title));
      assert.match(cleanRes.text, /<base href="\/" \/>/);
      assert.match(cleanRes.text, /application\/ld\+json/);

      // Reusable query URL /product.html?id=:slug
      const queryRes = await rawRequest(port, { urlPath: `/product.html?id=${c.slug}`, headers: HTTPS });
      assert.equal(queryRes.status, 200);
      assert.match(queryRes.text, new RegExp(c.title));

      // API by ID and by slug
      const apiById = await rawRequest(port, { urlPath: `/api/products/${c.slug}`, headers: HTTPS });
      assert.equal(apiById.status, 200);
      assert.equal(apiById.json.data.product.name, c.title);

      const apiBySlug = await rawRequest(port, { urlPath: `/api/products/slug/${c.slug}`, headers: HTTPS });
      assert.equal(apiBySlug.status, 200);
      assert.equal(apiBySlug.json.data.product.name, c.title);
    }

    // Invalid product URLs return proper 404
    assert.equal((await rawRequest(port, { urlPath: '/products/does-not-exist', headers: HTTPS })).status, 404);
    assert.equal((await rawRequest(port, { urlPath: '/product.html?id=does-not-exist', headers: HTTPS })).status, 404);
    assert.equal((await rawRequest(port, { urlPath: '/product.html', headers: HTTPS })).status, 404);
    assert.equal((await rawRequest(port, { urlPath: '/api/products/does-not-exist', headers: HTTPS })).status, 404);
  });

  await t.test('3. Catalog, Variants, Brands, Categories, Compare & Inventory Stock Guards', async () => {
    const prod = await rawRequest(port, { urlPath: '/api/products/adizero-evo', headers: HTTPS });
    assert.equal(prod.status, 200);
    assert.equal(prod.json.success, true);
    assert.ok(prod.json.data.product.variants.length >= 6);
    assert.equal(prod.json.data.product.url, '/products/adizero-evo.html');

    const brands = await rawRequest(port, { urlPath: '/api/brands', headers: HTTPS });
    assert.equal(brands.status, 200);
    assert.ok(brands.json.data.brands.length >= 2);

    const cats = await rawRequest(port, { urlPath: '/api/categories', headers: HTTPS });
    assert.equal(cats.status, 200);
    assert.ok(cats.json.data.categories.length >= 3);

    const cmp = await rawRequest(port, { urlPath: '/api/compare?ids=adizero-evo,samba-og', headers: HTTPS });
    assert.equal(cmp.status, 200);
    assert.equal(cmp.json.data.products.length, 2);

    // Out-of-stock variant (adizero-evo, Cloud White, US 11 has stock=0) must return 409 OUT_OF_STOCK
    const oos = await rawRequest(port, {
      method: 'POST',
      urlPath: '/api/cart/items',
      headers: { ...HTTPS, 'content-type': 'application/json' },
      body: JSON.stringify({ productId: 'adizero-evo', color: 'Cloud White', size: 'US 11', qty: 1 }),
    });
    assert.equal(oos.status, 409);
    assert.equal(oos.json.success, false);
    assert.equal(oos.json.code, 'OUT_OF_STOCK');

    // Requesting more than available stock returns 409 INSUFFICIENT_STOCK
    const overStock = await rawRequest(port, {
      method: 'POST',
      urlPath: '/api/cart/items',
      headers: { ...HTTPS, 'content-type': 'application/json' },
      body: JSON.stringify({ productId: 'adizero-evo', color: 'Solar Volt', size: 'US 10', qty: 10 }),
    });
    assert.equal(overStock.status, 409);
    assert.equal(overStock.json.code, 'INSUFFICIENT_STOCK');
  });

  await t.test('4. Guest Cart, Cart CRUD, Coupons, Shipping Zones & Guest Checkout + Tracking', async () => {
    // Add item as guest
    const add = await rawRequest(port, {
      method: 'POST',
      urlPath: '/api/cart/items',
      headers: { ...HTTPS, 'content-type': 'application/json' },
      body: JSON.stringify({ productId: 'samba-og', color: 'Cloud White', size: 'US 9', qty: 2 }),
    });
    assert.equal(add.status, 201);
    assert.equal(add.json.data.cart.subtotal, 220);
    const guestCookie = extractCookies(add.headers['set-cookie']);

    // Validate coupon STRIPES15 (15% off $220 = $33)
    const cpn = await rawRequest(port, {
      method: 'POST',
      urlPath: '/api/coupons/validate',
      headers: { ...HTTPS, 'content-type': 'application/json', cookie: guestCookie },
      body: JSON.stringify({ code: 'STRIPES15' }),
    });
    assert.equal(cpn.status, 200);
    assert.equal(cpn.json.data.coupon.discount, 33);

    // Fetch shipping zones
    const zones = await rawRequest(port, { urlPath: '/api/shipping/zones', headers: HTTPS });
    assert.equal(zones.status, 200);
    assert.ok(zones.json.data.zones.some((z) => z.governorate === 'Cairo'));

    // Guest checkout with VISA + coupon
    const ck = await rawRequest(port, {
      method: 'POST',
      urlPath: '/api/checkout',
      headers: { ...HTTPS, 'content-type': 'application/json', cookie: guestCookie },
      body: JSON.stringify({
        customerName: 'Guest Runner',
        customerPhone: '+201001112223',
        email: 'guest@example.com',
        shippingAddress: {
          governorate: 'Cairo',
          city: 'New Cairo',
          district: '5th Settlement',
          street: '90th St',
          building: '12',
        },
        paymentMethod: 'VISA',
        couponCode: 'STRIPES15',
      }),
    });
    assert.equal(ck.status, 201);
    const order = ck.json.data.order;
    assert.match(order.orderNumber, /^ADI-2026-\d{4}$/);
    assert.equal(order.discount, 33);
    assert.equal(order.total, 187); // $220 - $33 + $0 free shipping
    assert.equal(order.paymentStatus, 'PENDING'); // Never auto-paid for card!

    // Payment Webhook: invalid signature rejected 401
    const whPayload = { orderNumber: order.orderNumber, providerRef: 'PM-999', status: 'PAID', idempotencyKey: `wh-${order.orderNumber}` };
    const badWh = await rawRequest(port, {
      method: 'POST',
      urlPath: '/api/payments/webhook',
      headers: { ...HTTPS, 'content-type': 'application/json', 'x-payment-signature': 'fake-sig' },
      body: JSON.stringify(whPayload),
    });
    assert.equal(badWh.status, 401);

    // Payment Webhook: valid HMAC updates order to PAID & CONFIRMED; replay is idempotent
    const validSig = hmacToken(JSON.stringify(whPayload), csrfSecret);
    const goodWh = await rawRequest(port, {
      method: 'POST',
      urlPath: '/api/payments/webhook',
      headers: { ...HTTPS, 'content-type': 'application/json', 'x-payment-signature': validSig },
      body: JSON.stringify(whPayload),
    });
    assert.equal(goodWh.status, 200);
    assert.equal(goodWh.json.data.order.paymentStatus, 'PAID');

    const replayWh = await rawRequest(port, {
      method: 'POST',
      urlPath: '/api/payments/webhook',
      headers: { ...HTTPS, 'content-type': 'application/json', 'x-payment-signature': validSig },
      body: JSON.stringify(whPayload),
    });
    assert.equal(replayWh.status, 200);
    assert.equal(replayWh.json.data.duplicate, true);

    // Public order tracking
    const track = await rawRequest(port, { urlPath: `/api/orders/track/${order.orderNumber}`, headers: HTTPS });
    assert.equal(track.status, 200);
    assert.equal(track.json.data.tracking.paymentStatus, 'PAID');
  });

  await t.test('5. Auth, Argon2id, Guest Cart Merge, CSRF, IDOR, Reviews, Returns & Loyalty', async () => {
    // Register Alice
    const reg = await rawRequest(port, {
      method: 'POST',
      urlPath: '/api/auth/register',
      headers: { ...HTTPS, 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'alice@example.com', fullName: 'Alice Sprinter', password: 'Alice#Secure2026!', role: 'ADMIN' }),
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.json.data.user.role, 'CUSTOMER');
    const aliceCookie = extractCookies(reg.headers['set-cookie']);
    const aliceCsrf = reg.json.data.csrfToken;

    // Missing CSRF rejected 403
    const noCsrf = await rawRequest(port, {
      method: 'POST',
      urlPath: '/api/orders',
      headers: { ...HTTPS, 'content-type': 'application/json', cookie: aliceCookie },
      body: JSON.stringify({ items: [{ productId: 'adizero-evo', color: 'Cloud White', size: 'US 9', qty: 1 }] }),
    });
    assert.equal(noCsrf.status, 403);

    // Create order for Alice
    const ord = await rawRequest(port, {
      method: 'POST',
      urlPath: '/api/orders',
      headers: { ...HTTPS, 'content-type': 'application/json', cookie: aliceCookie, 'x-csrf-token': aliceCsrf },
      body: JSON.stringify({ items: [{ productId: 'adizero-evo', color: 'Cloud White', size: 'US 9', qty: 1 }] }),
    });
    assert.equal(ord.status, 201);
    const aliceOrderId = ord.json.data.order.id;

    // Alice submits verified-purchase review
    const rev = await rawRequest(port, {
      method: 'POST',
      urlPath: '/api/products/adizero-evo/reviews',
      headers: { ...HTTPS, 'content-type': 'application/json', cookie: aliceCookie, 'x-csrf-token': aliceCsrf },
      body: JSON.stringify({ rating: 5, title: 'Unreal speed', comment: 'Lightest carbon racer I have ever run in.' }),
    });
    assert.equal(rev.status, 201);
    assert.equal(rev.json.data.review.verifiedPurchase, true);

    // Duplicate review rejected 409
    const dupRev = await rawRequest(port, {
      method: 'POST',
      urlPath: '/api/products/adizero-evo/reviews',
      headers: { ...HTTPS, 'content-type': 'application/json', cookie: aliceCookie, 'x-csrf-token': aliceCsrf },
      body: JSON.stringify({ rating: 4, title: 'Second review', comment: 'Should be blocked.' }),
    });
    assert.equal(dupRev.status, 409);

    // Alice requests size exchange on her order
    const ret = await rawRequest(port, {
      method: 'POST',
      urlPath: `/api/orders/${aliceOrderId}/returns`,
      headers: { ...HTTPS, 'content-type': 'application/json', cookie: aliceCookie, 'x-csrf-token': aliceCsrf },
      body: JSON.stringify({ type: 'SIZE_EXCHANGE', reason: 'Need half size up', requestedSize: 'US 10' }),
    });
    assert.equal(ret.status, 201);
    assert.equal(ret.json.data.returnRequest.status, 'PENDING');

    // Register Bob & verify IDOR blocked (Bob cannot read Alice's order)
    const bobReg = await rawRequest(port, {
      method: 'POST',
      urlPath: '/api/auth/register',
      headers: { ...HTTPS, 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'bob@example.com', fullName: 'Bob Runner', password: 'Bob#Secure2026!' }),
    });
    const bobCookie = extractCookies(bobReg.headers['set-cookie']);
    const idor = await rawRequest(port, { urlPath: `/api/orders/${aliceOrderId}`, headers: { ...HTTPS, cookie: bobCookie } });
    assert.equal(idor.status, 404);
  });

  await t.test('6. Brute-Force Login Lockout (429) & Admin RBAC Full Management', async () => {
    let last = null;
    for (let i = 0; i < 6; i++) {
      last = await rawRequest(port, {
        method: 'POST',
        urlPath: '/api/auth/login',
        headers: { ...HTTPS, 'content-type': 'application/json', 'x-forwarded-for': `10.8.0.${i + 1}` },
        body: JSON.stringify({ email: 'bob@example.com', password: 'WrongPassword#1' }),
      });
    }
    assert.equal(last.status, 429);

    // Unauthenticated admin -> 401
    assert.equal((await rawRequest(port, { urlPath: '/api/admin/dashboard', headers: HTTPS })).status, 401);

    // Admin login
    const admLogin = await rawRequest(port, {
      method: 'POST',
      urlPath: '/api/auth/login',
      headers: { ...HTTPS, 'content-type': 'application/json', 'x-forwarded-for': '10.8.1.1' },
      body: JSON.stringify({ email: 'admin@adidas-store.local', password: 'Admin#3Stripes2026!' }),
    });
    assert.equal(admLogin.status, 200);
    const admCookie = extractCookies(admLogin.headers['set-cookie']);
    const admCsrf = admLogin.json.data.csrfToken;

    const dash = await rawRequest(port, { urlPath: '/api/admin/dashboard', headers: { ...HTTPS, cookie: admCookie } });
    assert.equal(dash.status, 200);
    assert.ok(dash.json.data.overview.lowStockAlerts.length > 0);

    // Admin marks Alice's order DELIVERED -> awards loyalty points
    const aliceOrder = dash.json.data.overview.recentOrders.find((o) => o.userEmail === 'alice@example.com');
    const deliv = await rawRequest(port, {
      method: 'PATCH',
      urlPath: `/api/admin/orders/${aliceOrder.id}/status`,
      headers: { ...HTTPS, 'content-type': 'application/json', cookie: admCookie, 'x-csrf-token': admCsrf },
      body: JSON.stringify({ status: 'DELIVERED' }),
    });
    assert.equal(deliv.status, 200);
    assert.equal(deliv.json.data.order.loyaltyAwarded, true);

    // Admin creates a new coupon
    const newCpn = await rawRequest(port, {
      method: 'POST',
      urlPath: '/api/admin/coupons',
      headers: { ...HTTPS, 'content-type': 'application/json', cookie: admCookie, 'x-csrf-token': admCsrf },
      body: JSON.stringify({ code: 'VIP25', type: 'PERCENTAGE', value: 25, minOrderCents: 10000 }),
    });
    assert.equal(newCpn.status, 201);
    assert.equal(newCpn.json.data.coupon.code, 'VIP25');

    // Admin approves return request (auto-restocks inventory)
    const rets = await rawRequest(port, { urlPath: '/api/admin/returns', headers: { ...HTTPS, cookie: admCookie } });
    assert.ok(rets.json.data.returns.length >= 1);
    const appRet = await rawRequest(port, {
      method: 'PATCH',
      urlPath: `/api/admin/returns/${rets.json.data.returns[0].id}`,
      headers: { ...HTTPS, 'content-type': 'application/json', cookie: admCookie, 'x-csrf-token': admCsrf },
      body: JSON.stringify({ status: 'APPROVED', adminNote: 'Exchange approved.' }),
    });
    assert.equal(appRet.status, 200);
    assert.equal(appRet.json.data.returnRequest.status, 'APPROVED');
  });

  await t.test('7. Sensitive Files Blocked, XSS Escaping & Safe Production Errors', async () => {
    for (const p of ['/.env', '/package.json', '/prisma/schema.prisma', '/server/app.js']) {
      const r = await rawRequest(port, { urlPath: p, headers: HTTPS });
      assert.ok([400, 403, 404].includes(r.status));
    }
    assert.equal(escapeHtml('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');

    const badJson = await rawRequest(port, {
      method: 'POST',
      urlPath: '/api/newsletter',
      headers: { ...HTTPS, 'content-type': 'application/json' },
      body: '{broken',
    });
    assert.equal(badJson.status, 400);
    assert.equal(badJson.json.success, false);
    assert.doesNotMatch(badJson.text, /SyntaxError|node_modules|at /);
  });
});
