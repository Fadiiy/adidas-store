'use strict';

const crypto = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const { appError } = require('../utils/response');

function formatProduct(p) {
  if (!p) return null;
  const variants = (p.variants || []).map((v) => {
    const avail = Math.max(0, v.stock - (v.reservedStock || 0));
    return {
      id: v.id,
      sku: v.sku,
      color: v.color,
      colorHex: v.colorHex,
      size: v.size,
      price: (v.priceOverrideCents ?? p.priceCents) / 100,
      stock: v.stock,
      availableStock: avail,
      inStock: avail > 0,
    };
  });
  const totalStock = variants.length > 0 ? variants.reduce((s, v) => s + v.availableStock, 0) : p.stock;
  const approvedReviews = (p.reviews || []).filter((r) => r.isApproved);
  const avgRating =
    approvedReviews.length > 0
      ? Number((approvedReviews.reduce((s, r) => s + r.rating, 0) / approvedReviews.length).toFixed(1))
      : p.rating;

  return {
    id: p.id,
    slug: p.slug || p.id,
    url: `/products/${p.slug || p.id}`,
    name: p.name,
    brandId: p.brandId,
    brand: p.brand ? p.brand.name : 'adidas',
    category: p.category.toLowerCase(),
    originalPrice: (p.originalPriceCents || p.priceCents) / 100,
    price: p.priceCents / 100,
    discountPercent: p.discountPercent || 0,
    rating: avgRating,
    reviewCount: approvedReviews.length || p.reviewCount || 0,
    tag: p.tag,
    image: p.image,
    images:
      p.images && p.images.length > 0
        ? p.images
        : [{ url: p.image, altText: p.name, sortOrder: 0 }],
    swatches: p.swatches,
    sizes: p.sizes,
    description: p.description,
    specifications: p.specifications || {},
    stock: totalStock,
    inStock: totalStock > 0,
    isFeatured: Boolean(p.isFeatured),
    isNewArrival: Boolean(p.isNewArrival),
    isBestSeller: Boolean(p.isBestSeller),
    isActive: p.isActive,
    variants,
  };
}

function formatOrder(o) {
  if (!o) return null;
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    userId: o.userId,
    guestEmail: o.guestEmail,
    userEmail: o.user ? o.user.email : o.guestEmail || 'guest',
    customerName: o.customerName,
    customerPhone: o.customerPhone,
    shippingAddress: o.shippingAddressJson,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    couponCode: o.couponCode,
    discount: (o.discountCents || 0) / 100,
    loyaltyDiscount: (o.loyaltyDiscountCents || 0) / 100,
    subtotal: o.subtotalCents / 100,
    shipping: o.shippingCents / 100,
    total: o.totalCents / 100,
    status: o.status,
    trackingNote: o.trackingNote,
    loyaltyAwarded: Boolean(o.loyaltyAwarded),
    createdAt: o.createdAt,
    items: (o.items || []).map((it) => ({
      productId: it.productId,
      variantId: it.variantId,
      name: it.productName,
      color: it.color,
      size: it.size,
      qty: it.qty,
      unitPrice: it.unitPriceCents / 100,
      lineTotal: it.lineTotalCents / 100,
    })),
  };
}

function calculateCoupon(coupon, subtotalCents, items) {
  if (!coupon || !coupon.isActive) return { valid: false, error: 'Coupon is invalid or inactive.' };
  if (coupon.expiresAt && new Date() > new Date(coupon.expiresAt)) return { valid: false, error: 'Coupon has expired.' };
  if (coupon.maxUses !== null && coupon.maxUses !== undefined && coupon.usedCount >= coupon.maxUses) {
    return { valid: false, error: 'Coupon usage limit reached.' };
  }
  if (subtotalCents < (coupon.minOrderCents || 0)) {
    return { valid: false, error: `Minimum order of $${(coupon.minOrderCents / 100).toFixed(2)} required.` };
  }
  let discountCents = 0;
  let freeShipping = false;
  if (coupon.type === 'PERCENTAGE') {
    discountCents = Math.min(subtotalCents, Math.round((subtotalCents * coupon.value) / 100));
  } else if (coupon.type === 'FIXED') {
    discountCents = Math.min(subtotalCents, coupon.value);
  } else if (coupon.type === 'FREE_SHIPPING') {
    freeShipping = true;
  }
  return { valid: true, code: coupon.code, type: coupon.type, discountCents, freeShipping };
}

