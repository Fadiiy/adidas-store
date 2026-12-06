'use strict';

const crypto = require('node:crypto');
const { hashPassword } = require('../utils/crypto');
const { appError } = require('../utils/response');
const {
  SEED_BRANDS,
  SEED_PRODUCTS,
  SEED_SHIPPING_ZONES,
  SEED_COUPONS,
  SEED_SETTINGS,
} = require('./seedData');

function formatProduct(p, reviewsList = []) {
  if (!p) return null;
  const variants = (p.variants || []).map((v) => ({
    id: v.id,
    sku: v.sku,
    color: v.color,
    colorHex: v.colorHex,
    size: v.size,
    price: (v.priceOverrideCents ?? p.priceCents) / 100,
    stock: v.stock,
    availableStock: Math.max(0, v.stock - (v.reservedStock || 0)),
    inStock: Math.max(0, v.stock - (v.reservedStock || 0)) > 0,
  }));
  const totalStock = variants.reduce((s, v) => s + v.availableStock, 0);
  const approvedReviews = reviewsList.filter((r) => r.isApproved);
  const avgRating =
    approvedReviews.length > 0
      ? Number((approvedReviews.reduce((s, r) => s + r.rating, 0) / approvedReviews.length).toFixed(1))
      : p.rating;

  return {
    id: p.id,
    slug: p.slug || p.id,
    url: `/products/${p.slug || p.id}.html`,
    name: p.name,
    brandId: p.brandId,
    brand: p.brandName || 'adidas',
    category: p.category.toLowerCase(),
    originalPrice: (p.originalPriceCents || p.priceCents) / 100,
    price: p.priceCents / 100,
    discountPercent: p.discountPercent || 0,
    rating: avgRating,
    reviewCount: approvedReviews.length,
    tag: p.tag,
    image: p.image,
    images: p.images || [{ url: p.image, altText: p.name, sortOrder: 0 }],
    swatches: [...p.swatches],
    sizes: [...p.sizes],
    description: p.description,
    specifications: p.specifications || {},
    stock: totalStock,
    inStock: totalStock > 0,
    isFeatured: Boolean(p.isFeatured),
    isNewArrival: Boolean(p.isNewArrival),
    isBestSeller: Boolean(p.isBestSeller),
    isActive: p.isActive !== false,
    variants,
  };
}

