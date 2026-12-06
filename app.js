/* ==========================================================================
   ADIDAS STORE — FULL-STACK HARDENED FRONTEND ENGINE & MOTION EFFECTS
   ========================================================================== */

'use strict';

const FALLBACK_PRODUCTS = [
  {
    id: 'adizero-evo',
    name: 'Adizero Evo Pro 26',
    category: 'running',
    price: 220,
    rating: 4.9,
    tag: 'HERO DROP',
    image: 'assets/hero-shoe.jpg',
    swatches: ['#ffffff', '#0a0a0a', '#d9ff00'],
    sizes: ['US 8', 'US 9', 'US 10', 'US 11', 'US 12'],
    description:
      'Built for marathon breakthroughs. Dual-layer Lightstrike Pro foam paired with carbon-infused ENERGYRODS 2.0 delivers explosive propulsion at an unreal 138g.',
  },
  {
    id: 'samba-og',
    name: 'Samba OG Classic',
    category: 'originals',
    price: 110,
    rating: 4.9,
    tag: 'ICON',
    image: 'assets/samba.jpg',
    swatches: ['#ffffff', '#d4d4d8', '#b47b44'],
    sizes: ['US 7', 'US 8', 'US 9', 'US 10', 'US 11'],
    description:
      'Born on the pitch, perfected on the streets. Full-grain leather upper, signature suede T-toe overlay, serrated three stripes, and a timeless gum rubber outsole.',
  },
  {
    id: 'ultraboost-light',
    name: 'Ultraboost Light 26',
    category: 'running',
    price: 190,
    rating: 4.8,
    tag: 'BESTSELLER',
    image: 'assets/ultraboost.jpg',
    swatches: ['#111111', '#ffffff', '#52525b'],
    sizes: ['US 8', 'US 9', 'US 10', 'US 11', 'US 12'],
    description:
      'Our lightest Ultraboost ever. Adaptive PRIMEKNIT+ upper hugs your foot while hundreds of fused BOOST capsules return endless energy on every city mile.',
  },
  {
    id: 'adizero-adios',
    name: 'Adizero Adios Pro 4',
    category: 'running',
    price: 250,
    rating: 5.0,
    tag: 'LIMITED',
    image: 'assets/adizero.jpg',
    swatches: ['#ff3b30', '#d9ff00', '#18181b'],
    sizes: ['US 8', 'US 9', 'US 10', 'US 11'],
    description:
      'Engineered with world-record marathoners. Featherweight Celermesh 2.0 upper and Continental™ rubber traction lock you in at race pace.',
  },
  {
    id: 'firebird-jacket',
    name: 'Originals Three-Stripe Track Jacket',
    category: 'apparel',
    price: 95,
    rating: 4.8,
    tag: 'NEW SEASON',
    image: 'assets/track-jacket.jpg',
    swatches: ['#09090b', '#ffffff'],
    sizes: ['S', 'M', 'L', 'XL'],
    description:
      'A modern street-ready reimagining of the archive track top. Crafted from sleek matte tricot with crisp white three-stripe sleeve tape and zip pockets.',
  },
  {
    id: 'samba-stealth',
    name: 'Ultraboost Street Stealth',
    category: 'originals',
    price: 185,
    rating: 4.7,
    tag: 'EXCLUSIVE',
    image: 'assets/ultraboost.jpg',
    swatches: ['#09090b', '#27272a', '#d9ff00'],
    sizes: ['US 8', 'US 9', 'US 10', 'US 11', 'US 12'],
    description:
      'Monochrome precision meets all-day cushioning. Designed for effortless transitions from morning training sessions to late-night city walks.',
  },
];

let PRODUCTS = [...FALLBACK_PRODUCTS];
const IS_STATIC_HOST = window.location.protocol === 'file:' || window.location.hostname.endsWith('.github.io');
const IS_HTTP_ORIGIN = !IS_STATIC_HOST && (window.location.protocol === 'http:' || window.location.protocol === 'https:');
let HAS_LIVE_API = false;

