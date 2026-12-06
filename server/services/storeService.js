'use strict';

const { hmacToken, safeCompare } = require('../utils/crypto');
const { appError } = require('../utils/response');

function createStoreService({ repo, config }) {
  return {
    listBrands: () => repo.listBrands(),
    listCategories: () => repo.listCategories(),
    listProducts: (query) => repo.listProducts(query),

    async getProduct(idOrSlug) {
      const product = await repo.findProductBySlugOrId(idOrSlug);
      if (!product || !product.isActive) {
        throw appError('Product not found.', 404, 'PRODUCT_NOT_FOUND');
      }
      return product;
    },

    compareProducts: (ids) => repo.compareProducts(ids),

    // Cart
    getCart: (ctx) => repo.getCart(ctx),
    addCartItem: (ctx, item) => repo.addCartItem(ctx, item),
    updateCartItem: (ctx, itemId, qty) => repo.updateCartItem(ctx, itemId, qty),
    removeCartItem: (ctx, itemId) => repo.removeCartItem(ctx, itemId),
    mergeGuestCart: (guestToken, userId) => repo.mergeGuestCartToUser(guestToken, userId),

    // Shipping & Coupons
    listShippingZones: () => repo.listShippingZones(),
    async validateCoupon(ctx, code, fallbackSubtotal = 0) {
      const cart = await repo.getCart(ctx);
      const subtotalCents = cart.items.length > 0 ? Math.round(cart.subtotal * 100) : Math.round(fallbackSubtotal * 100);
      const items = cart.items.map((i) => ({ productId: i.productId, lineTotalCents: Math.round(i.lineTotal * 100) }));
      const res = await repo.validateCoupon(code, subtotalCents, items);
      if (!res.valid) throw appError(res.error, 400, 'INVALID_COUPON');
      return {
        code: res.code,
        type: res.type,
        discount: res.discountCents / 100,
        freeShipping: res.freeShipping,
      };
    },

    // Full Checkout (Guest or Authenticated)
    async checkout(req, ctx, payload) {
      const cart = await repo.getCart(ctx);
      const items =
        payload.items && payload.items.length > 0
          ? payload.items
          : cart.items.map((i) => ({ productId: i.productId, color: i.color, size: i.size, qty: i.qty }));

      if (!items || items.length === 0) {
        throw appError('Your shopping bag is empty.', 400, 'EMPTY_CART');
      }

      if (!ctx.userId && !payload.email) {
        throw appError('Email address is required for guest checkout.', 400, 'EMAIL_REQUIRED');
      }

      const { order, payment } = await repo.createCheckoutOrder({
        userId: ctx.userId || null,
        guestEmail: ctx.userId ? null : payload.email,
        customerName: payload.customerName,
        customerPhone: payload.customerPhone,
        shippingAddress: payload.shippingAddress,
        paymentMethod: payload.paymentMethod,
        couponCode: payload.couponCode || '',
        redeemLoyaltyPoints: ctx.userId ? payload.redeemLoyaltyPoints || 0 : 0,
        items,
      });

      await repo.clearCart(ctx);
      await repo.logAudit('ORDER_CREATED', ctx.userId || null, req.ip, `${order.orderNumber} ($${order.total.toFixed(2)}, ${order.paymentMethod})`);

      return {
        order,
        payment: {
          id: payment.id,
          provider: payment.provider,
          method: payment.method,
          status: payment.status,
          providerRef: payment.providerRef,
          requiresGatewayRedirect: order.paymentMethod !== 'COD',
        },
      };
    },

    // Signed Payment Gateway Webhook (Paymob / Stripe HMAC verification)
    async handlePaymentWebhook(req, signature, payload) {
      const secret = process.env.PAYMOB_HMAC_SECRET || config.csrfSecret;
      const expected = hmacToken(JSON.stringify(payload), secret);
      if (!signature || !safeCompare(String(signature), expected)) {
        await repo.logAudit('PAYMENT_WEBHOOK_INVALID_SIGNATURE', null, req.ip, String(payload?.orderNumber || 'unknown'));
        throw appError('Invalid webhook signature.', 401, 'INVALID_WEBHOOK_SIGNATURE');
      }
      const result = await repo.processPaymentWebhook(payload);
      await repo.logAudit('PAYMENT_WEBHOOK_PROCESSED', result.order.userId, req.ip, `${result.order.orderNumber} -> ${payload.status}`);
      return result;
    },

    // Orders (Auth + Quick Order + Tracking)
    async createQuickOrder(req, items) {
      const { order } = await repo.createCheckoutOrder({
        userId: req.user.id,
        guestEmail: null,
        customerName: req.user.fullName,
        customerPhone: req.user.phone || '+201000000000',
        shippingAddress: { governorate: 'Cairo', city: 'Cairo', district: 'Downtown', street: 'Default', building: '1' },
        paymentMethod: 'COD',
        couponCode: '',
        redeemLoyaltyPoints: 0,
        items,
      });
      await repo.logAudit('ORDER_CREATED', req.user.id, req.ip, `${order.orderNumber} ($${order.total.toFixed(2)})`);
      return order;
    },

    listUserOrders: (userId) => repo.listOrdersForUser(userId),

    async getUserOrder(orderId, userId) {
      const order = await repo.findOrderForUser(orderId, userId);
      if (!order) throw appError('Order not found.', 404, 'ORDER_NOT_FOUND');
      return order;
    },

    async trackOrder(orderNumber) {
      const info = await repo.trackOrderByNumber(orderNumber);
      if (!info) throw appError('Order not found.', 404, 'ORDER_NOT_FOUND');
      return info;
    },

    async cancelUserOrder(req, orderId) {
      const ok = await repo.cancelOrderForUser(orderId, req.user.id);
      if (!ok) throw appError('Order not found.', 404, 'ORDER_NOT_FOUND');
      await repo.logAudit('ORDER_CANCELLED', req.user.id, req.ip, `Order #${orderId}`);
      return { message: 'Order cancelled and inventory restored.' };
    },

    // Reviews, Returns, Loyalty, Notifications, Wishlist, Profile
    createReview: (userId, productId, data) => repo.createReview(userId, productId, data),
    createReturn: (userId, orderId, data) => repo.createReturnRequest(userId, orderId, data),
    listUserReturns: (userId) => repo.listReturnsForUser(userId),
    getLoyalty: (userId) => repo.getLoyaltyForUser(userId),
    listNotifications: (userId) => repo.listNotificationsForUser(userId),
    updateProfile: (userId, data) => repo.updateUserProfile(userId, data),
    listWishlist: (userId) => repo.listWishlistForUser(userId),
    toggleWishlist: (userId, productId) => repo.toggleWishlistForUser(userId, productId),

    async subscribeNewsletter(email) {
      await repo.subscribeNewsletter(email);
      return { message: 'Subscribed to adiClub updates.' };
    },
  };
}

module.exports = { createStoreService };
