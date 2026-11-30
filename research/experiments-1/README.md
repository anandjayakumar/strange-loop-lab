# Experiment 1 — stakes, not architecture?

Research-only branch `experiments-1`. This directory is not part of the paper and no
published validator was changed. The engine patches are opt-in; their defaults reproduce
the published V0.1/V0.6 results bit-for-bit (verified on seed 1 before the runs).

## What was added

- `tools/experiments1.ts` — staged harness (calibrate → cautious tuning → pilot → confirm →
  augment → V0.1 holdout).
- V0.6 `V06Stakes` overrides: scarcity (`resourceGain`, `resourceDensity`), fragility
  (`criticalEnergy`, `collapseChance`, `cliffExtraCost`, `cliffFatigue`, `baseCost`,
  `fatigueCostSlope`, `moveFatigue`, `restGain`, `passiveMetabolism`), epistemic
  (`energySigma`, `energyBias`, `energyStaleChance`, `strainSigma`, `strainBias`,
  `effortSigma`, `flipAt`), plus `interferenceMultiplier` and `cautiousFloor`.
- V0.1 environment overrides: `AgentEnvironment`, `SensorEnvironment`, `WorldEnvironment`
  on `EngineOptions`, a raw-energy-state research control, and a default-zero
  `passiveMetabolism` term. Zero preserves the published V0.1 physics.
- Terminal scoring is post-hoc: every row stores `ticks`, `scheduledTicks`, `alive`,
  `resources`, and `rph` (resources per 100 scheduled ticks, with zero accrual after death).

## Commands

```bash
npx tsx tools/experiments1.ts --mode calibrate
npx tsx tools/experiments1.ts --mode cautious --seed-start 21 --seeds 10
npx tsx tools/experiments1.ts --mode pilot --seeds 20
npx tsx tools/experiments1.ts --mode confirm --seeds 100
npx tsx tools/experiments1.ts --mode augment --seed-start 10001 --seeds 100 \
  --out research/experiments-1/augment-holdout.json
npx tsx tools/experiments1.ts --mode v01holdout --seed-start 10001 --seeds 100 \
  --out research/experiments-1/v01-holdout.json
npx tsx tools/experiments1.ts --mode pilot --only 1e --seeds 100 \
  --out research/experiments-1/gen3-confirm.json
```

## Headline numbers (seed 1–100 confirm; holdout 10001–10100 where noted)

### V0.6, Gen 1 baseline (800 ticks)

| Architecture | Survival | Resources | R/100 ticks | Min energy |
|---|---:|---:|---:|---:|
| Full | 100% | 57.4 | 7.17 | 27.8 |
| Reactive | 100% | 59.9 | 7.49 | 17.6 |

Paired resource difference: **−0.32 [−1.04, 0.38] per 100 ticks, p = 0.39**. The published
"reactive wins Gen 1–2 resources" is a point estimate, not a significant effect.

### V0.6, epistemic-stakes ladder (Gen 1, 1,200 ticks)

| Rung | Full | Reactive | Cautious floor 60 |
|---|---|---|---|
| E0 (fragility, clean sensor) | 99%, 5.24 | 97%, 3.65 | 100%, 5.63 |
| E2 (bias 6, σ 6, stale .18) | 96%, 4.70 | 76%, 2.92 | 99%, 5.64 |
| E3 (bias 9, σ 9, stale .26) | 76%, 3.97 | 7%, 0.38 | 100%, 5.64 |
| E4 (bias 12, σ 12, stale .34) | 50%, 2.44 | 0%, 0.24 | 98%, 5.34 |

Cells are survival and resources per 100 scheduled ticks. Gen 2 replicates. Full beats the
unmodified reactive by **+50 to +69 pp** at E3–E4 (p = 0.0001), but **cautious floor 60
beats full by +22 to +48 pp survival and +1.7 to +2.9 R/100 at the same rungs**
(p = 0.0001). The holdout (seeds 10001–10100) gives the same ordering.

### V0.6, does the loop add anything on top of the floor?

