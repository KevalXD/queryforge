<div align="center">

<img src="public/logo.svg" alt="QueryPilot logo" width="72" height="72">

# QueryPilot

**Adaptive SQL Optimization Lab**

An adaptive query optimization laboratory that demonstrates how inaccurate cardinality estimates influence join planning — and how runtime feedback can correct the remaining execution plan.

[**Live demo**](https://queryforge-beta.vercel.app/) · [GitHub repository](https://github.com/KevalXD/queryforge)

<img src="docs/assets/querypilot-hero.png" alt="QueryPilot landing page: 'See what your query optimizer missed.' with the Launch QueryPilot button" width="900">

</div>

## Overview

Cost-based optimizers choose join orders and join methods from row-count estimates. When columns are correlated, the independence assumption can be wrong by a large factor, and one bad estimate can make the whole plan expensive.

QueryPilot is a browser-only lab that makes this visible. It generates a deterministic retail dataset, estimates a filtered query's cardinality three ways, picks a join order with dynamic programming, **physically executes** the plan in memory, compares observed rows against estimates, and re-optimizes the *unexecuted* part of the plan when the Q-error crosses a threshold.

> **QueryPilot is an in-memory simulator, not a database engine.** The SQL shown is a generated preview of the supported query shape; no database executes it.

## Contents

[Screenshots](#screenshots) · [Architecture](#architecture) · [How it works](#how-it-works) · [See QueryPilot in 90 seconds](#see-querypilot-in-90-seconds) · [Run locally](#run-locally) · [Limitations](#limitations) · [Credits](#credits-and-disclosure) · [Team](#team)

## Screenshots

All images were captured from the running application at desktop widths (1280–1440 px), using the **Independence statistics: correction changes the join order** preset (`planChange` in `src/data/scenarios.js`).

### Estimator comparison

For `South | Mobile` orders, independence estimates 291 rows, the composite Count-Min Sketch estimates 737, and the exact scan finds 737 (Q-error 2.53× vs 1.00×).

<img src="docs/assets/querypilot-estimation.png" alt="Cardinality estimation panel: independence 291, composite Count-Min Sketch 737, actual 737, with Q-errors 2.53x and 1.00x and histograms" width="900">

### Adaptive execution

The optimizer starts with `Order_Items → Orders → Products → Customers`. Scanning Orders returns 737 rows against 291 estimated; the Products join then returns 381 rows against 1,499 estimated (Q-error 3.93× > 2). The executed prefix stays fixed and DP re-plans the rest.

<img src="docs/assets/querypilot-adaptive.png" alt="Adaptive execution panel showing the initial plan, two corrections with before and after remaining plans, the final plan, and the per-operation execution trace" width="900">

### Explainable Optimization Replay

A six-stage walkthrough (initial estimate, observed reality, threshold breach, executed prefix, DP re-optimization, final outcome). Stage 5 compares the remaining plan before and after correction:

<img src="docs/assets/querypilot-adaptive-replay.png" alt="Replay modal stage 5: executed prefix Order_Items; remaining work changes from Orders, Products, Customers to Products, Orders, Customers" width="720">

<details>
<summary>More: query workspace and final report</summary>

<img src="docs/assets/querypilot-workspace.png" alt="Query configuration controls: scenario, region, channel, category, minimum order value, estimation method, statistics freshness" width="900">

<img src="docs/assets/querypilot-final-report.png" alt="Final report comparing baseline and adaptive runs on the same data" width="900">

</details>

## Architecture

The engine in `src/engine/` is plain JavaScript with no React dependency. Components only render what the pipeline returns.

```mermaid
flowchart LR
  subgraph UI["UI — src/App.jsx, src/components/"]
    QC[QueryControls]
    VIEW[EstimateComparison · ExecutionPlan<br/>AdaptiveTrace · DecisionReplay · FinalReport]
  end
  subgraph DATA["Data — src/data/"]
    GEN[demoDataset.js<br/>seeded generator]
    SC[scenarios.js<br/>presets]
  end
  subgraph ENG["Engine — src/engine/"]
    PIPE[pipeline.js<br/>runPipeline]
    EST[cardinalityEstimator.js<br/>histogram.js · countMinSketch.js]
    DP[joinOptimizer.js<br/>subset DP]
    EXE[adaptiveExecutor.js<br/>NL / hash joins · Q-error · re-optimize]
  end
  QC --> PIPE
  SC --> QC
  GEN --> PIPE
  PIPE --> EST --> DP --> EXE
  EXE -- "observed rows, Q-error > threshold:<br/>update stats, fix executed prefix" --> DP
  EXE --> VIEW
```

### Adaptive execution flow

```mermaid
flowchart TD
  A[Initial DP plan] --> B[Execute next scan or join<br/>physically, in memory]
  B --> C[Observe actual rows]
  C --> D["Q-error = max(est/act, act/est)"]
  D --> E{Q-error > threshold?}
  E -- no --> F{Operations left?}
  E -- yes --> G[Update statistics<br/>observed cardinality and selectivity]
  G --> H[Keep executed prefix fixed<br/>observed cards as DP start state]
  H --> I[Re-run DP over remaining tables]
  I --> F
  F -- yes --> B
  F -- no --> J[Final execution report]
```

### Data model

Foreign keys are taken from `generateDataset` and the `JOINS` list in `src/engine/pipeline.js`.

```mermaid
erDiagram
  CUSTOMERS ||--o{ ORDERS : "orders.customer_id → customers.id"
  ORDERS ||--o{ ORDER_ITEMS : "order_items.order_id → orders.id"
  PRODUCTS ||--o{ ORDER_ITEMS : "order_items.product_id → products.id"
  CUSTOMERS { int id PK  string region  string segment }
  ORDERS { int id PK  int customer_id FK  string region  string channel  int order_value }
  ORDER_ITEMS { int id PK  int order_id FK  int product_id FK  int quantity }
  PRODUCTS { int id PK  string category  string price_band }
```

The dataset (seed 42) has 400 customers, 3,000 orders, 60 products and a variable number of order items. Skew is built in on purpose: `channel` depends on `region` (90% Mobile in South, 15% elsewhere), order value is log-normal, and product popularity follows a Zipf law.

## How it works

### Cardinality estimation

- **Histograms:** categorical (region, channel, category) and a 12-bucket equi-width histogram for order value.
- **Independence:** `N × P(region) × P(channel) × P(value ≥ min)`.
- **Correlation-aware:** a composite Count-Min Sketch over the key `region|channel`, multiplied by the histogram selectivity for the value predicate.
- **Actual:** an exact scan of Orders, used for validation.
- **Q-error:** `max(est/actual, actual/est)`, with zero counts clamped to 1 row.

### Count-Min Sketch

`src/engine/countMinSketch.js` is a real sketch: `depth` rows of `width` counters (default 4 × 64). Each row uses a seeded FNV-1a hash with a murmur-style finalizer. `add(key)` increments one counter per row, and `query(key)` returns the **minimum** of the key's counters. Colliding keys share counters, so a result can be too high but never below the true count. The theoretical bound is error ≤ (e/width)·N with probability ≥ 1 − e^(−depth). It supports equality on the sketched pair only.

### Dynamic-programming join ordering

`src/engine/joinOptimizer.js` runs subset DP over bitmask states, restricted to **left-deep** plans. For each subset it keeps the cheapest plan, and it extends a subset only with a table that has a join edge into it. Output size is `|left| × |right| × Π selectivity`, with foreign-key selectivity `1/|parent table|`. For each extension it picks the cheaper of nested loop (`N × M`) and hash join (`N + M + output`). Tests compare the DP cost with exhaustive enumeration.

### Adaptive execution

1. Execute the plan table by table. Scans and joins really run, using either a nested-loop path or a hash-join path (build right, probe left).
2. Record observed rows and compute Q-error against the plan's estimate.
3. If Q-error exceeds the threshold, update statistics: observed base cardinality, observed join selectivity and observed prefix cardinality.
4. Re-run DP over the remaining tables with the executed prefix fixed and its observed cardinalities as the start state.
5. Continue with the corrected plan.

A scan of a table is treated as a statistics-collector observation made before its join starts. A correction is only triggered when something is left to reorder.

### Explainable Optimization Replay

`DecisionReplay.jsx` does not recompute anything. It reads the same objects the pipeline already produced (`initialPlan`, `estimates`, `adaptive.trace`, `adaptive.events`, `baseline`), so what it shows is what actually ran. Stages: initial estimate and plan; observed vs estimated rows; Q-error vs threshold; executed prefix; remaining plan before and after correction with estimated cost; final plan, result rows and abstract cost for baseline vs adaptive. When several corrections occurred, each can be replayed.

## See QueryPilot in 90 seconds

1. Open the [live app](https://queryforge-beta.vercel.app/) and press **Launch QueryPilot**.
2. In the scenario menu choose **Independence statistics: correction changes the join order**. It runs immediately.
3. *"This query filters Orders to South and Mobile. The optimizer's independence estimate is 291 rows. The Count-Min Sketch over the region and channel pair says 737, and an exact scan says 737. Region and channel are correlated, so multiplying their frequencies underestimates by 2.53×."*
4. *"The plan was built on 291. When execution scans Orders it sees 737, which is above our Q-error threshold of 2."*
5. Scroll to **Adaptive execution**. *"The Products join then returns 381 rows where 1,499 were expected, a 3.93× error. Order_Items has already been scanned, so that part stays fixed."*
6. Press **Explain this optimization** and go to stage 5. *"Before correction the remaining order was Orders, Products, Customers. After updating statistics from what we observed, DP picks Products, Orders, Customers."*
7. *"DP chose it because, with the observed cardinalities as the starting state, that connected order has the lowest abstract cost among the remaining options."*
8. Go to the last stage. *"Both runs return 105 rows. The abstract cost drops from 12,674 to 9,720. That is a model unit, not time."*

## Run locally

**Prerequisites:** Node.js and npm (a version supported by Vite 8). There is no backend, database, API key or environment variable.

```bash
npm ci
npm run dev      # http://localhost:5173
npm test         # node:test, 15 tests in tests/engine.test.js
npm run build    # outputs dist/
```

Deployment is a static Vite build on Vercel (`vercel.json`).

## Limitations

- **Browser-based, in-memory execution.** There is no external or production database.
- **SQL is a preview.** Arbitrary SQL is not parsed or executed. One fixed query shape is supported: a four-table foreign-key chain with the listed filters.
- **Small, synthetic data.** Four tables, 3,000 orders, deterministic from a seed.
- **Left-deep plans only.** Bushy plans are not considered.
- **Simplified abstract cost model.** Nested loop is `N × M`; hash join is `N + M + output`. Costs are row-touch units, **not milliseconds**. The model ignores memory limits, spilling, indexes, I/O, parallelism and sort orders.
- **No measured latency, CPU or memory benchmarks.**
- **Correction is not guaranteed to win.** It reacts only to what it has observed, so it can cost more than the original plan when unobserved skew appears later (the Electronics category shows this).
- **Sketch scope.** The sketch answers equality on `region|channel` only; the value predicate still uses a histogram.

## Credits and disclosure

- Started from a generic UI starter that was available before the competition (Button, Card, Header, InputField, StatusBadge and Table components, plus the Kobbe theme tokens). Dependencies are unchanged: React 18 and Vite.
- Visual style inspired by public design references (colour and typography notes only).
- The problem-specific QueryPilot implementation (engine, components and tests) was generated with Claude AI assistance. This repository does not claim that any problem-specific logic was prepared before the competition.
- Screenshots in `docs/assets/` were captured from the running application.

## Team

Department of Information Science and Engineering (ISE), Semester 5, MITE.

| Name | USN | Email | Role |
| --- | --- | --- | --- |
| Keval R Jain | 4MT24IS069 | 4mt24is069@mite.ac.in | Member |
| Dhruv T Shetty | 4MT24IS047 | 4mt24is047@mite.ac.in | Captain |
| Nithesh | 4MT24IS098 | 4mt24is098@mite.ac.in | Member |
| Amoghavarsha N Hegde | 4MT24IS016 | 4mt24is016@mite.ac.in | Member |

Team ID and individual contributions were not supplied and are intentionally not stated here.