function createMemoryRepository(seed = {}) {
  const users = new Map();
  const addresses = new Map(); // userId -> Address[]
  const brands = new Map(SEED_BRANDS.map((b) => [b.id, { ...b }]));
  const products = new Map();
  const variantsById = new Map();
  const inventoryMovements = [];
  const carts = new Map(); // cartId -> cart
  const orders = new Map(); // orderId -> order
  const payments = new Map(); // idempotencyKey -> payment
  const coupons = new Map(SEED_COUPONS.map((c, idx) => [c.code, { id: idx + 1, usedCount: 0, ...c }]));
  const shippingZones = new Map(SEED_SHIPPING_ZONES.map((z, idx) => [z.governorate, { id: idx + 1, isActive: true, ...z }]));
  const reviews = new Map(); // productId -> Review[]
  const returnRequests = new Map(); // id -> ReturnRequest
  const loyaltyAccounts = new Map(); // userId -> { points, tier, transactions[] }
  const notifications = new Map(); // userId -> Notification[]
  const settings = new Map(SEED_SETTINGS.map((s) => [s.key, s.value]));
  const wishlists = new Map();
  const resets = new Map();
  const newsletter = new Set();
  const auditLogs = [];

  let nextVariantId = 1;
  let nextCartItemId = 1;
  let nextOrderId = 1;
  let nextReviewId = 1;
  let nextReturnId = 1;
  let nextAddressId = 1;
  let nextAuditId = 1;
  let nextNotifId = 1;

  for (const raw of SEED_PRODUCTS) {
    const pVariants = raw.variants.map((v) => {
      const rec = { id: nextVariantId++, productId: raw.id, reservedStock: 0, isActive: true, ...v };
      variantsById.set(rec.id, rec);
      return rec;
    });
    products.set(raw.id, { ...raw, isActive: true, variants: pVariants });
  }

  function ensureLoyalty(userId) {
    if (!loyaltyAccounts.has(userId)) {
      loyaltyAccounts.set(userId, { userId, points: 0, tier: 'LEVEL 1', transactions: [] });
    }
    return loyaltyAccounts.get(userId);
  }

  function pushNotification(userId, type, title, message) {
    if (!userId) return;
    if (!notifications.has(userId)) notifications.set(userId, []);
    notifications.get(userId).unshift({
      id: nextNotifId++,
      type,
      title,
      message,
      isRead: false,
      createdAt: new Date(),
    });
  }

  if (seed.adminEmail && seed.adminPassword) {
    const id = crypto.randomUUID();
    users.set(id, {
      id,
      email: seed.adminEmail.toLowerCase(),
      fullName: 'Adidas Store Admin',
      phone: '+201000000001',
      passwordHash: hashPassword(seed.adminPassword),
      role: 'ADMIN',
      isActive: true,
      marketingConsent: true,
      createdAt: new Date(),
    });
    ensureLoyalty(id);
  }
  if (seed.customerEmail && seed.customerPassword) {
    const id = crypto.randomUUID();
    users.set(id, {
      id,
      email: seed.customerEmail.toLowerCase(),
      fullName: 'Alex Runner',
      phone: '+201000000002',
      passwordHash: hashPassword(seed.customerPassword),
      role: 'CUSTOMER',
      isActive: true,
      marketingConsent: true,
      createdAt: new Date(),
    });
    ensureLoyalty(id);
  }

  function findProductEntity(idOrSlug) {
    if (products.has(idOrSlug)) return products.get(idOrSlug);
    for (const p of products.values()) {
      if (p.slug === idOrSlug) return p;
    }
    return null;
  }

  function resolveVariant(product, color, size) {
    if (!product || !product.variants) return null;
    if (color) {
      const exact = product.variants.find((v) => v.color.toLowerCase() === color.toLowerCase() && v.size === size);
      if (exact) return exact;
    }
    return product.variants.find((v) => v.size === size) || product.variants[0] || null;
  }

  function calculateCouponDiscount(coupon, subtotalCents, shippingCents, items) {
    if (!coupon || !coupon.isActive) return { valid: false, error: 'Coupon is invalid or inactive.' };
    if (coupon.expiresAt && new Date() > new Date(coupon.expiresAt)) return { valid: false, error: 'Coupon has expired.' };
    if (coupon.maxUses !== null && coupon.maxUses !== undefined && coupon.usedCount >= coupon.maxUses) {
      return { valid: false, error: 'Coupon usage limit reached.' };
    }
    if (subtotalCents < (coupon.minOrderCents || 0)) {
      return { valid: false, error: `Minimum order of $${(coupon.minOrderCents / 100).toFixed(2)} required.` };
    }

    let eligibleCents = subtotalCents;
    if (coupon.categoryScope || coupon.productIdScope) {
      eligibleCents = items.reduce((sum, it) => {
        const p = findProductEntity(it.productId);
        if (!p) return sum;
        if (coupon.productIdScope && p.id !== coupon.productIdScope) return sum;
        if (coupon.categoryScope && p.category !== coupon.categoryScope) return sum;
        return sum + it.lineTotalCents;
      }, 0);
      if (eligibleCents <= 0) return { valid: false, error: 'Coupon does not apply to items in your bag.' };
    }

    let discountCents = 0;
    let freeShipping = false;
    if (coupon.type === 'PERCENTAGE') {
      discountCents = Math.min(eligibleCents, Math.round((eligibleCents * coupon.value) / 100));
    } else if (coupon.type === 'FIXED') {
      discountCents = Math.min(eligibleCents, coupon.value);
    } else if (coupon.type === 'FREE_SHIPPING') {
      freeShipping = true;
      discountCents = 0;
    }

    return {
      valid: true,
      code: coupon.code,
      type: coupon.type,
      discountCents,
      freeShipping,
    };
  }

  return {
    disconnect: async () => {},

    // ==================== USERS & ADDRESSES ====================
    async findUserByEmail(email) {
      for (const u of users.values()) {
        if (u.email === email) return { ...u };
      }
      return null;
    },
    async findUserById(id) {
      const u = users.get(id);
      if (!u) return null;
      return {
        id: u.id,
        email: u.email,
        fullName: u.fullName,
        phone: u.phone || '',
        role: u.role,
        isActive: u.isActive,
        marketingConsent: u.marketingConsent,
        createdAt: u.createdAt,
      };
    },
    async createUser({ email, fullName, passwordHash, role = 'CUSTOMER' }) {
      const id = crypto.randomUUID();
      const user = {
        id,
        email,
        fullName,
        phone: '',
        passwordHash,
        role: role === 'ADMIN' ? 'ADMIN' : 'CUSTOMER',
        isActive: true,
        marketingConsent: true,
        createdAt: new Date(),
      };
      users.set(id, user);
      ensureLoyalty(id);
      return this.findUserById(id);
    },
    async updateUserProfile(userId, { fullName, phone, marketingConsent }) {
      const u = users.get(userId);
      if (!u) throw appError('User not found.', 404, 'USER_NOT_FOUND');
      if (fullName !== undefined) u.fullName = fullName;
      if (phone !== undefined) u.phone = phone;
      if (marketingConsent !== undefined) u.marketingConsent = marketingConsent;
      return this.findUserById(userId);
    },
    async updateUserPassword(userId, passwordHash) {
      const u = users.get(userId);
      if (u) u.passwordHash = passwordHash;
    },
    async listAddresses(userId) {
      return [...(addresses.get(userId) || [])];
    },
    async addAddress(userId, data) {
      if (!addresses.has(userId)) addresses.set(userId, []);
      const list = addresses.get(userId);
      if (data.isDefault) list.forEach((a) => (a.isDefault = false));
      const addr = { id: nextAddressId++, userId, ...data, createdAt: new Date() };
      list.push(addr);
      return addr;
    },

    // ==================== PASSWORD RESETS ====================
    async createPasswordReset({ tokenHash, userId, expiresAt }) {
      resets.set(tokenHash, { tokenHash, userId, expiresAt, used: false, createdAt: new Date() });
    },
    async findPasswordReset(tokenHash) {
      return resets.get(tokenHash) || null;
    },
    async markPasswordResetUsed(tokenHash) {
      const r = resets.get(tokenHash);
      if (r) r.used = true;
    },

    // ==================== CATALOG, BRANDS, CATEGORIES, COMPARE ====================
    async listBrands() {
      return [...brands.values()];
    },
    async listCategories() {
      const counts = {};
      for (const p of products.values()) {
        if (!p.isActive) continue;
        const c = p.category.toLowerCase();
        counts[c] = (counts[c] || 0) + 1;
      }
      return Object.entries(counts).map(([slug, count]) => ({ slug, name: slug.toUpperCase(), count }));
    },
    async listProducts({
      category = 'all',
      brand = '',
      search = '',
      size = '',
      color = '',
      minPrice,
      maxPrice,
      inStockOnly = false,
      collection = '',
      sort = 'featured',
      page = 1,
      limit = 24,
      includeInactive = false,
    } = {}) {
      let list = [...products.values()].map((p) => formatProduct(p, reviews.get(p.id) || []));
      if (!includeInactive) list = list.filter((p) => p.isActive);
      if (category && category !== 'all') list = list.filter((p) => p.category === category.toLowerCase());
      if (brand) list = list.filter((p) => p.brandId === brand.toLowerCase() || p.brand.toLowerCase() === brand.toLowerCase());
      if (collection === 'featured') list = list.filter((p) => p.isFeatured);
      if (collection === 'new') list = list.filter((p) => p.isNewArrival);
      if (collection === 'bestsellers') list = list.filter((p) => p.isBestSeller);
      if (collection === 'discounted') list = list.filter((p) => p.discountPercent > 0);
      if (search) {
        const q = search.toLowerCase();
        list = list.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.brand.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q) ||
            p.tag.toLowerCase().includes(q) ||
            p.description.toLowerCase().includes(q)
        );
      }
      if (size) {
        list = list.filter((p) => p.variants.some((v) => v.size === size && v.inStock));
      }
      if (color) {
        const c = color.toLowerCase();
        list = list.filter((p) => p.variants.some((v) => v.color.toLowerCase().includes(c) && v.inStock));
      }
      if (minPrice !== undefined && !Number.isNaN(minPrice)) list = list.filter((p) => p.price >= minPrice);
      if (maxPrice !== undefined && !Number.isNaN(maxPrice)) list = list.filter((p) => p.price <= maxPrice);
      if (inStockOnly) list = list.filter((p) => p.inStock);

      if (sort === 'price-asc') list.sort((a, b) => a.price - b.price);
      else if (sort === 'price-desc') list.sort((a, b) => b.price - a.price);
      else if (sort === 'rating' || sort === 'popular') list.sort((a, b) => b.rating - a.rating);
      else if (sort === 'newest') list.sort((a, b) => Number(b.isNewArrival) - Number(a.isNewArrival));

      const total = list.length;
      const start = (page - 1) * limit;
      return {
        products: list.slice(start, start + limit),
        pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      };
    },

    async findProductBySlugOrId(idOrSlug) {
      const entity = findProductEntity(idOrSlug);
      if (!entity) return null;
      const formatted = formatProduct(entity, reviews.get(entity.id) || []);
      const related = [...products.values()]
        .filter((p) => p.isActive && p.id !== entity.id && (p.category === entity.category || p.isFeatured))
        .slice(0, 4)
        .map((p) => formatProduct(p, reviews.get(p.id) || []));
      const prodReviews = (reviews.get(entity.id) || [])
        .filter((r) => r.isApproved)
        .sort((a, b) => b.createdAt - a.createdAt);
      return { ...formatted, reviews: prodReviews, relatedProducts: related };
    },

    async compareProducts(ids) {
      return ids
        .map((id) => findProductEntity(id))
        .filter((p) => p && p.isActive)
        .map((p) => formatProduct(p, reviews.get(p.id) || []));
    },

    // ==================== PERSISTENT CART (GUEST + AUTH + MERGE) ====================
    _getOrCreateCart({ userId, guestToken }) {
      for (const c of carts.values()) {
        if (userId && c.userId === userId) return c;
        if (!userId && guestToken && c.guestToken === guestToken) return c;
      }
      const cart = {
        id: crypto.randomUUID(),
        userId: userId || null,
        guestToken: userId ? null : guestToken || crypto.randomBytes(16).toString('hex'),
        couponCode: null,
        items: [],
        lastActivityAt: new Date(),
        reminderSentAt: null,
      };
      carts.set(cart.id, cart);
      return cart;
    },

    async getCart({ userId, guestToken }) {
      const cart = this._getOrCreateCart({ userId, guestToken });
      let subtotalCents = 0;
      const enriched = [];
      for (const item of cart.items) {
        const p = findProductEntity(item.productId);
        if (!p || !p.isActive) continue;
        const variant = resolveVariant(p, item.color, item.size);
        const unitPriceCents = variant?.priceOverrideCents ?? p.priceCents;
        const lineTotalCents = unitPriceCents * item.qty;
        subtotalCents += lineTotalCents;
        enriched.push({
          id: item.id,
          productId: p.id,
          slug: p.slug,
          url: `/products/${p.slug}.html`,
          name: p.name,
          image: p.image,
          color: variant ? variant.color : item.color,
          size: item.size,
          sku: variant ? variant.sku : null,
          qty: item.qty,
          maxStock: variant ? Math.max(0, variant.stock - variant.reservedStock) : p.stock,
          unitPrice: unitPriceCents / 100,
          lineTotal: lineTotalCents / 100,
        });
      }
      const shippingCents = subtotalCents === 0 || subtotalCents >= 15000 ? 0 : 1200;
      return {
        id: cart.id,
        guestToken: cart.guestToken,
        items: enriched,
        itemCount: enriched.reduce((s, i) => s + i.qty, 0),
        subtotal: subtotalCents / 100,
        estimatedShipping: shippingCents / 100,
        total: (subtotalCents + shippingCents) / 100,
        freeShippingThreshold: 150,
      };
    },

    async addCartItem({ userId, guestToken }, { productId, color, size, qty }) {
      const p = findProductEntity(productId);
      if (!p || !p.isActive) throw appError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
      const variant = resolveVariant(p, color, size);
      if (!variant) throw appError('Selected size/color variant is unavailable.', 400, 'VARIANT_UNAVAILABLE');
      const available = Math.max(0, variant.stock - variant.reservedStock);
      if (available <= 0) throw appError('Selected variant is out of stock.', 409, 'OUT_OF_STOCK');

      const cart = this._getOrCreateCart({ userId, guestToken });
      const existing = cart.items.find(
        (i) => i.productId === p.id && i.color === variant.color && i.size === variant.size
      );
      const nextQty = (existing ? existing.qty : 0) + qty;
      if (nextQty > available) {
        throw appError(`Only ${available} unit(s) available in stock for this variant.`, 409, 'INSUFFICIENT_STOCK');
      }
      if (existing) {
        existing.qty = nextQty;
      } else {
        cart.items.push({
          id: nextCartItemId++,
          productId: p.id,
          variantId: variant.id,
          color: variant.color,
          size: variant.size,
          qty,
        });
      }
      cart.lastActivityAt = new Date();
      return this.getCart({ userId, guestToken: cart.guestToken });
    },

    async updateCartItem({ userId, guestToken }, itemId, qty) {
      const cart = this._getOrCreateCart({ userId, guestToken });
      const idx = cart.items.findIndex((i) => i.id === itemId);
      if (idx === -1) throw appError('Cart item not found.', 404, 'CART_ITEM_NOT_FOUND');

      if (qty <= 0) {
        cart.items.splice(idx, 1);
      } else {
        const item = cart.items[idx];
        const p = findProductEntity(item.productId);
        const variant = resolveVariant(p, item.color, item.size);
        const available = variant ? Math.max(0, variant.stock - variant.reservedStock) : 0;
        if (qty > available) {
          throw appError(`Only ${available} unit(s) available in stock.`, 409, 'INSUFFICIENT_STOCK');
        }
        item.qty = qty;
      }
      cart.lastActivityAt = new Date();
      return this.getCart({ userId, guestToken: cart.guestToken });
    },

    async removeCartItem({ userId, guestToken }, itemId) {
      const cart = this._getOrCreateCart({ userId, guestToken });
      cart.items = cart.items.filter((i) => i.id !== itemId);
      cart.lastActivityAt = new Date();
      return this.getCart({ userId, guestToken: cart.guestToken });
    },

    async clearCart({ userId, guestToken }) {
      const cart = this._getOrCreateCart({ userId, guestToken });
      cart.items = [];
      cart.lastActivityAt = new Date();
    },

    async mergeGuestCartToUser(guestToken, userId) {
      if (!guestToken || !userId) return;
      let guestCart = null;
      for (const c of carts.values()) {
        if (c.guestToken === guestToken) {
          guestCart = c;
          break;
        }
      }
      if (!guestCart || guestCart.items.length === 0) return;
      for (const item of guestCart.items) {
        try {
          await this.addCartItem({ userId }, item);
        } catch {
          // Skip out-of-stock items during merge
        }
      }
      carts.delete(guestCart.id);
    },

    // ==================== COUPONS & SHIPPING ZONES ====================
    async listShippingZones() {
      return [...shippingZones.values()]
        .filter((z) => z.isActive)
        .map((z) => ({
          id: z.id,
          governorate: z.governorate,
          zoneName: z.zoneName,
          fee: z.feeCents / 100,
          freeThreshold: z.freeThresholdCents / 100,
          estimatedDays: z.estimatedDays,
        }));
    },

    async validateCoupon(code, subtotalCents, items = []) {
      const c = coupons.get(String(code || '').trim().toUpperCase());
      return calculateCouponDiscount(c, subtotalCents, 0, items);
    },

    // ==================== CHECKOUT, PAYMENTS & ORDERS ====================
    async createCheckoutOrder({ userId, guestEmail, customerName, customerPhone, shippingAddress, paymentMethod, couponCode, redeemLoyaltyPoints, items }) {
      // 1. Resolve shipping zone
      const zone = shippingZones.get(shippingAddress.governorate) || shippingZones.get('Cairo');
      const resolvedItems = [];
      let subtotalCents = 0;

      // 2. Validate & atomically check variant inventory
      for (const reqItem of items) {
        const p = findProductEntity(reqItem.productId);
        if (!p || !p.isActive) throw appError(`Product not found: ${reqItem.productId}`, 400, 'PRODUCT_NOT_FOUND');
        const variant = resolveVariant(p, reqItem.color, reqItem.size);
        if (!variant) throw appError(`Variant unavailable for ${p.name} (${reqItem.size}).`, 400, 'VARIANT_UNAVAILABLE');
        const available = Math.max(0, variant.stock - variant.reservedStock);
        if (reqItem.qty > available) {
          throw appError(`Insufficient stock for ${p.name} (${variant.color}, ${variant.size}). Available: ${available}.`, 409, 'INSUFFICIENT_STOCK');
        }
        const unitPriceCents = variant.priceOverrideCents ?? p.priceCents;
        const lineTotalCents = unitPriceCents * reqItem.qty;
        subtotalCents += lineTotalCents;
        resolvedItems.push({
          productId: p.id,
          variantId: variant.id,
          productName: p.name,
          name: p.name,
          color: variant.color,
          size: variant.size,
          qty: reqItem.qty,
          unitPriceCents,
          lineTotalCents,
          unitPrice: unitPriceCents / 100,
          lineTotal: lineTotalCents / 100,
        });
      }

      // 3. Shipping fee & Coupon calculation on server
      let shippingCents = subtotalCents >= zone.freeThresholdCents ? 0 : zone.feeCents;
      let discountCents = 0;
      let appliedCoupon = null;
      if (couponCode) {
        const cObj = coupons.get(couponCode.trim().toUpperCase());
        const cRes = calculateCouponDiscount(cObj, subtotalCents, shippingCents, resolvedItems);
        if (!cRes.valid) throw appError(cRes.error, 400, 'INVALID_COUPON');
        discountCents = cRes.discountCents;
        if (cRes.freeShipping) shippingCents = 0;
        appliedCoupon = cObj;
      }

      // 4. Loyalty redemption (100 points = $1.00)
      let loyaltyDiscountCents = 0;
      let pointsToDeduct = 0;
      if (userId && redeemLoyaltyPoints > 0) {
        const acct = ensureLoyalty(userId);
        if (redeemLoyaltyPoints > acct.points) {
          throw appError('Insufficient loyalty points.', 400, 'INSUFFICIENT_POINTS');
        }
        pointsToDeduct = redeemLoyaltyPoints;
        loyaltyDiscountCents = Math.min(subtotalCents - discountCents, redeemLoyaltyPoints);
      }

      const totalCents = Math.max(0, subtotalCents - discountCents - loyaltyDiscountCents + shippingCents);

      // 5. Commit stock deductions & inventory movements atomically
      const orderId = nextOrderId++;
      const orderNumber = `ADI-2026-${String(orderId).padStart(4, '0')}`;
      for (const it of resolvedItems) {
        const variant = variantsById.get(it.variantId);
        variant.stock -= it.qty;
        inventoryMovements.push({
          variantId: variant.id,
          delta: -it.qty,
          reason: 'ORDER_PLACED',
          referenceId: orderNumber,
          createdAt: new Date(),
        });
      }
      if (appliedCoupon) appliedCoupon.usedCount += 1;
      if (userId && pointsToDeduct > 0) {
        const acct = ensureLoyalty(userId);
        acct.points -= pointsToDeduct;
        acct.transactions.unshift({
          points: -pointsToDeduct,
          reason: `Redeemed on ${orderNumber}`,
          orderId,
          createdAt: new Date(),
        });
      }

      const order = {
        id: orderId,
        orderNumber,
        userId: userId || null,
        guestEmail: guestEmail || null,
        customerName,
        customerPhone,
        shippingAddress,
        paymentMethod,
        paymentStatus: 'PENDING',
        couponCode: appliedCoupon ? appliedCoupon.code : null,
        discount: discountCents / 100,
        loyaltyDiscount: loyaltyDiscountCents / 100,
        subtotal: subtotalCents / 100,
        shipping: shippingCents / 100,
        total: totalCents / 100,
        status: paymentMethod === 'COD' ? 'CONFIRMED' : 'PENDING',
        trackingNote: `Estimated delivery: ${zone.estimatedDays}`,
        loyaltyAwarded: false,
        items: resolvedItems,
        createdAt: new Date(),
      };
      orders.set(orderId, order);

      // 6. Initialize Payment Record (server-side; never auto-paid for card payments!)
      const payment = {
        id: crypto.randomUUID(),
        orderId,
        orderNumber,
        provider: paymentMethod === 'COD' ? 'cod' : 'paymob',
        method: paymentMethod,
        status: 'PENDING',
        amountCents: totalCents,
        providerRef: `PAY-${orderNumber}`,
        idempotencyKey: `idem-${orderNumber}`,
        createdAt: new Date(),
      };
      payments.set(payment.idempotencyKey, payment);

      if (userId) {
        pushNotification(
          userId,
          'ORDER_CONFIRMED',
          `Order ${orderNumber} placed`,
          `Your order totaling $${order.total.toFixed(2)} has been received.`
        );
      }

      return { order, payment };
    },

    async processPaymentWebhook({ orderNumber, providerRef, status, idempotencyKey }) {
      let targetOrder = null;
      for (const o of orders.values()) {
        if (o.orderNumber === orderNumber) {
          targetOrder = o;
          break;
        }
      }
      if (!targetOrder) throw appError('Order not found for payment webhook.', 404, 'ORDER_NOT_FOUND');

      const existing = payments.get(idempotencyKey);
      if (existing && existing.webhookProcessed) {
        return { duplicate: true, order: targetOrder };
      }

      const payment = existing || {
        id: crypto.randomUUID(),
        orderId: targetOrder.id,
        providerRef,
        idempotencyKey,
      };
      payment.status = status;
      payment.webhookProcessed = true;
      payments.set(idempotencyKey, payment);

      targetOrder.paymentStatus = status;
      if (status === 'PAID' && targetOrder.status === 'PENDING') {
        targetOrder.status = 'CONFIRMED';
      } else if (status === 'FAILED') {
        targetOrder.status = 'CANCELLED';
        // Release reserved/deducted stock back to variants
        for (const it of targetOrder.items) {
          const v = variantsById.get(it.variantId);
          if (v) v.stock += it.qty;
        }
      }
      return { duplicate: false, order: targetOrder };
    },

    async listOrdersForUser(userId) {
      return [...orders.values()]
        .filter((o) => o.userId === userId)
        .sort((a, b) => b.createdAt - a.createdAt);
    },

    async findOrderForUser(orderId, userId) {
      const o = orders.get(orderId);
      if (!o || o.userId !== userId) return null;
      return { ...o };
    },

    async trackOrderByNumber(orderNumber) {
      for (const o of orders.values()) {
        if (o.orderNumber.toUpperCase() === String(orderNumber || '').trim().toUpperCase()) {
          return {
            orderNumber: o.orderNumber,
            status: o.status,
            paymentMethod: o.paymentMethod,
            paymentStatus: o.paymentStatus,
            trackingNote: o.trackingNote,
            total: o.total,
            itemCount: o.items.reduce((s, i) => s + i.qty, 0),
            createdAt: o.createdAt,
          };
        }
      }
      return null;
    },

    async cancelOrderForUser(orderId, userId) {
      const o = orders.get(orderId);
      if (!o || o.userId !== userId) return false;
      if (!['PENDING', 'CONFIRMED'].includes(o.status)) {
        throw appError('Order can no longer be cancelled after processing.', 400, 'ORDER_NOT_CANCELLABLE');
      }
      o.status = 'CANCELLED';
      for (const it of o.items) {
        const v = variantsById.get(it.variantId);
        if (v) {
          v.stock += it.qty;
          inventoryMovements.push({
            variantId: v.id,
            delta: it.qty,
            reason: 'ORDER_CANCELLED',
            referenceId: o.orderNumber,
            createdAt: new Date(),
          });
        }
      }
      return true;
    },

    // ==================== REVIEWS ====================
    async createReview(userId, productId, { rating, title, comment }) {
      const p = findProductEntity(productId);
      if (!p) throw appError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
      if (!reviews.has(p.id)) reviews.set(p.id, []);
      const list = reviews.get(p.id);
      if (list.some((r) => r.userId === userId)) {
        throw appError('You have already reviewed this product.', 409, 'DUPLICATE_REVIEW');
      }

      const verifiedPurchase = [...orders.values()].some(
        (o) =>
          o.userId === userId &&
          !['CANCELLED', 'REFUNDED'].includes(o.status) &&
          o.items.some((i) => i.productId === p.id)
      );
      const user = users.get(userId);
      const review = {
        id: nextReviewId++,
        productId: p.id,
        userId,
        authorName: user ? user.fullName : 'Customer',
        rating,
        title,
        comment,
        verifiedPurchase,
        isApproved: true,
        createdAt: new Date(),
      };
      list.unshift(review);
      return review;
    },

    // ==================== RETURNS & EXCHANGES ====================
    async createReturnRequest(userId, orderId, data) {
      const o = orders.get(orderId);
      if (!o || o.userId !== userId) throw appError('Order not found.', 404, 'ORDER_NOT_FOUND');
      const reqRecord = {
        id: nextReturnId++,
        orderId: o.id,
        orderNumber: o.orderNumber,
        userId,
        type: data.type,
        reason: data.reason,
        details: data.details || '',
        requestedSize: data.requestedSize || null,
        requestedColor: data.requestedColor || null,
        status: 'PENDING',
        adminNote: null,
        createdAt: new Date(),
      };
      returnRequests.set(reqRecord.id, reqRecord);
      return reqRecord;
    },

    async listReturnsForUser(userId) {
      return [...returnRequests.values()].filter((r) => r.userId === userId);
    },

    // ==================== LOYALTY & NOTIFICATIONS ====================
    async getLoyaltyForUser(userId) {
      return ensureLoyalty(userId);
    },

    async listNotificationsForUser(userId) {
      return [...(notifications.get(userId) || [])];
    },

    // ==================== WISHLIST & NEWSLETTER ====================
    async listWishlistForUser(userId) {
      return [...(wishlists.get(userId) || [])];
    },
    async toggleWishlistForUser(userId, productId) {
      if (!findProductEntity(productId)) throw appError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
      if (!wishlists.has(userId)) wishlists.set(userId, new Set());
      const set = wishlists.get(userId);
      if (set.has(productId)) {
        set.delete(productId);
        return { saved: false };
      }
      set.add(productId);
      return { saved: true };
    },
    async subscribeNewsletter(email) {
      newsletter.add(email);
    },

    // ==================== ADMIN (RBAC PROTECTED) ====================
    async getAdminOverview() {
      const allOrders = [...orders.values()].sort((a, b) => b.createdAt - a.createdAt);
      const totalRevenue = allOrders
        .filter((o) => !['CANCELLED', 'REFUNDED'].includes(o.status))
        .reduce((s, o) => s + o.total, 0);
      const pendingOrders = allOrders.filter((o) => ['PENDING', 'CONFIRMED', 'PROCESSING'].includes(o.status)).length;
      const completedOrders = allOrders.filter((o) => o.status === 'DELIVERED').length;

      const lowStockAlerts = [];
      for (const p of products.values()) {
        for (const v of p.variants) {
          if (v.stock <= 3) {
            lowStockAlerts.push({ productId: p.id, productName: p.name, sku: v.sku, color: v.color, size: v.size, stock: v.stock });
          }
        }
      }

      return {
        totalUsers: users.size,
        totalProducts: [...products.values()].filter((p) => p.isActive).length,
        totalOrders: allOrders.length,
        pendingOrders,
        completedOrders,
        totalRevenue,
        lowStockAlerts,
        recentOrders: allOrders.slice(0, 50).map((o) => ({
          ...o,
          userEmail: (o.userId && users.get(o.userId)?.email) || o.guestEmail || 'guest',
        })),
        recentAuditLogs: auditLogs.slice(0, 50),
      };
    },

    async listAllUsers() {
      return [...users.values()].map((u) => ({
        id: u.id,
        email: u.email,
        fullName: u.fullName,
        role: u.role,
        isActive: u.isActive,
        createdAt: u.createdAt,
      }));
    },

    async updateUserAdmin(userId, data) {
      const u = users.get(userId);
      if (!u) throw appError('User not found.', 404, 'USER_NOT_FOUND');
      if (data.role !== undefined) u.role = data.role;
      if (data.isActive !== undefined) u.isActive = data.isActive;
      return this.findUserById(userId);
    },

    async createProductAdmin(data) {
      if (products.has(data.id)) throw appError('Product ID already exists.', 409, 'DUPLICATE_PRODUCT');
      const priceCents = Math.round(data.price * 100);
      const origCents = Math.round((data.originalPrice || data.price) * 100);
      const discountPercent = origCents > priceCents ? Math.round(((origCents - priceCents) / origCents) * 100) : 0;
      const pVariants = (data.sizes || ['US 9']).map((sz, i) => {
        const rec = {
          id: nextVariantId++,
          productId: data.id,
          sku: `${data.id.toUpperCase()}-STD-${sz.replace(/\s+/g, '')}-${i}`,
          color: 'Standard',
          colorHex: (data.swatches && data.swatches[0]) || '#000000',
          size: sz,
          stock: Math.max(1, Math.floor((data.stock || 20) / (data.sizes?.length || 1))),
          reservedStock: 0,
          isActive: true,
        };
        variantsById.set(rec.id, rec);
        return rec;
      });
      const entity = {
        ...data,
        slug: data.id,
        brandId: 'adidas',
        brandName: 'adidas',
        originalPriceCents: origCents,
        priceCents,
        discountPercent,
        images: [{ url: data.image, altText: data.name, sortOrder: 0 }],
        specifications: data.specifications || {},
        isActive: true,
        variants: pVariants,
      };
      products.set(data.id, entity);
      return formatProduct(entity, []);
    },

    async updateProductAdmin(id, data) {
      const p = products.get(id);
      if (!p) throw appError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
      Object.assign(p, data);
      if (data.price !== undefined) p.priceCents = Math.round(data.price * 100);
      return formatProduct(p, reviews.get(p.id) || []);
    },

    async deleteProductAdmin(id) {
      const p = products.get(id);
      if (!p) throw appError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
      p.isActive = false;
      return true;
    },

    async updateOrderStatusAdmin(orderId, status) {
      const o = orders.get(orderId);
      if (!o) throw appError('Order not found.', 404, 'ORDER_NOT_FOUND');
      o.status = status;

      // Award loyalty points once when an order is DELIVERED
      if (status === 'DELIVERED' && o.userId && !o.loyaltyAwarded) {
        const ptsPerDollar = Number(settings.get('loyalty_points_per_dollar') || 10);
        const earned = Math.floor(o.total * ptsPerDollar);
        const acct = ensureLoyalty(o.userId);
        acct.points += earned;
        acct.tier = acct.points >= 5000 ? 'LEVEL 3' : acct.points >= 1500 ? 'LEVEL 2' : 'LEVEL 1';
        acct.transactions.unshift({
          points: earned,
          reason: `Earned from ${o.orderNumber}`,
          orderId: o.id,
          createdAt: new Date(),
        });
        o.loyaltyAwarded = true;
        pushNotification(o.userId, 'LOYALTY_EARNED', `+${earned} adiClub points!`, `Order ${o.orderNumber} delivered.`);
      }
      return { ...o, userEmail: (o.userId && users.get(o.userId)?.email) || o.guestEmail || 'guest' };
    },

    async listReturnsAdmin() {
      return [...returnRequests.values()];
    },

    async updateReturnAdmin(returnId, { status, adminNote }) {
      const r = returnRequests.get(returnId);
      if (!r) throw appError('Return request not found.', 404, 'RETURN_NOT_FOUND');
      r.status = status;
      if (adminNote) r.adminNote = adminNote;
      if (status === 'APPROVED' || status === 'REFUNDED') {
        const o = orders.get(r.orderId);
        if (o) {
          o.status = status === 'REFUNDED' ? 'REFUNDED' : 'RETURNED';
          for (const it of o.items) {
            const v = variantsById.get(it.variantId);
            if (v) v.stock += it.qty;
          }
        }
      }
      return r;
    },

    async listCouponsAdmin() {
      return [...coupons.values()];
    },

    async createCouponAdmin(data) {
      const code = data.code.toUpperCase();
      if (coupons.has(code)) throw appError('Coupon code already exists.', 409, 'DUPLICATE_COUPON');
      const rec = { id: coupons.size + 1, usedCount: 0, isActive: true, ...data, code };
      coupons.set(code, rec);
      return rec;
    },

    async listAbandonedCartsAdmin() {
      const result = [];
      for (const c of carts.values()) {
        if (c.items.length > 0) {
          const u = c.userId ? users.get(c.userId) : null;
          if (u && !u.marketingConsent) continue;
          result.push({
            cartId: c.id,
            userEmail: u ? u.email : 'guest',
            itemCount: c.items.reduce((s, i) => s + i.qty, 0),
            lastActivityAt: c.lastActivityAt,
            reminderSentAt: c.reminderSentAt,
          });
        }
      }
      return result;
    },

    async sendAbandonedCartReminderAdmin(cartId) {
      const c = carts.get(cartId);
      if (!c) throw appError('Cart not found.', 404, 'CART_NOT_FOUND');
      if (c.reminderSentAt) throw appError('Reminder already sent for this cart.', 409, 'REMINDER_ALREADY_SENT');
      c.reminderSentAt = new Date();
      if (c.userId) {
        pushNotification(c.userId, 'ABANDONED_CART', 'Still thinking it over?', 'Your Adidas gear is waiting in your bag.');
      }
      return { cartId: c.id, reminderSentAt: c.reminderSentAt };
    },

    async getSettingsAdmin() {
      return Object.fromEntries(settings.entries());
    },

    async updateSettingAdmin(key, value) {
      settings.set(key, String(value));
      return { key, value: String(value) };
    },

    async logAudit(eventType, userId, ipAddress, details) {
      auditLogs.unshift({
        id: nextAuditId++,
        eventType,
        userId: userId || null,
        ipAddress: String(ipAddress || 'unknown'),
        details: String(details || ''),
        createdAt: new Date(),
      });
    },
  };
}

module.exports = { createMemoryRepository };
