import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.AI_HUB_ENABLED = 'true';
const { startTestApp, request, registerUser, auth } = await import('./helpers.js');
const { setFirecrawlFetch } = await import('../src/ai/firecrawl.js');
const { canonicalUrl, dedupe, isRental, parseInrPrice } = await import('../src/ai/listingUtils.js');
const { backoffDelay, fetchWithRetry } = await import('../src/lib/retry.js');

let ctx;
let user;
before(async () => {
  ctx = await startTestApp();
  user = await registerUser(ctx.app);
});
after(async () => {
  setFirecrawlFetch(null);
  await ctx.stop();
});

const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

test('utils: canonical URLs, dedupe, rentals, INR prices', () => {
  assert.equal(canonicalUrl('https://www.Example.com/Flat/123/?utm=1#x'), 'https://example.com/flat/123');
  assert.equal(dedupe([{ url: 'https://a.com/x' }, { url: 'https://www.a.com/x/' }, { url: 'https://a.com/y' }]).length, 2);
  assert.equal(isRental({ url: 'https://site.com/rent/2bhk-pune', title: '2 BHK' }), true);
  assert.equal(isRental({ url: 'https://site.com/sale/2bhk', title: '2 BHK flat for rent in Pune' }), true);
  assert.equal(isRental({ url: 'https://site.com/buy/2bhk', title: '2 BHK for sale', description: 'Good rental yield area' }), false);
  assert.equal(parseInrPrice('Price: ₹1.25 Cr onwards'), 12_500_000);
  assert.equal(parseInrPrice('Rs. 85 Lakh'), 8_500_000);
  assert.equal(parseInrPrice('INR 9,500,000'), 9_500_000);
  assert.equal(parseInrPrice('₹ 75,00,000'), 7_500_000);
  assert.equal(parseInrPrice('₹25,000 per month'), null);
});

test('retry: backoff grows and is capped; retries 429 then succeeds', async () => {
  assert.ok(backoffDelay(0, { random: () => 1 }) <= 500);
  assert.ok(backoffDelay(10, { random: () => 1, maxMs: 8000 }) <= 8000);
  let calls = 0;
  const res = await fetchWithRetry('http://x', {}, { baseMs: 1, maxMs: 5, fetchImpl: async () => (++calls < 3 ? json(429, {}, { 'retry-after': '0' }) : json(200, { ok: true })) });
  assert.equal(res.status, 200);
  assert.equal(calls, 3);
});

test('hub requires login and a Firecrawl key header', async () => {
  await request(ctx.app).post('/api/ai/search').send({ query: '3 bhk' }).expect(401);
  const r = await request(ctx.app).post('/api/ai/search').set(auth(user.token)).send({ query: '3 bhk' }).expect(400);
  assert.match(r.body.error, /Firecrawl API key/);
});

test('hub: search -> dedupe -> drop rentals -> scrape (with retry) -> heuristic rank; key never echoed', async () => {
  const seenKeys = new Set();
  let scrapeCalls = 0;
  setFirecrawlFetch(async (url, init) => {
    seenKeys.add(init.headers.Authorization);
    const body = JSON.parse(init.body);
    if (url.endsWith('/v2/search')) {
      assert.match(body.query, /3 bhk.*in Pune.*for sale/i);
      return json(200, {
        success: true,
        data: {
          web: [
            { url: 'https://homes.example/buy/3bhk-baner-1', title: '3 BHK Flat for Sale in Baner, Pune', description: 'Price ₹1.1 Cr, 1450 sq ft' },
            { url: 'https://www.homes.example/buy/3bhk-baner-1/', title: 'dup', description: 'dup' },
            { url: 'https://homes.example/rent/3bhk-kothrud', title: '3 BHK for rent in Kothrud', description: '₹40,000 per month' },
            { url: 'https://other.example/listing/77', title: 'Spacious 3 BHK in Wakad, Pune', description: 'Ready to move, ₹95 Lakh' },
          ],
        },
      });
    }
    scrapeCalls += 1;
    if (scrapeCalls === 1) return json(503, { error: 'busy' }); // first scrape fails once, then is retried
    return json(200, { success: true, data: { markdown: `# Listing\nGreat 3 BHK in Pune. ${body.url}`, metadata: { title: 'Listing' } } });
  });

  const res = await request(ctx.app)
    .post('/api/ai/search')
    .set(auth(user.token))
    .set('X-Firecrawl-Key', 'fc-test-key-123456')
    .send({ query: '3 bhk', city: 'Pune', budgetMax: 12_000_000 })
    .expect(200);

  assert.deepEqual([...seenKeys], ['Bearer fc-test-key-123456']);
  assert.equal(res.body.stats.found, 4);
  assert.equal(res.body.stats.duplicatesRemoved, 1);
  assert.equal(res.body.stats.rentalsRemoved, 1);
  assert.equal(res.body.results.length, 2);
  assert.equal(res.body.ranking.method, 'heuristic');
  assert.ok(res.body.results.every((r) => !/rent/.test(r.url)));
  assert.ok(res.body.results[0].score >= res.body.results[1].score);
  assert.equal(res.body.results.find((r) => r.url.includes('baner')).priceInr, 11_000_000);
  assert.ok(!JSON.stringify(res.body).includes('fc-test-key'), 'the key is never echoed back');
});

test('hub maps a rejected key to a clear 400', async () => {
  setFirecrawlFetch(async () => json(401, { error: 'Unauthorized' }));
  const r = await request(ctx.app).post('/api/ai/search').set(auth(user.token)).set('X-Firecrawl-Key', 'fc-wrong-key-000000').send({ query: 'villa in goa' }).expect(400);
  assert.match(r.body.error, /rejected your API key/);
});
