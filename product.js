'use strict';

const IS_STATIC_HOST = window.location.protocol === 'file:' || window.location.hostname.endsWith('.github.io');
const IS_HTTP = !IS_STATIC_HOST && (window.location.protocol === 'http:' || window.location.protocol === 'https:');
const HAS_BASE_ROOT = Boolean(document.querySelector('base[href="/"]'));
const IN_PRODUCTS_DIR = /\/products\//i.test(window.location.pathname);
const ASSET_PREFIX = IN_PRODUCTS_DIR && !HAS_BASE_ROOT ? '../' : '';

// Offline fallback catalog (used ONLY when opened directly via file:// without the Express server)
const OFFLINE_CATALOG = [
  {
    id: 'adizero-evo',
    slug: 'adizero-evo',
    name: 'Adizero Evo Pro 26',
    brand: 'adidas',
    category: 'running',
    originalPrice: 260,
    price: 220,
    discountPercent: 15,
    rating: 4.9,
    reviewCount: 2,
    tag: 'HERO DROP',
    image: 'assets/hero-shoe.jpg',
    images: [
      { url: 'assets/hero-shoe.jpg', altText: 'Adizero Evo Pro 26 Hero Profile' },
      { url: 'assets/adizero.jpg', altText: 'Adizero Evo Pro 26 Racing Sole' },
      { url: 'assets/editorial-banner.jpg', altText: 'Adizero Evo Pro 26 On Track' },
    ],
    description:
      'Built for marathon breakthroughs. Dual-layer Lightstrike Pro foam paired with carbon-infused ENERGYRODS 2.0 delivers explosive propulsion at an unreal 138g.',
    specifications: {
      Weight: '138g (US 9)',
      Midsole: 'Dual-Layer Lightstrike Pro',
      Plate: 'Carbon ENERGYRODS 2.0',
      Outsole: 'Continental™ Rubber',
    },
    variants: [
      { sku: 'ADI-EVO-WHT-8', color: 'Cloud White', colorHex: '#ffffff', size: 'US 8', price: 220, availableStock: 6, inStock: true },
      { sku: 'ADI-EVO-WHT-9', color: 'Cloud White', colorHex: '#ffffff', size: 'US 9', price: 220, availableStock: 8, inStock: true },
      { sku: 'ADI-EVO-WHT-10', color: 'Cloud White', colorHex: '#ffffff', size: 'US 10', price: 220, availableStock: 5, inStock: true },
      { sku: 'ADI-EVO-WHT-11', color: 'Cloud White', colorHex: '#ffffff', size: 'US 11', price: 220, availableStock: 0, inStock: false },
      { sku: 'ADI-EVO-BLK-9', color: 'Core Black', colorHex: '#0a0a0a', size: 'US 9', price: 220, availableStock: 7, inStock: true },
      { sku: 'ADI-EVO-VLT-10', color: 'Solar Volt', colorHex: '#d9ff00', size: 'US 10', price: 220, availableStock: 3, inStock: true },
    ],
  },
  {
    id: 'samba-og',
    slug: 'samba-og',
    name: 'Samba OG Classic',
    brand: 'adidas Originals',
    category: 'originals',
    originalPrice: 110,
    price: 110,
    discountPercent: 0,
    rating: 4.9,
    reviewCount: 1,
    tag: 'ICON',
    image: 'assets/samba.jpg',
    images: [
      { url: 'assets/samba.jpg', altText: 'Samba OG Classic Side Profile' },
      { url: 'assets/hero-shoe.jpg', altText: 'Samba OG Classic Detail' },
    ],
    description:
      'Born on the pitch, perfected on the streets. Full-grain leather upper, signature suede T-toe overlay, serrated three stripes, and a timeless gum rubber outsole.',
    specifications: {
      Upper: 'Full-grain leather & suede T-toe',
      Outsole: 'Natural Gum Rubber',
      Fit: 'Regular true-to-size',
    },
    variants: [
      { sku: 'ADI-SMB-WHT-8', color: 'Cloud White', colorHex: '#ffffff', size: 'US 8', price: 110, availableStock: 12, inStock: true },
      { sku: 'ADI-SMB-WHT-9', color: 'Cloud White', colorHex: '#ffffff', size: 'US 9', price: 110, availableStock: 15, inStock: true },
      { sku: 'ADI-SMB-WHT-10', color: 'Cloud White', colorHex: '#ffffff', size: 'US 10', price: 110, availableStock: 8, inStock: true },
      { sku: 'ADI-SMB-GRY-9', color: 'Halo Grey', colorHex: '#d4d4d8', size: 'US 9', price: 110, availableStock: 9, inStock: true },
    ],
  },
  {
    id: 'ultraboost-light',
    slug: 'ultraboost-light',
    name: 'Ultraboost Light 26',
    brand: 'adidas',
    category: 'running',
    originalPrice: 210,
    price: 190,
    discountPercent: 10,
    rating: 4.8,
    reviewCount: 1,
    tag: 'BESTSELLER',
    image: 'assets/ultraboost.jpg',
    images: [
      { url: 'assets/ultraboost.jpg', altText: 'Ultraboost Light 26 Three-Quarter View' },
      { url: 'assets/editorial-banner.jpg', altText: 'Ultraboost Light 26 Night Run' },
    ],
    description:
      'Our lightest Ultraboost ever. Adaptive PRIMEKNIT+ upper hugs your foot while hundreds of fused BOOST capsules return endless energy on every city mile.',
    specifications: {
      Weight: '293g (US 9)',
      Midsole: '30% Lighter Light BOOST',
      Upper: 'PRIMEKNIT+ (50% Recycled)',
    },
    variants: [
      { sku: 'ADI-UB-BLK-8', color: 'Core Black', colorHex: '#111111', size: 'US 8', price: 190, availableStock: 8, inStock: true },
      { sku: 'ADI-UB-BLK-9', color: 'Core Black', colorHex: '#111111', size: 'US 9', price: 190, availableStock: 10, inStock: true },
      { sku: 'ADI-UB-BLK-10', color: 'Core Black', colorHex: '#111111', size: 'US 10', price: 190, availableStock: 12, inStock: true },
      { sku: 'ADI-UB-WHT-9', color: 'Cloud White', colorHex: '#ffffff', size: 'US 9', price: 190, availableStock: 7, inStock: true },
    ],
  },
  {
    id: 'adizero-adios',
    slug: 'adizero-adios',
    name: 'Adizero Adios Pro 4',
    brand: 'adidas',
    category: 'running',
    originalPrice: 250,
    price: 250,
    discountPercent: 0,
    rating: 5.0,
    reviewCount: 0,
    tag: 'LIMITED',
    image: 'assets/adizero.jpg',
    images: [
      { url: 'assets/adizero.jpg', altText: 'Adizero Adios Pro 4 Solar Red' },
      { url: 'assets/hero-shoe.jpg', altText: 'Adizero Adios Pro 4 Profile' },
    ],
    description:
      'Engineered with world-record marathoners. Featherweight Celermesh 2.0 upper and Continental™ rubber traction lock you in at race pace.',
    specifications: {
      Weight: '200g (US 9)',
      Midsole: 'Lightstrike Pro Dual Foam',
      Rods: 'Carbon ENERGYRODS 2.0',
    },
    variants: [
      { sku: 'ADI-PRO4-RED-8', color: 'Solar Red', colorHex: '#ff3b30', size: 'US 8', price: 250, availableStock: 4, inStock: true },
      { sku: 'ADI-PRO4-RED-9', color: 'Solar Red', colorHex: '#ff3b30', size: 'US 9', price: 250, availableStock: 5, inStock: true },
      { sku: 'ADI-PRO4-VLT-9', color: 'Solar Volt', colorHex: '#d9ff00', size: 'US 9', price: 250, availableStock: 4, inStock: true },
    ],
  },
  {
    id: 'firebird-jacket',
    slug: 'firebird-jacket',
    name: 'Originals Three-Stripe Track Jacket',
    brand: 'adidas Originals',
    category: 'apparel',
    originalPrice: 115,
    price: 95,
    discountPercent: 17,
    rating: 4.8,
    reviewCount: 0,
    tag: 'NEW SEASON',
    image: 'assets/track-jacket.jpg',
    images: [{ url: 'assets/track-jacket.jpg', altText: 'Originals Three-Stripe Track Jacket Front' }],
    description:
      'A modern street-ready reimagining of the archive track top. Crafted from sleek matte tricot with crisp white three-stripe sleeve tape and zip pockets.',
    specifications: {
      Material: '100% Recycled Polyester Tricot',
      Fit: 'Relaxed Athletic Cut',
      Closure: 'Full zip with stand-up collar',
    },
    variants: [
      { sku: 'ADI-FB-BLK-S', color: 'Core Black', colorHex: '#09090b', size: 'S', price: 95, availableStock: 12, inStock: true },
      { sku: 'ADI-FB-BLK-M', color: 'Core Black', colorHex: '#09090b', size: 'M', price: 95, availableStock: 18, inStock: true },
      { sku: 'ADI-FB-BLK-L', color: 'Core Black', colorHex: '#09090b', size: 'L', price: 95, availableStock: 15, inStock: true },
      { sku: 'ADI-FB-BLK-XL', color: 'Core Black', colorHex: '#09090b', size: 'XL', price: 95, availableStock: 9, inStock: true },
    ],
  },
  {
    id: 'samba-stealth',
    slug: 'samba-stealth',
    name: 'Ultraboost Street Stealth',
    brand: 'adidas Originals',
    category: 'originals',
    originalPrice: 185,
    price: 185,
    discountPercent: 0,
    rating: 4.7,
    reviewCount: 0,
    tag: 'EXCLUSIVE',
    image: 'assets/ultraboost.jpg',
    images: [{ url: 'assets/ultraboost.jpg', altText: 'Ultraboost Street Stealth Monochrome' }],
    description:
      'Monochrome precision meets all-day cushioning. Designed for effortless transitions from morning training sessions to late-night city walks.',
    specifications: {
      Upper: 'Engineered Stealth Knit',
      Midsole: 'Full-length BOOST',
      Outsole: 'Stretchweb Rubber',
    },
    variants: [
      { sku: 'ADI-STL-BLK-8', color: 'Triple Black', colorHex: '#09090b', size: 'US 8', price: 185, availableStock: 7, inStock: true },
      { sku: 'ADI-STL-BLK-9', color: 'Triple Black', colorHex: '#09090b', size: 'US 9', price: 185, availableStock: 10, inStock: true },
      { sku: 'ADI-STL-BLK-10', color: 'Triple Black', colorHex: '#09090b', size: 'US 10', price: 185, availableStock: 11, inStock: true },
      { sku: 'ADI-STL-BLK-11', color: 'Triple Black', colorHex: '#09090b', size: 'US 11', price: 185, availableStock: 6, inStock: true },
    ],
  },
];

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(message) {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('leaving');
    toast.addEventListener('animationend', () => toast.remove());
  }, 2800);
}

