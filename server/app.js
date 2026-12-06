'use strict';

const path = require('node:path');
const fs = require('node:fs');
const express = require('express');
const session = require('express-session');
const connectPgSimple = require('connect-pg-simple');
const { Pool } = require('pg');

const {
  createHelmetMiddleware,
  createHttpsRedirectMiddleware,
  createCorsMiddleware,
  createApiRateLimiter,
  createAuthRateLimiter,
  AccountLockoutTracker,
} = require('./middleware/security');
const { createAuthMiddleware } = require('./middleware/auth');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const { createAuthService } = require('./services/authService');
const { createStoreService } = require('./services/storeService');
const { createAdminService } = require('./services/adminService');
const { createAuthController } = require('./controllers/authController');
const { createStoreController } = require('./controllers/storeController');
const { createAdminController } = require('./controllers/adminController');
const { createAuthRoutes } = require('./routes/authRoutes');
const { createStoreRoutes } = require('./routes/storeRoutes');
const { createAdminRoutes } = require('./routes/adminRoutes');
const { escapeHtml } = require('./utils/crypto');

const SAFE_ASSET_RE = /^\/assets\/[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp|svg)$/;
const PUBLIC_STATIC_FILES = new Set([
  '/',
  '/index.html',
  '/styles.css',
  '/app.js',
  '/product.html',
  '/product.js',
  '/checkout.html',
  '/checkout.js',
]);

