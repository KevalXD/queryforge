import { buildCategoricalHistogram, buildEquiWidthHistogram, estimateAtLeast } from './histogram.js';
import { CountMinSketch, compositeKey } from './countMinSketch.js';

/** Q-error = max(est/act, act/est); zero cardinalities are clamped to 1 row so the ratio stays finite. */
export function qError(estimated, actual) {
  const e = Math.max(estimated, 1), a = Math.max(actual, 1);
  return Math.max(e / a, a / e);
}

/**
 * Build optimizer statistics from a dataset.
 * freshness 'fresh': statistics reflect all rows.
 * freshness 'stale': statistics were collected when only `staleFraction` of Orders (and their items) existed.
 */
export function buildStatistics(dataset, { freshness = 'fresh', staleFraction = 0.35, sketchWidth = 64, sketchDepth = 4 } = {}) {
  const cutoff = freshness === 'stale' ? Math.ceil(dataset.orders.length * staleFraction) : dataset.orders.length;
  const orders = dataset.orders.slice(0, cutoff);
  const items = freshness === 'stale' ? dataset.order_items.filter(i => i.order_id < cutoff) : dataset.order_items;
  const sketch = new CountMinSketch(sketchWidth, sketchDepth);
  for (const o of orders) sketch.add(compositeKey(o.region, o.channel));
  return {
    freshness,
    rowCounts: { customers: dataset.customers.length, orders: orders.length, order_items: items.length, products: dataset.products.length },
    histograms: {
      region: buildCategoricalHistogram(orders.map(o => o.region)),
      channel: buildCategoricalHistogram(orders.map(o => o.channel)),
      category: buildCategoricalHistogram(dataset.products.map(p => p.category)),
      orderValue: buildEquiWidthHistogram(orders.map(o => o.order_value), 12)
    },
    sketch
  };
}

/** Exact count by scanning the real Orders table (ground truth). */
export function countActualOrders(dataset, q) {
  return dataset.orders.filter(o => o.region === q.region && o.channel === q.channel && o.order_value >= (q.minValue || 0)).length;
}

/**
 * Estimate filtered Orders cardinality two ways.
 *  independence: N * P(region) * P(channel) * P(value >= min)
 *  sketch:       CMS(region|channel) * P(value >= min)   (value predicate still assumed independent)
 */
export function estimateCardinality(q, stats, dataset) {
  const N = stats.rowCounts.orders, h = stats.histograms;
  const pRegion = (h.region.counts[q.region] || 0) / N;
  const pChannel = (h.channel.counts[q.channel] || 0) / N;
  const pValue = q.minValue ? estimateAtLeast(h.orderValue, q.minValue) / h.orderValue.total : 1;
  const independence = N * pRegion * pChannel * pValue;
  const sketchPair = stats.sketch.query(compositeKey(q.region, q.channel));
  const sketch = sketchPair * pValue;
  const actual = dataset ? countActualOrders(dataset, q) : null;
  return {
    independence, sketch, actual, pRegion, pChannel, pValue, sketchPair,
    qErrorIndependence: actual == null ? null : qError(independence, actual),
    qErrorSketch: actual == null ? null : qError(sketch, actual)
  };
}
