import crypto from 'node:crypto';
import { Router } from 'express';
import mongoose from 'mongoose';
import { Property, PROPERTY_TYPES, AMENITIES, FURNISHING } from '../models/Property.js';
import { Appointment } from '../models/Appointment.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { z, objectId, opt, blankToUndef, toArray, idempotencyKeyOf } from '../validation.js';
import { cityKey, locationFilter } from '../lib/search.js';
import { uploadImages as parseImages } from '../middleware/upload.js';
import { writeLimiter } from '../middleware/rateLimiters.js';
import { uploadImages, deleteImages } from '../lib/storage.js';
import { HttpError, badRequest, forbidden, notFound } from '../lib/httpError.js';
import { cache } from '../lib/cache.js';
import config from '../config.js';

const router = Router();

/* ----------------------------------------------------------------------------- serialisation */

export function serializeProperty(p, { owner } = {}) {
  const o = p.owner && typeof p.owner === 'object' && p.owner.name ? p.owner : null;
  return {
    id: p._id.toString(),
    slug: p.slug,
    title: p.title,
    description: p.description,
    type: p.type,
    price: p.price,
    areaSqft: p.areaSqft,
    pricePerSqft: p.areaSqft ? Math.round(p.price / p.areaSqft) : null,
    bedrooms: p.bedrooms,
    bathrooms: p.bathrooms,
    furnishing: p.furnishing,
    amenities: p.amenities || [],
    location: { address: p.location?.address ?? '', locality: p.location?.locality, city: p.location?.city, state: p.location?.state, pincode: p.location?.pincode ?? '' },
    images: (p.images || []).map((img) => ({ id: img._id.toString(), url: img.url })),
    status: p.status,
    isDemo: Boolean(p.isDemo),
    /** Send back on PATCH: a stale version (edited in another tab) is rejected with 409. */
    version: p.__v ?? 0,
    ownerId: (o ? o._id : p.owner)?.toString() ?? null,
    owner: owner && o ? { id: o._id.toString(), name: o.name, memberSince: o.createdAt } : undefined,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

/* ----------------------------------------------------------------------------- validation */


const listQuery = z
  .object({
    q: opt(z.string().trim().max(100)),
    city: opt(z.string().trim().max(60)),
    location: opt(z.string().trim().max(80)),
    type: z.preprocess(toArray, z.array(z.enum(PROPERTY_TYPES, 'Unknown property type.')).max(6).optional()),
    minPrice: opt(z.coerce.number().int().min(0)),
    maxPrice: opt(z.coerce.number().int().min(0)),
    minArea: opt(z.coerce.number().int().min(0)),
    maxArea: opt(z.coerce.number().int().min(0)),
    bedrooms: opt(z.coerce.number().int().min(0).max(20)),
    furnishing: opt(z.enum(FURNISHING)),
    // Default: best match when searching by keyword, otherwise newest first.
    sort: z.preprocess(blankToUndef, z.enum(['relevance', 'newest', 'price-asc', 'price-desc', 'area-desc']).optional()),
    page: z.preprocess(blankToUndef, z.coerce.number().int().min(1).max(1000).default(1)),
    limit: z.preprocess(blankToUndef, z.coerce.number().int().min(1).max(48).default(12)),
  })
  .refine((v) => v.minPrice === undefined || v.maxPrice === undefined || v.minPrice <= v.maxPrice, { message: 'Min price cannot be more than max price.', path: ['minPrice'] })
  .refine((v) => v.minArea === undefined || v.maxArea === undefined || v.minArea <= v.maxArea, { message: 'Min area cannot be more than max area.', path: ['minArea'] });

/** Fields as they arrive in multipart/form-data (all strings). No defaults here: PATCH must not reset fields. */
const fields = {
  title: z.string().trim().min(5, 'Title must be at least 5 characters.').max(120),
  description: z.string().trim().min(20, 'Description must be at least 20 characters.').max(5000),
  type: z.enum(PROPERTY_TYPES, 'Choose a property type.'),
  price: z.coerce.number('Enter a price.').int('Price must be a whole number of rupees.').min(10_000, 'Price must be at least ₹10,000.').max(10_000_000_000, 'Price is too high.'),
  areaSqft: z.coerce.number('Enter the area.').int().min(50, 'Area must be at least 50 sq ft.').max(10_000_000),
  bedrooms: z.coerce.number().int().min(0).max(20),
  bathrooms: z.coerce.number().int().min(0).max(20),
  furnishing: z.enum(FURNISHING),
  amenities: z.preprocess((v) => toArray(v) ?? [], z.array(z.enum(AMENITIES, 'Unknown amenity.')).max(AMENITIES.length)),
  address: z.string().trim().max(200),
  locality: z.string().trim().min(2, 'Enter the locality / area.').max(80),
  city: z.string().trim().min(2, 'Enter the city.').max(60),
  state: z.string().trim().min(2, 'Enter the state.').max(60),
  pincode: z.string().trim().refine((v) => v === '' || /^[1-9]\d{5}$/.test(v), 'Enter a valid 6-digit PIN code.'),
  status: z.enum(['available', 'sold']),
};
const optionalOnCreate = ['bedrooms', 'bathrooms', 'furnishing', 'amenities', 'address', 'pincode', 'status'];
const createBody = z.object(
  Object.fromEntries(Object.entries(fields).map(([k, s]) => [k, optionalOnCreate.includes(k) ? opt(s) : s])),
);
const updateBody = z.object({
  ...Object.fromEntries(Object.entries(fields).map(([k, s]) => [k, opt(s)])),
  // An explicitly empty "amenities" field means "clear them all"; an absent one means "unchanged".
  amenities: z.preprocess((v) => (v === undefined ? undefined : (toArray(v) ?? [])), z.array(z.enum(AMENITIES, 'Unknown amenity.')).max(AMENITIES.length).optional()),
  removeImageIds: z.preprocess((v) => toArray(v) ?? [], z.array(objectId).max(4)),
  version: opt(z.coerce.number().int().min(0)),
});

const idParam = z.object({ id: objectId });
const idOrSlugParam = z.object({ idOrSlug: z.string().trim().min(1).max(160).regex(/^[a-z0-9-]+$/i, 'Invalid property.') });

function toDoc(body) {
  const { address, locality, city, state, pincode, removeImageIds, ...rest } = body;
  const doc = { ...rest };
  for (const [k, v] of Object.entries({ address, locality, city, state, pincode })) if (v !== undefined) doc[`location.${k}`] = v;
  for (const k of Object.keys(doc)) if (doc[k] === undefined) delete doc[k];
  return doc;
}

function slugify(title) {
  const base = title.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_-]+/g, '-').slice(0, 80).replace(/-+$/, '');
  return `${base || 'property'}-${crypto.randomBytes(3).toString('hex')}`;
}

