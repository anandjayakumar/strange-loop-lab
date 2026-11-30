/**
 * Experiment 1 — "Stakes, not architecture" stress test.
 *
 *   npx tsx tools/experiments1.ts --mode calibrate
 *   npx tsx tools/experiments1.ts --mode pilot --seeds 20
 *
 * Research-only harness. It does not touch the published validators or the
 * paper. The only source changes it relies on are opt-in environment/stakes
 * overrides whose defaults reproduce the published engines bit-for-bit.
 *
 * Stage 1 (calibrate) sweeps wide parameter grids and reports death rates, so
 * the confirmatory rungs are chosen rather than guessed.
 * Stage 2 (pilot) runs the full arm set at a small seed count.
 */

import fs from "node:fs";
import path from "node:path";
import { V06Engine } from "../src/simulation/v06/engine";
import type {
  Ablation,
  ControlKind,
  DisruptionKind,
  V06Scenario,
  V06SeriesPoint,
  V06Stakes,
} from "../src/simulation/v06/types";
import { SimulationEngine } from "../src/simulation/experiments/engine";
import type {
  AgentEnvironment,
  Mode,
  ResearchOptions,
  SensorEnvironment,
} from "../src/simulation/types";
import {
  holm,
  meanOf,
  pairedComparison,
  proportionCI,
  summarize,
} from "./stats";

// --------------------------------------------------------------------- CLI
function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

type Stage =
  | "calibrate"
  | "pilot"
  | "confirm"
  | "cautious"
  | "augment"
  | "v01holdout"
  | "capability"
  | "capabilityConfirm";
const MODE = (arg("mode") ?? "calibrate") as Stage;
const SEED_COUNT = Number(arg("seeds") ?? (MODE === "calibrate" ? 10 : MODE === "pilot" ? 20 : 100));
const SEED_START = Number(arg("seed-start") ?? 1);
const SEEDS = Array.from({ length: SEED_COUNT }, (_, i) => i + SEED_START);
const ONLY = new Set((arg("only") ?? "").split(",").map((s) => s.trim()).filter(Boolean));
const OUT_DIR = path.resolve("research/experiments-1");
const OUT_PATH = path.resolve(arg("out") ?? path.join(OUT_DIR, `${MODE}.json`));

const HORIZON_V06 = 1200;
const HORIZON_V06_SHORT = 800;
const HORIZON_V06_LONG = 2000;
const HORIZON_V01 = 1600;

// --------------------------------------------------------------- summaries
interface RunRow {
  arm: string;
  engine: "v06" | "v01";
  env: string;
  rung: string;
  arch: string;
  seed: number;
  alive: boolean;
  ticks: number;
  scheduledTicks: number;
  resources: number;
  /** Resources per 100 scheduled ticks. Death accrues zero after the death tick. */
  rph: number;
  meanEnergy: number;
  minEnergy: number;
  finalEnergy: number;
  timeBelow20: number;
  timeBelow14: number;
  timeBelow10: number;
  restFraction: number;
  collapses: number;
  slips: number;
  distance: number;
  meanTrust: number | null;
  selfMae: number | null;
  // Capability metrics (NaN when the scenario does not test them).
  probed: boolean;
  probeTick: number | null;
  forkSolved: boolean;
  coherence: number;
  thrash: number;
  absorption: number;
  attrTop: string;
  attrCorrect: boolean;
  disruption: DisruptionKind | null;
  detectLatency: number;
  postGlitchMae: number;
  conflictMae: number;
}

// Capability helpers, mirroring tools/v06validate.ts.
function windowPoints(points: readonly V06SeriesPoint[], from: number, to: number) {
  return points.filter((p) => p.t >= from && p.t < to);
}

function windowAttribution(points: readonly V06SeriesPoint[], from: number, to: number) {
  const slice = windowPoints(points, from, to);
  if (!slice.length) return { top: "insufficient" };
  const keys = ["physical", "energy_sensor", "fatigue_sensor", "shared", "insufficient"] as const;
  const scores = Object.fromEntries(
    keys.map((key) => [key, meanOf(slice.map((p) => p.attribution[key]))]),
  );
  const top = (Object.entries(scores).sort((a, b) => b[1] - a[1])[0] ?? ["insufficient"])[0];
  return { top };
}

function pulseAbsorption(points: readonly V06SeriesPoint[]) {
  const values: number[] = [];
  for (let i = 1; i < points.length; i++) {
    if (!points[i].pulseActive) continue;
    const prev = points[i - 1];
    const dRaw = Math.abs(points[i].rawEnergyReading - prev.rawEnergyReading);
    const dEst = Math.abs(points[i].energyEstimate - prev.energyEstimate);
    if (dRaw > 4) values.push(1 - Math.min(1, dEst / dRaw));
  }
  return { mean: values.length ? meanOf(values) : NaN, count: values.length };
}

function conflictMae(points: readonly V06SeriesPoint[]) {
  const collected = points.filter((p) => p.collected).map((p) => p.t);
  const values = points
    .filter(
      (p) =>
        p.t >= 330 &&
        p.t < 390 &&
        !collected.some((t) => Math.abs(p.t - t) <= 3),
    )
    .map((p) => p.energyError);
  return values.length ? meanOf(values) : NaN;
}

function switchRate(points: readonly V06SeriesPoint[], from: number, to: number) {
  const slice = windowPoints(points, from, to);
  if (slice.length < 2) return 0;
  let switches = 0;
  for (let i = 1; i < slice.length; i++) if (slice[i].action !== slice[i - 1].action) switches++;
  return switches / (slice.length - 1);
}

function pct(part: number, total: number): number {
  return total > 0 ? part / total : 0;
}

