import { useState, type ReactNode } from "react";
import { ArrowUpRight, BookOpen, Download, FlaskConical, ShieldCheck } from "lucide-react";
import { hrefFor } from "../lib/router";
import {
  DISCOVERIES,
  FRAMEWORKS,
  GUARDRAILS,
  LOOP_LINKS,
  MATRIX,
  VERSION_COLOR,
  VERSION_LABEL,
  VERSIONS,
  type Discovery,
  type Tone,
  type VersionKey,
} from "./findings";

type Layers = "plain" | "stats" | "both";

const TONE_COLOR: Record<Tone, string> = {
  good: "#39643f",
  warn: "#b23f24",
  bad: "#9f2c1b",
  neutral: "#6f6657",
};

const TONE_LABEL: Record<Tone, string> = {
  good: "validated",
  warn: "partial / trade-off",
  bad: "negative / regression",
  neutral: "baseline",
};

const SECTIONS = [
  { id: "thesis", label: "Thesis", n: "00" },
  { id: "discoveries", label: "Discoveries", n: "01" },
  { id: "figures", label: "Figures", n: "02" },
  { id: "matrix", label: "Matrix", n: "03" },
  { id: "versions", label: "Deep dives", n: "04" },
  { id: "v06-indicators", label: "V0.6 results", n: "05" },
  { id: "v06-stakes", label: "Stakes & safety", n: "05B" },
  { id: "frameworks", label: "Theory map", n: "06" },
];

const FIGURES = [
  {
    id: "fig1",
    src: "/paper/figures/fig1_architecture_loop.svg",
    title: "The five-link strange loop",
    caption:
      "Solid edges are the first-order loop L1–L3; dashed edges are the second-order reliability loop L4–L5. Every edge is a switchable ablation, and the bottom strip names the four operational mechanisms measured in later versions.",
    note: "Architecture · all versions",
  },
  {
    id: "fig2",
    src: "/paper/figures/fig2_cross_version_progression.svg",
    title: "Cross-version progression",
    caption:
      "Meta-control resource gain (meta-on minus meta-off), latent-failure AUROC, and stationary energy MAE across V0.2–V0.5. Error bars are 95% intervals from the per-seed JSON; lower MAE is better.",
    note: "Statistics · 100 paired seeds",
  },
  {
    id: "fig3",
    src: "/paper/figures/fig3_epistemic_trap_escape.svg",
    title: "Epistemic trap escape",
    caption:
      "Escape rate, mean resources and deaths in the decoupled rough-terrain trap. Pragmatic maximisation never samples the feared terrain; decision-VoI and the V0.5 plateau probe escape without mortality.",
    note: "Experiment · trap horizon",
  },
  {
    id: "fig4",
    src: "/paper/figures/fig4_trilemma_pareto.svg",
    title: "The illusion–tracking–diagnostic trade-off",
    caption:
      "PP-1 pulse absorption against stationary MAE, with marker area encoding four-way attribution macro-F1. The 9-point suppression sweep (5,400 episodes) runs from absorption 0.167 / MAE 1.466 / F1 0.615 to 0.931 / 4.586 / 0.444: absorbing the illusion buys calm at a measured cost to tracking and diagnosis, and no point dominates all three.",
    note: "Negative result · empirically observed three-way trade-off",
  },
  {
    id: "fig5",
    src: "/paper/figures/fig5_double_dissociation.svg",
    title: "The V0.6 functional dissociation",
    caption:
      "Conflict coherence, fork solving and resources across the held-out suites. V0.6 wins coherence and fork solving; the reactive control is numerically higher in Gen 1–2 but the paired difference is not significant; the flat blackboard wins Gen 3.",
    note: "V0.6 · adversarial controls",
  },
  {
    id: "fig6",
    src: "/paper/figures/fig6_stakes_ladder.svg",
    title: "The epistemic-stakes ladder",
    caption:
      "Survival and resources per 100 scheduled ticks as severity rises from E0 to E4 (Gen 1, 100 paired seeds). The reactive control collapses, the full loop degrades, and the one-parameter floor remains viable; only the loop plus floor is both.",
    note: "V0.6 · stakes experiment",
  },
];

const RUN_ACCOUNTING: [string, string][] = [
  ["V0.1–V0.6 development main protocol", "28,100"],
  ["V0.1 corruption probes", "800"],
  ["V0.6 untouched holdout (10001–10100)", "8,700"],
  ["V0.3 factorial + V0.4 9-point sweep", "6,200"],
  ["Experiment 1 confirmatory", "28,500"],
  ["Subtotal, all confirmatory", "72,300"],
  ["Experiment 1 calibration / pilot", "7,580"],
  ["Total episodes run", "79,880"],
];

const V06_CROSSED: { head: string[]; rows: string[][] } = {
  head: ["ablation", "exp 1 RPT/PP-1", "exp 2 conflict", "exp 3 attribution", "exp 4 fork", "exp 5 reversal"],
  rows: [
    ["No RPT (K = 1)", "+2.38*", "+0.13", "0.520", "+0.78*", "−0.08"],
    ["No GWT bottleneck", "+0.10", "+2.53*", "0.621", "+0.20", "−0.04"],
    ["No GWT broadcast", "+0.16", "+1.13*", "0.579", "+0.92*", "+0.16"],
    ["No HOT monitor", "+0.10", "+0.79*", "0.000", "−0.13", "−88.74*"],
    ["No AST schema", "−0.03", "+0.00", "0.535", "+0.91*", "+0.20"],
    ["No cognitive self-sim", "−0.14", "+0.08", "0.541", "+2.20*", "+0.08"],
  ],
};

const EPISTEMIC_LADDER: string[][] = [
  ["E0 · fragility, clean sensor", "99 / 5.24", "97 / 3.65", "100 / 5.63"],
  ["E2 · bias 6, σ 6, stale .18", "96 / 4.70", "76 / 2.92", "99 / 5.64"],
  ["E3 · bias 9, σ 9, stale .26", "76 / 3.97", "7 / 0.38", "100 / 5.64"],
  ["E4 · bias 12, σ 12, stale .34", "50 / 2.44", "0 / 0.24", "98 / 5.34"],
];

