'use strict';

const {
  adminProductCreateSchema,
  adminProductUpdateSchema,
  adminUserUpdateSchema,
  adminOrderStatusSchema,
  adminReturnUpdateSchema,
  adminCouponCreateSchema,
  adminSettingUpdateSchema,
  parseOrThrow,
} = require('../utils/validation');
const { sendSuccess, sendError } = require('../utils/response');

function createAdminController({ adminService }) {
  return {
    async getOverview(req, res, next) {
      try {
        const overview = await adminService.getOverview();
        return sendSuccess(res, { overview }, 'Dashboard metrics retrieved.');
      } catch (err) {
        return next(err);
      }
    },

    async listUsers(req, res, next) {
      try {
        const users = await adminService.listUsers();
        return sendSuccess(res, { users }, 'Users retrieved.');
      } catch (err) {
        return next(err);
      }
    },

    async updateUser(req, res, next) {
      try {
        const userId = String(req.params.id || '').trim();
        if (!userId || userId.length > 64) return sendError(res, 'Invalid user ID.', 400, 'INVALID_USER_ID');
        const data = parseOrThrow(adminUserUpdateSchema, req.body);
        const user = await adminService.updateUser(req, userId, data);
        return sendSuccess(res, { user }, 'User updated.');
      } catch (err) {
        return next(err);
      }
    },

    async listProducts(req, res, next) {
      try {
        const products = await adminService.listAllProducts();
        return sendSuccess(res, { products }, 'Products retrieved.');
      } catch (err) {
        return next(err);
      }
    },

    async createProduct(req, res, next) {
      try {
        const data = parseOrThrow(adminProductCreateSchema, req.body);
        const product = await adminService.createProduct(req, data);
        return sendSuccess(res, { product }, 'Product created.', 201);
      } catch (err) {
        return next(err);
      }
    },

    async updateProduct(req, res, next) {
      try {
        const id = String(req.params.id || '').trim();
        if (!/^[a-z0-9-]{2,48}$/.test(id)) return sendError(res, 'Invalid product ID.', 400, 'INVALID_PRODUCT_ID');
        const data = parseOrThrow(adminProductUpdateSchema, req.body);
        const product = await adminService.updateProduct(req, id, data);
        return sendSuccess(res, { product }, 'Product updated.');
      } catch (err) {
        return next(err);
      }
    },

    async deleteProduct(req, res, next) {
      try {
        const id = String(req.params.id || '').trim();
        if (!/^[a-z0-9-]{2,48}$/.test(id)) return sendError(res, 'Invalid product ID.', 400, 'INVALID_PRODUCT_ID');
        const result = await adminService.deleteProduct(req, id);
        return sendSuccess(res, {}, result.message);
      } catch (err) {
        return next(err);
      }
    },

    async updateOrderStatus(req, res, next) {
      try {
        const orderId = Number(req.params.id);
        if (!Number.isSafeInteger(orderId) || orderId <= 0) return sendError(res, 'Invalid order ID.', 400, 'INVALID_ORDER_ID');
        const { status } = parseOrThrow(adminOrderStatusSchema, req.body);
        const order = await adminService.updateOrderStatus(req, orderId, status);
        return sendSuccess(res, { order }, 'Order status updated.');
      } catch (err) {
        return next(err);
      }
    },

    async listReturns(req, res, next) {
      try {
        const returns = await adminService.listReturns();
        return sendSuccess(res, { returns }, 'Return requests retrieved.');
      } catch (err) {
        return next(err);
      }
    },

    async updateReturn(req, res, next) {
      try {
        const returnId = Number(req.params.id);
        if (!Number.isSafeInteger(returnId) || returnId <= 0) return sendError(res, 'Invalid return ID.', 400, 'INVALID_RETURN_ID');
        const data = parseOrThrow(adminReturnUpdateSchema, req.body);
        const returnRequest = await adminService.updateReturn(req, returnId, data);
        return sendSuccess(res, { returnRequest }, 'Return request updated.');
      } catch (err) {
        return next(err);
      }
    },

    async listCoupons(req, res, next) {
      try {
        const coupons = await adminService.listCoupons();
        return sendSuccess(res, { coupons }, 'Coupons retrieved.');
      } catch (err) {
        return next(err);
      }
    },

    async createCoupon(req, res, next) {
      try {
        const data = parseOrThrow(adminCouponCreateSchema, req.body);
        const coupon = await adminService.createCoupon(req, data);
        return sendSuccess(res, { coupon }, 'Coupon created.', 201);
      } catch (err) {
        return next(err);
      }
    },

    async listAbandonedCarts(req, res, next) {
      try {
        const carts = await adminService.listAbandonedCarts();
        return sendSuccess(res, { carts }, 'Abandoned carts retrieved.');
      } catch (err) {
        return next(err);
      }
    },

    async sendAbandonedReminder(req, res, next) {
      try {
        const cartId = String(req.params.cartId || '').trim();
        const result = await adminService.sendAbandonedReminder(req, cartId);
        return sendSuccess(res, result, 'Recovery reminder dispatched.');
      } catch (err) {
        return next(err);
      }
    },

    async getSettings(req, res, next) {
      try {
        const settings = await adminService.getSettings();
        return sendSuccess(res, { settings }, 'Store settings retrieved.');
      } catch (err) {
        return next(err);
      }
    },

    async updateSetting(req, res, next) {
      try {
        const { key, value } = parseOrThrow(adminSettingUpdateSchema, req.body);
        const setting = await adminService.updateSetting(req, key, value);
        return sendSuccess(res, { setting }, 'Setting updated.');
      } catch (err) {
        return next(err);
      }
    },
  };
}

module.exports = { createAdminController };
