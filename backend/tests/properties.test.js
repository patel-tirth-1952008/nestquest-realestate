import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, request, registerUser, auth, createProperty, PNG } from './helpers.js';

let ctx;
let owner;
let other;
before(async () => {
  ctx = await startTestApp();
  owner = await registerUser(ctx.app);
  other = await registerUser(ctx.app);
});
after(() => ctx.stop());

test('create a property with 4 images; a 5th image is refused', async () => {
  const res = await createProperty(ctx.app, owner.token, { amenities: ['parking', 'gym'] }, 4).expect(201);
  assert.equal(res.body.property.images.length, 4);
  assert.deepEqual(res.body.property.amenities, ['parking', 'gym']);
  assert.equal(res.body.property.pricePerSqft, Math.round(15000000 / 1400));
  assert.match(res.body.property.slug, /^test-3-bhk-in-andheri-west-[a-f0-9]{6}$/);

  const five = await createProperty(ctx.app, owner.token, {}, 5).expect(400);
  assert.match(five.body.error, /at most 4/);
});

test('rejects non-images disguised as images, and missing photos', async () => {
  const bad = await createProperty(ctx.app, owner.token, {}, 0).attach('images', Buffer.from('<?php echo 1; ?>'), { filename: 'evil.png', contentType: 'image/png' }).expect(400);
  assert.match(bad.body.error, /not a valid image/);
  await createProperty(ctx.app, owner.token, {}, 0).expect(400);
  await createProperty(ctx.app, owner.token, { price: 'abc' }, 1).expect(400);
  await createProperty(ctx.app, owner.token, { type: 'castle' }, 1).expect(400);
});

test('logged-out users cannot create', async () => {
  await request(ctx.app).post('/api/properties').field('title', 'x').expect(401);
});

test('create is idempotent with the same Idempotency-Key (no double listing on double-click)', async () => {
  const key = `idem-${Date.now()}`;
  const a = await createProperty(ctx.app, owner.token, { title: 'Idempotent villa in Goa' }, 1, { 'Idempotency-Key': key }).expect(201);
  const b = await createProperty(ctx.app, owner.token, { title: 'Idempotent villa in Goa' }, 1, { 'Idempotency-Key': key }).expect(200);
  assert.equal(a.body.property.id, b.body.property.id);
  assert.equal(b.body.replayed, true);
});

test('filters: price range, type, location, area, text search, pagination', async () => {
  await createProperty(ctx.app, owner.token, { title: 'Budget 1 BHK in Pune', price: '4500000', areaSqft: '550', bedrooms: '1', city: 'Pune', locality: 'Wakad', state: 'Maharashtra', pincode: '411057' }).expect(201);
  await createProperty(ctx.app, owner.token, { title: 'Large villa in Bengaluru', type: 'villa', price: '52000000', areaSqft: '4000', bedrooms: '4', city: 'Bengaluru', locality: 'Whitefield', state: 'Karnataka', pincode: '560066' }).expect(201);

  const cheap = await request(ctx.app).get('/api/properties').query({ maxPrice: 5000000 }).expect(200);
  assert.ok(cheap.body.items.length >= 1);
  assert.ok(cheap.body.items.every((p) => p.price <= 5000000));

  const villas = await request(ctx.app).get('/api/properties').query({ type: 'villa', minPrice: 10000000 }).expect(200);
  assert.ok(villas.body.items.length >= 1);
  assert.ok(villas.body.items.every((p) => p.type === 'villa' && p.price >= 10000000));

  const multi = await request(ctx.app).get('/api/properties').query({ type: 'villa,apartment' }).expect(200);
  assert.ok(multi.body.items.every((p) => ['villa', 'apartment'].includes(p.type)));

  const loc = await request(ctx.app).get('/api/properties').query({ location: 'whitefield' }).expect(200);
  assert.ok(loc.body.items.every((p) => p.location.locality === 'Whitefield'));

  const area = await request(ctx.app).get('/api/properties').query({ minArea: 3000 }).expect(200);
  assert.ok(area.body.items.every((p) => p.areaSqft >= 3000));

  const text = await request(ctx.app).get('/api/properties').query({ q: 'villa', location: 'Bengaluru' }).expect(200);
  assert.ok(text.body.items.some((p) => p.title === 'Large villa in Bengaluru'));

  const sorted = await request(ctx.app).get('/api/properties').query({ sort: 'price-asc', limit: 2, page: 1 }).expect(200);
  assert.equal(sorted.body.items.length, 2);
  assert.ok(sorted.body.items[0].price <= sorted.body.items[1].price);
  assert.ok(sorted.body.totalPages >= 2);

  await request(ctx.app).get('/api/properties').query({ minPrice: 9, maxPrice: 1 }).expect(400);
  await request(ctx.app).get('/api/properties').query({ type: 'castle' }).expect(400);
  await request(ctx.app).get('/api/properties').query({ minPrice: 'abc' }).expect(400);
  // Express 5's simple query parser never builds objects, so operator keys are just unknown keys and are stripped.
  const inj = await request(ctx.app).get('/api/properties?minPrice[$gt]=0&type[$ne]=x').expect(200);
  assert.equal(inj.body.total, (await request(ctx.app).get('/api/properties').expect(200)).body.total);
});