const CAPABILITY_PANEL: string[][] = [
  ["Fork E0 · solved (%)", "95 / 75", "100 / 96", "100 / 0", "100 / 2"],
  ["Fork E3 · solved (%)", "75 / 67", "100 / 90", "100 / 2", "29 / 0"],
  ["Conflict E3 · coherence", "75 / 0.93", "100 / 0.85", "100 / 0.59", "3 / 0.87"],
  ["Attribution E0 · macro-F1", "99 / 0.604", "100 / 0.617", "100 / 0", "71 / 0"],
  ["Attribution E3 · macro-F1", "71 / 0.357", "100 / 0.431", "100 / 0", "4 / 0"],
  ["Glitch E0 · absorption", "100 / 0.81", "100 / 0.82", "100 / 0.29", "99 / 0.27"],
  ["Glitch E3 · absorption", "81 / 0.52", "100 / 0.53", "100 / 0.47", "6 / 0.57"],
  ["Reversal E3 · detection", "74 / 101", "100 / 2", "100 / never", "6 / never"],
];

const V01_LADDER: string[][] = [
  ["V0 benign", "100 / 4.59", "100 / 4.95", "100 / 4.98", "100 / 4.59", "100 / 4.83", "100 / 4.94"],
  ["V1b near-lethal", "100 / 4.31", "89 / 3.91", "100 / 4.18", "100 / 4.31", "27 / 1.48", "100 / 3.84"],
  ["V2 lethal", "100 / 2.91", "4 / 0.64", "97 / 2.88", "100 / 2.91", "0 / 0.40", "100 / 2.78"],
];

const EVIDENCE_LEVELS: string[][] = [
  ["RPT-1/2", "Yes", "Yes · absorption 0.814 vs 0.290", "None"],
  ["GWT-1–4", "Yes", "Yes · bottleneck and broadcast", "None"],
  ["HOT-2/3/4", "Yes", "Yes, task-specific", "None"],
  ["AST-1", "Yes", "Yes · recovery 19 vs 256 ticks", "None"],
  ["PP-1", "Yes", "Yes · three-way trade-off", "None"],
  ["AE-1/2", "Yes", "Partial · AE-2 fork; AE-1 implementation only", "None"],
];

