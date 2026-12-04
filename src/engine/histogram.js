/** Single-column histograms. Pure JS, no React. */

/** Categorical frequency histogram: { kind, total, counts:{value:count} }. */
export function buildCategoricalHistogram(values) {
  const counts = {};
  for (const v of values) counts[v] = (counts[v] || 0) + 1;
  return { kind: 'categorical', total: values.length, counts };
}

export function estimateEquals(hist, value) {
  return hist.counts[value] || 0;
}

/** Equi-width numeric histogram with `buckets` buckets over [min, max]. */
export function buildEquiWidthHistogram(values, buckets = 12) {
  let min = Infinity, max = -Infinity;
  for (const v of values) { if (v < min) min = v; if (v > max) max = v; }
  if (!values.length) return { kind: 'equi-width', total: 0, min: 0, max: 0, width: 1, buckets: [] };
  const width = Math.max(1, Math.ceil((max - min + 1) / buckets));
  const bs = Array.from({ length: buckets }, (_, i) => ({ lo: min + i * width, hi: min + (i + 1) * width, count: 0 }));
  for (const v of values) bs[Math.min(buckets - 1, Math.floor((v - min) / width))].count++;
  return { kind: 'equi-width', total: values.length, min, max, width, buckets: bs };
}

/** Rows with value >= lo, using linear interpolation inside the boundary bucket. */
export function estimateAtLeast(hist, lo) {
  let n = 0;
  for (const b of hist.buckets) {
    if (b.lo >= lo) n += b.count;
    else if (b.hi > lo) n += b.count * ((b.hi - lo) / (b.hi - b.lo));
  }
  return n;
}
