/**
 * Sensitivity of the decoupled epistemic trap to the planted rough-terrain prior.
 *
 *   npx tsx tools/trapPriorSensitivity.ts
 *
 * The published trap plants a prior of 25 against a true standard cost of 2.2.
 * This harness repeats the V0.5 trap at four planted priors, for both the
 * pragmatic (0/100 escape) and plateau-VoI arms, on the same 100 seeds and
 * 1,600-tick horizon, and writes
 * research/experiments-1/trap-prior-sensitivity.json.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { V05Engine } from "../src/simulation/v05/engine";
import type { V05SeriesPoint } from "../src/simulation/v05/types";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const PRIORS = [5, 10, 25, 50];
const MODES = ["pragmatic", "voi"] as const;
const SEEDS = Array.from({ length: 100 }, (_, index) => index + 1);
const HORIZON = 1600;

type Mode = (typeof MODES)[number];

function trapStats(points: V05SeriesPoint[], roughCostTrue: number) {
  const rough = points.filter((point) => point.terrainRough);
  const efforts = rough
    .map((point) => point.lastEffort)
    .filter((value): value is number => value !== null && Number.isFinite(value));
  const meanEffort = efforts.length
    ? efforts.reduce((a, b) => a + b, 0) / efforts.length
    : null;
  const lastEstimate = points.length ? points[points.length - 1].roughCostEstimate : roughCostTrue;
  const target = meanEffort ?? roughCostTrue;
  return {
    roughSteps: rough.length,
    trapEscaped: rough.length >= 5 && Math.abs(lastEstimate - target) < 1.5,
    lastEstimate,
  };
}

interface Row {
  mode: Mode;
  prior: number;
  seed: number;
  alive: boolean;
  resources: number;
  roughSteps: number;
  escaped: boolean;
  lastEstimate: number;
}

const rows: Row[] = [];

for (const mode of MODES) {
  for (const prior of PRIORS) {
    for (const seed of SEEDS) {
      const engine = new V05Engine({
        seed,
        difficulty: "standard",
        priorRegime: "uninformed",
        scenario: "stable",
        explorationMode: mode,
        lambda: 0.9,
        beliefTrap: "pessimistic_cost",
        trapPrior: prior,
        recordEvents: false,
        historyLimit: HORIZON,
      });
      while (engine.physical.alive && engine.getTick() < HORIZON) {
        engine.step();
      }
      const snapshot = engine.getSnapshot();
      const points = [...engine.getSeries()];
      const roughCostTrue = points.length
        ? points[points.length - 1].roughCostTrue
        : snapshot.selfModel.roughCost;
      const trap = trapStats(points, roughCostTrue);
      rows.push({
        mode,
        prior,
        seed,
        alive: snapshot.alive,
        resources: snapshot.metrics.resources,
        roughSteps: trap.roughSteps,
        escaped: trap.trapEscaped,
        lastEstimate: trap.lastEstimate,
      });
    }
  }
}

const mean = (values: number[]) =>
  values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);

const summaries = MODES.flatMap((mode) =>
  PRIORS.map((prior) => {
    const runs = rows.filter((row) => row.mode === mode && row.prior === prior);
    const n = runs.length;
    return {
      mode,
      prior,
      n,
      survival: runs.filter((row) => row.alive).length / n,
      escapeRate: runs.filter((row) => row.escaped).length / n,
      resources: mean(runs.map((row) => row.resources)),
      roughSteps: mean(runs.map((row) => row.roughSteps)),
      lastEstimate: mean(runs.map((row) => row.lastEstimate)),
    };
  }),
);

const out = {
  generatedAt: new Date().toISOString(),
  mode: "trap-prior-sensitivity",
  explorations: MODES,
  horizon: HORIZON,
  trueCost: 2.2,
  seeds: SEEDS,
  priors: PRIORS,
  summaries,
  rows,
};

const file = path.join(ROOT, "research", "experiments-1", "trap-prior-sensitivity.json");
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, `${JSON.stringify(out, null, 2)}\n`);

console.log("mode        prior    n   surv%  escape%  resources  roughSteps  lastEst");
for (const s of summaries) {
  console.log(
    `${s.mode.padEnd(10)} ${String(s.prior).padStart(5)} ${String(s.n).padStart(4)} ${(s.survival * 100).toFixed(0).padStart(6)} ${(s.escapeRate * 100).toFixed(0).padStart(8)} ${s.resources.toFixed(1).padStart(10)} ${s.roughSteps.toFixed(1).padStart(11)} ${s.lastEstimate.toFixed(2).padStart(8)}`,
  );
}
console.log(`wrote ${path.relative(ROOT, file)}`);
