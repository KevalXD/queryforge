/** Deterministic synthetic retail dataset (seeded PRNG). Same seed => identical data on every run. */
export function mulberry32(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const REGIONS = ['South', 'North', 'East', 'West'];
export const CHANNELS = ['Mobile', 'Desktop'];
export const CATEGORIES = ['Electronics', 'Home', 'Fashion', 'Grocery', 'Toys'];

/**
 * Correlations / skew built in on purpose:
 *  - Orders.channel depends on region (90% Mobile in South, 15% elsewhere).
 *  - Orders.value is log-normal (heavy right tail) and lower for Mobile orders.
 *  - Order_Items.product_id follows a Zipf law; product ids are grouped by category,
 *    so Electronics (ids 0..11) holds most of the item volume.
 * Foreign keys: orders.customer_id -> customers.id, order_items.order_id -> orders.id,
 *               order_items.product_id -> products.id.
 */
export function generateDataset({ seed = 42, customers = 400, orders = 3000, products = 60 } = {}) {
  const rnd = mulberry32(seed);
  const normal = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const perCat = Math.ceil(products / CATEGORIES.length);

  const productsT = Array.from({ length: products }, (_, id) => ({
    id, category: CATEGORIES[Math.min(CATEGORIES.length - 1, Math.floor(id / perCat))], price_band: ['low', 'mid', 'high'][id % 3]
  }));
  const customersT = Array.from({ length: customers }, (_, id) => ({
    id, region: rnd() < 0.3 ? 'South' : REGIONS[1 + Math.floor(rnd() * 3)], segment: rnd() < 0.25 ? 'Premium' : 'Standard'
  }));

  const weights = productsT.map((_, i) => 1 / Math.pow(i + 1, 1.1));
  const wSum = weights.reduce((a, b) => a + b, 0);
  const cdf = []; weights.reduce((acc, w, i) => (cdf[i] = acc + w / wSum), 0);
  const pickProduct = () => { const u = rnd(); let i = 0; while (i < cdf.length - 1 && cdf[i] < u) i++; return i; };

  const ordersT = [], itemsT = [];
  for (let id = 0; id < orders; id++) {
    const c = customersT[Math.floor(rnd() * customers)];
    const mobile = rnd() < (c.region === 'South' ? 0.9 : 0.15);
    const value = Math.max(1, Math.round(Math.exp(4.2 + normal()) * (mobile ? 0.7 : 1.2)));
    ordersT.push({ id, customer_id: c.id, region: c.region, channel: mobile ? 'Mobile' : 'Desktop', order_value: value });
    for (let n = 1 + Math.floor(rnd() * 4); n > 0; n--)
      itemsT.push({ id: itemsT.length, order_id: id, product_id: pickProduct(), quantity: 1 + Math.floor(rnd() * 3) });
  }
  return { customers: customersT, orders: ordersT, order_items: itemsT, products: productsT };
}