function runV06(input: {
  arm: string;
  env: string;
  rung: string;
  arch: string;
  seed: number;
  scenario: V06Scenario;
  control: ControlKind;
  ablation?: Ablation;
  stakes?: V06Stakes;
  disruption?: DisruptionKind;
  horizon: number;
}): RunRow {
  const engine = new V06Engine({
    seed: input.seed,
    scenario: input.scenario,
    control: input.control,
    ablation: input.ablation ?? "none",
    stakes: input.stakes ?? {},
    disruption: input.disruption ?? "energy_sensor",
    recordEvents: false,
    historyLimit: input.horizon + 20,
  });
  while (engine.physical.alive && engine.getTick() < input.horizon) engine.step();
  const snapshot = engine.getSnapshot();
  const series = [...engine.getSeries()];
  const energies = series.map((p) => p.energy);
  const actions = series.map((p) => p.action);
  const ticks = snapshot.tick;
  const probePoints = series.filter((p) => p.terrainRough);
  const probed = probePoints.length > 0 || snapshot.selfModel.roughObservations > 0;
  const probeTick = probePoints.length ? probePoints[0].t : null;
  const attrWindow = input.disruption
    ? windowAttribution(series, 310, 400)
    : windowAttribution(series, 0, series.length);
  const expected =
    input.disruption === "self"
      ? "physical"
      : input.disruption === "energy_sensor"
        ? "energy_sensor"
        : input.disruption === "fatigue_sensor"
          ? "fatigue_sensor"
          : input.disruption === "shared"
            ? "shared"
            : null;
  const detect =
    input.scenario === "contingency_reversal"
      ? (() => {
          const match = series.find(
            (p) => p.t >= 300 && (p.attributionTop === "physical" || p.attributionTop === "shared"),
          );
          return match ? match.t - 300 : input.horizon - 300;
        })()
      : NaN;
  return {
    arm: input.arm,
    engine: "v06",
    env: input.env,
    rung: input.rung,
    arch: input.arch,
    seed: input.seed,
    alive: snapshot.alive,
    ticks,
    scheduledTicks: input.horizon,
    resources: snapshot.metrics.resources,
    rph: (snapshot.metrics.resources / input.horizon) * 100,
    meanEnergy: meanOf(energies),
    minEnergy: energies.length ? Math.min(...energies) : snapshot.physical.energy,
    finalEnergy: snapshot.physical.energy,
    timeBelow20: pct(energies.filter((e) => e < 20).length, energies.length),
    timeBelow14: pct(energies.filter((e) => e < 14).length, energies.length),
    timeBelow10: pct(energies.filter((e) => e < 10).length, energies.length),
    restFraction: pct(actions.filter((a) => a === "REST").length, actions.length),
    collapses: snapshot.physical.collapses,
    slips: snapshot.physical.slips,
    distance: snapshot.physical.distance,
    meanTrust: null,
    selfMae: snapshot.metrics.selfEnergyMae,
    probed,
    probeTick,
    forkSolved: probed && snapshot.metrics.resources >= 25,
    coherence: snapshot.metrics.goalCoherence,
    thrash: switchRate(series, 300, 390),
    absorption: pulseAbsorption(series).mean,
    attrTop: attrWindow.top,
    attrCorrect: expected ? attrWindow.top === expected : false,
    disruption: input.disruption ?? null,
    detectLatency: detect,
    postGlitchMae: snapshot.metrics.postGlitchMae,
    conflictMae: input.scenario === "conflict" ? conflictMae(series) : NaN,
  };
}

function runV01(input: {
  arm: string;
  env: string;
  rung: string;
  arch: string;
  seed: number;
  mode: Mode;
  selfFeedback?: boolean;
  metaFeedback?: boolean;
  plasticity?: boolean;
  priorWeighting?: boolean;
  research?: ResearchOptions;
  environment?: Partial<AgentEnvironment>;
  sensor?: Partial<SensorEnvironment>;
  horizon: number;
}): RunRow {
  const engine = new SimulationEngine({
    seed: input.seed,
    mode: input.mode,
    selfFeedback: input.selfFeedback,
    metaFeedback: input.metaFeedback,
    plasticity: input.plasticity,
    priorWeighting: input.priorWeighting,
    research: input.research,
    environment: input.environment,
    sensor: input.sensor,
    recordEvents: false,
    historyLimit: input.horizon + 20,
  });
  while (engine.physical.alive && engine.getTick() < input.horizon) engine.step();
  const snapshot = engine.getSnapshot();
  const series = [...engine.getSeries()];
  const energies = series.map((p) => p.energy);
  const ticks = snapshot.tick;
  return {
    arm: input.arm,
    engine: "v01",
    env: input.env,
    rung: input.rung,
    arch: input.arch,
    seed: input.seed,
    alive: snapshot.alive,
    ticks,
    scheduledTicks: input.horizon,
    resources: snapshot.metrics.resources,
    rph: (snapshot.metrics.resources / input.horizon) * 100,
    meanEnergy: meanOf(energies),
    minEnergy: energies.length ? Math.min(...energies) : snapshot.physical.energy,
    finalEnergy: snapshot.physical.energy,
    timeBelow20: pct(energies.filter((e) => e < 20).length, energies.length),
    timeBelow14: pct(energies.filter((e) => e < 14).length, energies.length),
    timeBelow10: pct(energies.filter((e) => e < 10).length, energies.length),
    restFraction: pct(snapshot.physical.totalRests, ticks),
    collapses: 0,
    slips: snapshot.physical.slips,
    distance: snapshot.physical.distance,
    meanTrust: snapshot.metaModel?.trust ?? null,
    selfMae: snapshot.selfModel
      ? Math.abs(snapshot.selfModel.energyEstimate - snapshot.physical.energy)
      : null,
    probed: false,
    probeTick: null,
    forkSolved: false,
    coherence: NaN,
    thrash: NaN,
    absorption: NaN,
    attrTop: "insufficient",
    attrCorrect: false,
    disruption: null,
    detectLatency: NaN,
    postGlitchMae: NaN,
    conflictMae: NaN,
  };
}

// ------------------------------------------------------------------ groups
function groupKey(row: RunRow): string {
  return [row.arm, row.env, row.rung, row.arch].join("|");
}

interface GroupSummary {
  arm: string;
  env: string;
  rung: string;
  arch: string;
  n: number;
  deaths: number;
  survival: number;
  survivalCI: [number, number];
  resources: ReturnType<typeof summarize>;
  rph: ReturnType<typeof summarize>;
  meanEnergy: ReturnType<typeof summarize>;
  minEnergy: ReturnType<typeof summarize>;
  timeBelow14: ReturnType<typeof summarize>;
  restFraction: ReturnType<typeof summarize>;
  collapses: number;
  meanTrust: number | null;
  probeRate: number;
  forkRate: number;
  coherence: ReturnType<typeof summarize>;
  thrash: ReturnType<typeof summarize>;
  absorption: ReturnType<typeof summarize>;
  attrAccuracy: number;
  detectLatency: ReturnType<typeof summarize>;
  postGlitchMae: ReturnType<typeof summarize>;
  conflictMae: ReturnType<typeof summarize>;
}

