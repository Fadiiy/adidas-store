'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { SEED_PRODUCTS } = require('../server/db/seedData');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'products');
fs.mkdirSync(OUT_DIR, { recursive: true });

for (const p of SEED_PRODUCTS) {
  const safeDesc = p.description.replace(/"/g, '&quot;');
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${p.name} | ${p.brandName} Official Store</title>
  <meta name="description" content="${safeDesc}" />
  <meta property="og:type" content="product" />
  <meta property="og:title" content="${p.name}" />
  <meta property="og:description" content="${safeDesc}" />
  <meta property="og:image" content="../${p.image}" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="../styles.css" />
</head>
<body data-product-slug="${p.slug}">
  <div class="announcement-bar">
    <p>FREE EXPRESS SHIPPING OVER $150 &nbsp;•&nbsp; 30-DAY FREE RETURNS &amp; EXCHANGES</p>
  </div>

  <header class="navbar">
    <div class="nav-container">
      <a href="../index.html" class="brand-logo" aria-label="Adidas Home">
        <svg class="adidas-svg" viewBox="0 0 64 40" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <polygon points="10,38 20,38 14,26 4,32" fill="currentColor" />
          <polygon points="24,38 34,38 23,16 13,22" fill="currentColor" />
          <polygon points="38,38 48,38 32,6 22,12" fill="currentColor" />
        </svg>
        <span class="brand-text">adidas</span>
      </a>

      <nav class="nav-links" aria-label="Product Navigation">
        <a href="../index.html#featured" class="nav-link">Shop All</a>
        <a href="../checkout.html" class="nav-link">Checkout</a>
      </nav>

      <div class="nav-actions">
        <a href="../checkout.html" class="icon-btn cart-btn" aria-label="Go to checkout bag">
          <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
            <line x1="3" y1="6" x2="21" y2="6" />
            <path d="M16 10a4 4 0 0 1-8 0" />
          </svg>
          <span class="badge badge-volt" id="pdpCartCount">0</span>
        </a>
      </div>
    </div>
  </header>

  <main class="pdp-main section-container" id="pdpRoot">
    <div class="loading-state">Loading ${p.name}...</div>
  </main>

  <div class="toast-container" id="toastContainer" aria-live="polite"></div>

  <script src="../product.js?v=4"></script>
</body>
</html>
`;
  fs.writeFileSync(path.join(OUT_DIR, `${p.slug}.html`), html, 'utf8');
}

console.log('Generated product pages:', fs.readdirSync(OUT_DIR).join(', '));
