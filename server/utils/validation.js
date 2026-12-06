'use strict';

const { z } = require('zod');

const stripControls = (s) => s.replace(/[\u0000-\u001F\u007F]/g, '').trim();

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(5, 'Valid email address is required.')
  .max(254, 'Email is too long.')
  .email('Valid email address is required.');

const strongPasswordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters long.')
  .max(128, 'Password must not exceed 128 characters.')
  .refine((v) => /[a-z]/.test(v), 'Password must include a lowercase letter.')
  .refine((v) => /[A-Z]/.test(v), 'Password must include an uppercase letter.')
  .refine((v) => /[0-9]/.test(v), 'Password must include a number.')
  .refine((v) => /[^a-zA-Z0-9]/.test(v), 'Password must include a special character.');

const ALLOWED_SIZES = ['US 7', 'US 8', 'US 9', 'US 10', 'US 11', 'US 12', 'S', 'M', 'L', 'XL'];

const registerSchema = z.object({
  email: emailSchema,
  fullName: z
    .string()
    .transform(stripControls)
    .pipe(z.string().min(2, 'Full name must be at least 2 characters.').max(80)),
  password: strongPasswordSchema,
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required.').max(128),
});

const requestResetSchema = z.object({ email: emailSchema });

const resetPasswordSchema = z.object({
  token: z.string().trim().min(20, 'Invalid or expired reset token.').max(256),
  newPassword: strongPasswordSchema,
});

const profileUpdateSchema = z.object({
  fullName: z.string().transform(stripControls).pipe(z.string().min(2).max(80)).optional(),
  phone: z.string().transform(stripControls).pipe(z.string().min(7).max(24)).optional(),
  marketingConsent: z.boolean().optional(),
});

const productQuerySchema = z.object({
  category: z
    .string()
    .optional()
    .default('all')
    .transform((v) => v.trim().toLowerCase())
    .pipe(z.enum(['all', 'running', 'originals', 'apparel', 'accessories'])),
  brand: z.string().optional().default('').transform((v) => stripControls(v).slice(0, 48)),
  collection: z.string().optional().default('').transform((v) => stripControls(v).toLowerCase()),
  search: z.string().optional().default('').transform((v) => stripControls(v).slice(0, 64)),
  size: z.string().optional().default('').transform((v) => stripControls(v).slice(0, 12)),
  color: z.string().optional().default('').transform((v) => stripControls(v).slice(0, 32)),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  inStockOnly: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  sort: z
    .string()
    .optional()
    .default('featured')
    .transform((v) => v.trim().toLowerCase())
    .pipe(z.enum(['featured', 'price-asc', 'price-desc', 'rating', 'popular', 'newest'])),
  page: z.coerce.number().int().min(1).max(100).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(24),
});

const cartAddItemSchema = z.object({
  productId: z.string().trim().regex(/^[a-z0-9-]{2,48}$/, 'Invalid product identifier.'),
  color: z.string().transform(stripControls).pipe(z.string().min(1).max(40)).optional().default(''),
  size: z.enum(ALLOWED_SIZES, { error: 'Invalid product size.' }),
  qty: z.number().int().min(1).max(20).default(1),
});

const cartUpdateItemSchema = z.object({
  qty: z.number().int().min(0).max(20),
});

const couponValidateSchema = z.object({
  code: z.string().trim().min(2).max(32),
  subtotal: z.number().min(0).optional(),
});

const checkoutSchema = z.object({
  customerName: z.string().transform(stripControls).pipe(z.string().min(2, 'Full name is required.').max(80)),
  customerPhone: z.string().transform(stripControls).pipe(z.string().min(7, 'Valid phone number is required.').max(24)),
  email: emailSchema.optional(),
  shippingAddress: z.object({
    governorate: z.string().transform(stripControls).pipe(z.string().min(2).max(48)),
    city: z.string().transform(stripControls).pipe(z.string().min(2).max(60)),
    district: z.string().transform(stripControls).pipe(z.string().min(2).max(60)),
    street: z.string().transform(stripControls).pipe(z.string().min(2).max(120)),
    building: z.string().transform(stripControls).pipe(z.string().min(1).max(30)),
    apartment: z.string().transform(stripControls).pipe(z.string().max(30)).optional().default(''),
    instructions: z.string().transform(stripControls).pipe(z.string().max(240)).optional().default(''),
  }),
  paymentMethod: z.enum(['COD', 'VISA', 'MASTERCARD', 'LOCAL_WALLET']).default('COD'),
  couponCode: z.string().trim().max(32).optional().default(''),
  redeemLoyaltyPoints: z.number().int().min(0).max(100000).optional().default(0),
  items: z
    .array(
      z.object({
        productId: z.string().trim().regex(/^[a-z0-9-]{2,48}$/),
        color: z.string().transform(stripControls).pipe(z.string().max(40)).optional().default(''),
        size: z.enum(ALLOWED_SIZES),
        qty: z.number().int().min(1).max(20),
      })
    )
    .optional(),
});

const createOrderSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().trim().regex(/^[a-z0-9-]{2,48}$/, 'Invalid product identifier.'),
        color: z.string().transform(stripControls).pipe(z.string().max(40)).optional().default(''),
        size: z.enum(ALLOWED_SIZES, { error: 'Invalid product size.' }),
        qty: z.number().int().min(1).max(20),
      })
    )
    .min(1)
    .max(25),
});

const reviewCreateSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().transform(stripControls).pipe(z.string().min(3).max(80)),
  comment: z.string().transform(stripControls).pipe(z.string().min(5).max(800)),
});

const returnCreateSchema = z.object({
  type: z.enum(['RETURN', 'SIZE_EXCHANGE', 'COLOR_EXCHANGE']),
  reason: z.string().transform(stripControls).pipe(z.string().min(3).max(120)),
  details: z.string().transform(stripControls).pipe(z.string().max(500)).optional().default(''),
  requestedSize: z.enum(ALLOWED_SIZES).optional(),
  requestedColor: z.string().transform(stripControls).pipe(z.string().max(40)).optional(),
});

const newsletterSchema = z.object({ email: emailSchema });
const wishlistToggleSchema = z.object({
  productId: z.string().trim().regex(/^[a-z0-9-]{2,48}$/, 'Invalid product identifier.'),
});

const adminProductCreateSchema = z.object({
  id: z.string().trim().regex(/^[a-z0-9-]{2,48}$/),
  name: z.string().transform(stripControls).pipe(z.string().min(2).max(100)),
  category: z.enum(['RUNNING', 'ORIGINALS', 'APPAREL', 'ACCESSORIES']),
  price: z.number().positive().max(10000),
  originalPrice: z.number().positive().max(10000).optional(),
  rating: z.number().min(1).max(5).optional().default(4.8),
  tag: z.string().transform(stripControls).pipe(z.string().min(2).max(30)),
  image: z.string().trim().regex(/^assets\/[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp)$/),
  swatches: z.array(z.string().regex(/^#[0-9a-fA-F]{3,6}$/)).min(1).max(6),
  sizes: z.array(z.enum(ALLOWED_SIZES)).min(1).max(10),
  description: z.string().transform(stripControls).pipe(z.string().min(10).max(500)),
  stock: z.number().int().min(0).max(10000).optional().default(50),
});

const adminProductUpdateSchema = adminProductCreateSchema.omit({ id: true }).partial().extend({
  isActive: z.boolean().optional(),
});

const adminUserUpdateSchema = z.object({
  role: z.enum(['CUSTOMER', 'ADMIN']).optional(),
  isActive: z.boolean().optional(),
});

const adminOrderStatusSchema = z.object({
  status: z.enum(['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'RETURNED', 'REFUNDED']),
});

const adminReturnUpdateSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED', 'COMPLETED', 'REFUNDED']),
  adminNote: z.string().transform(stripControls).pipe(z.string().max(300)).optional().default(''),
});

const adminCouponCreateSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,24}$/),
  type: z.enum(['PERCENTAGE', 'FIXED', 'FREE_SHIPPING']),
  value: z.number().int().min(0).max(100000),
  minOrderCents: z.number().int().min(0).optional().default(0),
  maxUses: z.number().int().min(1).optional(),
});

const adminSettingUpdateSchema = z.object({
  key: z.string().trim().regex(/^[a-z0-9_]{2,48}$/),
  value: z.string().transform(stripControls).pipe(z.string().min(1).max(200)),
});

function parseOrThrow(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    const err = new Error(firstIssue ? firstIssue.message : 'Validation failed.');
    err.statusCode = 400;
    err.code = 'VALIDATION_ERROR';
    err.isOperational = true;
    throw err;
  }
  return result.data;
}

module.exports = {
  registerSchema,
  loginSchema,
  requestResetSchema,
  resetPasswordSchema,
  profileUpdateSchema,
  productQuerySchema,
  cartAddItemSchema,
  cartUpdateItemSchema,
  couponValidateSchema,
  checkoutSchema,
  createOrderSchema,
  reviewCreateSchema,
  returnCreateSchema,
  newsletterSchema,
  wishlistToggleSchema,
  adminProductCreateSchema,
  adminProductUpdateSchema,
  adminUserUpdateSchema,
  adminOrderStatusSchema,
  adminReturnUpdateSchema,
  adminCouponCreateSchema,
  adminSettingUpdateSchema,
  parseOrThrow,
};
