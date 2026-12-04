/**
 * Count-Min Sketch: `depth` rows of `width` counters, one independent hash per row.
 * add(key) increments one counter per row; query(key) returns the MINIMUM of the key's counters.
 * Colliding keys share counters, so the result is never below the true count (for non-negative updates)
 * and can be above it. With width w and depth d, error <= (e/w)*N with probability >= 1 - e^-d.
 */
export class CountMinSketch {
  constructor(width = 64, depth = 4) {
    this.width = width;
    this.depth = depth;
    this.rows = Array.from({ length: depth }, () => new Uint32Array(width));
    this.total = 0;
  }

  /** 32-bit FNV-1a with a per-row seed and a murmur-style finalizer. */
  hash(key, row) {
    let h = (2166136261 ^ Math.imul(row + 1, 0x9e3779b1)) >>> 0;
    const s = String(key);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
    return (h >>> 0) % this.width;
  }

  add(key, count = 1) {
    for (let r = 0; r < this.depth; r++) this.rows[r][this.hash(key, r)] += count;
    this.total += count;
  }

  query(key) {
    let m = Infinity;
    for (let r = 0; r < this.depth; r++) m = Math.min(m, this.rows[r][this.hash(key, r)]);
    return m;
  }

  /** Theoretical additive error bound epsilon*N and its failure probability delta. */
  errorBound() {
    return { epsilon: Math.E / this.width, delta: Math.exp(-this.depth), maxError: (Math.E / this.width) * this.total };
  }
}

export const compositeKey = (...parts) => parts.join('|');