function getProductUrl(slugOrId) {
  const safe = encodeURIComponent(String(slugOrId || ''));
  return `products/${safe}.html`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeParseJson(raw, fallback) {
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function loadSanitizedCart() {
  const raw = safeParseJson(localStorage.getItem('adidas_cart') || '[]', []);
  if (!Array.isArray(raw)) return [];
  const valid = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const product = PRODUCTS.find((p) => p.id === item.id);
    if (!product) continue;
    const size = product.sizes.includes(item.size) ? item.size : product.sizes[0];
    const qty = Number.isInteger(item.qty) && item.qty >= 1 && item.qty <= 20 ? item.qty : 1;
    valid.push({
      key: `${product.id}_${size}`,
      id: product.id,
      name: product.name,
      price: product.price,
      image: product.image,
      size,
      qty,
    });
  }
  return valid;
}

function loadSanitizedWishlist() {
  const raw = safeParseJson(localStorage.getItem('adidas_wishlist') || '[]', []);
  if (!Array.isArray(raw)) return [];
  return raw.filter((id) => typeof id === 'string' && PRODUCTS.some((p) => p.id === id));
}

const state = {
  category: 'all',
  collection: '',
  search: '',
  sort: 'featured',
  loadingProducts: false,
  compareIds: [],
  wishlist: loadSanitizedWishlist(),
  cart: loadSanitizedCart(),
  activeModalProduct: null,
  selectedSize: null,
  user: null,
  csrfToken: null,
  authTab: 'login',
  adminTab: 'overview',
  orders: [],
  loyalty: null,
  adminOverview: null,
  adminUsers: [],
  adminProducts: [],
  adminCoupons: [],
  adminReturns: [],
  adminAbandoned: [],
};

// DOM References
const preloader = document.getElementById('preloader');
const scrollProgress = document.getElementById('scrollProgress');
const navbar = document.getElementById('navbar');
const productGrid = document.getElementById('productGrid');
const searchInput = document.getElementById('searchInput');
const sortSelect = document.getElementById('sortSelect');
const filterTabs = document.querySelectorAll('.filter-tab');
const cartCountEl = document.getElementById('cartCount');
const wishlistCountEl = document.getElementById('wishlistCount');
const drawerCountEl = document.getElementById('drawerCount');
const cartBackdrop = document.getElementById('cartBackdrop');
const cartItemsEl = document.getElementById('cartItems');
const cartSubtotalEl = document.getElementById('cartSubtotal');
const cartShippingEl = document.getElementById('cartShipping');
const shippingMsgEl = document.getElementById('shippingMsg');
const shippingFillEl = document.getElementById('shippingFill');
const quickViewBackdrop = document.getElementById('quickViewBackdrop');
const accountBackdrop = document.getElementById('accountBackdrop');
const accountPanel = document.getElementById('accountPanel');
const accountBtn = document.getElementById('accountBtn');
const toastContainer = document.getElementById('toastContainer');

/* ==========================================================================
   SECURE API HELPER (SAME-ORIGIN CREDENTIALS + CSRF TOKEN)
   ========================================================================== */

async function apiRequest(urlPath, { method = 'GET', body = null } = {}) {
  if (!IS_HTTP_ORIGIN) {
    throw new Error('Start the Express server (`npm start`) to use live database APIs.');
  }
  const headers = {};
  if (body !== null) headers['Content-Type'] = 'application/json';
  if (state.csrfToken && method !== 'GET' && method !== 'HEAD') {
    headers['X-CSRF-Token'] = state.csrfToken;
  }

  const res = await fetch(urlPath, {
    method,
    credentials: 'same-origin',
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.error || `Request failed (${res.status})`);
  }
  return data.data !== undefined ? data.data : data;
}

async function fetchProductsFromServer() {
  if (!IS_HTTP_ORIGIN) {
    renderProducts();
    return;
  }
  state.loadingProducts = true;
  renderProducts();
  try {
    const params = new URLSearchParams({
      category: state.category,
      collection: state.collection,
      search: state.search,
      sort: state.sort,
    });
    const res = await apiRequest(`/api/products?${params.toString()}`);
    if (Array.isArray(res.products)) {
      HAS_LIVE_API = true;
      PRODUCTS = res.products;
      if (state.category === 'all' && !state.search) {
        state.cart = loadSanitizedCart();
        renderCart();
        updateBadges();
      }
    }
  } catch {
    // Graceful fallback if server DB isn't configured yet
  } finally {
    state.loadingProducts = false;
    renderProducts();
  }
}

async function hydrateSession() {
  if (!IS_HTTP_ORIGIN) return;
  try {
    const meRes = await apiRequest('/api/auth/me');
    if (meRes.authenticated && meRes.user) {
      state.user = meRes.user;
      state.csrfToken = meRes.csrfToken;
      accountBtn.classList.add('account-btn-authenticated');
      const wl = await apiRequest('/api/wishlist').catch(() => null);
      if (wl && Array.isArray(wl.productIds)) {
        state.wishlist = wl.productIds;
        updateBadges();
        renderProducts();
      }
    }
  } catch {
    // Ignore when offline
  }
}

/* ==========================================================================
   1. PRELOADER & INITIAL ENTRANCE
   ========================================================================== */

window.addEventListener('DOMContentLoaded', () => {
  renderProducts();
  updateBadges();
  renderCart();
  initScrollReveal();
  initCustomCursor();
  initMagneticButtons();
  initHeroParallax();
  fetchProductsFromServer();
  hydrateSession();
  if (IS_HTTP_ORIGIN) {
    apiRequest('/api/cart')
      .then((res) => { if (res.cart) syncCartFromServer(res.cart); })
      .catch(() => {});
  }

  setTimeout(() => {
    preloader.classList.add('hidden');
    document.body.classList.add('loaded');
  }, 180);
});

/* ==========================================================================
   2. SCROLL PROGRESS, NAVBAR & PARALLAX
   ========================================================================== */

window.addEventListener(
  'scroll',
  () => {
    const scrollTop = window.scrollY;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const pct = docHeight > 0 ? (scrollTop / docHeight) * 100 : 0;
    scrollProgress.style.width = `${pct}%`;

    navbar.classList.toggle('scrolled', scrollTop > 24);

    const editorialBg = document.getElementById('editorialBg');
    if (editorialBg) {
      const rect = editorialBg.parentElement.getBoundingClientRect();
      if (rect.top < window.innerHeight && rect.bottom > 0) {
        const offset = (rect.top / window.innerHeight) * 55;
        editorialBg.style.transform = `translateY(${offset}px)`;
      }
    }
  },
  { passive: true }
);

/* ==========================================================================
   3. CUSTOM CURSOR & MAGNETIC BUTTONS
   ========================================================================== */

function initCustomCursor() {
  const dot = document.getElementById('cursorDot');
  const ring = document.getElementById('cursorRing');
  if (!dot || !ring || window.matchMedia('(pointer: coarse)').matches) return;

  let mouseX = 0;
  let mouseY = 0;
  let ringX = 0;
  let ringY = 0;

  window.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    dot.style.left = `${mouseX}px`;
    dot.style.top = `${mouseY}px`;
    document.body.classList.add('cursor-active');
  });

  document.addEventListener('mouseleave', () => {
    document.body.classList.remove('cursor-active');
  });

  function animateRing() {
    ringX += (mouseX - ringX) * 0.16;
    ringY += (mouseY - ringY) * 0.16;
    ring.style.left = `${ringX}px`;
    ring.style.top = `${ringY}px`;
    requestAnimationFrame(animateRing);
  }
  animateRing();

  document.addEventListener('mouseover', (e) => {
    if (e.target.closest('a, button, .product-card, select, input')) {
      document.body.classList.add('cursor-hover');
    } else {
      document.body.classList.remove('cursor-hover');
    }
  });
}

function initMagneticButtons() {
  document.querySelectorAll('.magnetic').forEach((btn) => {
    btn.addEventListener('mousemove', (e) => {
      const rect = btn.getBoundingClientRect();
      const dx = (e.clientX - rect.left - rect.width / 2) * 0.22;
      const dy = (e.clientY - rect.top - rect.height / 2) * 0.22;
      btn.style.transform = `translate(${dx}px, ${dy}px)`;
    });
    btn.addEventListener('mouseleave', () => {
      btn.style.transform = 'translate(0, 0)';
    });
  });
}

function initHeroParallax() {
  const stage = document.querySelector('.hero-shoe-stage');
  const hero = document.querySelector('.hero');
  if (!stage || !hero) return;

  hero.addEventListener('mousemove', (e) => {
    const rect = hero.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    stage.style.transform = `rotateY(${x * 16}deg) rotateX(${-y * 12}deg) translate3d(${x * 18}px, ${y * 14}px, 0)`;
  });

  hero.addEventListener('mouseleave', () => {
    stage.style.transform = 'rotateY(0deg) rotateX(0deg) translate3d(0, 0, 0)';
  });
}

