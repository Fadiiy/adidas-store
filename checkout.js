'use strict';

const IS_STATIC_HOST = window.location.protocol === 'file:' || window.location.hostname.endsWith('.github.io');
const IS_HTTP = !IS_STATIC_HOST && (window.location.protocol === 'http:' || window.location.protocol === 'https:');
let USE_SERVER_API = IS_HTTP;

const OFFLINE_ZONES = [
  { governorate: 'Cairo', zoneName: 'Greater Cairo Express', fee: 8, freeThreshold: 150, estimatedDays: '1-2 business days' },
  { governorate: 'Giza', zoneName: 'Greater Cairo Express', fee: 8, freeThreshold: 150, estimatedDays: '1-2 business days' },
  { governorate: 'Alexandria', zoneName: 'Coastal Express', fee: 12, freeThreshold: 150, estimatedDays: '2-3 business days' },
  { governorate: 'Delta', zoneName: 'Delta Standard', fee: 14, freeThreshold: 180, estimatedDays: '2-4 business days' },
  { governorate: 'Upper Egypt', zoneName: 'Upper Egypt Standard', fee: 18, freeThreshold: 200, estimatedDays: '3-5 business days' },
  { governorate: 'International', zoneName: 'DHL International Express', fee: 35, freeThreshold: 350, estimatedDays: '4-7 business days' },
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

const ckState = {
  cart: null,
  zones: [],
  user: null,
  csrfToken: null,
  loyalty: null,
  appliedCoupon: null,
};

async function api(url, { method = 'GET', body = null } = {}) {
  const headers = {};
  if (body !== null) headers['Content-Type'] = 'application/json';
  if (ckState.csrfToken && method !== 'GET' && method !== 'HEAD') {
    headers['X-CSRF-Token'] = ckState.csrfToken;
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

function loadOfflineCart() {
  try {
    const raw = JSON.parse(localStorage.getItem('adidas_cart') || '[]');
    if (!Array.isArray(raw)) return { items: [], subtotal: 0, itemCount: 0 };
    const items = raw.map((i, idx) => ({
      id: idx + 1,
      productId: i.id,
      name: i.name,
      color: i.color || 'Standard',
      size: i.size || 'US 9',
      qty: Number(i.qty) || 1,
      unitPrice: Number(i.price) || 0,
      lineTotal: (Number(i.price) || 0) * (Number(i.qty) || 1),
    }));
    const subtotal = items.reduce((s, i) => s + i.lineTotal, 0);
    return { items, subtotal, itemCount: items.reduce((s, i) => s + i.qty, 0) };
  } catch {
    return { items: [], subtotal: 0, itemCount: 0 };
  }
}

function renderSummary() {
  const itemsEl = document.getElementById('checkoutItems');
  const totalsEl = document.getElementById('checkoutTotals');
  const cart = ckState.cart;

  if (!cart || cart.items.length === 0) {
    itemsEl.innerHTML = `<p class="account-sub">Your bag is empty. <a href="index.html">Add items to check out</a>.</p>`;
    totalsEl.innerHTML = '';
    return;
  }

  itemsEl.innerHTML = cart.items
    .map(
      (i) => `
    <div class="admin-row">
      <div><strong>${escapeHtml(i.name)}</strong><br/><span>${escapeHtml(i.color || 'Standard')} • ${escapeHtml(i.size)} × ${Number(i.qty)}</span></div>
      <strong>$${Number(i.lineTotal).toFixed(2)}</strong>
    </div>
  `
    )
    .join('');

  const gov = document.getElementById('cGov').value;
  const zone = ckState.zones.find((z) => z.governorate === gov) || ckState.zones[0];
  let shipping = zone && cart.subtotal >= zone.freeThreshold ? 0 : zone ? zone.fee : 12;
  let discount = 0;
  if (ckState.appliedCoupon) {
    discount = ckState.appliedCoupon.discount || 0;
    if (ckState.appliedCoupon.freeShipping) shipping = 0;
  }
  const total = Math.max(0, cart.subtotal - discount + shipping);

  totalsEl.innerHTML = `
    <div class="cart-row"><span>Subtotal</span><strong>$${cart.subtotal.toFixed(2)}</strong></div>
    ${discount > 0 ? `<div class="cart-row"><span>Coupon (${escapeHtml(ckState.appliedCoupon.code)})</span><strong>-$${discount.toFixed(2)}</strong></div>` : ''}
    <div class="cart-row"><span>Shipping (${escapeHtml(zone ? zone.estimatedDays : 'Standard')})</span><strong>${shipping === 0 ? 'FREE' : `$${shipping.toFixed(2)}`}</strong></div>
    <div class="cart-row"><span><strong>Final Total</strong></span><strong>$${total.toFixed(2)}</strong></div>
  `;
}

document.getElementById('cGov').addEventListener('change', renderSummary);

document.getElementById('applyCouponBtn').addEventListener('click', async () => {
  const code = document.getElementById('cCoupon').value.trim().toUpperCase();
  if (!code) return;

  if (!USE_SERVER_API) {
    const subtotal = ckState.cart ? ckState.cart.subtotal : 0;
    if (code === 'STRIPES15') {
      ckState.appliedCoupon = { code, discount: Number((subtotal * 0.15).toFixed(2)), freeShipping: false };
      showToast('Coupon STRIPES15 applied!');
    } else if (code === 'SAVE20' && subtotal >= 120) {
      ckState.appliedCoupon = { code, discount: 20, freeShipping: false };
      showToast('Coupon SAVE20 applied!');
    } else if (code === 'FREESHIP') {
      ckState.appliedCoupon = { code, discount: 0, freeShipping: true };
      showToast('Coupon FREESHIP applied!');
    } else {
      ckState.appliedCoupon = null;
      showToast('Invalid coupon or minimum order not met.');
    }
    renderSummary();
    return;
  }

  try {
    const res = await api('/api/coupons/validate', { method: 'POST', body: { code } });
    ckState.appliedCoupon = res.coupon;
    showToast(`Coupon ${res.coupon.code} applied!`);
    renderSummary();
  } catch (err) {
    ckState.appliedCoupon = null;
    showToast(err.message);
    renderSummary();
  }
});

document.getElementById('checkoutForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!ckState.cart || ckState.cart.items.length === 0) {
    showToast('Your shopping bag is empty. Add items first!');
    return;
  }

  const fd = new FormData(e.target);
  const payload = {
    customerName: String(fd.get('customerName') || ''),
    customerPhone: String(fd.get('customerPhone') || ''),
    email: String(fd.get('email') || ''),
    shippingAddress: {
      governorate: String(fd.get('governorate') || ''),
      city: String(fd.get('city') || ''),
      district: String(fd.get('district') || ''),
      street: String(fd.get('street') || ''),
      building: String(fd.get('building') || ''),
      apartment: String(fd.get('apartment') || ''),
      instructions: String(fd.get('instructions') || ''),
    },
    paymentMethod: String(fd.get('paymentMethod') || 'COD'),
    couponCode: ckState.appliedCoupon ? ckState.appliedCoupon.code : String(fd.get('couponCode') || '').trim(),
    redeemLoyaltyPoints: Number(fd.get('redeemLoyaltyPoints') || 0),
  };

  if (!USE_SERVER_API) {
    const gov = payload.shippingAddress.governorate;
    const zone = ckState.zones.find((z) => z.governorate === gov) || ckState.zones[0];
    let shipping = zone && ckState.cart.subtotal >= zone.freeThreshold ? 0 : zone ? zone.fee : 12;
    let discount = ckState.appliedCoupon ? ckState.appliedCoupon.discount || 0 : 0;
    if (ckState.appliedCoupon && ckState.appliedCoupon.freeShipping) shipping = 0;
    const total = Math.max(0, ckState.cart.subtotal - discount + shipping);
    const orderNumber = `ADI-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    localStorage.setItem('adidas_cart', '[]');
    renderOrderConfirmation({
      customerName: payload.customerName,
      orderNumber,
      status: payload.paymentMethod === 'COD' ? 'CONFIRMED' : 'PENDING',
      paymentMethod: payload.paymentMethod,
      paymentStatus: 'PENDING',
      total,
      trackingNote: `Estimated delivery: ${zone ? zone.estimatedDays : '2-3 business days'}`,
    });
    showToast(`Order ${orderNumber} placed!`);
    return;
  }

  try {
    const res = await api('/api/checkout', { method: 'POST', body: payload });
    renderOrderConfirmation(res.order);
    showToast(`Order ${res.order.orderNumber} placed!`);
  } catch {
    USE_SERVER_API = false;
    ckState.cart = loadOfflineCart();
    ckState.zones = OFFLINE_ZONES;
    govEl.innerHTML = ckState.zones
      .map((z) => `<option value="${escapeHtml(z.governorate)}">${escapeHtml(z.governorate)} — $${Number(z.fee).toFixed(0)} (${escapeHtml(z.estimatedDays)})</option>`)
      .join('');
    renderSummary();
  }
});

function renderOrderConfirmation(o) {
  document.getElementById('checkoutView').innerHTML = `
    <section class="checkout-form-card">
      <span class="product-badge">ORDER CONFIRMED</span>
      <h1 class="pdp-title">THANK YOU, ${escapeHtml(o.customerName)}!</h1>
      <p class="account-sub">Order Number: <strong>${escapeHtml(o.orderNumber)}</strong> • Status: <strong>${escapeHtml(o.status)}</strong></p>
      <p>Payment Method: <strong>${escapeHtml(o.paymentMethod)}</strong> (${escapeHtml(o.paymentStatus)}) • Total: <strong>$${Number(o.total).toFixed(2)}</strong></p>
      <p class="account-sub">${escapeHtml(o.trackingNote || '')}</p>
      <a href="index.html" class="btn btn-dark">RETURN TO STORE</a>
    </section>
  `;
}

document.getElementById('trackForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const orderNumber = document.getElementById('trackOrderInput').value.trim();
  const resultEl = document.getElementById('trackResult');
  if (!USE_SERVER_API) {
    resultEl.innerHTML = `<div class="order-card"><p class="order-card-items">Open via <strong>http://127.0.0.1:3000/checkout.html</strong> for live server order tracking.</p></div>`;
    return;
  }
  try {
    const res = await api(`/api/orders/track/${encodeURIComponent(orderNumber)}`);
    const t = res.tracking;
    resultEl.innerHTML = `
      <div class="order-card">
        <div class="order-card-head"><span>${escapeHtml(t.orderNumber)}</span><span>${escapeHtml(t.status)}</span></div>
        <p class="order-card-items">Payment: ${escapeHtml(t.paymentMethod)} (${escapeHtml(t.paymentStatus)}) • $${Number(t.total).toFixed(2)} • ${escapeHtml(t.trackingNote || '')}</p>
      </div>
    `;
  } catch (err) {
    resultEl.innerHTML = `<div class="auth-error">${escapeHtml(err.message)}</div>`;
  }
});

async function initCheckout() {
  const govEl = document.getElementById('cGov');

  if (!IS_HTTP) {
    ckState.cart = loadOfflineCart();
    ckState.zones = OFFLINE_ZONES;
    govEl.innerHTML = ckState.zones
      .map((z) => `<option value="${escapeHtml(z.governorate)}">${escapeHtml(z.governorate)} — $${Number(z.fee).toFixed(0)} (${escapeHtml(z.estimatedDays)})</option>`)
      .join('');
    renderSummary();
    return;
  }

  try {
    const [cartRes, zoneRes, meRes] = await Promise.all([
      api('/api/cart'),
      api('/api/shipping/zones'),
      api('/api/auth/me').catch(() => ({ authenticated: false })),
    ]);

    ckState.cart = cartRes.cart;
    ckState.zones = zoneRes.zones || [];

    govEl.innerHTML = ckState.zones
      .map((z) => `<option value="${escapeHtml(z.governorate)}">${escapeHtml(z.governorate)} — $${Number(z.fee).toFixed(0)} (${escapeHtml(z.estimatedDays)})</option>`)
      .join('');

    if (meRes.authenticated && meRes.user) {
      ckState.user = meRes.user;
      ckState.csrfToken = meRes.csrfToken;
      document.getElementById('cName').value = meRes.user.fullName || '';
      document.getElementById('cEmail').value = meRes.user.email || '';
      document.getElementById('checkoutAuthStatus').textContent = `Signed in as ${meRes.user.email} (adiClub member).`;

      const loyRes = await api('/api/loyalty').catch(() => null);
      if (loyRes && loyRes.loyalty && loyRes.loyalty.points > 0) {
        ckState.loyalty = loyRes.loyalty;
        document.getElementById('loyaltyBox').innerHTML = `
          <div class="auth-field">
            <label for="cLoyalty">Redeem adiClub Points (Balance: ${Number(loyRes.loyalty.points)} pts = $${(loyRes.loyalty.points / 100).toFixed(2)})</label>
            <input id="cLoyalty" name="redeemLoyaltyPoints" type="number" min="0" max="${Number(loyRes.loyalty.points)}" value="0" />
          </div>
        `;
      }
    }

    renderSummary();
  } catch {
    USE_SERVER_API = false;
    ckState.cart = loadOfflineCart();
    ckState.zones = OFFLINE_ZONES;
    govEl.innerHTML = ckState.zones
      .map((z) => `<option value="${escapeHtml(z.governorate)}">${escapeHtml(z.governorate)} — $${Number(z.fee).toFixed(0)} (${escapeHtml(z.estimatedDays)})</option>`)
      .join('');
    renderSummary();
  }
}

window.addEventListener('DOMContentLoaded', initCheckout);