test('list responses are cached and the cache is busted by writes', async () => {
  const first = await request(ctx.app).get('/api/properties').query({ city: 'Mumbai' }).expect(200);
  const again = await request(ctx.app).get('/api/properties').query({ city: 'Mumbai' }).expect(200);
  assert.equal(again.headers['x-cache'], 'HIT');
  await createProperty(ctx.app, owner.token, { title: 'Fresh listing in Mumbai' }).expect(201);
  const after = await request(ctx.app).get('/api/properties').query({ city: 'Mumbai' }).expect(200);
  assert.equal(after.headers['x-cache'], 'MISS');
  assert.equal(after.body.total, first.body.total + 1);
});

test('details by id and by slug, similar, meta', async () => {
  const { body } = await createProperty(ctx.app, owner.token, { title: 'Detail page flat' }).expect(201);
  const byId = await request(ctx.app).get(`/api/properties/${body.property.id}`).expect(200);
  const bySlug = await request(ctx.app).get(`/api/properties/${body.property.slug}`).expect(200);
  assert.equal(byId.body.property.id, bySlug.body.property.id);
  assert.equal(byId.body.property.owner.name, owner.user.name);
  assert.equal(byId.body.property.owner.email, undefined, 'owner email is private');
  await request(ctx.app).get(`/api/properties/${body.property.slug}/similar`).expect(200);
  await request(ctx.app).get('/api/properties/000000000000000000000000').expect(404);
  const meta = await request(ctx.app).get('/api/properties/meta').expect(200);
  assert.ok(meta.body.cities.some((c) => c.name === 'Mumbai'));
});

test('only the owner can edit or delete (a second user gets 403)', async () => {
  const { body } = await createProperty(ctx.app, owner.token, { title: 'Ownership test house', amenities: ['gym', 'lift'] }, 2).expect(201);
  const id = body.property.id;

  const hijack = await request(ctx.app).patch(`/api/properties/${id}`).set(auth(other.token)).field('price', '1').expect(403);
  assert.match(hijack.body.error, /own listings/);
  await request(ctx.app).delete(`/api/properties/${id}`).set(auth(other.token)).expect(403);
  await request(ctx.app).patch(`/api/properties/${id}`).field('price', '20000000').expect(401);

  const upd = await request(ctx.app).patch(`/api/properties/${id}`).set(auth(owner.token)).field('price', '16000000').field('status', 'sold').expect(200);
  assert.equal(upd.body.property.price, 16000000);
  assert.equal(upd.body.property.status, 'sold');
  assert.equal(upd.body.property.title, 'Ownership test house', 'PATCH leaves other fields alone');
  assert.equal(upd.body.property.bedrooms, 3, 'PATCH does not reset defaults');
  assert.deepEqual(upd.body.property.amenities, ['gym', 'lift'], 'absent amenities field leaves them unchanged');

  const cleared = await request(ctx.app).patch(`/api/properties/${id}`).set(auth(owner.token)).field('amenities', '').expect(200);
  assert.deepEqual(cleared.body.property.amenities, [], 'empty amenities field clears the list');

  const mine = await request(ctx.app).get('/api/properties/mine').set(auth(owner.token)).expect(200);
  assert.ok(mine.body.items.some((p) => p.id === id));
  const theirs = await request(ctx.app).get('/api/properties/mine').set(auth(other.token)).expect(200);
  assert.ok(!theirs.body.items.some((p) => p.id === id));

  await request(ctx.app).delete(`/api/properties/${id}`).set(auth(owner.token)).expect(200);
  await request(ctx.app).get(`/api/properties/${id}`).expect(404);
});