function getProductUrl(slug) {
  const safe = encodeURIComponent(String(slug || ''));
  return `${ASSET_PREFIX}products/${safe}.html`;
}

function resolveRequestedSlug() {
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get('id') || params.get('slug');
  if (fromQuery) return fromQuery.trim().replace(/\.html$/i, '');

  const fromDataset = (document.body.dataset.productSlug || '').trim();
  if (fromDataset && !fromDataset.startsWith('__')) return fromDataset;

  const pathMatch = window.location.pathname.match(/\/products\/([^/]+?)(?:\.html)?$/i);
  if (pathMatch) return decodeURIComponent(pathMatch[1]);

  return '';
}

const pdpState = {
  product: null,
  selectedColor: null,
  selectedSize: null,
  activeImageIdx: 0,
  user: null,
  csrfToken: null,
};

async function api(url, { method = 'GET', body = null } = {}) {
  const headers = {};
  if (body !== null) headers['Content-Type'] = 'application/json';
  if (pdpState.csrfToken && method !== 'GET' && method !== 'HEAD') {
    headers['X-CSRF-Token'] = pdpState.csrfToken;
  }
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || json.error || `HTTP ${res.status}`);
  return json.data || json;
}

function saveRecentlyViewed(product) {
  try {
    const list = JSON.parse(localStorage.getItem('adidas_recent') || '[]').filter((x) => x.slug !== product.slug);
    list.unshift({ slug: product.slug, name: product.name, price: product.price, image: product.image });
    localStorage.setItem('adidas_recent', JSON.stringify(list.slice(0, 4)));
  } catch {
    // ignore storage issues
  }
}