/**
 * Browsers must revalidate every time (cheap: strong ETag -> 304), so an owner never sees their
 * old price after saving. The server-side cache below is what absorbs the load.
 */
const PUBLIC_CACHE = 'no-cache';

/* ----------------------------------------------------------------------------- read */

router.get('/meta', async (_req, res) => {
  const key = 'meta';
  let body = cache.get(key);
  if (!body) {
    const gen = cache.generation;
    const [cities, range] = await Promise.all([
      Property.aggregate([
        { $match: { status: 'available' } },
        { $group: { _id: '$location.city', count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
        { $limit: 30 },
      ]),
      Property.aggregate([{ $match: { status: 'available' } }, { $group: { _id: null, minPrice: { $min: '$price' }, maxPrice: { $max: '$price' }, total: { $sum: 1 } } }]),
    ]);
    body = {
      types: PROPERTY_TYPES,
      amenities: AMENITIES,
      furnishing: FURNISHING,
      cities: cities.map((c) => ({ name: c._id, count: c.count })),
      priceRange: range[0] ? { min: range[0].minPrice, max: range[0].maxPrice } : { min: 0, max: 0 },
      total: range[0]?.total || 0,
      maxImages: config.maxImagesPerProperty,
    };
    cache.set(key, body, gen);
  }
  res.set('Cache-Control', PUBLIC_CACHE).json(body);
});

router.get('/', validate({ query: listQuery }), async (req, res) => {
  const q = req.valid.query;
  const sortKey = q.sort ?? (q.q ? 'relevance' : 'newest');
  const key = `list:${JSON.stringify({ ...q, sort: sortKey })}`;
  const hit = cache.get(key);
  if (hit) return res.set('Cache-Control', PUBLIC_CACHE).set('X-Cache', 'HIT').json(hit);
  const gen = cache.generation;

  const filter = { status: 'available' };
  const and = [];
  if (q.q) filter.$text = { $search: q.q };
  if (q.city) filter['location.cityKey'] = cityKey(q.city);
  if (q.location) {
    const loc = locationFilter(q.location);
    if (loc) and.push(...loc.$and);
  }
  if (and.length) filter.$and = and;
  if (q.type?.length) filter.type = { $in: q.type };
  if (q.minPrice !== undefined || q.maxPrice !== undefined) filter.price = { ...(q.minPrice !== undefined && { $gte: q.minPrice }), ...(q.maxPrice !== undefined && { $lte: q.maxPrice }) };
  if (q.minArea !== undefined || q.maxArea !== undefined) filter.areaSqft = { ...(q.minArea !== undefined && { $gte: q.minArea }), ...(q.maxArea !== undefined && { $lte: q.maxArea }) };
  if (q.bedrooms !== undefined) filter.bedrooms = { $gte: q.bedrooms };
  if (q.furnishing) filter.furnishing = q.furnishing;

  const relevance = sortKey === 'relevance' && q.q;
  const sort = relevance
    ? { score: { $meta: 'textScore' }, createdAt: -1 }
    : { relevance: { createdAt: -1 }, newest: { createdAt: -1 }, 'price-asc': { price: 1 }, 'price-desc': { price: -1 }, 'area-desc': { areaSqft: -1 } }[sortKey];
  const [items, total] = await Promise.all([
    Property.find(filter, relevance ? { score: { $meta: 'textScore' } } : undefined).sort({ ...sort, _id: -1 }).skip((q.page - 1) * q.limit).limit(q.limit).lean(),
    Property.countDocuments(filter),
  ]);
  const body = { items: items.map((p) => serializeProperty(p)), page: q.page, limit: q.limit, total, totalPages: Math.max(1, Math.ceil(total / q.limit)), sort: sortKey };
  cache.set(key, body, gen);
  res.set('Cache-Control', PUBLIC_CACHE).set('X-Cache', 'MISS').json(body);
});

router.get('/mine', requireAuth, async (req, res) => {
  const items = await Property.find({ owner: req.user._id }).sort({ createdAt: -1 }).lean();
  const counts = await Appointment.aggregate([
    { $match: { owner: req.user._id, status: { $ne: 'cancelled' } } },
    { $group: { _id: '$property', pending: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } }, total: { $sum: 1 } } },
  ]);
  const byId = new Map(counts.map((c) => [c._id.toString(), c]));
  res.set('Cache-Control', 'private, no-store').json({
    items: items.map((p) => ({ ...serializeProperty(p), requests: { pending: byId.get(p._id.toString())?.pending || 0, total: byId.get(p._id.toString())?.total || 0 } })),
  });
});