test('editing photos: remove one, add one, never exceed 4 or drop to 0', async () => {
  const { body } = await createProperty(ctx.app, owner.token, { title: 'Photo edit flat' }, 4).expect(201);
  const [first, ...rest] = body.property.images;
  await request(ctx.app).patch(`/api/properties/${body.property.id}`).set(auth(owner.token)).attach('images', PNG, 'extra.png').expect(400);
  const swapped = await request(ctx.app).patch(`/api/properties/${body.property.id}`).set(auth(owner.token)).field('removeImageIds', first.id).attach('images', PNG, 'new.png').expect(200);
  assert.equal(swapped.body.property.images.length, 4);
  assert.ok(!swapped.body.property.images.some((i) => i.id === first.id));
  const all = swapped.body.property.images.map((i) => i.id);
  await request(ctx.app).patch(`/api/properties/${body.property.id}`).set(auth(owner.token)).field('removeImageIds', all.join(',')).expect(400);
  assert.equal(rest.length, 3);
});

test('Indian city aliases and "locality, city" searches', async () => {
  await createProperty(ctx.app, owner.token, { title: 'Alias test flat in Whitefield', city: 'Bengaluru', locality: 'Whitefield', state: 'Karnataka', pincode: '560066' }).expect(201);
  await createProperty(ctx.app, owner.token, { title: 'Alias test flat in Gurgaon', city: 'Gurgaon', locality: 'DLF Phase 2', state: 'Haryana', pincode: '122002' }).expect(201);
  const total = async (query) => (await request(ctx.app).get('/api/properties').query(query).expect(200)).body.total;
  assert.ok((await total({ location: 'bangalore' })) >= 1, 'Bangalore finds Bengaluru');
  assert.ok((await total({ location: 'Whitefield, Bengaluru' })) >= 1);
  assert.ok((await total({ location: 'flat in whitefield bangalore' })) >= 1);
  assert.equal(await total({ location: 'whitefield mumbai' }), 0, 'every word must match');
  assert.ok((await total({ city: 'Gurugram' })) >= 1, 'listing typed as Gurgaon is found as Gurugram');
  assert.ok((await total({ city: 'bangalore' })) >= 1);
});

test('keyword search defaults to best match first', async () => {
  await createProperty(ctx.app, owner.token, { title: 'Penthouse with jacuzzi terrace', description: 'Jacuzzi on a private terrace with a jacuzzi view of the city skyline.' }).expect(201);
  await createProperty(ctx.app, owner.token, { title: 'Plain flat near jacuzzi shop', description: 'Simple flat, nothing fancy at all here really, close to market.' }).expect(201);
  const res = await request(ctx.app).get('/api/properties').query({ q: 'jacuzzi terrace' }).expect(200);
  assert.equal(res.body.sort, 'relevance');
  assert.equal(res.body.items[0].title, 'Penthouse with jacuzzi terrace');
});

