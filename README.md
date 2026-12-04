<p align="center">
  <img src="public/logo.svg" width="72" alt="QueryPilot connected query-path logo" />
</p>

<h1 align="center">QueryPilot</h1>

<p align="center"><strong>Adaptive SQL Optimization Lab</strong><br />
An in-memory laboratory for seeing how bad cardinality estimates affect join planning—and how runtime feedback can repair the remaining plan.</p>

<p align="center">
  <a href="https://queryforge-beta.vercel.app/"><strong>Open live demo</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/KevalXD/queryforge">View repository</a>
</p>

QueryPilot generates a deterministic four-table retail dataset, estimates a filtered query, chooses a left-deep join order with dynamic programming, physically executes the plan in the browser, and reacts when observed row counts contradict estimates. It is an educational optimizer simulator—not a production database or SQL engine.

## What to look for

| Capability | What QueryPilot shows |
|---|---|
| Cardinality estimation | Independence, composite Count-Min Sketch, and exact scan results side by side |
| Join planning | The least-cost connected left-deep plan chosen by subset-based DP |
| Adaptive execution | Q-error detection, observed statistics updates, preserved work, and remaining-plan re-optimization |
| Decision replay | A six-stage explanation with an actual before/after remaining-plan comparison |

## See QueryPilot in 90 seconds