On holdout seeds, full+floor 60 has the same survival as cautious+floor 60 (100%) but
slightly **lower** throughput: −0.61 [−1.13, −0.06] at E3 Gen 1, −0.64 [−1.18, −0.10] at
E4 Gen 1, −0.73 [−1.22, −0.21] at E3 Gen 2, −0.38 [−0.84, 0.09] at E4 Gen 2. At floor 50
the comparison is a wash (one small +6 pp survival edge, no throughput gain). The loop is
redundant once the floor is present.

### Scarcity and fragility

- Scarcity S4 (`resourceGain` 8): **zero deaths** in 100 seeds; reactive still out-forages
  full on Gen 1 (−1.42 [−2.07, −0.86] R/100, p = 0.0001) and ties on Gen 2.
- Fragility F4: reactive survives 90–91% by resting 85–91% of ticks at 0.17–0.18 R/100;
  full survives 84–85% at 3.35–3.76 R/100; cautious floor 60 survives 100% at 4.95–5.14
  R/100. Fragility produces passivity, not a loop advantage.

### V0.1, holdout seeds 10001–10100 (1,600 ticks)

| Rung | B learned | B frozen | C recursive | C meta-off | C frozen | A no self-model |
|---|---|---|---|---|---|---|
| V0 benign | 100%, 4.59 | 100%, 4.95 | 100%, 4.98 | 100%, 4.59 | 100%, 4.83 | 100%, 4.94 |
| V1b near-lethal | 100%, 4.31 | 89%, 3.91 | 100%, 4.18 | 100%, 4.31 | 27%, 1.48 | 100%, 3.84 |
| V2 lethal | 100%, 2.91 | 4%, 0.64 | 97%, 2.88 | 100%, 2.91 | 0%, 0.40 | 100%, 2.78 |

Cells are survival and R/100 scheduled ticks. At V2, learned vs frozen self:
**+96 pp [92, 99], p = 0.0001**. Meta-on vs meta-off: **−3 pp [−7, 0], p = 0.25** (no
benefit). The raw-sensor control matches the learned filter (no survival difference).
The no-self-model condition survives 100%, so a frozen self-model is worse than no
self-model; the value of learning is avoiding stale-model failure, not outperforming a
model-free controller.

### Gen 3 extended (2,000 ticks, 100 seeds)

Full 100% / 1.84 R/100; reactive 99% / 0.26 R/100; flat blackboard 100% / 4.62 R/100.
The reflex nearly starves; the full loop is passive; the flat blackboard wins throughput.
No mortality crossover.

## Interpretation

The data support a sharper and more honest thesis than "the loop buys viability":

1. The full V0.6 architecture beats a naive reflex under epistemic stakes, but the entire
   survival advantage is reproduced by a one-parameter cautious energy floor. The loop's
   distinctive mechanisms (attention schema, cognitive self-simulation) are the source of
   its residual mortality: removing them makes the agent more conservative and raises
   survival while collapsing throughput.
2. Scarcity is not stakes. Fragility produces passivity. Epistemic stakes (biased, noisy,
   stale interoception combined with a lethal cliff) are the only regime that creates a
   survival crossover.
3. In V0.1, a frozen self-model is inert in a benign world and lethal under stakes, while
   a learned self-model and even no self-model survive. The second-order meta loop adds no
   survival benefit.
4. The loop remains a candidate coherence / epistemic-competence mechanism (fork solving,
   conflict coherence, attribution), not a survival mechanism.

## Caveats

- The cautious floor was tuned on seeds 21–30 and evaluated on seeds 1–100 and
  10001–10100. Full was tuned on the original development seeds, so the comparison is if
  anything conservative toward full.
- The epistemic profile is a constant bias plus a sign flip at t = 400. Slow drift and
  intermittent failure are untested.
- V0.1 needs a passive metabolism to make death possible; with the default zero, REST is a
  free survival action. V2 is a narrow band; V2b (net rest negative) kills every condition.
- Gen 1 is a held-out map, not a structurally different world. The structural-topology arm
  (1f) is not yet implemented.
- Mechanism results are 100-seed confirm for `no_hot`, `no_ast`, `no_selfsim`; the
  no-interference and structural arms are pilot-only.