async function findByIdOrSlug(idOrSlug) {
  const query = /^[a-f\d]{24}$/i.test(idOrSlug) ? { _id: idOrSlug } : { slug: idOrSlug.toLowerCase() };
  return Property.findOne(query).populate('owner', 'name createdAt').lean();
}

router.get('/:idOrSlug', validate({ params: idOrSlugParam }), async (req, res) => {
  const key = `one:${req.valid.params.idOrSlug.toLowerCase()}`;
  let body = cache.get(key);
  if (!body) {
    const gen = cache.generation;
    const p = await findByIdOrSlug(req.valid.params.idOrSlug);
    if (!p) throw notFound('This property does not exist or has been removed.');
    body = { property: serializeProperty(p, { owner: true }) };
    cache.set(key, body, gen);
  }
  res.set('Cache-Control', PUBLIC_CACHE).json(body);
});

/**
 * "Similar" = same city first, then same type, a similar budget (0.6x to 1.6x) and the same BHK;
 * ties go to the closest price. Better than "same city OR same type, newest first", which showed
 * ₹2 Cr Bengaluru flats under a ₹90 L Mumbai 1 BHK.
 */
router.get('/:idOrSlug/similar', validate({ params: idOrSlugParam }), async (req, res) => {
  const p = await findByIdOrSlug(req.valid.params.idOrSlug);
  if (!p) throw notFound('This property does not exist or has been removed.');
  const city = p.location.cityKey ?? cityKey(p.location.city);
  const items = await Property.aggregate([
    { $match: { _id: { $ne: p._id }, status: 'available', $or: [{ 'location.cityKey': city }, { type: p.type }] } },
    {
      $addFields: {
        _score: {
          $add: [
            { $cond: [{ $eq: ['$location.cityKey', city] }, 4, 0] },
            { $cond: [{ $eq: ['$type', p.type] }, 2, 0] },
            { $cond: [{ $and: [{ $gte: ['$price', p.price * 0.6] }, { $lte: ['$price', p.price * 1.6] }] }, 2, 0] },
            { $cond: [{ $eq: ['$bedrooms', p.bedrooms] }, 1, 0] },
          ],
        },
        _gap: { $abs: { $subtract: ['$price', p.price] } },
      },
    },
    { $sort: { _score: -1, _gap: 1 } },
    { $limit: 4 },
  ]);
  res.set('Cache-Control', PUBLIC_CACHE).json({ items: items.map((x) => serializeProperty(x)) });
});