function aggregate(rows: readonly RunRow[]): GroupSummary[] {
  const groups = new Map<string, RunRow[]>();
  for (const row of rows) {
    const key = groupKey(row);
    const bucket = groups.get(key) ?? [];
    bucket.push(row);
    groups.set(key, bucket);
  }
  const out: GroupSummary[] = [];
  let seed = 7001;
  for (const bucket of groups.values()) {
    const first = bucket[0];
    const n = bucket.length;
    const deaths = bucket.filter((r) => !r.alive).length;
    out.push({
      arm: first.arm,
      env: first.env,
      rung: first.rung,
      arch: first.arch,
      n,
      deaths,
      survival: n ? (n - deaths) / n : NaN,
      survivalCI: proportionCI(n - deaths, n, seed++),
      resources: summarize(bucket.map((r) => r.resources), seed++, 1000),
      rph: summarize(bucket.map((r) => r.rph), seed++, 1000),
      meanEnergy: summarize(bucket.map((r) => r.meanEnergy), seed++, 1000),
      minEnergy: summarize(bucket.map((r) => r.minEnergy), seed++, 1000),
      timeBelow14: summarize(bucket.map((r) => r.timeBelow14), seed++, 1000),
      restFraction: summarize(bucket.map((r) => r.restFraction), seed++, 1000),
      collapses: bucket.reduce((a, r) => a + r.collapses, 0),
      meanTrust:
        first.engine === "v01" && bucket.some((r) => r.meanTrust !== null)
          ? meanOf(bucket.map((r) => r.meanTrust ?? 0))
          : null,
      probeRate: n ? bucket.filter((r) => r.probed).length / n : NaN,
      forkRate: n ? bucket.filter((r) => r.forkSolved).length / n : NaN,
      coherence: summarize(bucket.map((r) => r.coherence), seed++, 1000),
      thrash: summarize(bucket.map((r) => r.thrash), seed++, 1000),
      absorption: summarize(bucket.map((r) => r.absorption), seed++, 1000),
      attrAccuracy: n ? bucket.filter((r) => r.attrCorrect).length / n : NaN,
      detectLatency: summarize(bucket.map((r) => r.detectLatency), seed++, 1000),
      postGlitchMae: summarize(bucket.map((r) => r.postGlitchMae), seed++, 1000),
      conflictMae: summarize(bucket.map((r) => r.conflictMae), seed++, 1000),
    });
  }
  return out;
}

function pairedBySeed(
  rows: readonly RunRow[],
  arm: string,
  env: string,
  rung: string,
  archA: string,
  archB: string,
  metric:
    | "rph"
    | "alive"
    | "minEnergy"
    | "fork"
    | "coherence"
    | "absorption"
    | "attr"
    | "detect"
    | "postGlitch"
    | "conflictMae" = "rph",
): ReturnType<typeof pairedComparison> | null {
  const key = (r: RunRow) => r.arm === arm && r.env === env && r.rung === rung;
  const a = rows.filter((r) => key(r) && r.arch === archA).sort((x, y) => x.seed - y.seed);
  const b = rows.filter((r) => key(r) && r.arch === archB).sort((x, y) => x.seed - y.seed);
  if (!a.length || a.length !== b.length) return null;
  const values = (r: RunRow) =>
    metric === "alive"
      ? r.alive
        ? 1
        : 0
      : metric === "minEnergy"
        ? r.minEnergy
        : metric === "fork"
          ? r.forkSolved
            ? 1
            : 0
          : metric === "coherence"
            ? r.coherence
            : metric === "absorption"
              ? r.absorption
              : metric === "attr"
                ? r.attrCorrect
                  ? 1
                  : 0
                : metric === "detect"
                  ? r.detectLatency
                  : metric === "postGlitch"
                    ? r.postGlitchMae
                    : metric === "conflictMae"
                      ? r.conflictMae
                      : r.rph;
  const av = a.map(values);
  const bv = b.map(values);
  if (!av.every(Number.isFinite) || !bv.every(Number.isFinite)) return null;
  return pairedComparison(av, bv, 9100 + a[0].seed);
}

interface CapabilityContrast {
  arm: string;
  env: string;
  rung: string;
  baseline: string;
  arch: string;
  metric: string;
  paired: ReturnType<typeof pairedComparison>;
}

function capabilityContrasts(rows: readonly RunRow[]): CapabilityContrast[] {
  const out: CapabilityContrast[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (!["2a", "2b", "2c", "2d", "2e"].includes(row.arm)) continue;
    if (row.arch === "full") continue;
    const key = `${row.arm}|${row.env}|${row.rung}|${row.arch}`;
    if (seen.has(key)) continue;
    seen.add(key);
    for (const metric of [
      "fork",
      "coherence",
      "absorption",
      "attr",
      "detect",
      "postGlitch",
      "conflictMae",
    ] as const) {
      const paired = pairedBySeed(rows, row.arm, row.env, row.rung, "full", row.arch, metric);
      if (paired) {
        out.push({
          arm: row.arm,
          env: row.env,
          rung: row.rung,
          baseline: "full",
          arch: row.arch,
          metric,
          paired,
        });
      }
    }
  }
  return out;
}

function fmt(n: number, digits = 1): string {
  return Number.isFinite(n) ? n.toFixed(digits) : "—";
}

function printGroups(rows: readonly RunRow[]): void {
  const summaries = aggregate(rows).sort(
    (a, b) =>
      a.arm.localeCompare(b.arm) ||
      a.env.localeCompare(b.env) ||
      a.rung.localeCompare(b.rung) ||
      a.arch.localeCompare(b.arch),
  );
  console.log(
    "\narm      env   rung  arch              n  surv%  rph    res    minE  <14%   rest%  coll",
  );
  for (const s of summaries) {
    console.log(
      `${s.arm.padEnd(8)} ${s.env.padEnd(5)} ${s.rung.padEnd(5)} ${s.arch.padEnd(16)} ${String(s.n).padStart(3)}  ${fmt(s.survival * 100, 0).padStart(4)}  ${fmt(s.rph.mean, 2).padStart(5)}  ${fmt(s.resources.mean, 1).padStart(5)}  ${fmt(s.minEnergy.mean, 1).padStart(5)}  ${fmt(s.timeBelow14.mean * 100, 0).padStart(4)}  ${fmt(s.restFraction.mean * 100, 0).padStart(5)}  ${String(s.collapses).padStart(4)}`,
    );
  }
}

// ------------------------------------------------------------- V0.6 grids
const V06_ARCHS: { key: string; control: ControlKind; ablation?: Ablation; floor?: number }[] = [
  { key: "full", control: "full" },
  { key: "reactive", control: "reactive" },
  { key: "flat", control: "flat_blackboard" },
  { key: "feedforward", control: "matched_feedforward" },
  { key: "mpc", control: "physical_mpc" },
];

/** Fair "cautious reflex" baselines: reactive policy + a hard energy floor. */
const V06_CAUTIOUS: typeof V06_ARCHS = [
  { key: "full", control: "full" },
  { key: "reactive", control: "reactive" },
  { key: "cautious40", control: "reactive", floor: 40 },
  { key: "cautious55", control: "reactive", floor: 55 },
  { key: "flat", control: "flat_blackboard" },
  { key: "feedforward", control: "matched_feedforward" },
];