function createPrismaRepository(config) {
  const prisma = new PrismaClient({
    datasources: config.databaseUrl ? { db: { url: config.databaseUrl } } : undefined,
    log: config.isProduction ? ['error'] : ['warn', 'error'],
  });

  const productInclude = {
    brand: true,
    images: { orderBy: { sortOrder: 'asc' } },
    variants: { where: { isActive: true }, orderBy: { id: 'asc' } },
  };

  async function resolveVariant(tx, productId, color, size) {
    if (color) {
      const exact = await tx.productVariant.findFirst({
        where: { productId, color: { equals: color, mode: 'insensitive' }, size, isActive: true },
      });
      if (exact) return exact;
    }
    return tx.productVariant.findFirst({ where: { productId, size, isActive: true } });
  }

  async function getOrCreateCart({ userId, guestToken }) {
    if (userId) {
      return prisma.cart.upsert({
        where: { userId },
        update: {},
        create: { userId },
        include: { items: { include: { product: true, variant: true } } },
      });
    }
    const token = guestToken || crypto.randomBytes(16).toString('hex');
    return prisma.cart.upsert({
      where: { guestToken: token },
      update: {},
      create: { guestToken: token },
      include: { items: { include: { product: true, variant: true } } },
    });
  }

  return {
    prisma,
    disconnect: () => prisma.$disconnect(),

    // ==================== USERS & ADDRESSES ====================
    findUserByEmail: (email) => prisma.user.findUnique({ where: { email } }),
    findUserById: (id) =>
      prisma.user.findUnique({
        where: { id },
        select: { id: true, email: true, fullName: true, phone: true, role: true, isActive: true, marketingConsent: true, createdAt: true },
      }),
    async createUser({ email, fullName, passwordHash, role = 'CUSTOMER' }) {
      const user = await prisma.user.create({
        data: {
          email,
          fullName,
          passwordHash,
          role: role === 'ADMIN' ? 'ADMIN' : 'CUSTOMER',
          loyaltyAccount: { create: { points: 0, tier: 'LEVEL 1' } },
        },
        select: { id: true, email: true, fullName: true, phone: true, role: true, isActive: true, marketingConsent: true, createdAt: true },
      });
      return user;
    },
    updateUserProfile: (userId, data) =>
      prisma.user.update({
        where: { id: userId },
        data,
        select: { id: true, email: true, fullName: true, phone: true, role: true, isActive: true, marketingConsent: true, createdAt: true },
      }),
    updateUserPassword: (userId, passwordHash) =>
      prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
    listAddresses: (userId) => prisma.address.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } }),
    addAddress: (userId, data) => prisma.address.create({ data: { userId, ...data } }),

    // ==================== PASSWORD RESETS ====================
    createPasswordReset: ({ tokenHash, userId, expiresAt }) =>
      prisma.passwordResetToken.create({ data: { tokenHash, userId, expiresAt } }),
    findPasswordReset: (tokenHash) => prisma.passwordResetToken.findUnique({ where: { tokenHash } }),
    markPasswordResetUsed: (tokenHash) =>
      prisma.passwordResetToken.update({ where: { tokenHash }, data: { used: true } }),

    // ==================== CATALOG, BRANDS, CATEGORIES, COMPARE ====================
    listBrands: () => prisma.brand.findMany({ orderBy: { name: 'asc' } }),
    async listCategories() {
      const grouped = await prisma.product.groupBy({
        by: ['category'],
        where: { isActive: true },
        _count: { _all: true },
      });
      return grouped.map((g) => ({ slug: g.category.toLowerCase(), name: g.category, count: g._count._all }));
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
      const where = {};
      if (!includeInactive) where.isActive = true;
      if (category && category !== 'all') where.category = category.toUpperCase();
      if (brand) where.brandId = brand.toLowerCase();
      if (collection === 'featured') where.isFeatured = true;
      if (collection === 'new') where.isNewArrival = true;
      if (collection === 'bestsellers') where.isBestSeller = true;
      if (collection === 'discounted') where.discountPercent = { gt: 0 };
      if (search) {
        where.OR = [
          { name: { contains: search, mode: 'insensitive' } },
          { tag: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
        ];
      }
      if (minPrice !== undefined || maxPrice !== undefined) {
        where.priceCents = {};
        if (minPrice !== undefined) where.priceCents.gte = Math.round(minPrice * 100);
        if (maxPrice !== undefined) where.priceCents.lte = Math.round(maxPrice * 100);
      }
      if (size || color || inStockOnly) {
        where.variants = {
          some: {
            isActive: true,
            ...(size ? { size } : {}),
            ...(color ? { color: { contains: color, mode: 'insensitive' } } : {}),
            ...(inStockOnly ? { stock: { gt: 0 } } : {}),
          },
        };
      }

      let orderBy = { createdAt: 'asc' };
      if (sort === 'price-asc') orderBy = { priceCents: 'asc' };
      else if (sort === 'price-desc') orderBy = { priceCents: 'desc' };
      else if (sort === 'rating' || sort === 'popular') orderBy = { rating: 'desc' };
      else if (sort === 'newest') orderBy = { createdAt: 'desc' };

      const [total, rows] = await Promise.all([
        prisma.product.count({ where }),
        prisma.product.findMany({
          where,
          include: productInclude,
          orderBy,
          skip: (page - 1) * limit,
          take: limit,
        }),
      ]);

      return {
        products: rows.map(formatProduct),
        pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      };
    },

    async findProductBySlugOrId(idOrSlug) {
      const row = await prisma.product.findFirst({
        where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
        include: {
          ...productInclude,
          reviews: {
            where: { isApproved: true },
            orderBy: { createdAt: 'desc' },
            include: { user: { select: { fullName: true } } },
          },
        },
      });
      if (!row) return null;
      const relatedRows = await prisma.product.findMany({
        where: { isActive: true, id: { not: row.id }, OR: [{ category: row.category }, { isFeatured: true }] },
        include: productInclude,
        take: 4,
      });
      const formatted = formatProduct(row);
      return {
        ...formatted,
        reviews: (row.reviews || []).map((r) => ({
          id: r.id,
          productId: r.productId,
          authorName: r.user ? r.user.fullName : 'Customer',
          rating: r.rating,
          title: r.title,
          comment: r.comment,
          verifiedPurchase: r.verifiedPurchase,
          createdAt: r.createdAt,
        })),
        relatedProducts: relatedRows.map(formatProduct),
      };
    },

    async compareProducts(ids) {
      if (!ids.length) return [];
      const rows = await prisma.product.findMany({
        where: { id: { in: ids }, isActive: true },
        include: productInclude,
      });
      return rows.map(formatProduct);
    },

    // ==================== PERSISTENT CART ====================
    async getCart(ctx) {
      const cart = await getOrCreateCart(ctx);
      let subtotalCents = 0;
      const items = [];
      for (const ci of cart.items) {
        if (!ci.product || !ci.product.isActive) continue;
        const unitPriceCents = ci.variant?.priceOverrideCents ?? ci.product.priceCents;
        const lineTotalCents = unitPriceCents * ci.qty;
        subtotalCents += lineTotalCents;
        items.push({
          id: ci.id,
          productId: ci.productId,
          slug: ci.product.slug,
          url: `/products/${ci.product.slug}`,
          name: ci.product.name,
          image: ci.product.image,
          color: ci.color,
          size: ci.size,
          sku: ci.variant ? ci.variant.sku : null,
          qty: ci.qty,
          maxStock: ci.variant ? Math.max(0, ci.variant.stock - ci.variant.reservedStock) : ci.product.stock,
          unitPrice: unitPriceCents / 100,
          lineTotal: lineTotalCents / 100,
        });
      }
      const shippingCents = subtotalCents === 0 || subtotalCents >= 15000 ? 0 : 1200;
      return {
        id: cart.id,
        guestToken: cart.guestToken,
        items,
        itemCount: items.reduce((s, i) => s + i.qty, 0),
        subtotal: subtotalCents / 100,
        estimatedShipping: shippingCents / 100,
        total: (subtotalCents + shippingCents) / 100,
        freeShippingThreshold: 150,
      };
    },

    async addCartItem(ctx, { productId, color, size, qty }) {
      const product = await prisma.product.findUnique({ where: { id: productId } });
      if (!product || !product.isActive) throw appError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
      const variant = await resolveVariant(prisma, product.id, color, size);
      if (!variant) throw appError('Selected size/color variant is unavailable.', 400, 'VARIANT_UNAVAILABLE');
      const available = Math.max(0, variant.stock - variant.reservedStock);
      if (available <= 0) throw appError('Selected variant is out of stock.', 409, 'OUT_OF_STOCK');

      const cart = await getOrCreateCart(ctx);
      const existing = await prisma.cartItem.findUnique({
        where: { cartId_productId_color_size: { cartId: cart.id, productId: product.id, color: variant.color, size: variant.size } },
      });
      const nextQty = (existing ? existing.qty : 0) + qty;
      if (nextQty > available) throw appError(`Only ${available} unit(s) available in stock.`, 409, 'INSUFFICIENT_STOCK');

      if (existing) {
        await prisma.cartItem.update({ where: { id: existing.id }, data: { qty: nextQty } });
      } else {
        await prisma.cartItem.create({
          data: { cartId: cart.id, productId: product.id, variantId: variant.id, color: variant.color, size: variant.size, qty },
        });
      }
      await prisma.cart.update({ where: { id: cart.id }, data: { lastActivityAt: new Date() } });
      return this.getCart(ctx);
    },

    async updateCartItem(ctx, itemId, qty) {
      const cart = await getOrCreateCart(ctx);
      const existing = await prisma.cartItem.findFirst({ where: { id: itemId, cartId: cart.id }, include: { variant: true } });
      if (!existing) throw appError('Cart item not found.', 404, 'CART_ITEM_NOT_FOUND');

      if (qty <= 0) {
        await prisma.cartItem.delete({ where: { id: existing.id } });
      } else {
        const avail = existing.variant ? Math.max(0, existing.variant.stock - existing.variant.reservedStock) : 0;
        if (qty > avail) throw appError(`Only ${avail} unit(s) available in stock.`, 409, 'INSUFFICIENT_STOCK');
        await prisma.cartItem.update({ where: { id: existing.id }, data: { qty } });
      }
      await prisma.cart.update({ where: { id: cart.id }, data: { lastActivityAt: new Date() } });
      return this.getCart(ctx);
    },

    async removeCartItem(ctx, itemId) {
      const cart = await getOrCreateCart(ctx);
      await prisma.cartItem.deleteMany({ where: { id: itemId, cartId: cart.id } });
      await prisma.cart.update({ where: { id: cart.id }, data: { lastActivityAt: new Date() } });
      return this.getCart(ctx);
    },

    async clearCart(ctx) {
      const cart = await getOrCreateCart(ctx);
      await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
    },

    async mergeGuestCartToUser(guestToken, userId) {
      if (!guestToken || !userId) return;
      const guestCart = await prisma.cart.findUnique({ where: { guestToken }, include: { items: true } });
      if (!guestCart || guestCart.items.length === 0) return;
      for (const it of guestCart.items) {
        try {
          await this.addCartItem({ userId }, { productId: it.productId, color: it.color, size: it.size, qty: it.qty });
        } catch {
          // skip unavailable variants
        }
      }
      await prisma.cart.delete({ where: { id: guestCart.id } }).catch(() => {});
    },

    // ==================== SHIPPING & COUPONS ====================
    async listShippingZones() {
      const rows = await prisma.shippingZone.findMany({ where: { isActive: true }, orderBy: { id: 'asc' } });
      return rows.map((z) => ({
        id: z.id,
        governorate: z.governorate,
        zoneName: z.zoneName,
        fee: z.feeCents / 100,
        freeThreshold: z.freeThresholdCents / 100,
        estimatedDays: z.estimatedDays,
      }));
    },

    async validateCoupon(code, subtotalCents, items = []) {
      const c = await prisma.coupon.findUnique({ where: { code: String(code || '').trim().toUpperCase() } });
      return calculateCoupon(c, subtotalCents, items);
    },

    // ==================== CHECKOUT, PAYMENTS & ORDERS ====================
    async createCheckoutOrder({ userId, guestEmail, customerName, customerPhone, shippingAddress, paymentMethod, couponCode, redeemLoyaltyPoints, items }) {
      return prisma.$transaction(async (tx) => {
        const zone =
          (await tx.shippingZone.findUnique({ where: { governorate: shippingAddress.governorate } })) ||
          (await tx.shippingZone.findFirst({ where: { isActive: true } }));

        let subtotalCents = 0;
        const resolved = [];
        for (const it of items) {
          const p = await tx.product.findUnique({ where: { id: it.productId } });
          if (!p || !p.isActive) throw appError(`Product not found: ${it.productId}`, 400, 'PRODUCT_NOT_FOUND');
          const v = await resolveVariant(tx, p.id, it.color, it.size);
          if (!v) throw appError(`Variant unavailable for ${p.name}.`, 400, 'VARIANT_UNAVAILABLE');

          // Atomic conditional decrement to prevent overselling under concurrency
          const updated = await tx.productVariant.updateMany({
            where: { id: v.id, stock: { gte: it.qty } },
            data: { stock: { decrement: it.qty } },
          });
          if (updated.count === 0) {
            throw appError(`Insufficient stock for ${p.name} (${v.color}, ${v.size}).`, 409, 'INSUFFICIENT_STOCK');
          }

          const unitPriceCents = v.priceOverrideCents ?? p.priceCents;
          const lineTotalCents = unitPriceCents * it.qty;
          subtotalCents += lineTotalCents;
          resolved.push({
            productId: p.id,
            variantId: v.id,
            productName: p.name,
            color: v.color,
            size: v.size,
            qty: it.qty,
            unitPriceCents,
            lineTotalCents,
          });
        }

        let shippingCents = zone && subtotalCents >= zone.freeThresholdCents ? 0 : zone ? zone.feeCents : 1200;
        let discountCents = 0;
        let appliedCode = null;
        if (couponCode) {
          const cObj = await tx.coupon.findUnique({ where: { code: couponCode.trim().toUpperCase() } });
          const cRes = calculateCoupon(cObj, subtotalCents, resolved);
          if (!cRes.valid) throw appError(cRes.error, 400, 'INVALID_COUPON');
          discountCents = cRes.discountCents;
          if (cRes.freeShipping) shippingCents = 0;
          appliedCode = cObj.code;
          await tx.coupon.update({ where: { id: cObj.id }, data: { usedCount: { increment: 1 } } });
        }

        let loyaltyDiscountCents = 0;
        if (userId && redeemLoyaltyPoints > 0) {
          const acct = await tx.loyaltyAccount.upsert({
            where: { userId },
            update: {},
            create: { userId, points: 0, tier: 'LEVEL 1' },
          });
          if (redeemLoyaltyPoints > acct.points) throw appError('Insufficient loyalty points.', 400, 'INSUFFICIENT_POINTS');
          loyaltyDiscountCents = Math.min(subtotalCents - discountCents, redeemLoyaltyPoints);
          await tx.loyaltyAccount.update({ where: { id: acct.id }, data: { points: { decrement: redeemLoyaltyPoints } } });
        }

        const totalCents = Math.max(0, subtotalCents - discountCents - loyaltyDiscountCents + shippingCents);
        const orderNumber = `ADI-2026-${crypto.randomInt(1000, 999999)}`;

        const created = await tx.order.create({
          data: {
            orderNumber,
            userId: userId || null,
            guestEmail: guestEmail || null,
            customerName,
            customerPhone,
            shippingAddressJson: shippingAddress,
            paymentMethod,
            paymentStatus: 'PENDING',
            couponCode: appliedCode,
            discountCents,
            loyaltyDiscountCents,
            subtotalCents,
            shippingCents,
            totalCents,
            status: paymentMethod === 'COD' ? 'CONFIRMED' : 'PENDING',
            trackingNote: zone ? `Estimated delivery: ${zone.estimatedDays}` : 'Standard delivery',
            items: { create: resolved },
          },
          include: { items: true },
        });

        for (const it of resolved) {
          await tx.inventoryMovement.create({
            data: { variantId: it.variantId, delta: -it.qty, reason: 'ORDER_PLACED', referenceId: orderNumber },
          });
        }

        const payment = await tx.payment.create({
          data: {
            orderId: created.id,
            provider: paymentMethod === 'COD' ? 'cod' : 'paymob',
            method: paymentMethod,
            status: 'PENDING',
            amountCents: totalCents,
            providerRef: `PAY-${orderNumber}`,
            idempotencyKey: `idem-${orderNumber}`,
          },
        });

        return { order: formatOrder(created), payment };
      });
    },

    async processPaymentWebhook({ orderNumber, providerRef, status, idempotencyKey }) {
      const order = await prisma.order.findUnique({ where: { orderNumber }, include: { items: true } });
      if (!order) throw appError('Order not found for payment webhook.', 404, 'ORDER_NOT_FOUND');

      const existing = await prisma.payment.findUnique({ where: { idempotencyKey } });
      if (existing && existing.status === status && status !== 'PENDING') {
        return { duplicate: true, order: formatOrder(order) };
      }

      const updated = await prisma.$transaction(async (tx) => {
        await tx.payment.upsert({
          where: { idempotencyKey },
          update: { status, providerRef },
          create: { orderId: order.id, method: order.paymentMethod, status, amountCents: order.totalCents, providerRef, idempotencyKey },
        });
        const nextOrderStatus = status === 'PAID' && order.status === 'PENDING' ? 'CONFIRMED' : status === 'FAILED' ? 'CANCELLED' : order.status;
        if (status === 'FAILED') {
          for (const it of order.items) {
            if (it.variantId) await tx.productVariant.update({ where: { id: it.variantId }, data: { stock: { increment: it.qty } } });
          }
        }
        return tx.order.update({ where: { id: order.id }, data: { paymentStatus: status, status: nextOrderStatus }, include: { items: true } });
      });

      return { duplicate: false, order: formatOrder(updated) };
    },

    async listOrdersForUser(userId) {
      const rows = await prisma.order.findMany({ where: { userId }, include: { items: true }, orderBy: { createdAt: 'desc' } });
      return rows.map(formatOrder);
    },

    async findOrderForUser(orderId, userId) {
      const row = await prisma.order.findFirst({ where: { id: orderId, userId }, include: { items: true } });
      return formatOrder(row);
    },

    async trackOrderByNumber(orderNumber) {
      const o = await prisma.order.findUnique({ where: { orderNumber: orderNumber.toUpperCase() }, include: { items: true } });
      if (!o) return null;
      return {
        orderNumber: o.orderNumber,
        status: o.status,
        paymentMethod: o.paymentMethod,
        paymentStatus: o.paymentStatus,
        trackingNote: o.trackingNote,
        total: o.totalCents / 100,
        itemCount: o.items.reduce((s, i) => s + i.qty, 0),
        createdAt: o.createdAt,
      };
    },

    async cancelOrderForUser(orderId, userId) {
      const o = await prisma.order.findFirst({ where: { id: orderId, userId }, include: { items: true } });
      if (!o) return false;
      if (!['PENDING', 'CONFIRMED'].includes(o.status)) {
        throw appError('Order can no longer be cancelled after processing.', 400, 'ORDER_NOT_CANCELLABLE');
      }
      await prisma.$transaction(async (tx) => {
        await tx.order.update({ where: { id: o.id }, data: { status: 'CANCELLED' } });
        for (const it of o.items) {
          if (it.variantId) {
            await tx.productVariant.update({ where: { id: it.variantId }, data: { stock: { increment: it.qty } } });
            await tx.inventoryMovement.create({
              data: { variantId: it.variantId, delta: it.qty, reason: 'ORDER_CANCELLED', referenceId: o.orderNumber },
            });
          }
        }
      });
      return true;
    },

    // ==================== REVIEWS, RETURNS, LOYALTY, NOTIFICATIONS ====================
    async createReview(userId, productId, { rating, title, comment }) {
      const existing = await prisma.review.findUnique({ where: { productId_userId: { productId, userId } } });
      if (existing) throw appError('You have already reviewed this product.', 409, 'DUPLICATE_REVIEW');
      const bought = await prisma.order.findFirst({
        where: { userId, status: { notIn: ['CANCELLED', 'REFUNDED'] }, items: { some: { productId } } },
      });
      const rev = await prisma.review.create({
        data: { productId, userId, rating, title, comment, verifiedPurchase: Boolean(bought) },
        include: { user: { select: { fullName: true } } },
      });
      return { ...rev, authorName: rev.user ? rev.user.fullName : 'Customer' };
    },

    async createReturnRequest(userId, orderId, data) {
      const o = await prisma.order.findFirst({ where: { id: orderId, userId } });
      if (!o) throw appError('Order not found.', 404, 'ORDER_NOT_FOUND');
      return prisma.returnRequest.create({ data: { orderId: o.id, userId, ...data } });
    },

    listReturnsForUser: (userId) => prisma.returnRequest.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } }),

    getLoyaltyForUser: (userId) =>
      prisma.loyaltyAccount.upsert({
        where: { userId },
        update: {},
        create: { userId, points: 0, tier: 'LEVEL 1' },
        include: { transactions: { orderBy: { createdAt: 'desc' }, take: 20 } },
      }),

    listNotificationsForUser: (userId) =>
      prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 25 }),

    // ==================== WISHLIST & NEWSLETTER ====================
    async listWishlistForUser(userId) {
      const rows = await prisma.wishlistItem.findMany({ where: { userId }, select: { productId: true } });
      return rows.map((r) => r.productId);
    },
    async toggleWishlistForUser(userId, productId) {
      const existing = await prisma.wishlistItem.findUnique({ where: { userId_productId: { userId, productId } } });
      if (existing) {
        await prisma.wishlistItem.delete({ where: { id: existing.id } });
        return { saved: false };
      }
      await prisma.wishlistItem.create({ data: { userId, productId } });
      return { saved: true };
    },
    subscribeNewsletter: (email) =>
      prisma.newsletterSubscriber.upsert({ where: { email }, update: {}, create: { email } }),

    // ==================== ADMIN (RBAC PROTECTED) ====================
    async getAdminOverview() {
      const [totalUsers, totalProducts, totalOrders, pendingOrders, completedOrders, revAgg, lowStock, recentOrders, recentAuditLogs] =
        await Promise.all([
          prisma.user.count(),
          prisma.product.count({ where: { isActive: true } }),
          prisma.order.count(),
          prisma.order.count({ where: { status: { in: ['PENDING', 'CONFIRMED', 'PROCESSING'] } } }),
          prisma.order.count({ where: { status: 'DELIVERED' } }),
          prisma.order.aggregate({ where: { status: { notIn: ['CANCELLED', 'REFUNDED'] } }, _sum: { totalCents: true } }),
          prisma.productVariant.findMany({ where: { stock: { lte: 3 }, isActive: true }, include: { product: { select: { name: true } } } }),
          prisma.order.findMany({ take: 50, orderBy: { createdAt: 'desc' }, include: { user: { select: { email: true } }, items: true } }),
          prisma.auditLog.findMany({ take: 50, orderBy: { createdAt: 'desc' } }),
        ]);

      return {
        totalUsers,
        totalProducts,
        totalOrders,
        pendingOrders,
        completedOrders,
        totalRevenue: (revAgg._sum.totalCents || 0) / 100,
        lowStockAlerts: lowStock.map((v) => ({
          productId: v.productId,
          productName: v.product.name,
          sku: v.sku,
          color: v.color,
          size: v.size,
          stock: v.stock,
        })),
        recentOrders: recentOrders.map(formatOrder),
        recentAuditLogs,
      };
    },

    listAllUsers: () =>
      prisma.user.findMany({
        select: { id: true, email: true, fullName: true, role: true, isActive: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      }),

    updateUserAdmin: (userId, data) =>
      prisma.user.update({
        where: { id: userId },
        data,
        select: { id: true, email: true, fullName: true, role: true, isActive: true, createdAt: true },
      }),

    async createProductAdmin(data) {
      const priceCents = Math.round(data.price * 100);
      const origCents = Math.round((data.originalPrice || data.price) * 100);
      const discountPercent = origCents > priceCents ? Math.round(((origCents - priceCents) / origCents) * 100) : 0;
      const created = await prisma.product.create({
        data: {
          id: data.id,
          slug: data.id,
          name: data.name,
          brandId: 'adidas',
          category: data.category,
          originalPriceCents: origCents,
          priceCents,
          discountPercent,
          rating: data.rating,
          tag: data.tag,
          image: data.image,
          swatches: data.swatches,
          sizes: data.sizes,
          description: data.description,
          stock: data.stock,
          images: { create: [{ url: data.image, altText: data.name, sortOrder: 0 }] },
          variants: {
            create: data.sizes.map((sz, i) => ({
              sku: `${data.id.toUpperCase()}-STD-${sz.replace(/\s+/g, '')}-${i}`,
              color: 'Standard',
              colorHex: data.swatches[0] || '#000000',
              size: sz,
              stock: Math.max(1, Math.floor(data.stock / data.sizes.length)),
            })),
          },
        },
        include: productInclude,
      });
      return formatProduct(created);
    },

    async updateProductAdmin(id, data) {
      const updateData = { ...data };
      if (data.price !== undefined) {
        updateData.priceCents = Math.round(data.price * 100);
        delete updateData.price;
      }
      const updated = await prisma.product.update({ where: { id }, data: updateData, include: productInclude });
      return formatProduct(updated);
    },

    async deleteProductAdmin(id) {
      await prisma.product.update({ where: { id }, data: { isActive: false } });
      return true;
    },

    async updateOrderStatusAdmin(orderId, status) {
      const updated = await prisma.order.update({
        where: { id: orderId },
        data: { status },
        include: { items: true, user: { select: { email: true } } },
      });
      if (status === 'DELIVERED' && updated.userId && !updated.loyaltyAwarded) {
        const earned = Math.floor((updated.totalCents / 100) * 10);
        await prisma.$transaction(async (tx) => {
          const acct = await tx.loyaltyAccount.upsert({
            where: { userId: updated.userId },
            update: { points: { increment: earned } },
            create: { userId: updated.userId, points: earned, tier: 'LEVEL 1' },
          });
          await tx.loyaltyTransaction.create({
            data: { accountId: acct.id, points: earned, reason: `Earned from ${updated.orderNumber}`, orderId: updated.id },
          });
          await tx.order.update({ where: { id: updated.id }, data: { loyaltyAwarded: true } });
        });
      }
      return formatOrder(updated);
    },

    listReturnsAdmin: () => prisma.returnRequest.findMany({ orderBy: { createdAt: 'desc' } }),
    async updateReturnAdmin(returnId, { status, adminNote }) {
      const r = await prisma.returnRequest.update({ where: { id: returnId }, data: { status, adminNote } });
      if (status === 'APPROVED' || status === 'REFUNDED') {
        const o = await prisma.order.findUnique({ where: { id: r.orderId }, include: { items: true } });
        if (o) {
          for (const it of o.items) {
            if (it.variantId) await prisma.productVariant.update({ where: { id: it.variantId }, data: { stock: { increment: it.qty } } });
          }
        }
      }
      return r;
    },

    listCouponsAdmin: () => prisma.coupon.findMany({ orderBy: { createdAt: 'desc' } }),
    createCouponAdmin: (data) => prisma.coupon.create({ data: { ...data, code: data.code.toUpperCase() } }),

    async listAbandonedCartsAdmin() {
      const rows = await prisma.cart.findMany({
        where: { items: { some: {} } },
        include: { user: { select: { email: true, marketingConsent: true } }, items: true },
        orderBy: { lastActivityAt: 'desc' },
      });
      return rows
        .filter((c) => !c.user || c.user.marketingConsent)
        .map((c) => ({
          cartId: c.id,
          userEmail: c.user ? c.user.email : 'guest',
          itemCount: c.items.reduce((s, i) => s + i.qty, 0),
          lastActivityAt: c.lastActivityAt,
          reminderSentAt: c.reminderSentAt,
        }));
    },

    async sendAbandonedCartReminderAdmin(cartId) {
      const c = await prisma.cart.findUnique({ where: { id: cartId } });
      if (!c) throw appError('Cart not found.', 404, 'CART_NOT_FOUND');
      if (c.reminderSentAt) throw appError('Reminder already sent for this cart.', 409, 'REMINDER_ALREADY_SENT');
      const updated = await prisma.cart.update({ where: { id: cartId }, data: { reminderSentAt: new Date() } });
      return { cartId: updated.id, reminderSentAt: updated.reminderSentAt };
    },

    async getSettingsAdmin() {
      const rows = await prisma.storeSetting.findMany();
      return Object.fromEntries(rows.map((r) => [r.key, r.value]));
    },
    updateSettingAdmin: (key, value) =>
      prisma.storeSetting.upsert({ where: { key }, update: { value: String(value) }, create: { key, value: String(value) } }),

    logAudit: (eventType, userId, ipAddress, details) =>
      prisma.auditLog.create({
        data: { eventType, userId: userId || null, ipAddress: String(ipAddress || 'unknown'), details: String(details || '') },
      }),
  };
}

module.exports = { createPrismaRepository };