function createExpressApp({ config, repo, sessionStore = null }) {
  const app = express();

  app.disable('x-powered-by');
  if (config.trustProxy) {
    app.set('trust proxy', config.trustProxy);
  }

  // 1. Security Headers (Helmet) & HTTPS Redirect
  app.use(createHelmetMiddleware(config));
  app.use(createHttpsRedirectMiddleware(config));

  // 2. Reject path traversal & null bytes early
  app.use((req, res, next) => {
    try {
      const decoded = decodeURIComponent(req.path || '');
      if (decoded.includes('..') || decoded.includes('\0') || decoded.includes('\\')) {
        return res.status(400).json({
          success: false,
          message: 'Invalid request path.',
          code: 'INVALID_PATH',
          error: 'Invalid request path.',
        });
      }
    } catch {
      return res.status(400).json({
        success: false,
        message: 'Invalid URL encoding.',
        code: 'INVALID_URL',
        error: 'Invalid URL encoding.',
      });
    }
    return next();
  });

  // 3. Strict CORS allowlist
  app.use(createCorsMiddleware(config));

  // 4. Strict JSON body parsing with 16 KB limit
  app.use('/api', (req, res, next) => {
    if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
      const ct = String(req.headers['content-type'] || '').toLowerCase();
      if (req.headers['content-length'] !== '0' && ct && !ct.includes('application/json')) {
        return res.status(415).json({
          success: false,
          message: 'Content-Type must be application/json.',
          code: 'UNSUPPORTED_MEDIA_TYPE',
          error: 'Content-Type must be application/json.',
        });
      }
      if (!ct && req.headers['content-length'] && Number(req.headers['content-length']) > 0) {
        return res.status(415).json({
          success: false,
          message: 'Content-Type must be application/json.',
          code: 'UNSUPPORTED_MEDIA_TYPE',
          error: 'Content-Type must be application/json.',
        });
      }
    }
    return next();
  });
  app.use(express.json({ limit: '16kb', strict: true }));

  // 5. Express Session (PostgreSQL via connect-pg-simple in Neon/production)
  let pgPool = null;
  let store = sessionStore;
  if (!store && config.databaseUrl) {
    const PgSession = connectPgSimple(session);
    pgPool = new Pool({
      connectionString: config.databaseUrl,
      ssl: { rejectUnauthorized: true },
      max: 10,
    });
    store = new PgSession({
      pool: pgPool,
      tableName: 'user_sessions',
      createTableIfMissing: false,
    });
  }

  const cookieName = config.enforceHttps ? '__Host-adidas_sid' : 'adidas_sid';
  app.use(
    session({
      name: cookieName,
      secret: config.sessionSecret,
      store: store || undefined,
      resave: false,
      saveUninitialized: false,
      proxy: Boolean(config.trustProxy),
      cookie: {
        httpOnly: true,
        sameSite: 'strict',
        secure: config.enforceHttps,
        path: '/',
        maxAge: config.sessionTtlMs,
      },
    })
  );

  // 6. Auth & Session Hydration Middleware
  const authMiddleware = createAuthMiddleware({ config, repo });
  app.use(authMiddleware.attachSessionUser);

  // 7. Health, Robots.txt & Dynamic Sitemap.xml (SEO)
  app.get('/health', (req, res) => {
    res.status(200).json({ success: true, data: { status: 'ok', env: config.nodeEnv }, message: 'Healthy' });
  });

  app.get('/robots.txt', (req, res) => {
    const base = `${req.protocol}://${req.get('host')}`;
    res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${base}/sitemap.xml\n`);
  });

  app.get('/sitemap.xml', async (req, res, next) => {
    try {
      const base = `${req.protocol}://${req.get('host')}`;
      const { products } = await repo.listProducts({ limit: 100 });
      const urls = [
        `<url><loc>${escapeHtml(base)}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`,
        `<url><loc>${escapeHtml(base)}/checkout.html</loc><changefreq>weekly</changefreq><priority>0.6</priority></url>`,
        ...products.map(
          (p) =>
            `<url><loc>${escapeHtml(base)}/products/${escapeHtml(p.slug)}.html</loc><changefreq>daily</changefreq><priority>0.9</priority></url>`
        ),
      ];
      res
        .type('application/xml')
        .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`);
    } catch (err) {
      next(err);
    }
  });

  // 8. Protected Server-Side Admin Portal Route
  app.get('/admin', authMiddleware.requireAdmin, (req, res) => {
    res.status(200).json({
      success: true,
      data: { admin: { email: req.user.email, fullName: req.user.fullName, role: req.user.role } },
      message: 'Authorized administrator portal.',
    });
  });

  // 9. DEDICATED INDIVIDUAL PRODUCT PAGES (/products/:slug, /products/:slug.html, AND /product.html?id=:slug)
  async function renderProductPage(req, res, next, rawSlug) {
    try {
      const slug = String(rawSlug || '').trim().replace(/\.html$/i, '');
      if (!/^[a-z0-9-]{2,48}$/.test(slug)) {
        return res.status(404).type('text/html; charset=utf-8').send('<h1>404 — Product Not Found</h1><p><a href="/">Back to adidas Store</a></p>');
      }

      const product = await repo.findProductBySlugOrId(slug);
      if (!product || !product.isActive) {
        return res.status(404).type('text/html; charset=utf-8').send('<h1>404 — Product Unavailable</h1><p>This product is no longer available. <a href="/">Return to store</a></p>');
      }

      const templatePath = path.resolve(config.rootDir, 'product.html');
      let html = fs.readFileSync(templatePath, 'utf8');
      const base = `${req.protocol}://${req.get('host')}`;
      const canonical = `${base}/products/${product.slug}`;
      const jsonLd = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: product.name,
        brand: { '@type': 'Brand', name: product.brand },
        image: `${base}/${product.image}`,
        description: product.description,
        offers: {
          '@type': 'Offer',
          url: canonical,
          priceCurrency: 'USD',
          price: product.price,
          availability: product.inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
        },
      }).replace(/</g, '\\u003c');

      const seoHead = [
        `<base href="/" />`,
        `<title>${escapeHtml(`${product.name} | ${product.brand} Official Store`)}</title>`,
        `<meta name="description" content="${escapeHtml(product.description)}" />`,
        `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
        `<meta property="og:type" content="product" />`,
        `<meta property="og:title" content="${escapeHtml(product.name)}" />`,
        `<meta property="og:description" content="${escapeHtml(product.description)}" />`,
        `<meta property="og:image" content="${escapeHtml(`${base}/${product.image}`)}" />`,
        `<script type="application/ld+json">${jsonLd}</script>`,
      ].join('\n  ');

      html = html
        .replace(/<!-- __SEO_HEAD__ -->[\s\S]*?<!-- \/__SEO_HEAD__ -->/, seoHead)
        .replace('<body data-product-slug="">', `<body data-product-slug="${escapeHtml(product.slug)}">`);

      res.setHeader('Cache-Control', 'no-cache');
      return res.status(200).type('text/html; charset=utf-8').send(html);
    } catch (err) {
      return next(err);
    }
  }

  app.get('/products/:slug', (req, res, next) => renderProductPage(req, res, next, req.params.slug));
  app.get('/product.html', (req, res, next) => {
    const id = req.query.id || req.query.slug;
    if (!id) {
      return res.status(404).type('text/html; charset=utf-8').send('<h1>404 — Product Not Specified</h1><p><a href="/">Back to adidas Store</a></p>');
    }
    return renderProductPage(req, res, next, id);
  });

  // 10. API Rate Limiting & Modular Routes
  const apiRateLimiter = createApiRateLimiter(config);
  const authRateLimiter = createAuthRateLimiter(config);
  const accountLockout = new AccountLockoutTracker({
    maxAttempts: config.loginMaxAttempts,
    windowMs: config.loginWindowMs,
    lockoutMs: config.loginLockoutMs,
  });

  const authService = createAuthService({ config, repo, accountLockout });
  const storeService = createStoreService({ repo, config });
  const adminService = createAdminService({ repo });

  const authController = createAuthController({ authService, storeService, config });
  const storeController = createStoreController({ storeService, config });
  const adminController = createAdminController({ adminService });

  app.use('/api', apiRateLimiter);
  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  app.use('/api/auth', createAuthRoutes({ authController, authMiddleware, authRateLimiter }));
  app.use('/api', createStoreRoutes({ storeController, authMiddleware }));
  app.use('/api/admin', createAdminRoutes({ adminController, authMiddleware }));

  // 11. Strictly Allowlisted Public Static Files
  app.get('/checkout', (req, res) => res.redirect(302, '/checkout.html'));
  app.get(['/', '/index.html', '/styles.css', '/app.js', '/product.js', '/checkout.html', '/checkout.js', '/assets/*'], (req, res, next) => {
    let relPath = null;
    if (req.path === '/' || req.path === '/index.html') relPath = 'index.html';
    else if (PUBLIC_STATIC_FILES.has(req.path)) relPath = req.path.slice(1);
    else if (SAFE_ASSET_RE.test(req.path)) relPath = req.path.slice(1);

    if (!relPath) return next();

    const absPath = path.resolve(config.rootDir, relPath);
    if (!absPath.startsWith(config.rootDir + path.sep) || !fs.existsSync(absPath)) {
      return next();
    }
    return res.sendFile(absPath);
  });

  // 12. Centralized 404 & Error Handler
  app.use(notFoundHandler);
  app.use(errorHandler(config));

  return {
    app,
    cleanup: async () => {
      if (pgPool) await pgPool.end();
      await repo.disconnect();
    },
  };
}

module.exports = { createExpressApp };