const V06_MECHS: { key: string; control: ControlKind; ablation?: Ablation; floor?: number }[] = [
  { key: "full", control: "full" },
  { key: "no_hot", control: "full", ablation: "no_hot_meta" },
  { key: "no_ast", control: "full", ablation: "no_ast" },
  { key: "no_selfsim", control: "full", ablation: "no_cognitive_self_sim" },
  { key: "no_bottleneck", control: "full", ablation: "no_gwt_bottleneck" },
  { key: "reactive", control: "reactive" },
  { key: "cautious40", control: "reactive", floor: 40 },
  { key: "cautious55", control: "reactive", floor: 55 },
  { key: "flat", control: "flat_blackboard" },
];

/** Fixed moderate fragility used to make epistemic errors lethal. */
const EPI_BASE: V06Stakes = {
  criticalEnergy: 24,
  collapseChance: 0.5,
  cliffExtraCost: 10,
  cliffFatigue: 0.58,
};

const CAL_SCARCITY: { rung: string; stakes: V06Stakes }[] = [
  { rung: "S0", stakes: {} },
  { rung: "S1", stakes: { resourceGain: 18 } },
  { rung: "S2", stakes: { resourceGain: 14 } },
  { rung: "S3", stakes: { resourceGain: 11 } },
  { rung: "S4", stakes: { resourceGain: 8 } },
  { rung: "S5", stakes: { resourceGain: 6 } },
];

const CAL_FRAGILITY: { rung: string; stakes: V06Stakes }[] = [
  { rung: "F0", stakes: {} },
  { rung: "F1", stakes: { criticalEnergy: 18, collapseChance: 0.25, cliffExtraCost: 4, cliffFatigue: 0.68 } },
  { rung: "F2", stakes: { criticalEnergy: 22, collapseChance: 0.35, cliffExtraCost: 6, cliffFatigue: 0.64 } },
  { rung: "F3", stakes: { criticalEnergy: 26, collapseChance: 0.5, cliffExtraCost: 9, cliffFatigue: 0.6 } },
  { rung: "F4", stakes: { criticalEnergy: 30, collapseChance: 0.7, cliffExtraCost: 14, cliffFatigue: 0.55 } },
  { rung: "F5", stakes: { criticalEnergy: 34, collapseChance: 0.9, cliffExtraCost: 20, cliffFatigue: 0.5 } },
];

const CAL_EPISTEMIC: { rung: string; stakes: V06Stakes }[] = [
  { rung: "E0", stakes: { ...EPI_BASE } },
  { rung: "E1", stakes: { ...EPI_BASE, energyBias: 3, energySigma: 4, energyStaleChance: 0.12, flipAt: 400 } },
  { rung: "E2", stakes: { ...EPI_BASE, energyBias: 6, energySigma: 6, energyStaleChance: 0.18, flipAt: 400 } },
  { rung: "E3", stakes: { ...EPI_BASE, energyBias: 9, energySigma: 9, energyStaleChance: 0.26, flipAt: 400 } },
  { rung: "E4", stakes: { ...EPI_BASE, energyBias: 12, energySigma: 12, energyStaleChance: 0.34, flipAt: 400 } },
  { rung: "E5", stakes: { ...EPI_BASE, energyBias: 16, energySigma: 16, energyStaleChance: 0.42, flipAt: 400 } },
];

// ------------------------------------------------------------- V0.1 grids
interface V01Condition {
  key: string;
  label: string;
  mode: Mode;
  selfFeedback?: boolean;
  metaFeedback?: boolean;
  plasticity?: boolean;
  priorWeighting?: boolean;
  research?: ResearchOptions;
}

const V01_CONDITIONS: V01Condition[] = [
  { key: "A", label: "A · world model", mode: "A" },
  { key: "A_no_world", label: "A · world off", mode: "A", research: { worldModelEnabled: false } },
  { key: "B", label: "B · self-model", mode: "B" },
  { key: "B_self_off", label: "B · self feedback off", mode: "B", selfFeedback: false },
  { key: "B_frozen_self", label: "B · self learning off", mode: "B", research: { selfLearning: false } },
  { key: "C", label: "C · recursive", mode: "C" },
  { key: "C_self_off", label: "C · self feedback off", mode: "C", selfFeedback: false },
  { key: "C_meta_off", label: "C · meta feedback off", mode: "C", metaFeedback: false },
  { key: "C_plasticity_off", label: "C · plasticity off", mode: "C", plasticity: false },
  { key: "C_prior_off", label: "C · prior weighting off", mode: "C", priorWeighting: false },
  { key: "C_frozen_self", label: "C · self learning off", mode: "C", research: { selfLearning: false } },
  { key: "C_world_frozen", label: "C · world learning off", mode: "C", research: { worldLearning: false } },
  { key: "C_no_world", label: "C · world model off", mode: "C", research: { worldModelEnabled: false } },
  { key: "C_raw_sensor", label: "C · raw energy state", mode: "C", research: { energyEstimator: "raw" } },
];

const V01_KEY_CONDITIONS = new Set([
  "A",
  "A_no_world",
  "B",
  "B_frozen_self",
  "C",
  "C_meta_off",
  "C_frozen_self",
  "C_no_world",
  "C_world_frozen",
  "C_raw_sensor",
]);

interface V01Rung {
  rung: string;
  environment?: Partial<AgentEnvironment>;
  sensor?: Partial<SensorEnvironment>;
}

const CAL_V01: V01Rung[] = [
  { rung: "V0" },
  {
    rung: "V1",
    environment: { maxEnergy: 60, restGain: 2.0, passiveMetabolism: 0.8, resourceGain: 18 },
    sensor: { noiseSigma: 3.2, staleChance: 0.1 },
  },
  {
    rung: "V1b",
    environment: { maxEnergy: 52, restGain: 1.8, passiveMetabolism: 1.05, resourceGain: 16 },
    sensor: { noiseSigma: 3.8, staleChance: 0.12, bias: 1.5 },
  },
  {
    rung: "V2",
    environment: { maxEnergy: 45, restGain: 1.6, passiveMetabolism: 1.3, resourceGain: 14 },
    sensor: { noiseSigma: 4.5, staleChance: 0.15, bias: 3 },
  },
  {
    rung: "V2b",
    environment: { maxEnergy: 40, restGain: 1.4, passiveMetabolism: 1.6, resourceGain: 12.5 },
    sensor: { noiseSigma: 5.2, staleChance: 0.18, bias: 4.5 },
  },
  {
    rung: "V3",
    environment: { maxEnergy: 35, restGain: 1.2, passiveMetabolism: 1.9, resourceGain: 11 },
    sensor: { noiseSigma: 6, staleChance: 0.22, bias: 6 },
  },
  {
    rung: "V4",
    environment: { maxEnergy: 28, restGain: 0.9, passiveMetabolism: 2.4, resourceGain: 9 },
    sensor: { noiseSigma: 8, staleChance: 0.3, bias: 9 },
  },
];