test('similar listings prefer same city and budget', async () => {
  const base = (await createProperty(ctx.app, owner.token, { title: 'Similar base 1 BHK Pune', city: 'Pune', locality: 'Kothrud', price: '9000000', bedrooms: '1' }).expect(201)).body.property;
  await createProperty(ctx.app, owner.token, { title: 'Similar far pricey Mumbai', city: 'Mumbai', price: '90000000', bedrooms: '4' }).expect(201);
  const near = (await createProperty(ctx.app, owner.token, { title: 'Similar near Pune 1 BHK', city: 'Pune', locality: 'Baner', price: '9500000', bedrooms: '1' }).expect(201)).body.property;
  const sim = await request(ctx.app).get(`/api/properties/${base.slug}/similar`).expect(200);
  assert.equal(sim.body.items[0].id, near.id);
});

test('stale edit from another tab is rejected with 409 (optimistic concurrency)', async () => {
  const p = (await createProperty(ctx.app, owner.token, { title: 'Two tabs editing this' }).expect(201)).body.property;
  const tabA = await request(ctx.app).patch(`/api/properties/${p.id}`).set(auth(owner.token)).field('price', '15100000').field('version', String(p.version)).expect(200);
  assert.ok(tabA.body.property.version > p.version);
  const tabB = await request(ctx.app).patch(`/api/properties/${p.id}`).set(auth(owner.token)).field('price', '14900000').field('version', String(p.version)).expect(409);
  assert.match(tabB.body.error, /changed somewhere else/);
});

test('detail responses must be revalidated by the browser (no stale price after editing)', async () => {
  const p = (await createProperty(ctx.app, owner.token, { title: 'Cache header check' }).expect(201)).body.property;
  const res = await request(ctx.app).get(`/api/properties/${p.slug}`).expect(200);
  assert.equal(res.headers['cache-control'], 'no-cache');
  assert.ok(res.headers.etag);
});

test('cache: a result computed before a write is never stored after it', async () => {
  const { cache } = await import('../src/lib/cache.js');
  const gen = cache.generation;
  cache.bust(); // a write lands while the slow read is in flight
  cache.set('race-key', { stale: true }, gen);
  assert.equal(cache.get('race-key'), undefined);
});

test('demo listings are read-only', async () => {
  const { Property } = await import('../src/models/Property.js');
  const p = (await createProperty(ctx.app, owner.token, { title: 'Seeded demo listing' }).expect(201)).body.property;
  await Property.updateOne({ _id: p.id }, { $set: { isDemo: true } });
  const r = await request(ctx.app).patch(`/api/properties/${p.id}`).set(auth(owner.token)).field('price', '1000000').expect(403);
  assert.match(r.body.error, /Demo listings are read-only/);
  await request(ctx.app).delete(`/api/properties/${p.id}`).set(auth(owner.token)).expect(403);
});

test('saved homes: add (idempotent), list newest first, remove', async () => {
  const a = (await createProperty(ctx.app, owner.token, { title: 'Save me first' }).expect(201)).body.property;
  const b = (await createProperty(ctx.app, owner.token, { title: 'Save me second' }).expect(201)).body.property;
  await request(ctx.app).put(`/api/users/me/saved/${a.id}`).set(auth(other.token)).expect(200);
  await request(ctx.app).put(`/api/users/me/saved/${a.id}`).set(auth(other.token)).expect(200);
  await request(ctx.app).put(`/api/users/me/saved/${b.id}`).set(auth(other.token)).expect(200);
  await request(ctx.app).put('/api/users/me/saved/000000000000000000000000').set(auth(other.token)).expect(404);
  let list = await request(ctx.app).get('/api/users/me/saved').set(auth(other.token)).expect(200);
  assert.deepEqual(list.body.ids, [b.id, a.id]);
  await request(ctx.app).delete(`/api/users/me/saved/${b.id}`).set(auth(other.token)).expect(200);
  list = await request(ctx.app).get('/api/users/me/saved').set(auth(other.token)).expect(200);
  assert.deepEqual(list.body.ids, [a.id]);
  await request(ctx.app).get('/api/users/me/saved').expect(401);
});