/* ==========================================================================
   4. SCROLL REVEAL & KINETIC STAT COUNTERS
   ========================================================================== */

function initScrollReveal() {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          entry.target.querySelectorAll('.stat-number[data-count]').forEach((numEl) => {
            if (numEl.dataset.counted) return;
            numEl.dataset.counted = 'true';
            animateCounter(numEl, parseInt(numEl.dataset.count, 10));
          });
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.16 }
  );

  document.querySelectorAll('.scroll-reveal').forEach((el) => observer.observe(el));
}

function animateCounter(el, target) {
  const duration = 1400;
  const start = performance.now();

  function tick(now) {
    const progress = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    el.textContent = Math.round(eased * target);
    if (progress < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

/* ==========================================================================
   5. PRODUCT RENDERING, FILTERING & 3D TILT CARDS
   ========================================================================== */

function getFilteredProducts() {
  if (HAS_LIVE_API) return PRODUCTS;
  let list = [...PRODUCTS];
  if (state.category !== 'all') list = list.filter((p) => p.category === state.category);
  if (state.collection === 'new') list = list.filter((p) => p.tag === 'HERO DROP' || p.tag === 'LIMITED' || p.tag === 'NEW SEASON');
  if (state.collection === 'bestsellers') list = list.filter((p) => p.tag === 'BESTSELLER' || p.tag === 'ICON');
  if (state.collection === 'discounted') list = list.filter((p) => p.id === 'adizero-evo' || p.id === 'ultraboost-light' || p.id === 'firebird-jacket');
  if (state.collection === 'featured') list = list.filter((p) => p.rating >= 4.8);
  if (state.search.trim()) {
    const q = state.search.toLowerCase();
    list = list.filter(
      (p) => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q) || p.tag.toLowerCase().includes(q)
    );
  }
  if (state.sort === 'price-asc') list.sort((a, b) => a.price - b.price);
  if (state.sort === 'price-desc') list.sort((a, b) => b.price - a.price);
  if (state.sort === 'rating') list.sort((a, b) => b.rating - a.rating);
  return list;
}

function renderProducts() {
  if (state.loadingProducts) {
    productGrid.innerHTML = `<div class="loading-state">Loading live catalog...</div>`;
    return;
  }

  const items = getFilteredProducts();
  if (items.length === 0) {
    productGrid.innerHTML = `
      <div class="empty-state">
        <h3>No matching gear found</h3>
        <p>Try clearing your search or switching to another category.</p>
      </div>
    `;
    return;
  }

  productGrid.innerHTML = items
    .map((p) => {
      const isSaved = state.wishlist.includes(p.id);
      const safeId = escapeHtml(p.id);
      const productUrl = escapeHtml(getProductUrl(p.slug || p.id));
      const safeName = escapeHtml(p.name);
      const safeTag = escapeHtml(p.tag);
      const safeCat = escapeHtml(p.category);
      const safeImg = escapeHtml(p.image);
      return `
      <article class="product-card" data-id="${safeId}">
        <div class="product-img-wrap">
          <span class="product-badge">${safeTag}</span>
          <button class="wishlist-btn ${isSaved ? 'saved' : ''}" data-action="wishlist" data-id="${safeId}" aria-label="Save ${safeName}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
            </svg>
          </button>
          <a href="${productUrl}" aria-label="View ${safeName} details">
            <img src="${safeImg}" alt="${safeName}" loading="lazy" />
          </a>
          <div class="quick-actions">
            <a class="quick-btn quick-btn-view" href="${productUrl}">View Page</a>
            <button class="quick-btn quick-btn-add" data-action="quickadd" data-id="${safeId}">+ Add to Bag</button>
          </div>
        </div>
        <div class="product-info">
          <div class="product-meta">
            <span>${safeCat}</span>
            <span>★ ${Number(p.rating).toFixed(1)}</span>
          </div>
          <h3 class="product-title"><a href="${productUrl}" class="product-title-link">${safeName}</a></h3>
          <div class="product-bottom">
            <span class="product-price">$${Number(p.price)}</span>
            <div class="swatches" data-swatches="${escapeHtml((p.swatches || []).join(','))}"></div>
            <button type="button" class="mini-btn" data-action="compare" data-id="${safeId}">
              ${state.compareIds.includes(p.id) ? '✓ Comparing' : '+ Compare'}
            </button>
          </div>
        </div>
      </article>
    `;
    })
    .join('');

  productGrid.querySelectorAll('.swatches').forEach((wrap) => {
    const colors = (wrap.dataset.swatches || '').split(',').filter((c) => /^#[0-9a-fA-F]{3,6}$/.test(c));
    colors.forEach((hex) => {
      const dot = document.createElement('span');
      dot.className = 'swatch';
      dot.style.backgroundColor = hex;
      wrap.appendChild(dot);
    });
  });

  attachCardTilt();
}

function attachCardTilt() {
  document.querySelectorAll('.product-card').forEach((card, idx) => {
    card.style.animationDelay = `${idx * 0.06}s`;
    card.addEventListener('mousemove', (e) => {
      const rect = card.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      card.style.transform = `perspective(900px) rotateY(${x * 8}deg) rotateX(${-y * 8}deg) translateY(-6px)`;
    });
    card.addEventListener('mouseleave', () => {
      card.style.transform = '';
    });
  });
}

filterTabs.forEach((tab) => {
  tab.addEventListener('click', () => setCategory(tab.dataset.category));
});

document.querySelectorAll('[data-filter-jump]').forEach((link) => {
  link.addEventListener('click', () => setCategory(link.dataset.filterJump));
});

function setCategory(cat) {
  state.category = cat;
  filterTabs.forEach((t) => {
    const active = t.dataset.category === cat;
    t.classList.toggle('active', active);
    t.setAttribute('aria-selected', String(active));
  });
  fetchProductsFromServer();
}

let searchDebounce = null;
searchInput.addEventListener('input', (e) => {
  state.search = e.target.value;
  clearTimeout(searchDebounce);
  searchDebounce = setTimeout(fetchProductsFromServer, 220);
});

sortSelect.addEventListener('change', (e) => {
  state.sort = e.target.value;
  fetchProductsFromServer();
});

const collectionSelect = document.getElementById('collectionSelect');
if (collectionSelect) {
  collectionSelect.addEventListener('change', (e) => {
    state.collection = e.target.value;
    fetchProductsFromServer();
  });
}

productGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const id = btn.dataset.id;
  const action = btn.dataset.action;

  if (action === 'wishlist') toggleWishlist(id);
  if (action === 'quickview') openQuickView(id);
  if (action === 'compare') toggleCompare(id);
  if (action === 'quickadd') {
    const product = PRODUCTS.find((p) => p.id === id);
    if (product) addToCart(product, product.sizes[1] || product.sizes[0]);
  }
});

function toggleCompare(id) {
  const idx = state.compareIds.indexOf(id);
  if (idx >= 0) {
    state.compareIds.splice(idx, 1);
  } else if (state.compareIds.length >= 4) {
    showToast('You can compare up to 4 products at once.');
    return;
  } else {
    state.compareIds.push(id);
  }
  updateCompareBar();
  renderProducts();
}

function updateCompareBar() {
  const bar = document.getElementById('compareBar');
  const txt = document.getElementById('compareBarText');
  if (!bar || !txt) return;
  const count = state.compareIds.length;
  bar.classList.toggle('visible', count > 0);
  bar.setAttribute('aria-hidden', String(count === 0));
  txt.textContent = `${count} product${count === 1 ? '' : 's'} selected for comparison`;
}

const openCompareBtn = document.getElementById('openCompareBtn');
const clearCompareBtn = document.getElementById('clearCompareBtn');
const compareBackdrop = document.getElementById('compareBackdrop');
const comparePanel = document.getElementById('comparePanel');

if (clearCompareBtn) {
  clearCompareBtn.addEventListener('click', () => {
    state.compareIds = [];
    updateCompareBar();
    renderProducts();
  });
}

if (openCompareBtn && compareBackdrop && comparePanel) {
  openCompareBtn.addEventListener('click', async () => {
    if (state.compareIds.length < 2) {
      showToast('Select at least 2 products to compare.');
      return;
    }
    try {
      const res = IS_HTTP_ORIGIN
        ? await apiRequest(`/api/compare?ids=${encodeURIComponent(state.compareIds.join(','))}`)
        : { products: PRODUCTS.filter((p) => state.compareIds.includes(p.id)) };
      const list = res.products || [];
      comparePanel.innerHTML = `
        <h3>PRODUCT COMPARISON</h3>
        <div class="compare-table-wrap">
          <table class="pdp-spec-table">
            <tr><th>Feature</th>${list.map((p) => `<th><a href="${escapeHtml(getProductUrl(p.slug || p.id))}">${escapeHtml(p.name)}</a></th>`).join('')}</tr>
            <tr><th>Brand</th>${list.map((p) => `<td>${escapeHtml(p.brand || 'adidas')}</td>`).join('')}</tr>
            <tr><th>Price</th>${list.map((p) => `<td><strong>$${Number(p.price)}</strong></td>`).join('')}</tr>
            <tr><th>Rating</th>${list.map((p) => `<td>★ ${Number(p.rating).toFixed(1)}</td>`).join('')}</tr>
            <tr><th>Category</th>${list.map((p) => `<td>${escapeHtml(p.category.toUpperCase())}</td>`).join('')}</tr>
            <tr><th>Sizes</th>${list.map((p) => `<td>${escapeHtml((p.sizes || []).join(', '))}</td>`).join('')}</tr>
          </table>
        </div>
      `;
      compareBackdrop.classList.add('open');
      compareBackdrop.setAttribute('aria-hidden', 'false');
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('closeCompareBtn').addEventListener('click', () => {
    compareBackdrop.classList.remove('open');
    compareBackdrop.setAttribute('aria-hidden', 'true');
  });
  compareBackdrop.addEventListener('click', (e) => {
    if (e.target === compareBackdrop) {
      compareBackdrop.classList.remove('open');
      compareBackdrop.setAttribute('aria-hidden', 'true');
    }
  });
}

document.getElementById('heroQuickShopBtn').addEventListener('click', () => {
  const heroProduct = PRODUCTS[0] || FALLBACK_PRODUCTS[0];
  addToCart(heroProduct, heroProduct.sizes[2] || heroProduct.sizes[0]);
  openCart();
});

/* ==========================================================================
   6. WISHLIST & QUICK VIEW MODAL
   ========================================================================== */

async function toggleWishlist(id) {
  if (IS_HTTP_ORIGIN && state.user) {
    try {
      const res = await apiRequest('/api/wishlist/toggle', { method: 'POST', body: { productId: id } });
      if (res.saved) {
        if (!state.wishlist.includes(id)) state.wishlist.push(id);
        showToast('Saved to your adiClub wishlist');
      } else {
        state.wishlist = state.wishlist.filter((x) => x !== id);
        showToast('Removed from saved items');
      }
      updateBadges(true, false);
      renderProducts();
      return;
    } catch {
      // Fall through to localStorage bag on static hosts (e.g. GitHub Pages)
    }
  }

  const idx = state.wishlist.indexOf(id);
  if (idx >= 0) {
    state.wishlist.splice(idx, 1);
    showToast('Removed from saved items');
  } else {
    state.wishlist.push(id);
    showToast('Saved to your adiClub wishlist');
  }
  localStorage.setItem('adidas_wishlist', JSON.stringify(state.wishlist));
  updateBadges(true, false);
  renderProducts();
}

function openQuickView(id) {
  const product = PRODUCTS.find((p) => p.id === id);
  if (!product) return;

  state.activeModalProduct = product;
  state.selectedSize = product.sizes[1] || product.sizes[0];

  document.getElementById('modalTag').textContent = product.tag;
  document.getElementById('modalImg').src = product.image;
  document.getElementById('modalImg').alt = product.name;
  document.getElementById('modalCategory').textContent = product.category;
  document.getElementById('modalTitle').textContent = product.name;
  document.getElementById('modalPrice').textContent = `$${product.price}`;
  document.getElementById('modalRating').textContent = `★ ${product.rating.toFixed(1)}`;
  document.getElementById('modalDesc').textContent = product.description;

  const sizesEl = document.getElementById('modalSizes');
  sizesEl.innerHTML = product.sizes
    .map(
      (sz) =>
        `<button type="button" class="size-pill ${sz === state.selectedSize ? 'selected' : ''}" data-size="${escapeHtml(sz)}">${escapeHtml(sz)}</button>`
    )
    .join('');

  quickViewBackdrop.classList.add('open');
  quickViewBackdrop.setAttribute('aria-hidden', 'false');
}

function closeQuickView() {
  quickViewBackdrop.classList.remove('open');
  quickViewBackdrop.setAttribute('aria-hidden', 'true');
}

document.getElementById('closeModalBtn').addEventListener('click', closeQuickView);
quickViewBackdrop.addEventListener('click', (e) => {
  if (e.target === quickViewBackdrop) closeQuickView();
});

document.getElementById('modalSizes').addEventListener('click', (e) => {
  const pill = e.target.closest('.size-pill');
  if (!pill) return;
  state.selectedSize = pill.dataset.size;
  document.querySelectorAll('.size-pill').forEach((p) => p.classList.toggle('selected', p === pill));
});

document.getElementById('modalAddToCartBtn').addEventListener('click', () => {
  if (!state.activeModalProduct) return;
  addToCart(state.activeModalProduct, state.selectedSize);
  closeQuickView();
  openCart();
});

/* ==========================================================================
   7. SHOPPING BAG DRAWER & SECURE CHECKOUT
   ========================================================================== */

async function addToCart(product, size) {
  if (IS_HTTP_ORIGIN) {
    try {
      const res = await apiRequest('/api/cart/items', {
        method: 'POST',
        body: { productId: product.id, size, qty: 1 },
      });
      if (res.cart) {
        syncCartFromServer(res.cart);
        showToast(`Added ${product.name} (${size}) to bag`);
        return;
      }
    } catch {
      // Fall through to localStorage bag on static hosts (e.g. GitHub Pages)
    }
  }
  const key = `${product.id}_${size}`;
  const existing = state.cart.find((item) => item.key === key);
  if (existing) {
    existing.qty = Math.min(20, existing.qty + 1);
  } else {
    state.cart.push({
      key,
      id: product.id,
      name: product.name,
      price: product.price,
      image: product.image,
      size,
      qty: 1,
    });
  }
  saveCart();
  updateBadges(false, true);
  renderCart();
  showToast(`Added ${product.name} (${size}) to bag`);
}

function syncCartFromServer(serverCart) {
  state.cart = (serverCart.items || []).map((i) => ({
    key: String(i.id),
    cartItemId: i.id,
    id: i.productId,
    name: i.name,
    price: i.unitPrice,
    image: i.image,
    size: i.size,
    qty: i.qty,
  }));
  updateBadges(false, true);
  renderCart();
}

async function updateQty(key, delta) {
  const item = state.cart.find((i) => i.key === key);
  if (!item) return;
  const nextQty = Math.min(20, item.qty + delta);
  if (IS_HTTP_ORIGIN && item.cartItemId) {
    try {
      const res = await apiRequest(`/api/cart/items/${item.cartItemId}`, { method: 'PATCH', body: { qty: nextQty } });
      if (res.cart) syncCartFromServer(res.cart);
      return;
    } catch {
      // Fall through to localStorage bag on static hosts (e.g. GitHub Pages)
    }
  }
  item.qty = nextQty;
  if (item.qty <= 0) state.cart = state.cart.filter((i) => i.key !== key);
  saveCart();
  updateBadges();
  renderCart();
}

async function removeFromCart(key) {
  const item = state.cart.find((i) => i.key === key);
  if (IS_HTTP_ORIGIN && item && item.cartItemId) {
    try {
      const res = await apiRequest(`/api/cart/items/${item.cartItemId}`, { method: 'DELETE' });
      if (res.cart) syncCartFromServer(res.cart);
      return;
    } catch {
      // Fall through to localStorage bag on static hosts (e.g. GitHub Pages)
    }
  }
  state.cart = state.cart.filter((i) => i.key !== key);
  saveCart();
  updateBadges();
  renderCart();
}

function saveCart() {
  localStorage.setItem('adidas_cart', JSON.stringify(state.cart));
}

function updateBadges(bumpWishlist = false, bumpCart = false) {
  const totalItems = state.cart.reduce((sum, i) => sum + i.qty, 0);
  cartCountEl.textContent = totalItems;
  drawerCountEl.textContent = totalItems;
  wishlistCountEl.textContent = state.wishlist.length;

  if (bumpCart) {
    cartCountEl.classList.remove('bump');
    void cartCountEl.offsetWidth;
    cartCountEl.classList.add('bump');
  }
  if (bumpWishlist) {
    wishlistCountEl.classList.remove('bump');
    void wishlistCountEl.offsetWidth;
    wishlistCountEl.classList.add('bump');
  }
}

function renderCart() {
  const subtotal = state.cart.reduce((sum, i) => sum + i.price * i.qty, 0);
  const freeThreshold = 150;
  const remaining = Math.max(0, freeThreshold - subtotal);
  const pct = Math.min(100, (subtotal / freeThreshold) * 100);

  shippingFillEl.style.width = `${pct}%`;
  shippingFillEl.classList.toggle('unlocked', remaining === 0 && subtotal > 0);

  if (subtotal === 0) {
    shippingMsgEl.innerHTML = `Add <strong>$${freeThreshold}</strong> more for FREE Express Shipping`;
  } else if (remaining > 0) {
    shippingMsgEl.innerHTML = `You're <strong>$${remaining}</strong> away from FREE Express Shipping`;
  } else {
    shippingMsgEl.innerHTML = `<strong>FREE Express Shipping unlocked!</strong>`;
  }

  cartSubtotalEl.textContent = `$${subtotal.toFixed(2)}`;
  cartShippingEl.textContent = subtotal === 0 || remaining === 0 ? 'FREE' : '$12.00';

  if (state.cart.length === 0) {
    cartItemsEl.innerHTML = `
      <div class="cart-empty">
        <p>Your bag is empty.</p>
        <p class="cart-empty-sub">Explore the latest Adizero &amp; Originals drops to get started.</p>
      </div>
    `;
    return;
  }

  cartItemsEl.innerHTML = state.cart
    .map(
      (item) => `
      <div class="cart-item">
        <img class="cart-item-img" src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" />
        <div>
          <div class="cart-item-top">
            <span class="cart-item-title">${escapeHtml(item.name)}</span>
            <button class="cart-remove" data-remove="${escapeHtml(item.key)}">Remove</button>
          </div>
          <div class="cart-item-meta">Size: ${escapeHtml(item.size)}</div>
          <div class="cart-item-bottom">
            <div class="qty-control">
              <button data-dec="${escapeHtml(item.key)}" aria-label="Decrease quantity">−</button>
              <span>${Number(item.qty)}</span>
              <button data-inc="${escapeHtml(item.key)}" aria-label="Increase quantity">+</button>
            </div>
            <strong>$${(Number(item.price) * Number(item.qty)).toFixed(2)}</strong>
          </div>
        </div>
      </div>
    `
    )
    .join('');
}

cartItemsEl.addEventListener('click', (e) => {
  const inc = e.target.closest('[data-inc]');
  const dec = e.target.closest('[data-dec]');
  const rem = e.target.closest('[data-remove]');
  if (inc) updateQty(inc.dataset.inc, 1);
  if (dec) updateQty(dec.dataset.dec, -1);
  if (rem) removeFromCart(rem.dataset.remove);
});

function openCart() {
  cartBackdrop.classList.add('open');
  cartBackdrop.setAttribute('aria-hidden', 'false');
}

function closeCart() {
  cartBackdrop.classList.remove('open');
  cartBackdrop.setAttribute('aria-hidden', 'true');
}

document.getElementById('openCartBtn').addEventListener('click', openCart);
document.getElementById('closeCartBtn').addEventListener('click', closeCart);
cartBackdrop.addEventListener('click', (e) => {
  if (e.target === cartBackdrop) closeCart();
});

document.getElementById('checkoutBtn').addEventListener('click', () => {
  if (state.cart.length === 0) {
    showToast('Add an item to your bag first!');
    return;
  }
  window.location.href = 'checkout.html';
});

document.getElementById('wishlistNavBtn').addEventListener('click', () => {
  if (state.wishlist.length === 0) {
    showToast('No saved items yet — tap the heart on any product!');
  } else {
    showToast(`You have ${state.wishlist.length} item(s) saved in your wishlist.`);
  }
});

/* ==========================================================================
   8. ACCOUNT, AUTHENTICATION, MY ORDERS & FULL RBAC ADMIN DASHBOARD
   ========================================================================== */

async function loadAccountData() {
  if (!state.user || !IS_HTTP_ORIGIN) return;
  const [ordRes, loyRes] = await Promise.all([
    apiRequest('/api/orders').catch(() => ({ orders: [] })),
    apiRequest('/api/loyalty').catch(() => ({ loyalty: null })),
  ]);
  state.orders = ordRes.orders || [];
  state.loyalty = loyRes.loyalty || null;

  if (state.user.role === 'ADMIN') {
    const [ov, us, pr, cp, rt, ab] = await Promise.all([
      apiRequest('/api/admin/dashboard').catch(() => ({ overview: null })),
      apiRequest('/api/admin/users').catch(() => ({ users: [] })),
      apiRequest('/api/admin/products').catch(() => ({ products: [] })),
      apiRequest('/api/admin/coupons').catch(() => ({ coupons: [] })),
      apiRequest('/api/admin/returns').catch(() => ({ returns: [] })),
      apiRequest('/api/admin/abandoned-carts').catch(() => ({ carts: [] })),
    ]);
    state.adminOverview = ov.overview || null;
    state.adminUsers = us.users || [];
    state.adminProducts = pr.products || [];
    state.adminCoupons = cp.coupons || [];
    state.adminReturns = rt.returns || [];
    state.adminAbandoned = ab.carts || [];
  }
}

async function openAccountModal() {
  accountBackdrop.classList.add('open');
  accountBackdrop.setAttribute('aria-hidden', 'false');
  renderAccountPanel();
  if (state.user && IS_HTTP_ORIGIN) {
    await loadAccountData();
    renderAccountPanel();
  }
}

function closeAccountModal() {
  accountBackdrop.classList.remove('open');
  accountBackdrop.setAttribute('aria-hidden', 'true');
}

accountBtn.addEventListener('click', openAccountModal);
document.getElementById('closeAccountBtn').addEventListener('click', closeAccountModal);
accountBackdrop.addEventListener('click', (e) => {
  if (e.target === accountBackdrop) closeAccountModal();
});

function renderAdminSection() {
  if (state.user.role !== 'ADMIN' || !state.adminOverview) return '';

  const ov = state.adminOverview;
  let tabBody = '';

  if (state.adminTab === 'overview') {
    const recentOrders = (ov.recentOrders || []).slice(0, 6);
    tabBody = `
      <div class="admin-stats-grid">
        <div class="admin-stat"><strong>${Number(ov.totalUsers)}</strong><span>Users</span></div>
        <div class="admin-stat"><strong>${Number(ov.totalOrders)}</strong><span>Orders</span></div>
        <div class="admin-stat"><strong>$${Number(ov.totalRevenue).toFixed(0)}</strong><span>Revenue</span></div>
      </div>
      <h4 class="account-section-title">RECENT ORDERS</h4>
      ${
        recentOrders.length === 0
          ? `<p class="account-sub">No customer orders yet.</p>`
          : recentOrders
              .map(
                (o) => `
            <div class="admin-row">
              <div>
                <strong>#${Number(o.id)}</strong> • ${escapeHtml(o.userEmail || '')} • $${Number(o.total).toFixed(2)}
              </div>
              <select class="mini-select" data-order-status="${Number(o.id)}" aria-label="Order status">
                ${['CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED']
                  .map((st) => `<option value="${st}" ${o.status === st ? 'selected' : ''}>${st}</option>`)
                  .join('')}
              </select>
            </div>
          `
              )
              .join('')
      }
    `;
  } else if (state.adminTab === 'users') {
    tabBody = state.adminUsers
      .map(
        (u) => `
        <div class="admin-row">
          <div>
            <strong>${escapeHtml(u.fullName)}</strong> (${escapeHtml(u.email)})<br/>
            <span>Role: ${escapeHtml(u.role)} • ${u.isActive ? 'Active' : 'Suspended'}</span>
          </div>
          <div class="admin-row-actions">
            <button type="button" class="mini-btn" data-toggle-role="${escapeHtml(u.id)}" data-next-role="${u.role === 'ADMIN' ? 'CUSTOMER' : 'ADMIN'}">
              ${u.role === 'ADMIN' ? 'Demote' : 'Make Admin'}
            </button>
          </div>
        </div>
      `
      )
      .join('');
  } else if (state.adminTab === 'products') {
    tabBody = state.adminProducts
      .map(
        (p) => `
        <div class="admin-row">
          <div>
            <strong>${escapeHtml(p.name)}</strong> • $${Number(p.price)} • Stock: ${Number(p.stock ?? 50)}
          </div>
          <div class="admin-row-actions">
            <button type="button" class="mini-btn" data-deactivate-product="${escapeHtml(p.id)}">
              ${p.isActive === false ? 'Inactive' : 'Deactivate'}
            </button>
          </div>
        </div>
      `
      )
      .join('');
  } else if (state.adminTab === 'returns') {
    tabBody =
      state.adminReturns.length === 0
        ? `<p class="account-sub">No return or exchange requests.</p>`
        : state.adminReturns
            .map(
              (r) => `
          <div class="admin-row">
            <div><strong>#${Number(r.id)}</strong> (${escapeHtml(r.type)}) — ${escapeHtml(r.reason)} • <strong>${escapeHtml(r.status)}</strong></div>
            <div class="admin-row-actions">
              <button type="button" class="mini-btn" data-return-action="APPROVED" data-return-id="${Number(r.id)}">Approve</button>
              <button type="button" class="mini-btn" data-return-action="REJECTED" data-return-id="${Number(r.id)}">Reject</button>
            </div>
          </div>
        `
            )
            .join('');
  } else if (state.adminTab === 'coupons') {
    tabBody = `
      <form class="admin-inline-form" id="adminCouponForm">
        <input name="code" placeholder="Code (e.g. DROP20)" required />
        <select name="type"><option value="PERCENTAGE">% Off</option><option value="FIXED">Fixed (cents)</option><option value="FREE_SHIPPING">Free Shipping</option></select>
        <input name="value" type="number" min="0" placeholder="Value (e.g. 20)" required />
        <button type="submit" class="mini-btn">+ Create Coupon</button>
      </form>
      ${state.adminCoupons
        .map(
          (c) => `
        <div class="admin-row">
          <div><strong>${escapeHtml(c.code)}</strong> • ${escapeHtml(c.type)} (${Number(c.value)}) • Used: ${Number(c.usedCount || 0)}</div>
        </div>
      `
        )
        .join('')}
    `;
  } else if (state.adminTab === 'logs') {
    const logs = (ov.recentAuditLogs || []).slice(0, 12);
    tabBody =
      logs.length === 0
        ? `<p class="account-sub">No activity logs recorded yet.</p>`
        : logs
            .map(
              (l) => `
          <div class="admin-row">
            <div><strong>${escapeHtml(l.eventType)}</strong> — ${escapeHtml(l.details)}</div>
            <span>${escapeHtml(l.ipAddress)}</span>
          </div>
        `
            )
            .join('');
  }

  return `
    <h4 class="account-section-title">ADMIN DASHBOARD (RBAC VERIFIED)</h4>
    <div class="auth-tabs">
      <button type="button" class="auth-tab ${state.adminTab === 'overview' ? 'active' : ''}" data-admin-tab="overview">Overview</button>
      <button type="button" class="auth-tab ${state.adminTab === 'users' ? 'active' : ''}" data-admin-tab="users">Users</button>
      <button type="button" class="auth-tab ${state.adminTab === 'products' ? 'active' : ''}" data-admin-tab="products">Products</button>
      <button type="button" class="auth-tab ${state.adminTab === 'returns' ? 'active' : ''}" data-admin-tab="returns">Returns</button>
      <button type="button" class="auth-tab ${state.adminTab === 'coupons' ? 'active' : ''}" data-admin-tab="coupons">Coupons</button>
      <button type="button" class="auth-tab ${state.adminTab === 'logs' ? 'active' : ''}" data-admin-tab="logs">Logs</button>
    </div>
    ${tabBody}
  `;
}

function renderAccountPanel(errorMsg = '') {
  if (!state.user) {
    const tab = state.authTab;
    accountPanel.innerHTML = `
      <h3 id="accountModalTitle">${tab === 'login' ? 'SIGN IN TO ADICLUB' : tab === 'register' ? 'CREATE ADICLUB ACCOUNT' : 'RESET PASSWORD'}</h3>
      <p class="account-sub">Express Session • Argon2id Hashing • Neon PostgreSQL • CSRF Guard</p>
      <div class="auth-tabs">
        <button type="button" class="auth-tab ${tab === 'login' ? 'active' : ''}" data-auth-tab="login">Sign In</button>
        <button type="button" class="auth-tab ${tab === 'register' ? 'active' : ''}" data-auth-tab="register">Register</button>
        <button type="button" class="auth-tab ${tab === 'reset' ? 'active' : ''}" data-auth-tab="reset">Reset</button>
      </div>
      ${errorMsg ? `<div class="auth-error">${escapeHtml(errorMsg)}</div>` : ''}
      <form class="auth-form" id="authForm">
        ${
          tab === 'register'
            ? `<div class="auth-field">
                 <label for="authName">Full Name</label>
                 <input id="authName" name="fullName" type="text" required minlength="2" maxlength="80" autocomplete="name" placeholder="Alex Runner" />
               </div>`
            : ''
        }
        <div class="auth-field">
          <label for="authEmail">Email Address</label>
          <input id="authEmail" name="email" type="email" required autocomplete="email" placeholder="you@example.com" />
        </div>
        ${
          tab !== 'reset'
            ? `<div class="auth-field">
                 <label for="authPassword">Password</label>
                 <input id="authPassword" name="password" type="password" required minlength="10" maxlength="128" autocomplete="${tab === 'login' ? 'current-password' : 'new-password'}" placeholder="••••••••••••" />
                 ${
                   tab === 'register'
                     ? `<span class="auth-hint">Min 10 chars with uppercase, lowercase, number, and symbol.</span>`
                     : ''
                 }
               </div>`
            : ''
        }
        <button type="submit" class="btn btn-dark btn-full">${tab === 'login' ? 'SIGN IN' : tab === 'register' ? 'CREATE ACCOUNT' : 'SEND RESET LINK'}</button>
      </form>
    `;
    return;
  }

  const ordersHtml =
    state.orders.length === 0
      ? `<p class="account-sub">No orders yet. Add gear to your bag and check out!</p>`
      : state.orders
          .map(
            (o) => `
          <div class="order-card">
            <div class="order-card-head">
              <span>Order #${Number(o.id)}</span>
              <span>$${Number(o.total).toFixed(2)} • ${escapeHtml(o.status)}</span>
            </div>
            <div class="order-card-items">
              ${o.items.map((it) => `${Number(it.qty)}× ${escapeHtml(it.name)} (${escapeHtml(it.size)})`).join(', ')}
            </div>
            ${
              o.status === 'CONFIRMED'
                ? `<button type="button" class="mini-btn" data-cancel-order="${Number(o.id)}">Cancel Order</button>`
                : ''
            }
          </div>
        `
          )
          .join('');

  const loyaltyHtml = state.loyalty
    ? `<div class="loyalty-pill">★ ADICLUB ${escapeHtml(state.loyalty.tier)} • ${Number(state.loyalty.points)} POINTS</div>`
    : '';

  accountPanel.innerHTML = `
    <h3 id="accountModalTitle">${escapeHtml(state.user.fullName)}</h3>
    <p class="account-sub">${escapeHtml(state.user.email)} &nbsp;•&nbsp; Role: <strong>${escapeHtml(state.user.role)}</strong></p>
    ${loyaltyHtml}
    ${renderAdminSection()}
    <h4 class="account-section-title">YOUR ORDERS</h4>
    ${ordersHtml}
    <button type="button" class="btn btn-dark btn-full account-logout-btn" id="logoutBtn">SIGN OUT</button>
  `;
}

accountPanel.addEventListener('click', async (e) => {
  const authTab = e.target.closest('[data-auth-tab]');
  if (authTab) {
    state.authTab = authTab.dataset.authTab;
    renderAccountPanel();
    return;
  }

  const adminTab = e.target.closest('[data-admin-tab]');
  if (adminTab) {
    state.adminTab = adminTab.dataset.adminTab;
    renderAccountPanel();
    return;
  }

  const cancelBtn = e.target.closest('[data-cancel-order]');
  if (cancelBtn) {
    try {
      await apiRequest(`/api/orders/${cancelBtn.dataset.cancelOrder}`, { method: 'DELETE' });
      showToast('Order cancelled.');
      await loadAccountData();
      renderAccountPanel();
    } catch (err) {
      showToast(err.message);
    }
    return;
  }

  const roleBtn = e.target.closest('[data-toggle-role]');
  if (roleBtn) {
    try {
      await apiRequest(`/api/admin/users/${roleBtn.dataset.toggleRole}`, {
        method: 'PATCH',
        body: { role: roleBtn.dataset.nextRole },
      });
      showToast('User role updated.');
      await loadAccountData();
      renderAccountPanel();
    } catch (err) {
      showToast(err.message);
    }
    return;
  }

  const deactBtn = e.target.closest('[data-deactivate-product]');
  if (deactBtn) {
    try {
      await apiRequest(`/api/admin/products/${deactBtn.dataset.deactivateProduct}`, { method: 'DELETE' });
      showToast('Product deactivated.');
      await loadAccountData();
      await fetchProductsFromServer();
      renderAccountPanel();
    } catch (err) {
      showToast(err.message);
    }
    return;
  }

  const retBtn = e.target.closest('[data-return-action]');
  if (retBtn) {
    try {
      await apiRequest(`/api/admin/returns/${retBtn.dataset.returnId}`, {
        method: 'PATCH',
        body: { status: retBtn.dataset.returnAction },
      });
      showToast(`Return #${retBtn.dataset.returnId} marked ${retBtn.dataset.returnAction}.`);
      await loadAccountData();
      renderAccountPanel();
    } catch (err) {
      showToast(err.message);
    }
    return;
  }

  if (e.target.id === 'logoutBtn') {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local UI state
    }
    state.user = null;
    state.csrfToken = null;
    state.orders = [];
    state.adminOverview = null;
    accountBtn.classList.remove('account-btn-authenticated');
    renderAccountPanel();
    showToast('Signed out securely.');
  }
});

accountPanel.addEventListener('change', async (e) => {
  const statusSelect = e.target.closest('[data-order-status]');
  if (!statusSelect) return;
  try {
    await apiRequest(`/api/admin/orders/${statusSelect.dataset.orderStatus}/status`, {
      method: 'PATCH',
      body: { status: statusSelect.value },
    });
    showToast(`Order #${statusSelect.dataset.orderStatus} updated to ${statusSelect.value}`);
    await loadAccountData();
    renderAccountPanel();
  } catch (err) {
    showToast(err.message);
  }
});

accountPanel.addEventListener('submit', async (e) => {
  if (e.target.id === 'adminCouponForm') {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await apiRequest('/api/admin/coupons', {
        method: 'POST',
        body: {
          code: String(fd.get('code') || '').trim().toUpperCase(),
          type: String(fd.get('type') || 'PERCENTAGE'),
          value: Number(fd.get('value') || 0),
        },
      });
      showToast('Coupon created!');
      await loadAccountData();
      renderAccountPanel();
    } catch (err) {
      showToast(err.message);
    }
    return;
  }
  if (e.target.id !== 'authForm') return;
  e.preventDefault();
  const formData = new FormData(e.target);
  const email = String(formData.get('email') || '').trim();
  const password = String(formData.get('password') || '');
  const fullName = String(formData.get('fullName') || '').trim();

  try {
    if (state.authTab === 'reset') {
      const res = await apiRequest('/api/auth/request-reset', { method: 'POST', body: { email } });
      showToast(res.message);
      state.authTab = 'login';
      renderAccountPanel();
      return;
    }

    const endpoint = state.authTab === 'login' ? '/api/auth/login' : '/api/auth/register';
    const payload = state.authTab === 'login' ? { email, password } : { email, password, fullName };
    const data = await apiRequest(endpoint, { method: 'POST', body: payload });
    state.user = data.user;
    state.csrfToken = data.csrfToken;
    accountBtn.classList.add('account-btn-authenticated');
    showToast(`Welcome, ${state.user.fullName}!`);
    await loadAccountData();
    renderAccountPanel();
  } catch (err) {
    renderAccountPanel(err.message);
  }
});

// Newsletter
document.getElementById('newsletterForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const emailInput = document.getElementById('newsletterEmail');
  const email = emailInput.value.trim();
  if (!email) return;

  if (IS_HTTP_ORIGIN) {
    try {
      await apiRequest('/api/newsletter', { method: 'POST', body: { email } });
      showToast('Welcome to adiClub! Your 15% off code: STRIPES15');
      emailInput.value = '';
    } catch (err) {
      showToast(err.message);
    }
    return;
  }
  showToast('Welcome to adiClub! Your 15% off code: STRIPES15');
  emailInput.value = '';
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeQuickView();
    closeCart();
    closeAccountModal();
  }
});

/* ==========================================================================
   9. TOAST NOTIFICATIONS
   ========================================================================== */

function showToast(message) {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('leaving');
    toast.addEventListener('animationend', () => toast.remove());
  }, 2900);
}