1. Open the [live application](https://queryforge-beta.vercel.app/), then select **Independence statistics: correction changes the join order**.
2. Compare the Independence estimate with the composite sketch and the exact Orders scan. The South/Mobile correlation makes the independence estimate materially low.
3. Inspect the initial DP plan and its abstract cost model.
4. In **Adaptive execution**, point out the observed row count and Q-error that exceeds the configured threshold.
5. Choose **Explain this optimization**. The replay shows the initial estimate, observed reality, threshold decision, fixed executed prefix, and the DP-selected remaining plan.
6. In the before/after comparison, explain that completed operations are retained while the unexecuted suffix can be reordered.
7. Finish at the final report: both executions return the same rows, while costs remain abstract model units rather than timings.

For contrast, the **Sketch statistics: no correction needed** preset retains its original plan because observations stay within threshold. The **Stale statistics** preset exposes its actual sequence of multiple corrections.

## Architecture

```mermaid
flowchart LR
  subgraph UI[React UI]
    QC[Query controls]
    EV[Estimator and plan views]
    AT[Adaptive trace]
    DR[Explainable Optimization Replay]
    FR[Final report]
  end
  subgraph Data[Deterministic retail data]
    DS[Customers · Orders · Order_Items · Products]
  end
  subgraph Engine[Plain JavaScript engine]
    CE[Cardinality estimator: histograms and CMS]
    DP[Subset DP join optimizer]
    EX[Physical NL and hash joins]
    AE[Adaptive executor]
  end
  QC --> CE
  DS --> CE
  CE --> DP
  DS --> EX
  DP --> AE
  EX --> AE
  AE -->|trace and events| AT
  AE -->|initial and corrected plans| DR
  CE --> EV
  DP --> EV
  AE --> FR
```

The UI calls `runPipeline`, which composes the estimator, optimizer, baseline execution, and adaptive execution. Engine modules under `src/engine/` have no React dependency.

## Data model

```mermaid
erDiagram
  CUSTOMERS ||--o{ ORDERS : "id to customer_id"
  ORDERS ||--o{ ORDER_ITEMS : "id to order_id"
  PRODUCTS ||--o{ ORDER_ITEMS : "id to product_id"
  CUSTOMERS { number id string region string segment }
  ORDERS { number id number customer_id string region string channel number order_value }
  ORDER_ITEMS { number id number order_id number product_id number quantity }
  PRODUCTS { number id string category string price_band }
```

`generateDataset()` uses a seeded PRNG (seed `42` by default), producing 400 customers, 3,000 orders, and 60 products by default. Region influences channel choice, and product selection is skewed; those deliberate distributions create estimation and plan-correction cases.

## Adaptive execution flow

```mermaid
flowchart TD
  A[Build estimates and initial DP plan] --> B[Physically scan or join next operation]
  B --> C[Observe actual cardinality]
  C --> D[Compute Q-error]
  D --> E{Q-error exceeds threshold?}
  E -- No --> F[Continue current plan]
  E -- Yes --> G[Update observed statistics]
  G --> H[Preserve executed prefix]
  H --> I[Run DP for remaining connected tables]
  I --> J[Continue corrected suffix]
  F --> K{Operations remain?}
  J --> K
  K -- Yes --> B
  K -- No --> L[Final execution report]
```

## Implementation notes

### Cardinality estimation

- **Histograms:** categorical frequency histograms for region, channel, and category; a 12-bucket equi-width histogram for order value.
- **Independence:** `N × P(region) × P(channel) × P(value ≥ min)`. This intentionally cannot model the dataset's region/channel correlation.
- **Composite Count-Min Sketch:** a sketch keyed by `region|channel`; the optional order-value range remains histogram-based.
- **Ground truth:** `countActualOrders()` scans the actual Orders rows matching the filter.
- **Q-error:** `max(estimate / actual, actual / estimate)`. Both sides are clamped to at least one so zero-cardinality cases remain finite.

### Count-Min Sketch

The sketch has `depth` independent counter rows and `width` counters per row (defaults: 4 × 64). Each insert hashes a composite key once per row and increments that counter. A query returns the minimum of the row counters. With non-negative updates, collisions can overestimate a key but do not underestimate it. The implementation uses seeded FNV-1a hashing followed by a finalizer.

### Dynamic-programming join ordering

`optimizeJoinOrder()` keeps the cheapest plan for each table-subset bitmask. It extends a plan only with a table connected to its existing subset, estimates the intermediate cardinality through join selectivity, compares nested-loop and hash-join abstract costs, and retains the cheaper left-deep state. The final plan is reconstructed from the best full-subset state. Tests compare its cost with exhaustive connected-order enumeration.

### Physical and adaptive execution

Both nested-loop and hash-join paths operate on in-memory row objects. During adaptive execution, every first scan and join output records estimated versus observed cardinality. A threshold breach updates statistics and re-runs DP with the executed prefix fixed; only unexecuted work is eligible to change.

### Explainable Optimization Replay

**Explain this optimization** opens a six-stage walkthrough sourced from the current `runPipeline` result:

1. initial Orders estimate and initial DP plan;
2. observed execution cardinality and Q-error;
3. comparison against the selected threshold;
4. prefix already executed and therefore preserved;
5. original remaining plan versus the constrained DP result; and
6. final plan, row count, correction status, and baseline/adaptive abstract costs.

For a multi-correction run, the replay exposes each real adaptive event. For the no-correction preset it explicitly states that no re-optimization occurred.

## Run locally

**Prerequisite:** Node.js with npm. No database, API key, environment variable, or backend service is required.

```bash
npm ci
npm run dev
```

Vite prints the local URL (normally `http://localhost:5173`). Run the automated checks with:

```bash
npm test
npm run build
```

## Project layout

```text
src/
  data/         seeded retail dataset and verified scenario presets
  engine/       estimation, sketch, histograms, DP, executor, pipeline
  components/   React views, including DecisionReplay
  App.jsx       application composition
tests/          Node built-in test suite
public/         QueryPilot SVG mark
vercel.json     Vite deployment configuration
```

## Limitations and scope

- Browser-only, in-memory simulator; it has no external production database.
- The displayed SQL is a preview of one supported four-table query shape, not arbitrary SQL execution.
- Plans are connected, left-deep plans; bushy plans are out of scope.
- Cost is an abstract row-touch model: nested loop = `N × M`; hash join = `N + M + output rows`. It is **not** milliseconds or measured latency.
- The model does not include indexes, disk I/O, spills, memory limits, parallelism, sort ordering, CPU measurements, or memory benchmarks.
- Adaptive correction only learns from work already observed; it cannot predict later skew before it is encountered.

## Screenshots

No screenshots are committed yet. Browser capture is unavailable in the current documentation environment, so this repository intentionally does not include fabricated or recreated UI images. Genuine captures from the live application should be added under `docs/assets/` and referenced here.

## Credits and disclosure

- The project began from a generic UI starter available before the competition: Button, Card, Header, InputField, StatusBadge, Table components, and Kobbe theme tokens. Dependencies remain React 18 and Vite.
- Visual style draws on public design references for colour and typography notes only.
- The problem-specific QueryPilot implementation—engine, components, and tests—was generated with Claude AI assistance. This repository does not claim problem-specific logic was prepared before the competition.
- Team ID and member names were not supplied and are intentionally not inferred.