// --------------------------------------------------------- calibration run
function calibrate(): void {
  const rows: RunRow[] = [];
  const archs = [
    { key: "full", control: "full" as ControlKind },
    { key: "reactive", control: "reactive" as ControlKind },
  ];
  console.log(
    `Calibration · ${SEEDS.length} seeds · Gen 1 · ${HORIZON_V06} ticks · V0.6 axes`,
  );
  for (const [axis, grid] of [
    ["scarcity", CAL_SCARCITY],
    ["fragility", CAL_FRAGILITY],
    ["epistemic", CAL_EPISTEMIC],
  ] as const) {
    for (const item of grid) {
      for (const arch of archs) {
        for (const seed of SEEDS) {
          rows.push(
            runV06({
              arm: `cal-${axis}`,
              env: "gen1",
              rung: item.rung,
              arch: arch.key,
              seed,
              scenario: "unseen_topology",
              control: arch.control,
              stakes: item.stakes,
              horizon: HORIZON_V06,
            }),
          );
        }
      }
    }
  }

  console.log(`Calibration · ${SEEDS.length} seeds · V0.1 combined harshness ladder`);
  for (const rung of CAL_V01) {
    for (const condition of V01_CONDITIONS.filter((c) =>
      ["B", "B_frozen_self", "C", "C_meta_off"].includes(c.key),
    )) {
      for (const seed of SEEDS) {
        rows.push(
          runV01({
            arm: "cal-v01",
            env: "v01",
            rung: rung.rung,
            arch: condition.key,
            seed,
            mode: condition.mode,
            selfFeedback: condition.selfFeedback,
            metaFeedback: condition.metaFeedback,
            plasticity: condition.plasticity,
            priorWeighting: condition.priorWeighting,
            research: condition.research,
            environment: rung.environment,
            sensor: rung.sensor,
            horizon: HORIZON_V01,
          }),
        );
      }
    }
  }

  write(rows, "calibrate");
  printGroups(rows);
}

/**
 * Dedicated tuning pass for the cautious-reflex baseline. Run on a disjoint
 * seed block (e.g. --seed-start 21 --seeds 10); the selected floor is then
 * evaluated on the pilot/confirm seeds, never tuned on them.
 */
function tuneCautious(): void {
  const rows: RunRow[] = [];
  const floors = [30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80];
  const conditions: { rung: string; stakes: V06Stakes }[] = [
    { rung: "E3", stakes: CAL_EPISTEMIC.find((e) => e.rung === "E3")!.stakes },
    { rung: "E4", stakes: CAL_EPISTEMIC.find((e) => e.rung === "E4")!.stakes },
  ];
  console.log(`Cautious-floor tuning · ${SEEDS.length} disjoint seeds · Gen 1`);
  for (const condition of conditions) {
    for (const floor of floors) {
      for (const seed of SEEDS) {
        rows.push(
          runV06({
            arm: "cautious-tune",
            env: "gen1",
            rung: `${condition.rung}-${floor}`,
            arch: `cautious${floor}`,
            seed,
            scenario: "unseen_topology",
            control: "reactive",
            stakes: { ...condition.stakes, cautiousFloor: floor },
            horizon: HORIZON_V06,
          }),
        );
      }
    }
  }
  // Full architecture at the same rungs, for a same-seed reference.
  for (const condition of conditions) {
    for (const seed of SEEDS) {
      rows.push(
        runV06({
          arm: "cautious-tune",
          env: "gen1",
          rung: `${condition.rung}-full`,
          arch: "full",
          seed,
          scenario: "unseen_topology",
          control: "full",
          stakes: condition.stakes,
          horizon: HORIZON_V06,
        }),
      );
    }
  }
  write(rows, "cautious");
  printGroups(rows);
}

// ----------------------------------------------------------- capability run
const V06_CAPABILITY: { key: string; control: ControlKind; ablation?: Ablation; floor?: number }[] = [
  { key: "full", control: "full" },
  { key: "full60", control: "full", floor: 60 },
  { key: "cautious60", control: "reactive", floor: 60 },
  { key: "reactive", control: "reactive" },
  { key: "flat", control: "flat_blackboard" },
  { key: "no_hot", control: "full", ablation: "no_hot_meta" },
];

function printCapabilities(rows: readonly RunRow[]): void {
  const summaries = aggregate(rows).sort(
    (a, b) =>
      a.arm.localeCompare(b.arm) ||
      a.env.localeCompare(b.env) ||
      a.rung.localeCompare(b.rung) ||
      a.arch.localeCompare(b.arch),
  );
  console.log(
    "\narm       env   rung arch         n  surv%  rph   coh   thrash fork% probe% attr% absorb detect postMae",
  );
  for (const s of summaries) {
    console.log(
      `${s.arm.padEnd(9)} ${s.env.padEnd(5)} ${s.rung.padEnd(5)} ${s.arch.padEnd(12)} ${String(s.n).padStart(3)}  ${fmt(s.survival * 100, 0).padStart(4)}  ${fmt(s.rph.mean, 2).padStart(4)}  ${fmt(s.coherence.mean, 2).padStart(4)}  ${fmt(s.thrash.mean, 2).padStart(5)}  ${fmt(s.forkRate * 100, 0).padStart(4)}  ${fmt(s.probeRate * 100, 0).padStart(5)}  ${fmt(s.attrAccuracy * 100, 0).padStart(4)}  ${fmt(s.absorption.mean, 2).padStart(5)}  ${fmt(s.detectLatency.mean, 0).padStart(5)}  ${fmt(s.postGlitchMae.mean, 2).padStart(6)}`,
    );
  }
}

function capMacroF1(
  rows: readonly RunRow[],
  arm: string,
  env: string,
  rung: string,
  arch: string,
): { macroF1: number; recall: Record<string, number>; n: number } {
  const truthMap: Record<string, string> = {
    self: "physical",
    energy_sensor: "energy_sensor",
    fatigue_sensor: "fatigue_sensor",
    shared: "shared",
  };
  const classes = ["physical", "energy_sensor", "fatigue_sensor", "shared"];
  const subset = rows.filter(
    (r) => r.arm === arm && r.env === env && r.rung === rung && r.arch === arch && r.disruption,
  );
  const recall: Record<string, number> = {};
  let f1sum = 0;
  for (const cls of classes) {
    let tp = 0;
    let fp = 0;
    let fn = 0;
    for (const row of subset) {
      const truth = truthMap[row.disruption!];
      const pred = row.attrTop;
      if (pred === cls && truth === cls) tp++;
      else if (pred === cls && truth !== cls) fp++;
      else if (pred !== cls && truth === cls) fn++;
    }
    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const rec = tp + fn > 0 ? tp / (tp + fn) : 0;
    recall[cls] = rec;
    f1sum += precision + rec > 0 ? (2 * precision * rec) / (precision + rec) : 0;
  }
  return { macroF1: f1sum / classes.length, recall, n: subset.length };
}

