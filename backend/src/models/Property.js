import mongoose from 'mongoose';

export const PROPERTY_TYPES = ['apartment', 'independent-house', 'villa', 'plot', 'penthouse', 'commercial'];
export const AMENITIES = [
  'parking', 'lift', 'power-backup', 'security', 'gym', 'swimming-pool', 'clubhouse', 'garden',
  'play-area', 'gated-community', 'rainwater-harvesting', 'piped-gas', 'wifi', 'air-conditioning', 'modular-kitchen', 'vastu-compliant',
];
export const FURNISHING = ['unfurnished', 'semi-furnished', 'furnished'];

const imageSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    fileId: { type: String, default: '' },
    provider: { type: String, enum: ['imagekit', 'local', 'external'], default: 'imagekit' },
  },
  { _id: true },
);

const propertySchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    type: { type: String, enum: PROPERTY_TYPES, required: true },
    /** Asking price in INR (whole rupees). */
    price: { type: Number, required: true, min: 0 },
    /** Built-up / plot area in square feet. */
    areaSqft: { type: Number, required: true, min: 1 },
    bedrooms: { type: Number, min: 0, max: 50, default: 0 },
    bathrooms: { type: Number, min: 0, max: 50, default: 0 },
    furnishing: { type: String, enum: FURNISHING, default: 'unfurnished' },
    amenities: [{ type: String, enum: AMENITIES }],
    location: {
      address: { type: String, trim: true, maxlength: 200, default: '' },
      locality: { type: String, required: true, trim: true, maxlength: 80 },
      city: { type: String, required: true, trim: true, maxlength: 60 },
      state: { type: String, required: true, trim: true, maxlength: 60 },
      pincode: { type: String, trim: true, maxlength: 6, default: '' },
    },
    images: { type: [imageSchema], validate: [(v) => v.length <= 4, 'At most 4 images per property'] },
    status: { type: String, enum: ['available', 'sold'], default: 'available', index: true },
    /** Client-generated key that makes "create listing" safe to retry / double-click. */
    idempotencyKey: { type: String, select: false },
  },
  // optimisticConcurrency: two tabs editing the same listing can't silently overwrite each other.
  { timestamps: true, optimisticConcurrency: true },
);

// Search & filter indexes (city + type + price is the dominant listing-page query).
propertySchema.index({ 'location.city': 1, type: 1, price: 1 });
propertySchema.index({ price: 1 });
propertySchema.index({ areaSqft: 1 });
propertySchema.index({ createdAt: -1 });
propertySchema.index({ title: 'text', description: 'text', 'location.locality': 'text', 'location.city': 'text' }, { weights: { title: 5, 'location.locality': 4, 'location.city': 4, description: 1 } });
propertySchema.index(
  { owner: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } },
);

export const Property = mongoose.models.Property || mongoose.model('Property', propertySchema);
