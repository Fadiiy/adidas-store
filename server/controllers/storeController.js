'use strict';

const crypto = require('node:crypto');
const {
  productQuerySchema,
  cartAddItemSchema,
  cartUpdateItemSchema,
  couponValidateSchema,
  checkoutSchema,
  createOrderSchema,
  reviewCreateSchema,
  returnCreateSchema,
  profileUpdateSchema,
  wishlistToggleSchema,
  newsletterSchema,
  parseOrThrow,
} = require('../utils/validation');
const { sendSuccess, sendError } = require('../utils/response');

function resolveCartContext(req, res, config) {
  if (req.user) return { userId: req.user.id, guestToken: null };
  const cookieHeader = String(req.headers.cookie || '');
  const match = cookieHeader.match(/(?:^|;\s*)adidas_cart_id=([^;]+)/);
  let guestToken = match ? decodeURIComponent(match[1]) : null;
  if (!guestToken || !/^[a-f0-9]{16,64}$/.test(guestToken)) {
    guestToken = crypto.randomBytes(16).toString('hex');
    res.cookie('adidas_cart_id', guestToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.enforceHttps,
      path: '/',
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
  }
  return { userId: null, guestToken };
}

function createStoreController({ storeService, config }) {
  return {
    async listBrands(req, res, next) {
      try {
        const brands = await storeService.listBrands();
        return sendSuccess(res, { brands }, 'Brands retrieved.');
      } catch (err) {
        return next(err);
      }
    },

    async listCategories(req, res, next) {
      try {
        const categories = await storeService.listCategories();
        return sendSuccess(res, { categories }, 'Categories retrieved.');
      } catch (err) {
        return next(err);
      }
    },

    async listProducts(req, res, next) {
      try {
        const query = parseOrThrow(productQuerySchema, req.query);
        const result = await storeService.listProducts(query);
        return sendSuccess(res, result, 'Products retrieved.');
      } catch (err) {
        return next(err);
      }
    },

    async getProduct(req, res, next) {
      try {
        const id = String(req.params.id || '').trim().replace(/\.html$/i, '');
        if (!/^[a-z0-9-]{2,48}$/.test(id)) {
          return sendError(res, 'Invalid product ID.', 400, 'INVALID_PRODUCT_ID');
        }
        const product = await storeService.getProduct(id);
        return sendSuccess(res, { product }, 'Product retrieved.');
      } catch (err) {
        return next(err);
      }
    },

    async compareProducts(req, res, next) {
      try {
        const ids = String(req.query.ids || '')
          .split(',')
          .map((s) => s.trim())
          .filter((s) => /^[a-z0-9-]{2,48}$/.test(s))
          .slice(0, 4);
        const products = await storeService.compareProducts(ids);
        return sendSuccess(res, { products }, 'Comparison retrieved.');
      } catch (err) {
        return next(err);
      }
    },

    // ==================== CART ====================
    async getCart(req, res, next) {
      try {
        const ctx = resolveCartContext(req, res, config);
        const cart = await storeService.getCart(ctx);
        return sendSuccess(res, { cart }, 'Cart retrieved.');
      } catch (err) {
        return next(err);
      }
    },

    async addCartItem(req, res, next) {
      try {
        const ctx = resolveCartContext(req, res, config);
        const item = parseOrThrow(cartAddItemSchema, req.body);
        const cart = await storeService.addCartItem(ctx, item);
        return sendSuccess(res, { cart }, 'Item added to bag.', 201);
      } catch (err) {
        return next(err);
      }
    },

    async updateCartItem(req, res, next) {
      try {
        const itemId = Number(req.params.id);
        if (!Number.isSafeInteger(itemId) || itemId <= 0) {
          return sendError(res, 'Invalid cart item ID.', 400, 'INVALID_CART_ITEM_ID');
        }
        const ctx = resolveCartContext(req, res, config);
        const { qty } = parseOrThrow(cartUpdateItemSchema, req.body);
        const cart = await storeService.updateCartItem(ctx, itemId, qty);
        return sendSuccess(res, { cart }, 'Cart updated.');
      } catch (err) {
        return next(err);
      }
    },

    async removeCartItem(req, res, next) {
      try {
        const itemId = Number(req.params.id);
        if (!Number.isSafeInteger(itemId) || itemId <= 0) {
          return sendError(res, 'Invalid cart item ID.', 400, 'INVALID_CART_ITEM_ID');
        }
        const ctx = resolveCartContext(req, res, config);
        const cart = await storeService.removeCartItem(ctx, itemId);
        return sendSuccess(res, { cart }, 'Item removed from bag.');
      } catch (err) {
        return next(err);
      }
    },

    // ==================== SHIPPING, COUPONS, CHECKOUT, PAYMENTS ====================
    async listShippingZones(req, res, next) {
      try {
        const zones = await storeService.listShippingZones();
        return sendSuccess(res, { zones }, 'Shipping zones retrieved.');
      } catch (err) {
        return next(err);
      }
    },

    async validateCoupon(req, res, next) {
      try {
        const ctx = resolveCartContext(req, res, config);
        const { code, subtotal } = parseOrThrow(couponValidateSchema, req.body);
        const coupon = await storeService.validateCoupon(ctx, code, subtotal || 0);
        return sendSuccess(res, { coupon }, 'Coupon applied.');
      } catch (err) {
        return next(err);
      }
    },

    async checkout(req, res, next) {
      try {
        const ctx = resolveCartContext(req, res, config);
        const payload = parseOrThrow(checkoutSchema, req.body);
        const result = await storeService.checkout(req, ctx, payload);
        return sendSuccess(res, result, 'Order placed successfully.', 201);
      } catch (err) {
        return next(err);
      }
    },

    async paymentWebhook(req, res, next) {
      try {
        const signature = req.headers['x-payment-signature'];
        const result = await storeService.handlePaymentWebhook(req, signature, req.body);
        return sendSuccess(res, result, result.duplicate ? 'Duplicate webhook ignored.' : 'Payment status updated.');
      } catch (err) {
        return next(err);
      }
    },

    // ==================== ORDERS & TRACKING ====================
    async createOrder(req, res, next) {
      try {
        const { items } = parseOrThrow(createOrderSchema, req.body);
        const order = await storeService.createQuickOrder(req, items);
        return sendSuccess(res, { order }, 'Order created successfully.', 201);
      } catch (err) {
        return next(err);
      }
    },

    async listOrders(req, res, next) {
      try {
        const orders = await storeService.listUserOrders(req.user.id);
        return sendSuccess(res, { orders }, 'Orders retrieved.');
      } catch (err) {
        return next(err);
      }
    },

    async getOrder(req, res, next) {
      try {
        const orderId = Number(req.params.id);
        if (!Number.isSafeInteger(orderId) || orderId <= 0) {
          return sendError(res, 'Invalid order ID.', 400, 'INVALID_ORDER_ID');
        }
        const order = await storeService.getUserOrder(orderId, req.user.id);
        return sendSuccess(res, { order }, 'Order retrieved.');
      } catch (err) {
        return next(err);
      }
    },

    async trackOrder(req, res, next) {
      try {
        const orderNumber = String(req.params.orderNumber || '').trim();
        if (!/^ADI-\d{4}-\d{4,}$/i.test(orderNumber)) {
          return sendError(res, 'Invalid order number format.', 400, 'INVALID_ORDER_NUMBER');
        }
        const tracking = await storeService.trackOrder(orderNumber);
        return sendSuccess(res, { tracking }, 'Order tracking retrieved.');
      } catch (err) {
        return next(err);
      }
    },

    async cancelOrder(req, res, next) {
      try {
        const orderId = Number(req.params.id);
        if (!Number.isSafeInteger(orderId) || orderId <= 0) {
          return sendError(res, 'Invalid order ID.', 400, 'INVALID_ORDER_ID');
        }
        const result = await storeService.cancelUserOrder(req, orderId);
        return sendSuccess(res, {}, result.message);
      } catch (err) {
        return next(err);
      }
    },

    // ==================== REVIEWS, RETURNS, LOYALTY, PROFILE, WISHLIST ====================
    async createReview(req, res, next) {
      try {
        const productId = String(req.params.id || '').trim();
        if (!/^[a-z0-9-]{2,48}$/.test(productId)) {
          return sendError(res, 'Invalid product ID.', 400, 'INVALID_PRODUCT_ID');
        }
        const data = parseOrThrow(reviewCreateSchema, req.body);
        const review = await storeService.createReview(req.user.id, productId, data);
        return sendSuccess(res, { review }, 'Review submitted.', 201);
      } catch (err) {
        return next(err);
      }
    },

    async createReturn(req, res, next) {
      try {
        const orderId = Number(req.params.id);
        if (!Number.isSafeInteger(orderId) || orderId <= 0) {
          return sendError(res, 'Invalid order ID.', 400, 'INVALID_ORDER_ID');
        }
        const data = parseOrThrow(returnCreateSchema, req.body);
        const returnRequest = await storeService.createReturn(req.user.id, orderId, data);
        return sendSuccess(res, { returnRequest }, 'Return/exchange request submitted.', 201);
      } catch (err) {
        return next(err);
      }
    },

    async listReturns(req, res, next) {
      try {
        const returns = await storeService.listUserReturns(req.user.id);
        return sendSuccess(res, { returns }, 'Return requests retrieved.');
      } catch (err) {
        return next(err);
      }
    },

    async getLoyalty(req, res, next) {
      try {
        const loyalty = await storeService.getLoyalty(req.user.id);
        return sendSuccess(res, { loyalty }, 'Loyalty account retrieved.');
      } catch (err) {
        return next(err);
      }
    },

    async listNotifications(req, res, next) {
      try {
        const notifications = await storeService.listNotifications(req.user.id);
        return sendSuccess(res, { notifications }, 'Notifications retrieved.');
      } catch (err) {
        return next(err);
      }
    },

    async updateProfile(req, res, next) {
      try {
        const data = parseOrThrow(profileUpdateSchema, req.body);
        const user = await storeService.updateProfile(req.user.id, data);
        return sendSuccess(res, { user }, 'Profile updated.');
      } catch (err) {
        return next(err);
      }
    },

    async listWishlist(req, res, next) {
      try {
        const productIds = await storeService.listWishlist(req.user.id);
        return sendSuccess(res, { productIds }, 'Wishlist retrieved.');
      } catch (err) {
        return next(err);
      }
    },

    async toggleWishlist(req, res, next) {
      try {
        const { productId } = parseOrThrow(wishlistToggleSchema, req.body);
        const result = await storeService.toggleWishlist(req.user.id, productId);
        return sendSuccess(res, result, result.saved ? 'Added to wishlist.' : 'Removed from wishlist.');
      } catch (err) {
        return next(err);
      }
    },

    async subscribeNewsletter(req, res, next) {
      try {
        const { email } = parseOrThrow(newsletterSchema, req.body);
        const result = await storeService.subscribeNewsletter(email);
        return sendSuccess(res, {}, result.message, 201);
      } catch (err) {
        return next(err);
      }
    },
  };
}

module.exports = { createStoreController };