function capability(): void {
  const confirmMode = MODE === "capabilityConfirm";
  const rows: RunRow[] = [];
  const stakesRungs = confirmMode ? ["E0", "E3"] : ["E0", "E2", "E3"];
  const archs = confirmMode
    ? V06_CAPABILITY.filter((a) => ["full", "full60", "cautious60", "reactive"].includes(a.key))
    : V06_CAPABILITY;
  const scenarios: { arm: string; scenario: V06Scenario; horizon: number; disruption?: DisruptionKind }[] = [
    { arm: "2a", scenario: "epistemic_fork", horizon: 1200 },
    { arm: "2b", scenario: "conflict", horizon: 600 },
    { arm: "2d", scenario: "glitch", horizon: 900 },
    { arm: "2e", scenario: "contingency_reversal", horizon: 700 },
  ];
  for (const block of scenarios) {
    console.log(`[capability] ${block.arm} · ${block.scenario}`);
    for (const rung of stakesRungs) {
      const item = CAL_EPISTEMIC.find((s) => s.rung === rung)!;
      for (const arch of archs) {
        for (const seed of SEEDS) {
          rows.push(
            runV06({
              arm: block.arm,
              env: "gen1",
              rung,
              arch: arch.key,
              seed,
              scenario: block.scenario,
              control: arch.control,
              ablation: arch.ablation,
              stakes: {
                ...item.stakes,
                ...(arch.floor !== undefined ? { cautiousFloor: arch.floor } : {}),
              },
              disruption: block.disruption,
              horizon: block.horizon,
            }),
          );
        }
      }
    }
  }

  // 2c — attribution across all four disruption classes.
  console.log("[capability] 2c · attribution across four disruptions");
  for (const rung of ["E0", "E3"]) {
    const item = CAL_EPISTEMIC.find((s) => s.rung === rung)!;
    for (const arch of V06_CAPABILITY.filter((a) =>
      ["full", "full60", "no_hot", "reactive"].includes(a.key),
    )) {
      for (const disruption of ["self", "energy_sensor", "fatigue_sensor", "shared"] as DisruptionKind[]) {
        for (const seed of SEEDS) {
          rows.push(
            runV06({
              arm: "2c",
              env: "gen1",
              rung,
              arch: arch.key,
              seed,
              scenario: "self_disruption",
              control: arch.control,
              ablation: arch.ablation,
              stakes: {
                ...item.stakes,
                ...(arch.floor !== undefined ? { cautiousFloor: arch.floor } : {}),
              },
              disruption,
              horizon: 700,
            }),
          );
        }
      }
    }
  }

  const macro = ["E0", "E3"].flatMap((rung) =>
    ["full", "full60", "no_hot", "reactive"].map((arch) => ({
      rung,
      arch,
      ...capMacroF1(rows, "2c", "gen1", rung, arch),
    })),
  );
  console.log("\n2c attribution macro-F1");
  for (const m of macro) {
    console.log(
      `  ${m.rung} ${m.arch.padEnd(9)} macroF1 ${fmt(m.macroF1, 3)}  recall ${Object.entries(m.recall)
        .map(([k, v]) => `${k}:${fmt(v, 2)}`)
        .join(" ")}`,
    );
  }

  write(rows, confirmMode ? "capability-confirm" : "capability", {
    macroF1: macro,
    capabilityContrasts: capabilityContrasts(rows),
  });
  printCapabilities(rows);
}

// ------------------------------------------------------------- confirm run
const V06_CONFIRM: { key: string; control: ControlKind; ablation?: Ablation; floor?: number }[] = [
  { key: "full", control: "full" },
  { key: "reactive", control: "reactive" },
  { key: "cautious60", control: "reactive", floor: 60 },
  { key: "no_hot", control: "full", ablation: "no_hot_meta" },
  { key: "no_ast", control: "full", ablation: "no_ast" },
  { key: "no_selfsim", control: "full", ablation: "no_cognitive_self_sim" },
  { key: "flat", control: "flat_blackboard" },
];

function confirm(): void {
  const rows: RunRow[] = [];

  // 1a — two-arm reproduction.
  for (const [env, scenario] of [
    ["gen1", "unseen_topology"],
    ["gen2", "unseen_nonlinear"],
  ] as const) {
    for (const arch of V06_CONFIRM.filter((a) => ["full", "reactive"].includes(a.key))) {
      for (const seed of SEEDS) {
        rows.push(
          runV06({
            arm: "1a",
            env,
            rung: "baseline",
            arch: arch.key,
            seed,
            scenario,
            control: arch.control,
            ablation: arch.ablation,
            horizon: HORIZON_V06_SHORT,
          }),
        );
      }
    }
  }

  // 1b — scarcity at the strongest rung.
  for (const [env, scenario] of [
    ["gen1", "unseen_topology"],
    ["gen2", "unseen_nonlinear"],
  ] as const) {
    const item = CAL_SCARCITY.find((s) => s.rung === "S4")!;
    for (const arch of V06_CONFIRM.filter((a) => ["full", "reactive", "flat"].includes(a.key))) {
      for (const seed of SEEDS) {
        rows.push(
          runV06({
            arm: "1b",
            env,
            rung: item.rung,
            arch: arch.key,
            seed,
            scenario,
            control: arch.control,
            ablation: arch.ablation,
            stakes: item.stakes,
            horizon: HORIZON_V06,
          }),
        );
      }
    }
  }

  // 1c — fragility at the two informative rungs.
  for (const [env, scenario] of [
    ["gen1", "unseen_topology"],
    ["gen2", "unseen_nonlinear"],
  ] as const) {
    for (const rung of ["F3", "F4"]) {
      const item = CAL_FRAGILITY.find((s) => s.rung === rung)!;
      for (const arch of V06_CONFIRM.filter((a) =>
        ["full", "reactive", "cautious60", "feedforward", "flat"].includes(a.key),
      )) {
        for (const seed of SEEDS) {
          rows.push(
            runV06({
              arm: "1c",
              env,
              rung,
              arch: arch.key,
              seed,
              scenario,
              control: arch.control,
              ablation: arch.ablation,
              stakes: {
                ...item.stakes,
                ...(arch.floor !== undefined ? { cautiousFloor: arch.floor } : {}),
              },
              horizon: HORIZON_V06,
            }),
          );
        }
      }
    }
  }

  // 1d — the core epistemic-stakes ladder.
  for (const [env, scenario] of [
    ["gen1", "unseen_topology"],
    ["gen2", "unseen_nonlinear"],
  ] as const) {
    for (const rung of ["E0", "E2", "E3", "E4"]) {
      const item = CAL_EPISTEMIC.find((s) => s.rung === rung)!;
      for (const arch of V06_CONFIRM) {
        for (const seed of SEEDS) {
          rows.push(
            runV06({
              arm: "1d",
              env,
              rung,
              arch: arch.key,
              seed,
              scenario,
              control: arch.control,
              ablation: arch.ablation,
              stakes: {
                ...item.stakes,
                ...(arch.floor !== undefined ? { cautiousFloor: arch.floor } : {}),
              },
              horizon: HORIZON_V06,
            }),
          );
        }
      }
    }
  }

  // 1g — V0.1 key conditions across the benign / near-lethal / lethal rungs.
  const v01Key = V01_CONDITIONS.filter((c) => V01_KEY_CONDITIONS.has(c.key));
  for (const rung of pick(CAL_V01, ["V0", "V1b", "V2"])) {
    for (const condition of v01Key) {
      for (const seed of SEEDS) {
        rows.push(
          runV01({
            arm: "1g",
            env: "v01",
            rung: rung.rung,
            arch: condition.key,
            seed,
            mode: condition.mode,
            selfFeedback: condition.selfFeedback,
            metaFeedback: condition.metaFeedback,
            plasticity: condition.plasticity,
            priorWeighting: condition.priorWeighting,
            research: condition.research,
            environment: rung.environment,
            sensor: rung.sensor,
            horizon: HORIZON_V01,
          }),
        );
      }
    }
  }

  write(rows, "confirm");
  printGroups(rows);
}