function getRecentlyViewed(currentSlug) {
  try {
    return JSON.parse(localStorage.getItem('adidas_recent') || '[]').filter((x) => x.slug !== currentSlug);
  } catch {
    return [];
  }
}

function getSelectedVariant() {
  if (!pdpState.product) return null;
  return (
    pdpState.product.variants.find(
      (v) => v.color === pdpState.selectedColor && v.size === pdpState.selectedSize
    ) || null
  );
}

function renderPdp() {
  const root = document.getElementById('pdpRoot');
  const p = pdpState.product;
  if (!p) return;

  const colors = [...new Map(p.variants.map((v) => [v.color, v.colorHex])).entries()];
  const sizesForColor = p.variants.filter((v) => v.color === pdpState.selectedColor);
  const activeVariant = getSelectedVariant();
  const activeImg = p.images[pdpState.activeImageIdx] || p.images[0];
  const recent = getRecentlyViewed(p.slug);
  const homeHref = `${ASSET_PREFIX}index.html`;

  const specsRows = Object.entries(p.specifications || {})
    .map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`)
    .join('');

  const reviewsHtml =
    (p.reviews || []).length === 0
      ? `<p class="account-sub">No reviews yet. Be the first verified runner to review this drop.</p>`
      : p.reviews
          .map(
            (r) => `
        <div class="order-card">
          <div class="order-card-head">
            <span>${escapeHtml(r.title)} — ${'★'.repeat(r.rating)}</span>
            <span>${escapeHtml(r.authorName)} ${r.verifiedPurchase ? '• ✓ Verified Purchase' : ''}</span>
          </div>
          <p class="order-card-items">${escapeHtml(r.comment)}</p>
        </div>
      `
          )
          .join('');

  root.innerHTML = `
    <nav class="pdp-breadcrumb" aria-label="Breadcrumb">
      <a href="${homeHref}">Home</a> / <a href="${homeHref}#featured">${escapeHtml(p.category.toUpperCase())}</a> / <span>${escapeHtml(p.name)}</span>
    </nav>

    <section class="pdp-grid">
      <div class="pdp-gallery">
        <div class="pdp-main-img-wrap" id="zoomWrap">
          ${p.discountPercent > 0 ? `<span class="product-badge">-${Number(p.discountPercent)}% OFF</span>` : `<span class="product-badge">${escapeHtml(p.tag)}</span>`}
          <img src="${ASSET_PREFIX}${escapeHtml(activeImg.url)}" alt="${escapeHtml(activeImg.altText)}" id="pdpMainImg" class="pdp-main-img" />
        </div>
        <div class="pdp-thumbs">
          ${p.images
            .map(
              (im, idx) => `
            <button type="button" class="pdp-thumb ${idx === pdpState.activeImageIdx ? 'active' : ''}" data-img-idx="${idx}">
              <img src="${ASSET_PREFIX}${escapeHtml(im.url)}" alt="${escapeHtml(im.altText)}" />
            </button>
          `
            )
            .join('')}
        </div>
      </div>

      <div class="pdp-info">
        <span class="modal-cat">${escapeHtml(p.brand)} • ${escapeHtml(p.category)}</span>
        <h1 class="pdp-title">${escapeHtml(p.name)}</h1>

        <div class="pdp-price-bar">
          <span class="pdp-price">$${Number(activeVariant ? activeVariant.price : p.price).toFixed(2)}</span>
          ${p.discountPercent > 0 ? `<span class="pdp-orig-price">$${Number(p.originalPrice).toFixed(2)}</span>` : ''}
          <span class="modal-rating">★ ${Number(p.rating).toFixed(1)} (${Number(p.reviewCount || 0)} reviews)</span>
        </div>

        <p class="modal-desc">${escapeHtml(p.description)}</p>

        <div class="pdp-variant-block">
          <div class="size-header"><span>COLOR: <strong>${escapeHtml(pdpState.selectedColor || '')}</strong></span></div>
          <div class="pdp-color-list">
            ${colors
              .map(
                ([colorName]) => `
              <button type="button" class="size-pill ${colorName === pdpState.selectedColor ? 'selected' : ''}" data-select-color="${escapeHtml(colorName)}">
                ${escapeHtml(colorName)}
              </button>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="pdp-variant-block">
          <div class="size-header">
            <span>SELECT SIZE</span>
            <span class="size-guide-hint">${activeVariant ? (activeVariant.inStock ? `${activeVariant.availableStock} in stock (SKU: ${escapeHtml(activeVariant.sku)})` : 'Out of stock') : 'Choose a size'}</span>
          </div>
          <div class="size-options">
            ${sizesForColor
              .map(
                (v) => `
              <button type="button" class="size-pill ${v.size === pdpState.selectedSize ? 'selected' : ''} ${!v.inStock ? 'out-of-stock' : ''}" data-select-size="${escapeHtml(v.size)}" ${!v.inStock ? 'disabled' : ''}>
                ${escapeHtml(v.size)} ${!v.inStock ? '(Sold Out)' : ''}
              </button>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="pdp-cta-row">
          <button type="button" class="btn btn-dark" id="pdpAddBtn" ${!activeVariant || !activeVariant.inStock ? 'disabled' : ''}>ADD TO BAG</button>
          <button type="button" class="btn btn-primary" id="pdpBuyNowBtn" ${!activeVariant || !activeVariant.inStock ? 'disabled' : ''}>BUY NOW</button>
        </div>

        <div class="pdp-policy-box">
          <p><strong>Delivery:</strong> 1–2 business days (Cairo/Giza), 2–4 days nationwide. Free shipping over $150.</p>
          <p><strong>Returns &amp; Exchanges:</strong> Free 30-day returns, size exchanges, and color exchanges.</p>
        </div>
      </div>
    </section>

    <section class="pdp-section">
      <h2 class="pdp-section-title">SPECIFICATIONS &amp; SIZE GUIDE</h2>
      <div class="pdp-two-col">
        <table class="pdp-spec-table">${specsRows}</table>
        <table class="pdp-spec-table">
          <tr><th>US Size</th><th>EU</th><th>Foot Length (cm)</th></tr>
          <tr><td>US 8</td><td>41 1/3</td><td>25.5 cm</td></tr>
          <tr><td>US 9</td><td>42 2/3</td><td>26.3 cm</td></tr>
          <tr><td>US 10</td><td>44</td><td>27.1 cm</td></tr>
          <tr><td>US 11</td><td>45 1/3</td><td>28.0 cm</td></tr>
          <tr><td>US 12</td><td>46 2/3</td><td>28.8 cm</td></tr>
        </table>
      </div>
    </section>

    <section class="pdp-section">
      <h2 class="pdp-section-title">CUSTOMER REVIEWS (${Number(p.reviewCount || 0)})</h2>
      ${reviewsHtml}
      ${
        pdpState.user
          ? `<form class="auth-form pdp-review-form" id="reviewForm">
               <h4>Write a Review</h4>
               <div class="auth-field">
                 <label for="revRating">Rating (1-5)</label>
                 <select id="revRating" name="rating" class="sort-select">
                   <option value="5">5 ★ — Outstanding</option>
                   <option value="4">4 ★ — Great</option>
                   <option value="3">3 ★ — Good</option>
                   <option value="2">2 ★ — Fair</option>
                   <option value="1">1 ★ — Poor</option>
                 </select>
               </div>
               <div class="auth-field">
                 <label for="revTitle">Headline</label>
                 <input id="revTitle" name="title" required minlength="3" maxlength="80" placeholder="Incredible propulsion!" />
               </div>
               <div class="auth-field">
                 <label for="revComment">Review</label>
                 <input id="revComment" name="comment" required minlength="5" maxlength="800" placeholder="Share fit, comfort, and performance..." />
               </div>
               <button type="submit" class="btn btn-dark">SUBMIT REVIEW</button>
             </form>`
          : `<p class="account-sub"><a href="${homeHref}">Sign in on the homepage</a> to submit a verified purchase review.</p>`
      }
    </section>

    <section class="pdp-section">
      <h2 class="pdp-section-title">RELATED DROPS</h2>
      <div class="product-grid">
        ${(p.relatedProducts || [])
          .map(
            (rel) => `
          <a href="${escapeHtml(getProductUrl(rel.slug || rel.id))}" class="product-card">
            <div class="product-img-wrap"><img src="${ASSET_PREFIX}${escapeHtml(rel.image)}" alt="${escapeHtml(rel.name)}" loading="lazy" /></div>
            <div class="product-info">
              <div class="product-meta"><span>${escapeHtml(rel.category)}</span><span>★ ${Number(rel.rating).toFixed(1)}</span></div>
              <h3 class="product-title">${escapeHtml(rel.name)}</h3>
              <div class="product-bottom"><span class="product-price">$${Number(rel.price)}</span></div>
            </div>
          </a>
        `
          )
          .join('')}
      </div>
    </section>

    ${
      recent.length > 0
        ? `<section class="pdp-section">
             <h2 class="pdp-section-title">RECENTLY VIEWED</h2>
             <div class="product-grid">
               ${recent
                 .map(
                   (r) => `
                 <a href="${escapeHtml(getProductUrl(r.slug))}" class="product-card">
                   <div class="product-img-wrap"><img src="${ASSET_PREFIX}${escapeHtml(r.image)}" alt="${escapeHtml(r.name)}" loading="lazy" /></div>
                   <div class="product-info"><h3 class="product-title">${escapeHtml(r.name)}</h3><span class="product-price">$${Number(r.price)}</span></div>
                 </a>
               `
                 )
                 .join('')}
             </div>
           </section>`
        : ''
    }
  `;

  const mainImg = document.getElementById('pdpMainImg');
  if (mainImg) {
    mainImg.addEventListener('click', () => mainImg.classList.toggle('zoomed'));
  }
}

document.getElementById('pdpRoot').addEventListener('click', async (e) => {
  const thumb = e.target.closest('[data-img-idx]');
  if (thumb) {
    pdpState.activeImageIdx = Number(thumb.dataset.imgIdx);
    renderPdp();
    return;
  }

  const colBtn = e.target.closest('[data-select-color]');
  if (colBtn) {
    pdpState.selectedColor = colBtn.dataset.selectColor;
    const firstAvail = pdpState.product.variants.find((v) => v.color === pdpState.selectedColor && v.inStock);
    pdpState.selectedSize = firstAvail ? firstAvail.size : null;
    renderPdp();
    return;
  }

  const szBtn = e.target.closest('[data-select-size]');
  if (szBtn) {
    pdpState.selectedSize = szBtn.dataset.selectSize;
    renderPdp();
    return;
  }

  if (e.target.id === 'pdpAddBtn' || e.target.id === 'pdpBuyNowBtn') {
    const v = getSelectedVariant();
    if (!v || !v.inStock) {
      showToast('Please select an in-stock size and color.');
      return;
    }

    if (IS_HTTP) {
      try {
        const res = await api('/api/cart/items', {
          method: 'POST',
          body: { productId: pdpState.product.id, color: v.color, size: v.size, qty: 1 },
        });
        document.getElementById('pdpCartCount').textContent = res.cart.itemCount;
        showToast(`Added ${pdpState.product.name} (${v.color}, ${v.size}) to bag!`);
        if (e.target.id === 'pdpBuyNowBtn') {
          window.location.href = `${ASSET_PREFIX}checkout.html`;
        }
        return;
      } catch {
        // Fall through to localStorage cart on static hosts (e.g. GitHub Pages)
      }
    }

    // Offline localStorage bag fallback when opened via file://
    const cart = JSON.parse(localStorage.getItem('adidas_cart') || '[]');
    const key = `${pdpState.product.id}_${v.size}`;
    const existing = cart.find((i) => i.key === key);
    if (existing) existing.qty = Math.min(20, existing.qty + 1);
    else {
      cart.push({
        key,
        id: pdpState.product.id,
        name: pdpState.product.name,
        price: v.price,
        image: pdpState.product.image,
        size: v.size,
        qty: 1,
      });
    }
    localStorage.setItem('adidas_cart', JSON.stringify(cart));
    document.getElementById('pdpCartCount').textContent = cart.reduce((s, i) => s + i.qty, 0);
    showToast(`Added ${pdpState.product.name} (${v.color}, ${v.size}) to bag!`);
    if (e.target.id === 'pdpBuyNowBtn') {
      window.location.href = `${ASSET_PREFIX}checkout.html`;
    }
  }
});

document.getElementById('pdpRoot').addEventListener('submit', async (e) => {
  if (e.target.id !== 'reviewForm') return;
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api(`/api/products/${pdpState.product.id}/reviews`, {
      method: 'POST',
      body: {
        rating: Number(fd.get('rating')),
        title: String(fd.get('title') || ''),
        comment: String(fd.get('comment') || ''),
      },
    });
    showToast('Review submitted!');
    await initPdp();
  } catch (err) {
    showToast(err.message);
  }
});

function loadOfflineProduct(slug) {
  const found = OFFLINE_CATALOG.find((p) => p.slug === slug || p.id === slug);
  if (!found) return null;
  return {
    ...found,
    reviews: [],
    relatedProducts: OFFLINE_CATALOG.filter((p) => p.id !== found.id).slice(0, 4),
  };
}

async function initPdp() {
  const slug = resolveRequestedSlug();
  if (!slug) {
    document.getElementById('pdpRoot').innerHTML = `<div class="empty-state"><h3>Product not specified (404)</h3><p><a href="${ASSET_PREFIX}index.html">Return to store</a></p></div>`;
    return;
  }

  if (!IS_HTTP) {
    const offlineProd = loadOfflineProduct(slug);
    if (!offlineProd) {
      document.getElementById('pdpRoot').innerHTML = `<div class="empty-state"><h3>404 — Product not found</h3><p><a href="${ASSET_PREFIX}index.html">Return to store</a></p></div>`;
      return;
    }
    pdpState.product = offlineProd;
    document.title = `${offlineProd.name} | ${offlineProd.brand} Official Store`;
    const firstInStock = offlineProd.variants.find((v) => v.inStock) || offlineProd.variants[0];
    pdpState.selectedColor = firstInStock ? firstInStock.color : null;
    pdpState.selectedSize = firstInStock ? firstInStock.size : null;
    const localCart = JSON.parse(localStorage.getItem('adidas_cart') || '[]');
    document.getElementById('pdpCartCount').textContent = localCart.reduce((s, i) => s + (i.qty || 0), 0);
    saveRecentlyViewed(offlineProd);
    renderPdp();
    return;
  }

  try {
    const [prodRes, cartRes, meRes] = await Promise.all([
      api(`/api/products/${encodeURIComponent(slug)}`),
      api('/api/cart').catch(() => ({ cart: { itemCount: 0 } })),
      api('/api/auth/me').catch(() => ({ authenticated: false })),
    ]);

    pdpState.product = prodRes.product;
    document.title = `${pdpState.product.name} | ${pdpState.product.brand} Official Store`;
    const firstInStock = pdpState.product.variants.find((v) => v.inStock) || pdpState.product.variants[0];
    pdpState.selectedColor = firstInStock ? firstInStock.color : null;
    pdpState.selectedSize = firstInStock ? firstInStock.size : null;

    if (meRes.authenticated && meRes.user) {
      pdpState.user = meRes.user;
      pdpState.csrfToken = meRes.csrfToken;
    }
    if (cartRes.cart) {
      document.getElementById('pdpCartCount').textContent = cartRes.cart.itemCount;
    }

    saveRecentlyViewed(pdpState.product);
    renderPdp();
  } catch (err) {
    // Graceful fallback on static hosts (e.g. GitHub Pages) where /api/* is unavailable
    const offlineProd = loadOfflineProduct(slug);
    if (offlineProd) {
      pdpState.product = offlineProd;
      document.title = `${offlineProd.name} | ${offlineProd.brand} Official Store`;
      const firstInStock = offlineProd.variants.find((v) => v.inStock) || offlineProd.variants[0];
      pdpState.selectedColor = firstInStock ? firstInStock.color : null;
      pdpState.selectedSize = firstInStock ? firstInStock.size : null;
      const localCart = JSON.parse(localStorage.getItem('adidas_cart') || '[]');
      document.getElementById('pdpCartCount').textContent = localCart.reduce((s, i) => s + (i.qty || 0), 0);
      saveRecentlyViewed(offlineProd);
      renderPdp();
      return;
    }
    document.getElementById('pdpRoot').innerHTML = `<div class="empty-state"><h3>404 — ${escapeHtml(err.message)}</h3><p><a href="${ASSET_PREFIX}index.html">Return to store</a></p></div>`;
  }
}

window.addEventListener('DOMContentLoaded', initPdp);