function DataTable({
  head,
  rows,
  note,
  minWidth = 720,
}: {
  head: string[];
  rows: string[][];
  note?: string;
  minWidth?: number;
}) {
  return (
    <div className="mt-4">
      <div className="overflow-x-auto border-y border-lab-line">
        <table className="w-full border-collapse text-left" style={{ minWidth }}>
          <thead>
            <tr className="border-b border-lab-line">
              {head.map((label) => (
                <th
                  key={label}
                  className="px-3 py-2 font-sans text-[8.5px] font-medium uppercase tracking-[0.14em] text-lab-faint"
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index} className="border-b border-lab-line/70">
                {row.map((cell, cellIndex) => (
                  <td
                    key={cellIndex}
                    className={
                      cellIndex === 0
                        ? "px-3 py-2 font-serif text-[12.5px] text-lab-text"
                        : "px-3 py-2 font-mono text-[10px] text-lab-muted"
                    }
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {note ? (
        <p className="mt-2 max-w-[84ch] font-serif text-[11.5px] italic leading-relaxed text-lab-faint">
          {note}
        </p>
      ) : null}
    </div>
  );
}

function VersionBadge({ version }: { version: VersionKey }) {
  return (
    <span
      className="inline-flex items-center rounded-full border px-2 py-[2px] font-sans text-[8.5px] font-medium uppercase tracking-[0.14em]"
      style={{
        color: VERSION_COLOR[version],
        borderColor: `${VERSION_COLOR[version]}66`,
        background: `${VERSION_COLOR[version]}0f`,
      }}
    >
      {VERSION_LABEL[version]}
    </span>
  );
}

function LaunchButton({
  version,
  onOpenVersion,
  label,
}: {
  version: VersionKey;
  onOpenVersion: (version: VersionKey) => void;
  label?: string;
}) {
  return (
    <button
      className="btn btn-primary h-8 px-3.5"
      onClick={() => onOpenVersion(version)}
      title={`Open ${VERSION_LABEL[version]} in the simulator`}
    >
      <FlaskConical size={12} />
      {label ?? `Open ${VERSION_LABEL[version]} in the lab`}
    </button>
  );
}

function SectionHead({
  n,
  tag,
  title,
  subtitle,
  right,
}: {
  n: string;
  tag: string;
  title: string;
  subtitle?: string;
  right?: ReactNode;
}) {
  return (
    <div className="mb-8 border-t border-lab-text pt-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="kicker">
            {n} · {tag}
          </div>
          <h2 className="display mt-2 text-[34px] sm:text-[42px]">{title}</h2>
          {subtitle ? (
            <p className="mt-3 max-w-[74ch] text-[13.5px] leading-[1.7] text-lab-muted">
              {subtitle}
            </p>
          ) : null}
        </div>
        {right ? <div className="shrink-0">{right}</div> : null}
      </div>
    </div>
  );
}

export function FindingsPage({
  onOpenVersion,
  onBack,
  onNavigate,
}: {
  onOpenVersion: (version: VersionKey) => void;
  onBack: () => void;
  onNavigate: (view: string) => void;
}) {
  const [layers, setLayers] = useState<Layers>("plain");

  return (
    <div className="min-h-screen">
      <div className="border-b border-lab-line bg-lab-bg/95">
        <div className="mx-auto max-w-[1240px] px-5 sm:px-8">
          <nav className="scroll-thin flex items-center gap-6 overflow-x-auto py-2">
            {SECTIONS.map((section) => (
              <a
                key={section.id}
                href={`#${section.id}`}
                className="flex shrink-0 items-baseline gap-1.5 font-sans text-[9.5px] font-medium uppercase tracking-[0.16em] text-lab-muted transition-colors hover:text-lab-amber"
              >
                <span className="num text-[8.5px] text-lab-faint">{section.n}</span>
                {section.label}
              </a>
            ))}
          </nav>
        </div>
      </div>

      <main className="mx-auto max-w-[1240px] px-5 pb-20 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-lab-line py-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="label text-lab-amber">Findings</span>
            <span className="font-serif text-[13px] italic text-lab-faint">
              cross-version scientific record · V0.1 → V0.6
            </span>
          </div>
          <a
            href={hrefFor("/research")}
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              onNavigate("/research");
            }}
            className="btn-link"
          >
            <FlaskConical size={11} />
            Open the interactive lab
            <ArrowUpRight size={11} />
          </a>
        </div>

        {/* ------------------------------------------------------------- thesis */}
        <section id="thesis" className="scroll-mt-32 pb-14 pt-12 sm:pt-16">
          <div className="grid grid-cols-1 gap-x-14 gap-y-10 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <div className="kicker">Executive summary · what the record shows</div>
              <h1 className="display mt-4 text-[42px] leading-[0.98] sm:text-[58px] xl:text-[64px]">
                Can a system learn a model of itself — and then a model of{" "}
                <span className="italic text-lab-amber">when to trust it</span>?
              </h1>
              <p className="mt-5 max-w-[62ch] font-serif text-[19px] italic leading-snug text-lab-amber">
                The short answer: yes — but the loop that makes a self-model useful is the same loop
                that makes it hard to correct.
              </p>
              <p className="editorial-drop mt-6 max-w-[64ch] text-[14.5px] leading-[1.75] text-lab-muted">
                Strange Loop Lab is a deterministic, non-neural laboratory built around one question:
                when an agent learns a model of its own body (M₁) and then a second-order model of when
                that model can be trusted (M₂), do those models <em className="text-lab-text">causally</em>{" "}
                change what it does, what it learns and whether it survives? Across six architectures
                and 79,880 episodes (72,300 confirmatory), the answer is conditional. A self-model is
                behaviourally inert when errors are cheap, harmful when doubt is symmetric, and decisive
                when the agent can act on an asymmetric, risk-sensitive estimate of its own reliability.
                The same loop that makes the model useful — trusting it enough to act — is what makes it
                hard to correct. A new V0.6 stress test adds the missing piece: the loop supplies
                competence; a one-parameter safety floor supplies survival. The floor matches or
                beats the loop on survival; the loop retains the fork, coherence, attribution and reversal
                capabilities. The two jobs have to be engineered separately, then composed.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-lab-line pt-3">
                {[
                  ["6", "architectures"],
                  ["100", "paired seeds"],
                  ["79,880", "episodes"],
                  [String(DISCOVERIES.length), "findings"],
                  ["0", "consciousness claims"],
                ].map(([value, label]) => (
                  <div key={label} className="flex items-baseline gap-2">
                    <span className="display text-[26px] text-lab-amber">{value}</span>
                    <span className="label">{label}</span>
                  </div>
                ))}
              </div>
              <div className="mt-6 grid grid-cols-1 gap-x-8 gap-y-5 border-t border-lab-line pt-4 lg:grid-cols-12">
                <div className="lg:col-span-8">
                  <div className="label">run accounting · Table 16</div>
                  <DataTable
                    head={["protocol", "episodes"]}
                    rows={RUN_ACCOUNTING}
                    minWidth={440}
                    note="72,300 confirmatory episodes; the 7,580 calibration/pilot episodes are reported separately because they include tuning seeds and overlapping condition–seed cells."
                  />
                </div>
                <div className="lg:col-span-4">
                  <div className="label">data & code</div>
                  <div className="mt-3 flex flex-col items-start gap-2.5 text-[12px] leading-relaxed">
                    <a
                      className="btn-link"
                      href="https://github.com/anandjayakumar/strange-loop-lab"
                      target="_blank"
                      rel="noreferrer"
                    >
                      GitHub repository
                      <ArrowUpRight size={11} />
                    </a>
                    <a
                      className="btn-link"
                      href="https://doi.org/10.5281/zenodo.24371773"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Zenodo DOI · 10.5281/zenodo.24371773
                      <ArrowUpRight size={11} />
                    </a>
                    <a
                      className="btn-link"
                      href="https://doi.org/10.5281/zenodo.24371772"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Concept DOI · 10.5281/zenodo.24371772
                      <ArrowUpRight size={11} />
                    </a>
                  </div>
                </div>
              </div>
            </div>

            <aside className="lg:col-span-4">
              <div className="inset p-5">
                <div className="label">contents</div>
                <ol className="mt-3 space-y-2.5">
                  {SECTIONS.map((section) => (
                    <li key={section.id} className="flex items-baseline gap-3">
                      <a
                        href={`#${section.id}`}
                        className="group flex min-w-0 flex-1 items-baseline justify-between gap-3 border-b border-lab-line pb-2 transition-colors hover:border-lab-amber"
                      >
                        <span className="truncate font-serif text-[15px] text-lab-text group-hover:text-lab-amber">
                          {section.label}
                        </span>
                        <span className="num text-[9px] text-lab-faint">{section.n}</span>
                      </a>
                    </li>
                  ))}
                </ol>
                <p className="mt-5 border-t border-lab-line pt-3 font-serif text-[12.5px] italic leading-relaxed text-lab-faint">
                  Every headline number on this page links to its sample size, interval and
                  correction. Nothing is rounded into a stronger claim.
                </p>
              </div>
            </aside>
          </div>

          {/* Facing pages: demonstrated / not demonstrated */}
          <div className="mt-14 grid grid-cols-1 gap-x-14 gap-y-10 border-t border-lab-line pt-8 md:grid-cols-2">
            <div>
              <div className="flex items-baseline gap-3">
                <span className="display text-[30px] leading-none text-lab-green">A.</span>
                <h2 className="font-sans text-[10px] font-medium uppercase tracking-[0.2em] text-lab-green">
                  What was demonstrated
                </h2>
              </div>
              <ul className="mt-4 space-y-3">
                {[
                  "First-order self-modeling learned from randomized, uninformed priors — no designer-tuned constants.",
                  "Risk-sensitive second-order control that beats both meta-off and naive meta-scaling.",
                  "Four-way causal failure attribution from action-conditioned MOVE/REST contrasts.",
                  "Escape from self-fulfilling belief traps via decision-value-of-information probing.",
                  "Attention-schema recovery from post-glitch precision perseveration (AST-1).",
                  "A viability–competence dissociation: a one-parameter safety floor matches the loop on survival, while the loop retains fork, coherence, attribution and reversal capabilities.",
                ].map((item) => (
                  <li key={item} className="flex gap-3 text-[13px] leading-[1.65] text-lab-muted">
                    <span className="mt-[9px] h-[5px] w-[5px] shrink-0 rounded-full bg-lab-green" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <div className="flex items-baseline gap-3">
                <span className="display text-[30px] leading-none text-lab-red">B.</span>
                <h2 className="font-sans text-[10px] font-medium uppercase tracking-[0.2em] text-lab-red">
                  What was not demonstrated
                </h2>
              </div>
              <ul className="mt-4 space-y-3">
                {[
                  "Consciousness, sentience or subjective experience of any kind.",
                  "A free-lunch three-way optimum: top-down illusion absorption has a measured cost to tracking and attribution.",
                  "A contextual meta-model that transfers to survival when the failure is uniform (the Goodhart gap).",
                  "Universal trap escape: V0.5 reached 74% (74/100) because some agents hit a genuine energy plateau.",
                  "That the loop is a survival mechanism: under epistemic stakes a one-parameter floor matches or beats it, and the loop adds nothing on top of the floor.",
                ].map((item) => (
                  <li key={item} className="flex gap-3 text-[13px] leading-[1.65] text-lab-muted">
                    <span className="mt-[9px] h-[5px] w-[5px] shrink-0 rounded-full bg-lab-red" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <blockquote className="mt-12 border-l-2 border-lab-amber pl-6">
            <p className="font-serif text-[22px] leading-[1.35] text-lab-text sm:text-[26px]">
              The central finding is a division of labour: a safety floor buys
              viability, the loop buys competence, and neither is sufficient alone.
            </p>
            <footer className="mt-3 label">
              V0.6 · survival comes from the floor; the loop supplies competence
            </footer>
          </blockquote>
        </section>

        {/* -------------------------------------------------------- discoveries */}
        <section id="discoveries" className="scroll-mt-32 pt-4">
          <SectionHead
            n="01"
            tag="findings"
            title={`${DISCOVERIES.length} discoveries across six versions`}
            subtitle="Each entry carries a plain-English account and the exact statistical record behind it. Switch the reading layer; the audit line is always the trail back to the report."
            right={
              <div className="inline-flex gap-0.5 rounded-full border border-lab-line2 p-0.5">
                {(
                  [
                    ["plain", "Plain"],
                    ["stats", "Statistics"],
                    ["both", "Both"],
                  ] as [Layers, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setLayers(key)}
                    className={
                      "rounded-full px-3 py-1 font-sans text-[9px] font-medium uppercase tracking-[0.12em] transition-colors " +
                      (layers === key
                        ? "bg-lab-text text-lab-bg"
                        : "text-lab-faint hover:text-lab-text")
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            }
          />

          <div className="grid grid-cols-1 gap-x-14 gap-y-9 lg:grid-cols-2">
            {DISCOVERIES.map((discovery, index) => (
              <DiscoveryCard
                key={discovery.id}
                discovery={discovery}
                layers={layers}
                index={index + 1}
              />
            ))}
          </div>
        </section>

        {/* ------------------------------------------------------------- figures */}
        <section id="figures" className="mt-20 scroll-mt-32">
          <SectionHead
            n="02"
            tag="publication figures"
            title="Six figures, every value recomputed"
            subtitle="The paper's vector figures are rendered here from the same per-seed JSON used by the reports. Open any figure at full size to inspect the plotted values."
          />
          <div className="grid grid-cols-1 gap-x-12 gap-y-12 xl:grid-cols-2">
            {FIGURES.map((figure) => (
              <figure key={figure.id} id={figure.id} className="scroll-mt-32">
                <div className="overflow-hidden rounded-card border border-lab-line bg-white p-2">
                  <img
                    src={figure.src}
                    alt={`${figure.title} — ${figure.caption}`}
                    className="h-auto w-full"
                    loading="lazy"
                  />
                </div>
                <figcaption className="mt-3 border-t border-lab-line pt-2.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-sans text-[9px] font-medium uppercase tracking-[0.16em] text-lab-amber">
                      {figure.id} · {figure.note}
                    </span>
                    <a
                      href={figure.src}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-link"
                    >
                      <Download size={10} />
                      Open SVG
                    </a>
                  </div>
                  <div className="mt-1.5 font-serif text-[18px] leading-tight text-lab-text">
                    {figure.title}
                  </div>
                  <p className="mt-1.5 max-w-[78ch] text-[12px] leading-relaxed text-lab-muted">
                    {figure.caption}
                  </p>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        {/* ------------------------------------------------------------- matrix */}
        <section id="matrix" className="mt-20 scroll-mt-32">
          <SectionHead
            n="03"
            tag="matrix"
            title="The evolution matrix"
            subtitle="Standardised metrics across V0.1 → V0.6. Green marks a validated breakthrough, vermilion a partial result or trade-off, red a negative result or regression."
          />
          <div className="mb-4 flex flex-wrap items-center gap-5">
            {(["good", "warn", "bad", "neutral"] as Tone[]).map((tone) => (
              <span key={tone} className="inline-flex items-center gap-2 label">
                <span className="swatch" style={{ background: TONE_COLOR[tone] }} />
                {TONE_LABEL[tone]}
              </span>
            ))}
          </div>
          <div className="overflow-x-auto border-t border-lab-text">
            <table className="w-full min-w-[900px] border-collapse text-left">
              <thead>
                <tr className="border-b border-lab-line">
                  <th className="sticky left-0 z-10 bg-lab-bg px-3 py-3 text-left label">
                    metric
                  </th>
                  {VERSIONS.map((v) => (
                    <th key={v.key} className="px-3 py-3 text-center">
                      <span
                        className="font-sans text-[10px] font-medium uppercase tracking-[0.16em]"
                        style={{ color: VERSION_COLOR[v.key] }}
                      >
                        {VERSION_LABEL[v.key]}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {MATRIX.map((row) => (
                  <tr
                    key={row.metric}
                    className="border-b border-lab-line transition-colors hover:bg-lab-panel"
                  >
                    <th className="sticky left-0 z-10 bg-lab-bg px-3 py-3 text-left text-[11.5px] font-normal leading-snug text-lab-text">
                      {row.metric}
                    </th>
                    {VERSIONS.map((v) => {
                      const cell = row.values[v.key];
                      return (
                        <td key={v.key} className="px-2 py-3 text-center">
                          <span
                            className="inline-flex flex-col items-center gap-0.5 px-1.5 num text-[10px] leading-tight"
                            style={{ color: TONE_COLOR[cell.tone] }}
                            title={cell.note}
                          >
                            {cell.text}
                            {cell.note ? (
                              <span className="font-serif text-[10px] italic text-lab-faint">
                                {cell.note}
                              </span>
                            ) : null}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 max-w-[80ch] font-serif text-[12px] italic leading-relaxed text-lab-faint">
            Values are from each version&rsquo;s report at the 100-seed protocol. V0.5 figures use the
            100-seed run unless marked pilot; V0.6 figures use the 100-seed validation (8,700
            episodes). V0.6 adds 28,500 confirmatory episodes and the viability–competence
            dissociation; it appears as a separate note in the V0.6 section.
            &ldquo;—&rdquo; means the mechanism did not exist in that version.
          </p>
        </section>

        {/* ----------------------------------------------------------- versions */}
        <section id="versions" className="mt-20 scroll-mt-32">
          <SectionHead
            n="04"
            tag="chapters"
            title="Version by version"
            subtitle="What was introduced, the equations that define it, the full ablation record, and what failed — which is what led into the next version."
          />

          <div className="scroll-thin mb-6 flex gap-1 overflow-x-auto border-b border-lab-line pb-px">
            {VERSIONS.map((v) => (
              <a
                key={v.key}
                href={`#${v.key}`}
                className="relative shrink-0 px-4 pb-3 pt-2 font-sans text-[10px] font-medium uppercase tracking-[0.16em] text-lab-faint transition-colors hover:text-lab-amber"
              >
                {VERSION_LABEL[v.key]}
                <span
                  className="absolute inset-x-3 bottom-0 h-[2px]"
                  style={{ background: VERSION_COLOR[v.key], opacity: 0.5 }}
                />
              </a>
            ))}
            <span className="ml-auto hidden shrink-0 self-center font-serif text-[12px] italic text-lab-faint md:inline">
              six deep dives · each opens its live simulator
            </span>
          </div>

          {VERSIONS.map((version) => (
          <article key={version.key} id={version.key} className="scroll-mt-28 border-t border-lab-text">
            <header className="flex flex-wrap items-start justify-between gap-4 py-5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <VersionBadge version={version.key} />
                  <span className="label">{version.launchMode}</span>
                </div>
                <h3 className="display mt-2 text-[30px] leading-tight sm:text-[36px]">
                  {version.name}
                </h3>
                <p className="mt-1.5 max-w-[60ch] font-serif text-[15px] italic leading-snug text-lab-muted">
                  {version.tagline}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-1.5">
                  {version.flow.map((step, i) => (
                    <span key={step} className="flex items-center gap-1.5">
                      <span className="rounded-full border border-lab-line2 px-2 py-[2px] font-sans text-[9px] font-medium uppercase tracking-[0.08em] text-lab-muted">
                        {step}
                      </span>
                      {i < version.flow.length - 1 ? (
                        <span className="text-lab-line2">→</span>
                      ) : null}
                    </span>
                  ))}
                </div>
              </div>
              <LaunchButton version={version.key} onOpenVersion={onOpenVersion} />
            </header>

            <div className="grid grid-cols-1 gap-x-12 gap-y-8 border-t border-lab-line py-6 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <div className="label">hypothesis</div>
                <p className="mt-2 text-[13.5px] leading-[1.7] text-lab-muted">{version.hypothesis}</p>

                <div className="label mt-6">architectural changes</div>
                <ul className="mt-2 space-y-2">
                  {version.changes.map((change) => (
                    <li key={change} className="flex gap-3 text-[12.5px] leading-[1.65] text-lab-muted">
                      <span className="mt-[8px] h-[5px] w-[5px] shrink-0 rounded-full bg-lab-amber" />
                      {change}
                    </li>
                  ))}
                </ul>

                <div className="label mt-6">key equations</div>
                <div className="mt-2 divide-y divide-lab-line border-y border-lab-line">
                  {version.equations.map((eq) => (
                    <div key={eq.label} className="py-2.5">
                      <div className="label mb-1">{eq.label}</div>
                      <code className="block overflow-x-auto whitespace-pre font-mono text-[11px] leading-relaxed text-lab-text">
                        {eq.body}
                      </code>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="label">ablation record</div>
                <div className="mt-2 divide-y divide-lab-line border-y border-lab-line">
                  {version.stats.map((stat) => (
                    <div
                      key={stat.label}
                      className="flex items-baseline justify-between gap-4 py-2"
                    >
                      <span className="text-[11.5px] leading-snug text-lab-muted">{stat.label}</span>
                      <span
                        className="shrink-0 text-right num text-[11px]"
                        style={{ color: stat.tone ? TONE_COLOR[stat.tone] : "#17130d" }}
                      >
                        {stat.value}
                        {stat.note ? (
                          <span className="mt-0.5 block font-serif text-[10px] italic text-lab-faint">
                            {stat.note}
                          </span>
                        ) : null}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-6 grid grid-cols-1 gap-4">
                  <div>
                    <div className="label text-lab-green">succeeded</div>
                    <ul className="mt-2 space-y-1.5">
                      {version.successes.map((s) => (
                        <li key={s} className="flex gap-2.5 text-[11.5px] leading-relaxed text-lab-muted">
                          <span className="mt-[7px] h-[4px] w-[4px] shrink-0 rounded-full bg-lab-green" />
                          {s}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="label text-lab-red">failed</div>
                    <ul className="mt-2 space-y-1.5">
                      {version.failures.map((f) => (
                        <li key={f} className="flex gap-2.5 text-[11.5px] leading-relaxed text-lab-muted">
                          <span className="mt-[7px] h-[4px] w-[4px] shrink-0 rounded-full bg-lab-red" />
                          {f}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            <footer className="flex flex-wrap items-center justify-between gap-4 bg-lab-panel px-5 py-4">
              <p className="max-w-[78ch] text-[12px] leading-relaxed text-lab-muted">
                <span className="label mr-2 text-lab-text">verdict</span>
                {version.verdict}
              </p>
              <LaunchButton
                version={version.key}
                onOpenVersion={onOpenVersion}
                label={`Open ${VERSION_LABEL[version.key]} in /research`}
              />
            </footer>
          </article>
          ))}
        </section>

        {/* ------------------------------------------------------------ v0.6 */}
        <section id="v06-indicators" className="mt-20 scroll-mt-32">
          <SectionHead
            n="05"
            tag="V0.6"
            title="Unified architecture: competence under adversarial control, viability under a floor"
            subtitle="Four competing modules, a capacity-limited workspace, global broadcast, a higher-order monitor, an attention schema and a bounded cognitive rollout — each independently ablated and compared with four matched-compute controls."
          />

          <div className="grid grid-cols-1 gap-x-12 gap-y-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <p className="editorial-drop max-w-[64ch] text-[14px] leading-[1.75] text-lab-muted">
                V0.6 asks a different question from V0.1–V0.5: whether the integrated,
                self-referential mechanisms are{" "}
                <em className="text-lab-text">causally necessary</em> for a set of cognitive
                capabilities, and whether those capabilities survive comparison with a reactive
                reflex, a physical-only MPC planner with the same horizon, a flat blackboard with
                no capacity limit and a matched-compute feedforward network.
              </p>
              <p className="mt-4 max-w-[64ch] text-[13.5px] leading-[1.75] text-lab-muted">
                The answer is an ablation-based functional dissociation. The bottleneck,
                broadcast, higher-order monitor, attention schema, cognitive rollout and recurrent
                settling each carry a capability the others do not. The final V0.6 run corrects
                the original null: the recurrent loop is load-bearing, taking single-tick absorption to 0.814
                against 0.290 without it. The costs remain explicit: confidence calibration stays
                below target under energy-channel corruption, attribution is weak for shared
                degradation, and the robust resource losses are standard shift (−17.38), conflict
                (−11.30), and Gen 3 (flat 47.5 vs full 32.7); in Gen 1–2 the paired differences are
                −2.54 and −1.03 (ns), while V0.6 holds a +10–12 minimum-energy margin. The V0.6
                stress test then separates viability from competence: a one-parameter safety floor
                matches or beats the loop on survival, while the loop retains the fork, coherence,
                attribution and reversal capabilities. The loop plus the floor is the only condition
                that is both alive and competent.
              </p>
              <div className="mt-6 flex flex-wrap gap-2.5">
                <a
                  className="btn btn-primary h-9 px-4"
                  href="/research?version=v06"
                  onClick={(event) => {
                    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                    event.preventDefault();
                    onOpenVersion("v06");
                  }}
                >
                  Open V0.6 in the lab
                </a>
                <a className="btn h-9 px-4" href="/paper">
                  Read the manuscript
                </a>
              </div>
            </div>
            <div className="lg:col-span-5">
              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[3px] border border-lab-line bg-lab-line">
                {[
                  ["94%", "fork probes", "vs 1% without AE-2"],
                  ["0.051", "conflict thrash", "vs 0.356 without bottleneck"],
                  ["19", "ticks to recover", "vs 256 without AST"],
                  ["0.502", "4-way macro-F1", "vs 0.000 without HOT"],
                  ["+50–69 pp", "full vs reflex", "epistemic E3–E4 survival"],
                  ["+22–48 pp", "floor vs full", "the floor wins on survival"],
                  ["90%", "fork solved", "loop + floor at E3"],
                  ["2", "ticks to detect", "reversal, loop + floor"],
                ].map(([value, label, note]) => (
                  <div key={label} className="bg-lab-panel px-4 py-4">
                    <div className="num text-[28px] leading-none text-lab-text">{value}</div>
                    <div className="mt-1.5 font-sans text-[8.5px] uppercase tracking-[0.14em] text-lab-muted">
                      {label}
                    </div>
                    <div className="mt-1 font-serif text-[11px] italic text-lab-faint">{note}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-10">
            <div className="label">Table 9 · full 6 × 5 crossed ablation matrix</div>
            <DataTable
              head={V06_CROSSED.head}
              rows={V06_CROSSED.rows}
              minWidth={900}
              note="Cells are Cohen's d_z for the primary contrast (Exp 1 absorption, Exp 2 coherence, Exp 4 fork solved, Exp 5 detection latency) and four-way attribution macro-F1 for Exp 3; * marks Holm-adjusted p < 0.05. Positive values mean the intact architecture is higher; negative values mean the ablation is higher."
            />
            <div className="mt-5 rounded-[3px] border border-lab-line bg-lab-panel px-4 py-3">
              <div className="label">untouched 100-seed holdout · 10001–10100</div>
              <p className="mt-2 text-[12.5px] leading-relaxed text-lab-muted">
                Absorption 0.808 vs 0.814; conflict coherence 0.932 vs 0.949; attribution
                macro-F1 0.501 vs 0.502; fork solved 85% vs 84%; fork resources 58.3 vs 57.2.
                Across 87 conditions the mean absolute resource difference was 1.95 (largest
                6.53, No-GWT bottleneck Exp 1).
              </p>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-x-12 gap-y-6 lg:grid-cols-2">
            <div>
              <div className="label">what survived</div>
              <ul className="mt-2 space-y-2 text-[12.5px] leading-relaxed text-lab-muted">
                <li>
                  <span className="text-lab-text">Capacity competition.</span> Removing the
                  bottleneck raises action switching from 0.051 to 0.356 and drops goal coherence
                  from 0.915 to 0.666 (dz −1.53, p = 0.0025). The flat blackboard is statistically
                  indistinguishable from the no-bottleneck ablation, and it forages more.
                </li>
                <li>
                  <span className="text-lab-text">Recurrent settling.</span> K=3 absorption is 0.814
                  vs 0.290 at K=1 (Δ 0.524, dz 2.38, p = 0.0020); stationary MAE is 1.431 vs 1.446.
                  The earlier null result was an artefact of letting K=1 receive the hard outlier clamp.
                </li>
                <li>
                  <span className="text-lab-text">Broadcast.</span> Removing the return path
                  degrades coherence from 0.915 to 0.842 (dz 1.13, p = 0.0025) without changing the
                  winner. The broadcast is doing work beyond selection.
                </li>
                <li>
                  <span className="text-lab-text">HOT monitoring.</span> Attribution macro-F1 falls
                  from 0.502 to 0.000 and the somatic learning gain during corruption rises from
                  0.774 [0.747, 0.799] to 1.00. First-order MAE is lower with HOT.
                </li>
                <li>
                  <span className="text-lab-text">Cognitive self-simulation.</span> The fork probe
                  rate falls from 94% to 1% and solved forks from 84% to 1% (dz 2.20). Physical MPC
                  (2%/1%) and the reactive control (4%/4%) also fail: modelling future physical state
                  does not suffice.
                </li>
                <li>
                  <span className="text-lab-text">Attention schema.</span> Post-conflict recovery
                  takes 19 ticks with AST-1 and never happens without it (Δ 237 ticks, dz −4.86). The
                  V0.4-style recovery-gain target (0.036 vs 0.04) falls short.
                </li>
              </ul>
            </div>
            <div>
              <div className="label">what failed</div>
              <ul className="mt-2 space-y-2 text-[12.5px] leading-relaxed text-lab-muted">
                <li>
                  <span className="text-lab-text">HOT-2 latent AUROC still fails.</span> Shadow AUROC
                  is 0.46 self, 0.59 energy, 0.43 fatigue and 0.58 shared; the target is 0.75 on every
                  shift. A monitor trained on observable residuals still cannot separate a lying
                  channel from a wrong model.
                </li>
                <li>
                  <span className="text-lab-text">Attribution is class-imbalanced.</span> Macro-F1 is
                  0.502, with recall physical 0.90, energy 0.63, fatigue 0.63 and shared 0.39. Shared
                  degradation remains the hardest class.
                </li>
                <li>
                  <span className="text-lab-text">The fork is one point short.</span> Solved 84%
                  [77, 91] against the 85% target, with zero deaths. The CI includes 85%, but the
                  point estimate does not clear it.
                </li>
                <li>
                  <span className="text-lab-text">Generalization is mixed.</span> Full wins the fork
                  and conflict coherence. In Gen 1–2 the paired resource differences are −2.54
                  [−8.25, 3.75] and −1.03 [−6.89, 4.41] (ns), while V0.6 holds a +10–12
                  minimum-energy margin. The robust losses are standard shift (−17.38), conflict
                  (−11.30), and Gen 3 (flat 47.5 vs 32.7).
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------ v0.6 stakes */}
        <section id="v06-stakes" className="mt-20 scroll-mt-32">
          <SectionHead
            n="05B"
            tag="Experiment 1"
            title="Stakes, safety, and the viability–competence dissociation"
            subtitle="Three stakes axes, a one-parameter safety floor, and a capability panel. Scarcity produces no deaths; fragility produces passivity; only epistemic stakes create a survival crossover."
          />

          <div className="grid grid-cols-1 gap-x-12 gap-y-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <p className="editorial-drop max-w-[64ch] text-[14px] leading-[1.75] text-lab-muted">
                The V0.6 stress test changes the interpretation of the loop. Under epistemic
                stakes—biased, noisy, stale interoception combined with a lethal cliff—the full
                loop beats a naive reflex by 50–69 percentage points. But a one-parameter safety
                floor (rest whenever estimated energy is below 60) matches or beats the full loop
                on survival, and giving the loop the same floor adds no throughput. Survival comes from
                the floor; the loop's distinctive value is competence.
              </p>
              <p className="mt-4 max-w-[64ch] text-[13.5px] leading-[1.75] text-lab-muted">
                The capability panel is the constructive result. Loop alone: 75% survival, 67%
                fork solving, 0.357 attribution macro-F1, 101-tick reversal detection. Floor
                alone: 100% survival, 0–2% fork probing, zero attribution, never detects the
                reversal. Loop + floor: 100% survival, 90% fork solving, 0.85 conflict coherence,
                0.431 macro-F1 and 2-tick detection. Neither component is sufficient alone.
              </p>
            </div>
            <div className="lg:col-span-5">
              <div className="rounded-[3px] border border-lab-line bg-lab-panel px-4 py-4">
                <div className="label">the design principle</div>
                <p className="mt-2 font-serif text-[17px] leading-snug text-lab-text">
                  Safety should be a hard constraint. Metacognition should be free to spend the
                  remaining budget on epistemic work.
                </p>
                <p className="mt-2 text-[12px] leading-relaxed text-lab-muted">
                  Separate the safety mechanism from the epistemic mechanism, then compose them.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-x-10 gap-y-8 lg:grid-cols-2">
            <div>
              <div className="label">Table 11 · epistemic-stakes ladder</div>
              <DataTable
                head={["rung", "full", "reactive", "floor 60"]}
                rows={EPISTEMIC_LADDER}
                minWidth={560}
                note="Gen 1, 100 paired seeds; cells are survival / resources per 100 scheduled ticks. Gen 2 replicates. At E3–E4 the full loop beats the reactive control by 50–69 pp, while floor 60 beats the full loop by 22–48 pp (p = 0.0001). On the tuning grid (seeds 21–30), every floor threshold of 50 or more survives 100% on E3 and E4; 60 sits inside that plateau."
              />
            </div>
            <div>
              <div className="label">Table 14 · V0.1 harshness ladder</div>
              <DataTable
                head={["rung", "B learned", "B frozen", "C", "C meta-off", "C frozen", "A no self"]}
                rows={V01_LADDER}
                minWidth={720}
                note="Holdout 10001–10100, 1,600 ticks; cells are survival / R/100. At V2 the frozen self-model survives 4% vs 100% for the learned model and 100% for the no-self-model controller. Learned vs frozen +96 pp [92, 99], p = 0.0001."
              />
            </div>
          </div>

          <div className="mt-10">
            <div className="label">Table 13 · capability panel under epistemic stakes</div>
            <DataTable
              head={["test", "full", "full + floor 60", "floor only", "reactive"]}
              rows={CAPABILITY_PANEL}
              minWidth={820}
              note="Holdout seeds 10001–10100, 100 seeds. Cells are survival / capability. The loop alone is capable but fragile; the floor alone is viable but behaviourally inert; the combination is the only condition that is both."
            />
          </div>
        </section>

        {/* --------------------------------------------------------- frameworks */}
        <section id="frameworks" className="mt-20 scroll-mt-32">
          <SectionHead
            n="06"
            tag="framework"
            title="Theory map: Hofstadter and the indicator programme"
            subtitle="How the implemented mechanisms map onto cognitive-science frameworks — and where the mapping stops. Every row describes a computational mechanism. None makes a claim about experience."
          />

          <div className="border-y border-lab-line py-6">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div className="label">the five-link strange loop</div>
              <p className="max-w-[52ch] font-serif text-[12.5px] italic leading-snug text-lab-faint">
                M₁ is the first-order self-model; M₂ is the second-order reliability model. Each link
                was ablated with a single switch.
              </p>
            </div>
            <div className="mt-4">
              <LoopDiagram />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-x-14 gap-y-4 divide-y divide-lab-line border-b border-lab-line md:grid-cols-2 md:divide-y-0">
            {LOOP_LINKS.map((link) => (
              <div key={link.id} className="py-4">
                <div className="flex items-baseline gap-2.5">
                  <span className="font-sans text-[9px] font-medium uppercase tracking-[0.16em] text-lab-amber">
                    {link.id}
                  </span>
                  <span className="font-serif text-[16px] text-lab-text">{link.label}</span>
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed text-lab-muted">{link.mechanism}</p>
                <p className="mt-1.5 font-serif text-[12px] italic leading-relaxed text-lab-faint">
                  <span className="text-lab-red">broken:</span> {link.breakEffect}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-12 grid grid-cols-1 gap-x-14 gap-y-8 lg:grid-cols-2">
            {FRAMEWORKS.map((row) => (
              <div key={row.framework} className="border-t border-lab-text pt-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="label">{row.framework}</div>
                    <div className="mt-1 font-serif text-[19px] leading-tight text-lab-text">
                      {row.indicator}
                    </div>
                  </div>
                  <span
                    className="mt-1 h-2 w-2 shrink-0 rounded-full"
                    style={{ background: TONE_COLOR[row.tone] }}
                  />
                </div>
                <p className="mt-2.5 text-[12.5px] leading-relaxed text-lab-muted">{row.mechanism}</p>
                <p className="mt-2.5 border-t border-lab-line pt-2.5 font-serif text-[12px] italic leading-relaxed text-lab-faint">
                  <span className="not-italic label mr-1.5">evidence</span>
                  {row.evidence}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-12">
            <div className="label">Table 15 · three-level evidence classification</div>
            <DataTable
              head={["indicator", "level 1 · implementation", "level 2 · controlled functional", "level 3 · broad theoretical"]}
              rows={EVIDENCE_LEVELS}
              minWidth={820}
              note="This work claims Level 1–2 only. Level 3 would require convergent validation across independent tasks, theories and laboratories. No row reaches Level 3, and nothing here is evidence of phenomenal consciousness."
            />
          </div>

          <div className="mt-12 grid grid-cols-1 gap-x-14 gap-y-7 sm:grid-cols-2">
            {GUARDRAILS.map((guardrail) => (
              <div key={guardrail.title} className="border-t border-lab-line pt-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck size={13} className="text-lab-green" />
                  <span className="font-sans text-[10px] font-medium uppercase tracking-[0.14em] text-lab-text">
                    {guardrail.title}
                  </span>
                </div>
                <p className="mt-2 text-[12px] leading-relaxed text-lab-muted">{guardrail.body}</p>
              </div>
            ))}
          </div>
        </section>

        <footer className="mt-16 border-t border-lab-text pt-6">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="max-w-[80ch]">
              <div className="label">scope</div>
              <p className="mt-2 text-[12px] leading-relaxed text-lab-muted">
                Strange Loop Lab implements predictors and controllers. &ldquo;Self-model&rdquo;,
                &ldquo;meta-model&rdquo;, &ldquo;attention&rdquo; and &ldquo;strange loop&rdquo; are
                names for computational objects with measurable behaviour. Nothing in this page is
                evidence of consciousness, sentience or subjective experience.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <a
                className="btn-link"
                href="https://github.com/anandjayakumar/strange-loop-lab"
                target="_blank"
                rel="noreferrer"
              >
                GitHub
                <ArrowUpRight size={11} />
              </a>
              <a
                className="btn-link"
                href="https://doi.org/10.5281/zenodo.24371773"
                target="_blank"
                rel="noreferrer"
              >
                Zenodo DOI
                <ArrowUpRight size={11} />
              </a>
              <button className="btn h-8 px-3.5" onClick={onBack}>
                <BookOpen size={12} />
                Back to the lab
              </button>
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}

function DiscoveryCard({
  discovery,
  layers,
  index,
}: {
  discovery: Discovery;
  layers: Layers;
  index: number;
}) {
  const showPlain = layers !== "stats";
  const showStats = layers !== "plain";
  return (
    <article className="group border-t border-lab-line pt-4 transition-colors hover:border-lab-amber">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <span className="display text-[26px] leading-none text-lab-line2 transition-colors group-hover:text-lab-amber">
            {String(index).padStart(2, "0")}
          </span>
          <VersionBadge version={discovery.version} />
        </div>
        <span
          className="mt-1.5 h-[6px] w-[6px] rounded-full"
          style={{ background: TONE_COLOR[discovery.tone] }}
          title={discovery.tone}
        />
      </div>

      <h3 className="mt-3 font-serif text-[24px] leading-[1.18] tracking-[-0.01em] text-lab-text">
        {discovery.title}
      </h3>

      <div className="mt-3 space-y-3">
        {showPlain ? (
          <p className="text-[13px] leading-[1.7] text-lab-muted">{discovery.plain}</p>
        ) : null}
        {showStats ? (
          <p
            className="border-l-2 pl-3 text-[11.5px] leading-[1.7] text-lab-text"
            style={{ borderColor: TONE_COLOR[discovery.tone] }}
          >
            <span
              className="mr-1.5 font-sans text-[9px] font-medium uppercase tracking-[0.14em]"
              style={{ color: TONE_COLOR[discovery.tone] }}
            >
              stats
            </span>
            {discovery.stats}
          </p>
        ) : null}
      </div>

      <p className="mt-4 border-t border-lab-line pt-2.5 font-serif text-[11.5px] italic leading-relaxed text-lab-faint">
        <span className="mr-1.5 not-italic label">audit</span>
        {discovery.evidence}
      </p>
    </article>
  );
}

function LoopDiagram() {
  const nodes = [
    { x: 90, y: 150, label: "M₁", sub: "self-model" },
    { x: 260, y: 150, label: "action", sub: "movement / rest" },
    { x: 430, y: 150, label: "evidence", sub: "energy · strain · slip" },
    { x: 600, y: 150, label: "M₁ update", sub: "first-order learning" },
    { x: 430, y: 45, label: "M₂", sub: "reliability model" },
  ];
  return (
    <svg viewBox="0 0 700 210" className="w-full" role="img" aria-label="Five-link strange loop diagram">
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#a89e8d" />
        </marker>
        <marker id="arrowUp" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#634070" />
        </marker>
      </defs>

      <g stroke="#c6b9a0" strokeWidth="1.1" fill="none" markerEnd="url(#arrow)">
        <path d="M 138 150 H 214" />
        <path d="M 306 150 H 384" />
        <path d="M 476 150 H 554" />
        <path d="M 600 122 C 560 92, 510 78, 470 70" strokeDasharray="3 5" />
      </g>
      <g stroke="#634070" strokeWidth="1" fill="none" markerEnd="url(#arrowUp)" strokeDasharray="3 4">
        <path d="M 560 45 C 470 20, 200 20, 100 45" />
        <path d="M 100 60 C 110 95, 130 118, 140 132" />
      </g>

      <text x="176" y="142" fill="#6f6657" fontSize="9" fontFamily="JetBrains Mono, monospace">L1</text>
      <text x="344" y="142" fill="#6f6657" fontSize="9" fontFamily="JetBrains Mono, monospace">L2</text>
      <text x="514" y="142" fill="#6f6657" fontSize="9" fontFamily="JetBrains Mono, monospace">L3</text>
      <text x="540" y="90" fill="#634070" fontSize="9" fontFamily="JetBrains Mono, monospace">L4</text>
      <text x="300" y="30" fill="#634070" fontSize="9" fontFamily="JetBrains Mono, monospace">L5</text>

      {nodes.map((node) => (
        <g key={node.label}>
          <rect
            x={node.x - 46}
            y={node.y - 24}
            width="92"
            height="48"
            rx="3"
            fill="#faf7ef"
            stroke={node.label === "M₂" ? "#63407088" : "#ded4c1"}
          />
          <text
            x={node.x}
            y={node.y - 3}
            textAnchor="middle"
            fill={node.label === "M₂" ? "#634070" : "#17130d"}
            fontSize="12"
            fontFamily="JetBrains Mono, monospace"
          >
            {node.label}
          </text>
          <text x={node.x} y={node.y + 12} textAnchor="middle" fill="#6f6657" fontSize="7.5" fontFamily="DM Sans, sans-serif">
            {node.sub}
          </text>
        </g>
      ))}
    </svg>
  );
}
