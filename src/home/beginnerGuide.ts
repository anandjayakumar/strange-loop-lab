export const BEGINNER_GUIDE = `*A beginner's guide to the Strange Loop Lab research*

## 1. The question: what does a self-model buy?

Imagine building a small digital organism.

It has a body with energy, fatigue and movement costs. It can move around, find food, rest and die. Its sensors are noisy and sometimes misleading, so it builds a model of its own body. Then it builds a second model that tracks how reliable the first one is.

That setup raises two questions that are easy to conflate:

- What does a model of yourself buy?
- Does it keep you alive?

After six generations and 79,880 seeded episodes, the answer is that these are different jobs done by different mechanisms. A strange loop buys **competence**: it solves problems that require modeling your own uncertainty. It does not, by itself, buy **survival**. A one-parameter safety rule does that.

This guide explains how we got there.

## 2. Meet the organism

The organism lives in a 30×30 grid.

It can:
- Move around and find food.
- Consume energy while moving.
- Become fatigued.
- Rest to recover.
- Die when its energy runs out.

**It cannot directly observe its own physical state.**

Instead, it receives four imperfect signals:

| Signal | What it tells the organism |
|---|---|
| Energy | How much energy it has left |
| Strain | How fatigued it is |
| Effort | How costly its last movement was |
| Slip | How difficult the terrain is |

It must learn to understand these signals and build an internal picture of its own body. We call this its first-order model, or **M1**.

Then comes the second layer.

**M1 — the self-model:** What is happening inside me?

**M2 — the meta-model:** How much should I trust my understanding of what is happening inside me?

M1 influences the organism's actions. Those actions generate new evidence, which updates M1. M2 monitors M1 and changes how much influence it has. The system is no longer just modeling the world; it is modeling part of the process through which it understands and acts on the world.

That is the strange loop we are studying.

## 3. Six generations, one idea each

Each generation added one mechanism and asked what it changed.

| Version | What it added | What it showed |
|---|---|---|
| V0.1 | A learned self-model | Inert in a forgiving world. Under lethal stakes, a stale model survived 4% while learned and no-model controllers survived 100%. |
| V0.2 | A meta-model over the self-model | Naive doubt hurts: turning the meta-model on cost 6.84 resources. |
| V0.3 | Risk-sensitive caution and temporal attribution | Closing the second-order loop helps: +12.3 to +28.8 resources across eight regimes. |
| V0.4 | Precision filtering and an attention schema | Absorbing illusions buys calm at a measured cost to tracking and diagnosis. |
| V0.5 | Selective gating and a plateau-breaking probe | Escapes the self-confirming trap 74/100 with zero deaths. |
| V0.6 | An integrated architecture | The mechanisms ablate cleanly, and the loop separates from a simple safety floor. |

### V0.1 — When does a self-model matter?

Even when its self-model was almost completely inaccurate, the organism survived 99 out of 100 runs in a forgiving environment. It performed comparably to the organism with a learned self-model.

Later, under a lethal metabolic ladder, the frozen model survived only **4%** of runs, while both the learned model and a controller with **no self-model at all** survived **100%**. A stale self-model keeps giving confident, wrong advice.

**What we learned:** A self-model only helps when being wrong has consequences.

### V0.2 — Doubt can hurt

We added M2, a model that monitors the reliability of M1. The first implementation made things worse. When M2 became uncertain about M1's energy estimates, it reduced the influence of M1's warnings. The organism became less cautious about running out of energy, and performance dropped by 6.84 resources.

**What we learned:** Monitoring your own thinking can be harmful if you act on uncertainty in the wrong way.

### V0.3 — Caution and attribution

We changed how the organism used uncertainty. It stopped doubting everything equally and became more cautious near a dangerous energy limit. The complete second-order loop improved resources by 16.26 in the standard condition, and by 12.3 to 28.8 across eight regimes. A 2×2 factorial showed the gain comes from closing second-order feedback; neither the risk-sensitive bound nor the residual model alone was sufficient.

**What we learned:** Recognizing uncertainty is only the first step. A system needs a useful way to respond to it.

### V0.4 — The cost of absorbing illusions

The organism began modeling how much it trusted its individual sensors. It could discount a suspicious signal before accepting it. This made it much better at absorbing certain misleading signals, but it also made its internal tracking and error identification less accurate.

**What we learned:** Improving one capability can come at the cost of another.

### V0.5 — Probing a feared belief

We added a mechanism that lets the organism deliberately investigate beliefs it might be wrong about. It can decide that testing a feared belief is worth the risk. In the central experiment, this strategy escaped the epistemic trap in 74 out of 100 runs, with zero deaths.

**What we learned:** Sometimes a system needs to actively seek evidence that contradicts its own beliefs.

### V0.6 — Putting the mechanisms together

We combined the mechanisms into one architecture: recurrent processing, a shared workspace, higher-order monitoring, an attention schema, predictive processing and mechanisms for agency and embodiment. Removing individual components disrupted different functions, including information integration, conflict resolution, sensor attribution and recovery after internal conflicts.

**What we learned:** These mechanisms produce distinguishable capabilities, but combining them does not automatically make the system better at everything.

## 4. The central result: viability and competence are different jobs

The last experiment is the one that changes how to read the rest.

We placed the architectures under **epistemic stakes**: the energy sense is biased, noisy and sometimes stale, and a wrong estimate near a cliff is lethal. We then compared four conditions:

| Architecture | Survival | Forks solved | Attribution macro-F1 | Reversal detection |
|---|---:|---:|---:|---:|
| Loop only | 75% | 67% | 0.357 | 101 ticks |
| Safety floor only | 100% | 2% | 0 | never |
| Loop + floor | 100% | 90% | 0.431 | 2 ticks |
| Reactive reflex | 3% | 0% | 0 | never |

The floor is one parameter: force REST whenever estimated energy is below 60. It adds no information and no module.

The loop alone is capable but fragile. It solves forks, attributes disruptions, absorbs glitches and detects reversals, but it dies in one run out of four.

The floor alone is viable but inert. It survives every run by resting, probes 2% of forks, has zero attribution accuracy and never detects the reversal.

The combination is the only condition that is both alive and doing the task.

The floor threshold is not a knife-edge. On the tuning grid, every threshold of 50 or more survived 100% on both E3 and E4; below 50 it becomes threshold-sensitive. The confirmatory runs use 60 because it sits inside that plateau.

**The engineering rule:** separate the safety mechanism from the epistemic mechanism, then compose them. Safety should be a hard constraint. Metacognition should be free to spend the remaining budget on epistemic work.

## 5. Why a self-model creates traps

The clearest example of competence is also the clearest example of vulnerability.

Imagine the organism believes rough terrain costs 25 energy per step. In reality it costs 2.2. There is food on the rough terrain, but the organism believes going there is too dangerous. It avoids the terrain, never discovers the food, never measures the actual cost, and never corrects the belief. It eventually runs out of energy.

This is a **self-confirming epistemic trap**: the organism's own model prevents it from collecting the evidence that would correct the model.

We tested ways out:

| Strategy | Escape rate | Resources |
|---|---:|---:|
| Ordinary decision-making | 0% | 0.0 |
| Random exploration | 93% | 44.1 |
| V0.3 decision-based probing | 66% | 65.1 |
| V0.5 plateau-based probing | 74% | 78.1 |

That 0% is the extreme case. With a milder false belief the trap weakens: ordinary decision-making escapes 26% of the time at a prior of 10 and 90% at 5, while deliberate probing escapes 74–93% across the range.

Random exploration escaped more often, but it was costly and included a death. V0.5 escaped less often, but achieved substantially more resources, with zero deaths.

The trap matters for the main result because it shows what kind of thing competence is. Second-order probing spends energy to buy evidence. That is epistemic work, and it belongs with the loop. The floor cannot do it; the loop cannot survive long enough to do it without the floor.

## 6. What the loop buys

V0.6 asks a stricter question: if the organism has all these mechanisms, are they actually doing useful work? We removed components one at a time and measured what changed.

| Mechanism removed | Capability affected |
|---|---|
| Recurrent processing | Absorbing ambiguous information |
| Workspace bottleneck | Resolving competing information |
| Higher-order monitoring | Identifying faulty sensors |
| Attention schema | Recovering after internal conflicts |
| Agency-related mechanisms | Solving epistemic decision tasks |

One experiment involved an **epistemic fork**: a situation where the organism had to decide whether investigating its own uncertainty was worth the immediate cost.

| Architecture | Forks solved |
|---|---:|
| **V0.6** | **84%** |
| Flat blackboard | 73% |
| Matched feedforward | 31% |
| Reactive reflex | 4% |
| Physical MPC planner | 1% |

The physical planner is especially interesting. Despite having the same planning horizon and action space, it rarely chose to investigate the epistemic problem. Modeling possible future cognitive states contributes something beyond ordinary physical planning.

V0.6 does not win everywhere. In Gen 1–2 the resource difference is not statistically significant, while V0.6 holds a +10–12 minimum-energy margin. The robust foraging losses are in standard shift, conflict, and Gen 3 (flat blackboard 47.5 vs V0.6 32.7). It has a different set of capabilities; it does not outperform on every measure.

## 7. What we established

**1. Viability and competence are separate jobs.**

A one-parameter floor buys survival. The loop buys fork solving, coherence, attribution and recovery. Only their composition is both.

**2. Self-models only help when errors are costly.**

In a forgiving world a stale model is harmless. Under lethal stakes it is worse than no model at all.

**3. Self-models can create new vulnerabilities.**

A system can become trapped by its own beliefs, especially when those beliefs influence which evidence it chooses to collect.

**4. Monitoring yourself and understanding yourself are different tasks.**

A second-order model can make decisions worse if it uses uncertainty incorrectly.

**5. Different mechanisms produce different capabilities.**

Removing individual mechanisms disrupts specific behaviors, suggesting the architecture is doing more than accumulating complexity.

**6. There are real trade-offs.**

The final architecture performs well on some tasks but has weaknesses in sensor attribution, reliability estimation and foraging performance. Attribution macro-F1 is 0.502 and shadow AUROC stays below 0.75.

**7. A stale self-model is worse than no self-model.**

Under lethal metabolic stakes, the frozen self-model survived 4% of runs, while the learned model and a no-self-model controller both survived 100%. Learning matters because it keeps the model from going stale.

## 8. Limits and the one-sentence model

The research has important limitations:

- The environment is small, deterministic and non-neural. That is deliberate: mechanism-level causal identification requires variables that can be read and switched, which a neural model would confound with optimization.
- Sensor attribution remains imperfect, with a macro-F1 of 0.502.
- Shadow reliability AUROC remains below 0.75.
- Some experiments use smaller samples: 20 seeds for the V0.5 absorption pilot and 40 paired runs for the V0.4 attention-schema recovery experiment.
- The integrated architecture does not outperform simpler controls on every task.
- The safety floor is an external policy wrapper. An integrated pessimistic bound remains future work; the epistemic stress test uses a constant bias plus one sign flip.

The full evidence base is **79,880 episodes (72,300 confirmatory)**:

| Protocol | Episodes |
|---|---:|
| V0.1–V0.6 development main protocol | 28,100 |
| V0.1 corruption probes | 800 |
| V0.6 untouched holdout (10001–10100) | 8,700 |
| V0.3 factorial + V0.4 9-point sweep | 6,200 |
| Experiment 1 confirmatory | 28,500 |
| **Subtotal, all confirmatory** | **72,300** |
| Experiment 1 calibration / pilot | 7,580 |
| **Total episodes run** | **79,880** |

And one distinction matters:

**This research does not demonstrate consciousness, sentience or subjective experience.** It demonstrates measurable computational behaviors associated with mechanisms discussed in some theories of consciousness. These are functional results. They do not show that the organism has an inner experience.

---

# The entire paper in one mental model

1. An organism builds a model of itself.
2. It learns to monitor that model.
3. Its understanding influences its behavior.
4. Its own beliefs can prevent it from discovering the truth.
5. It develops ways to question those beliefs.
6. The mechanisms combine into distinct capabilities.
7. Those capabilities buy competence, not survival. A simple safety floor buys survival.

**The one-sentence model: A system that models itself can become more competent, but competence does not keep it alive. Survival and understanding are separate jobs.**`;
