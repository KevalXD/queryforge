/**
 * Subset-based dynamic programming join ordering, left-deep plans only.
 * State: bitmask of joined tables. best[mask] = cheapest left-deep way to produce that subset.
 * Extension: add one table that has a join edge to the subset.
 * Cost units are ABSTRACT (row-touch counts), not milliseconds.
 */
export const DEFAULT_COST_MODEL = {
  nestedLoop: (n, m) => n * m,
  hashJoin: (n, m, out) => n + m + out
};

export function joinCost(left, right, out, model = DEFAULT_COST_MODEL) {
  const nestedLoopCost = model.nestedLoop(left, right, out);
  const hashJoinCost = model.hashJoin(left, right, out);
  return nestedLoopCost < hashJoinCost
    ? { method: 'NL', cost: nestedLoopCost, nestedLoopCost, hashJoinCost }
    : { method: 'HJ', cost: hashJoinCost, nestedLoopCost, hashJoinCost };
}

const edgesBetween = (edges, t, set) => edges.filter(e => (e.a === t && set.includes(e.b)) || (e.b === t && set.includes(e.a)));

/**
 * tables: { name: estimatedFilteredRows }   edges: [{ a, b, sel }]
 * seed (optional, for re-optimization): { order, methods, cards, cost } = already executed prefix with OBSERVED cards.
 */
export function optimizeJoinOrder({ tables, edges, seed = null, costModel = DEFAULT_COST_MODEL }) {
  const names = Object.keys(tables), n = names.length, full = (1 << n) - 1, idx = Object.fromEntries(names.map((t, i) => [t, i]));
  const maskOf = list => list.reduce((m, t) => m | (1 << idx[t]), 0);
  const best = new Map();
  let evaluated = 0;
  if (seed) {
    best.set(maskOf(seed.order), { order: [...seed.order], methods: [...seed.methods], cards: [...seed.cards], steps: seed.steps || [], cost: seed.cost || 0, card: seed.cards[seed.cards.length - 1] });
  } else {
    for (const t of names) best.set(1 << idx[t], { order: [t], methods: [], cards: [tables[t]], steps: [], cost: 0, card: tables[t] });
  }
  for (let mask = 1; mask <= full; mask++) {
    const prev = best.get(mask);
    if (!prev) continue;
    for (const t of names) {
      if (mask & (1 << idx[t])) continue;
      const es = edgesBetween(edges, t, prev.order);
      if (!es.length) continue; // not a connected extension
      const out = es.reduce((c, e) => c * e.sel, prev.card * tables[t]);
      const jc = joinCost(prev.card, tables[t], out, costModel);
      const total = prev.cost + jc.cost, nm = mask | (1 << idx[t]);
      evaluated++;
      const cur = best.get(nm);
      if (!cur || total < cur.cost) {
        best.set(nm, {
          order: [...prev.order, t], methods: [...prev.methods, jc.method], cards: [...prev.cards, out], cost: total, card: out,
          steps: [...prev.steps, { table: t, method: jc.method, leftRows: prev.card, rightRows: tables[t], outRows: out, cost: jc.cost, nestedLoopCost: jc.nestedLoopCost, hashJoinCost: jc.hashJoinCost, cumulativeCost: total }]
        });
      }
    }
  }
  const top = best.get(full);
  if (!top) throw new Error('No connected left-deep plan covers all tables');
  const subsets = [...best.entries()].filter(([, b]) => b.order.length >= 2).sort((x, y) => x[1].order.length - y[1].order.length || x[0] - y[0])
    .map(([mask, b]) => ({ mask, tables: b.order.slice().sort(), order: b.order, methods: b.methods, estRows: b.card, cost: b.cost }));
  return { order: top.order, methods: top.methods, cards: top.cards, steps: top.steps, totalCost: top.cost, subsets, evaluated, baseCards: { ...tables } };
}

/** Brute force: every connected permutation (optionally constrained to a fixed prefix). Used to validate the DP. */
export function exhaustiveBest({ tables, edges, seed = null, costModel = DEFAULT_COST_MODEL }) {
  const names = Object.keys(tables);
  let bestCost = Infinity, bestOrders = [];
  const rec = (order, card, cost) => {
    if (order.length === names.length) {
      if (cost < bestCost - 1e-9) { bestCost = cost; bestOrders = [order]; } else if (Math.abs(cost - bestCost) <= 1e-9) bestOrders.push(order);
      return;
    }
    for (const t of names) {
      if (order.includes(t)) continue;
      const es = edgesBetween(edges, t, order);
      if (!es.length) continue;
      const out = es.reduce((c, e) => c * e.sel, card * tables[t]);
      rec([...order, t], out, cost + joinCost(card, tables[t], out, costModel).cost);
    }
  };
  if (seed) rec(seed.order, seed.cards[seed.cards.length - 1], seed.cost || 0);
  else for (const t of names) rec([t], tables[t], 0);
  return { cost: bestCost, orders: bestOrders };
}
