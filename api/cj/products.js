const CJ_ORIGIN = 'https://developers.cjdropshipping.com';

let tokenPromise;
let cachedToken;
let tokenExpiresAt = 0;

async function accessToken() {
  if (cachedToken && Date.now() < tokenExpiresAt) return cachedToken;
  if (!tokenPromise) {
    tokenPromise = (async () => {
      const response = await fetch(`${CJ_ORIGIN}/api2.0/v1/authentication/getAccessToken`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: process.env.CJ_API_KEY }),
        signal: AbortSignal.timeout(10000),
      });
      const payload = await response.json();
      if (!response.ok || payload.code !== 200 || !payload.data?.accessToken) {
        throw new Error('CJ authentication failed');
      }
      cachedToken = payload.data.accessToken;
      const expiry = Date.parse(payload.data.accessTokenExpiryDate);
      tokenExpiresAt = Number.isFinite(expiry) ? expiry - 60 * 60 * 1000 : Date.now() + 60 * 60 * 1000;
      return cachedToken;
    })().finally(() => { tokenPromise = undefined; });
  }
  return tokenPromise;
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }
  if (!process.env.CJ_API_KEY) {
    return res.status(503).json({ ok: false, error: 'CJ integration is not configured' });
  }

  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q.length < 2 || q.length > 80) {
    return res.status(400).json({ ok: false, error: 'q must be 2–80 characters' });
  }
  const page = Number(req.query.page ?? 1);
  if (!Number.isInteger(page) || page < 1 || page > 100) {
    return res.status(400).json({ ok: false, error: 'page must be 1–100' });
  }

  try {
    const url = new URL('/api2.0/v1/product/listV2', CJ_ORIGIN);
    url.searchParams.set('keyWord', q);
    url.searchParams.set('page', String(page));
    url.searchParams.set('size', '12');
    const response = await fetch(url, {
      headers: { 'CJ-Access-Token': await accessToken() },
      signal: AbortSignal.timeout(10000),
    });
    const payload = await response.json();
    if (!response.ok || payload.code !== 200 || !payload.data) {
      throw new Error('CJ product query failed');
    }
    const groups = Array.isArray(payload.data.content) ? payload.data.content : [];
    const products = groups.flatMap(group => group.productList ?? []).slice(0, 12).map(item => ({
      id: item.id,
      name: item.nameEn,
      sku: item.sku,
      image: item.bigImage,
      retailPriceUsd: Math.round(Number(item.nowPrice ?? item.sellPrice) * 1.4 * 100) / 100,
      category: item.threeCategoryName ?? '',
      inventory: item.warehouseInventoryNum ?? null,
    }));
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    return res.status(200).json({ ok: true, source: 'CJdropshipping', page, products });
  } catch {
    return res.status(502).json({ ok: false, error: 'CJ is temporarily unavailable' });
  }
}