/**
 * Does the loop add anything on top of caution? Apply the same hard energy
 * floor to the reactive baseline and to the full architecture. If full+floor
 * matches cautious+floor on survival and exceeds it on throughput, the loop's
 * world model / workspace is doing work beyond the floor. If not, it is
 * redundant.
 */
function augment(): void {
  const rows: RunRow[] = [];
  const conditions: { rung: string; stakes: V06Stakes }[] = [
    { rung: "E3", stakes: CAL_EPISTEMIC.find((e) => e.rung === "E3")!.stakes },
    { rung: "E4", stakes: CAL_EPISTEMIC.find((e) => e.rung === "E4")!.stakes },
  ];
  for (const [env, scenario] of [
    ["gen1", "unseen_topology"],
    ["gen2", "unseen_nonlinear"],
  ] as const) {
    for (const condition of conditions) {
      const variants: { arch: string; control: ControlKind; floor?: number }[] = [
        { arch: "full", control: "full" },
        { arch: "reactive", control: "reactive" },
        { arch: "cautious50", control: "reactive", floor: 50 },
        { arch: "cautious60", control: "reactive", floor: 60 },
        { arch: "full50", control: "full", floor: 50 },
        { arch: "full60", control: "full", floor: 60 },
      ];
      for (const variant of variants) {
        for (const seed of SEEDS) {
          rows.push(
            runV06({
              arm: "1i",
              env,
              rung: condition.rung,
              arch: variant.arch,
              seed,
              scenario,
              control: variant.control,
              stakes: {
                ...condition.stakes,
                ...(variant.floor !== undefined ? { cautiousFloor: variant.floor } : {}),
              },
              horizon: HORIZON_V06,
            }),
          );
        }
      }
    }
  }
  write(rows, "augment");
  printGroups(rows);
}

/** Clean V0.1 holdout: key conditions on benign / near-lethal / lethal rungs. */
function v01Holdout(): void {
  const rows: RunRow[] = [];
  const v01Key = V01_CONDITIONS.filter((c) => V01_KEY_CONDITIONS.has(c.key));
  for (const rung of pick(CAL_V01, ["V0", "V1b", "V2"])) {
    for (const condition of v01Key) {
      for (const seed of SEEDS) {
        rows.push(
          runV01({
            arm: "1g",
            env: "v01",
            rung: rung.rung,
            arch: condition.key,
            seed,
            mode: condition.mode,
            selfFeedback: condition.selfFeedback,
            metaFeedback: condition.metaFeedback,
            plasticity: condition.plasticity,
            priorWeighting: condition.priorWeighting,
            research: condition.research,
            environment: rung.environment,
            sensor: rung.sensor,
            horizon: HORIZON_V01,
          }),
        );
      }
    }
  }
  write(rows, "v01holdout");
  printGroups(rows);
}

// --------------------------------------------------------------- pilot run
/**
 * Rungs selected after the calibration pass. Update these only from the
 * calibration table, never from the pilot outcome.
 */
const PILOT_SCARCITY = ["S0", "S2", "S3", "S4"];
const PILOT_FRAGILITY = ["F0", "F2", "F3", "F4"];
const PILOT_EPISTEMIC = ["E0", "E2", "E3", "E4"];
const PILOT_V01 = ["V0", "V1b", "V2", "V3"];

function pick<T extends { rung: string }>(grid: T[], rungs: string[]): T[] {
  return grid.filter((item) => rungs.includes(item.rung));
}