/* ----------------------------------------------------------------------------- write */

/** Loads :id and enforces ownership *before* any upload is parsed. */
async function loadOwned(req, _res, next) {
  const parsed = idParam.safeParse(req.params);
  if (!parsed.success) throw badRequest('Invalid id.');
  const property = await Property.findById(parsed.data.id);
  if (!property) throw notFound('This property does not exist or has been removed.');
  if (!property.owner.equals(req.user._id)) throw forbidden('You can only change your own listings.');
  if (property.isDemo) throw forbidden('Demo listings are read-only so every reviewer sees the same data. List your own property to try editing and deleting.');
  req.property = property;
  next();
}

router.post('/', requireAuth, writeLimiter, parseImages, validate({ body: createBody }), async (req, res) => {
  const idempotencyKey = idempotencyKeyOf(req);
  if (idempotencyKey) {
    const existing = await Property.findOne({ owner: req.user._id, idempotencyKey }).lean();
    if (existing) return res.status(200).json({ property: serializeProperty(existing), replayed: true });
  }
  if (!req.images.length) throw badRequest('Add at least one photo of the property.');

  const images = await uploadImages(req.images, { ownerId: req.user._id.toString() });
  const doc = toDoc(req.body);
  const property = new Property({ owner: req.user._id, slug: slugify(req.body.title), images, idempotencyKey });
  property.set(doc);
  try {
    await property.save();
  } catch (err) {
    await deleteImages(images);
    if (err.code === 11000 && idempotencyKey) {
      const existing = await Property.findOne({ owner: req.user._id, idempotencyKey }).lean();
      if (existing) return res.status(200).json({ property: serializeProperty(existing), replayed: true });
    }
    throw err;
  }
  cache.bust();
  res.status(201).json({ property: serializeProperty(property) });
});

router.patch('/:id', requireAuth, writeLimiter, loadOwned, parseImages, validate({ body: updateBody }), async (req, res) => {
  const { property } = req;
  if (req.body.version !== undefined && req.body.version !== property.__v) {
    throw new HttpError(409, 'This listing was changed somewhere else (another tab or device). Reload the page to see the latest version, then make your changes again.');
  }
  const remove = new Set(req.body.removeImageIds);
  const kept = property.images.filter((img) => !remove.has(img._id.toString()));
  const removed = property.images.filter((img) => remove.has(img._id.toString()));
  const total = kept.length + req.images.length;
  if (total > config.maxImagesPerProperty) throw badRequest(`A property can have at most ${config.maxImagesPerProperty} photos. Remove some first.`);
  if (total < 1) throw badRequest('A property needs at least one photo.');

  const uploaded = req.images.length ? await uploadImages(req.images, { ownerId: req.user._id.toString() }) : [];
  const doc = toDoc(req.body);
  property.set(doc);
  property.images = [...kept.map((i) => i.toObject()), ...uploaded];
  try {
    await property.save();
  } catch (err) {
    await deleteImages(uploaded);
    if (err instanceof mongoose.Error.VersionError) throw new HttpError(409, 'This listing was changed somewhere else. Reload the page and try again.');
    throw err;
  }
  await deleteImages(removed);
  // Keep the dashboard snapshot of this listing in step (title, place and cover photo).
  await Appointment.updateMany(
    { property: property._id },
    {
      $set: {
        'propertySnapshot.title': property.title,
        'propertySnapshot.city': property.location.city,
        'propertySnapshot.locality': property.location.locality,
        'propertySnapshot.image': property.images[0]?.url,
      },
    },
  );
  cache.bust();
  res.json({ property: serializeProperty(property) });
});

router.delete('/:id', requireAuth, writeLimiter, loadOwned, async (req, res) => {
  const { property } = req;
  await property.deleteOne();
  await Appointment.updateMany(
    { property: property._id, status: { $ne: 'cancelled' } },
    { $set: { status: 'cancelled', active: false, cancelledBy: 'system', cancelReason: 'The listing was removed by the owner.' } },
  );
  await deleteImages(property.images);
  cache.bust();
  res.json({ message: 'Listing deleted.', id: property._id.toString() });
});

export default router;