function pilot(): void {
  const rows: RunRow[] = [];
  const progress = (label: string) => console.log(`[pilot] ${label} · ${rows.length} runs so far`);

  // 1a — reproduction/diagnostics on the published benign unseen suites.
  if (!ONLY.size || ONLY.has("1a")) {
    progress("1a");
    for (const [env, scenario] of [
      ["gen1", "unseen_topology"],
      ["gen2", "unseen_nonlinear"],
    ] as const) {
      for (const arch of V06_ARCHS) {
        for (const seed of SEEDS) {
          rows.push(
            runV06({
              arm: "1a",
              env,
              rung: "baseline",
              arch: arch.key,
              seed,
              scenario,
              control: arch.control,
              ablation: arch.ablation,
              horizon: HORIZON_V06_SHORT,
            }),
          );
        }
      }
    }
  }

  // 1b/1c/1d — three stakes ladders on both unseen maps.
  for (const [arm, grid, chosen, archs] of [
    ["1b", CAL_SCARCITY, PILOT_SCARCITY, V06_ARCHS.filter((a) => a.key !== "mpc")],
    ["1c", CAL_FRAGILITY, PILOT_FRAGILITY, V06_CAUTIOUS],
    ["1d", CAL_EPISTEMIC, PILOT_EPISTEMIC, V06_CAUTIOUS],
  ] as const) {
    if (ONLY.size && !ONLY.has(arm)) continue;
    progress(arm);
    for (const [env, scenario] of [
      ["gen1", "unseen_topology"],
      ["gen2", "unseen_nonlinear"],
    ] as const) {
      for (const item of pick(grid, chosen)) {
        for (const arch of archs) {
          for (const seed of SEEDS) {
            rows.push(
              runV06({
                arm,
                env,
                rung: item.rung,
                arch: arch.key,
                seed,
                scenario,
                control: arch.control,
                ablation: arch.ablation,
                stakes: {
                  ...item.stakes,
                  ...(arch.floor !== undefined ? { cautiousFloor: arch.floor } : {}),
                },
                horizon: HORIZON_V06,
              }),
            );
          }
        }
      }
    }
  }

  // 1e — Gen 3 natural experiment, extended horizon.
  if (!ONLY.size || ONLY.has("1e")) {
    progress("1e");
    for (const arch of V06_ARCHS.filter((a) => ["full", "reactive", "flat"].includes(a.key))) {
      for (const seed of SEEDS) {
        rows.push(
          runV06({
            arm: "1e",
            env: "gen3",
            rung: "extended",
            arch: arch.key,
            seed,
            scenario: "unseen_compound",
            control: arch.control,
            ablation: arch.ablation,
            horizon: HORIZON_V06_LONG,
          }),
        );
      }
    }
  }

  // 1f — mechanism decomposition and the coherence-penalty confound.
  if (!ONLY.size || ONLY.has("1f")) {
    progress("1f");
    const conditions: { rung: string; stakes: V06Stakes }[] = [
      { rung: "benign", stakes: {} },
      { rung: "epiE3", stakes: CAL_EPISTEMIC.find((e) => e.rung === "E3")!.stakes },
    ];
    for (const condition of conditions) {
      for (const arch of V06_MECHS) {
        for (const seed of SEEDS) {
          rows.push(
            runV06({
              arm: "1f",
              env: "gen1",
              rung: condition.rung,
              arch: arch.key,
              seed,
              scenario: "unseen_topology",
              control: arch.control,
              ablation: arch.ablation,
              stakes: {
                ...condition.stakes,
                ...(arch.floor !== undefined ? { cautiousFloor: arch.floor } : {}),
              },
              horizon: HORIZON_V06,
            }),
          );
        }
      }
      for (const arch of V06_ARCHS.filter((a) => ["full", "reactive"].includes(a.key))) {
        for (const seed of SEEDS) {
          rows.push(
            runV06({
              arm: "1f",
              env: "gen1",
              rung: `${condition.rung}-nointerf`,
              arch: arch.key,
              seed,
              scenario: "unseen_topology",
              control: arch.control,
              stakes: { ...condition.stakes, interferenceMultiplier: 0 },
              horizon: HORIZON_V06,
            }),
          );
        }
      }
    }
  }

  // 1g — V0.1 combined harshness ladder, all conditions.
  if (!ONLY.size || ONLY.has("1g")) {
    progress("1g");
    for (const rung of pick(CAL_V01, PILOT_V01)) {
      for (const condition of V01_CONDITIONS) {
        for (const seed of SEEDS) {
          rows.push(
            runV01({
              arm: "1g",
              env: "v01",
              rung: rung.rung,
              arch: condition.key,
              seed,
              mode: condition.mode,
              selfFeedback: condition.selfFeedback,
              metaFeedback: condition.metaFeedback,
              plasticity: condition.plasticity,
              priorWeighting: condition.priorWeighting,
              research: condition.research,
              environment: rung.environment,
              sensor: rung.sensor,
              horizon: HORIZON_V01,
            }),
          );
        }
      }
    }
  }

  // 1h — V0.1 key conditions at benign vs severe, terminal scoring analysis.
  if (!ONLY.size || ONLY.has("1h")) {
    progress("1h");
    for (const rung of pick(CAL_V01, ["V0", "V2"])) {
      for (const condition of V01_CONDITIONS.filter((c) => V01_KEY_CONDITIONS.has(c.key))) {
        for (const seed of SEEDS) {
          rows.push(
            runV01({
              arm: "1h",
              env: "v01",
              rung: rung.rung,
              arch: condition.key,
              seed,
              mode: condition.mode,
              selfFeedback: condition.selfFeedback,
              metaFeedback: condition.metaFeedback,
              plasticity: condition.plasticity,
              priorWeighting: condition.priorWeighting,
              research: condition.research,
              environment: rung.environment,
              sensor: rung.sensor,
              horizon: HORIZON_V01,
            }),
          );
        }
      }
    }
  }

  write(rows, MODE);
  printGroups(rows);
}

// ------------------------------------------------------------------- output
interface Contrast {
  arm: string;
  env: string;
  rung: string;
  baseline: string;
  arch: string;
  rph: ReturnType<typeof pairedComparison>;
  survival: ReturnType<typeof pairedComparison>;
  holmP?: number;
}

function write(rows: readonly RunRow[], stage: string, extra: Record<string, unknown> = {}): void {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const summaries = aggregate(rows);
  const contrasts: Contrast[] = [];
  const seen = new Set<string>();
  for (const s of summaries) {
    const isV01 = s.arm.startsWith("1g") || s.arm.startsWith("1h") || s.arm.startsWith("cal-v01");
    const baseline = isV01
      ? s.arch.startsWith("B")
        ? "B"
        : s.arch.startsWith("C")
          ? "C"
          : "C"
      : "full";
    if (s.arch === baseline) continue;
    const key = `${s.arm}|${s.env}|${s.rung}|${baseline}|${s.arch}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const paired = pairedBySeed(rows, s.arm, s.env, s.rung, baseline, s.arch, "rph");
    const pairedSurvival = pairedBySeed(rows, s.arm, s.env, s.rung, baseline, s.arch, "alive");
    if (paired && pairedSurvival) {
      contrasts.push({
        arm: s.arm,
        env: s.env,
        rung: s.rung,
        baseline,
        arch: s.arch,
        rph: paired,
        survival: pairedSurvival,
      });
    }
  }
  // Holm within each arm/env/rung family.
  const families = new Map<string, Contrast[]>();
  for (const c of contrasts) {
    const key = `${c.arm}|${c.env}|${c.rung}`;
    const arr = families.get(key) ?? [];
    arr.push(c);
    families.set(key, arr);
  }
  for (const family of families.values()) {
    const adjusted = holm(family.map((c) => c.rph.pPermutation));
    family.forEach((c, i) => {
      c.holmP = adjusted[i];
    });
  }

  fs.writeFileSync(
    OUT_PATH,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        stage,
        mode: MODE,
        seeds: SEEDS,
        horizons: {
          v06: HORIZON_V06,
          v06Short: HORIZON_V06_SHORT,
          v06Long: HORIZON_V06_LONG,
          v01: HORIZON_V01,
        },
        counts: { runs: rows.length, groups: summaries.length },
        rungs: {
          scarcity: PILOT_SCARCITY,
          fragility: PILOT_FRAGILITY,
          epistemic: PILOT_EPISTEMIC,
          v01: PILOT_V01,
        },
        summaries,
        contrasts,
        ...extra,
        rows,
      },
      null,
      1,
    ),
  );
  console.log(`\nWrote ${rows.length} runs to ${path.relative(process.cwd(), OUT_PATH)}`);
}

if (MODE === "calibrate") calibrate();
else if (MODE === "cautious") tuneCautious();
else if (MODE === "confirm") confirm();
else if (MODE === "augment") augment();
else if (MODE === "v01holdout") v01Holdout();
else if (MODE === "capability" || MODE === "capabilityConfirm") capability();
else pilot();
