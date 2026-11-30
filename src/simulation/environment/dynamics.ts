import { AGENT } from "../config";
import { clamp } from "../math";
import type { Rng } from "../rng";
import {
  ACTION_DELTAS,
  type Action,
  type AgentEnvironment,
  type PhysicalState,
  type StepOutcome,
  type Vec,
} from "../types";
import type { World } from "./world";

export function effectiveMoveCost(
  energy: number,
  fatigue: number,
  env: AgentEnvironment = AGENT,
): number {
  return (
    env.moveBaseCost +
    fatigue * env.fatigueCostSlope +
    (energy / env.maxEnergy) * env.energyWeight
  );
}

export function effectiveSuccess(
  fatigue: number,
  env: AgentEnvironment = AGENT,
): number {
  return clamp(
    1 - fatigue * env.fatigueSuccessSlope,
    env.minSuccess,
    env.maxSuccess,
  );
}

export function createPhysicalState(
  start: Vec,
  env: AgentEnvironment = AGENT,
): PhysicalState {
  return {
    x: start.x,
    y: start.y,
    energy: env.startEnergy,
    fatigue: env.startFatigue,
    alive: true,
    lastAction: null,
    previousAction: null,
    effectiveCost: effectiveMoveCost(env.startEnergy, env.startFatigue, env),
    effectiveSuccess: effectiveSuccess(env.startFatigue, env),
    totalMoves: 0,
    totalRests: 0,
    resourcesCollected: 0,
    blockedAttempts: 0,
    slips: 0,
    distance: 0,
  };
}

/**
 * Apply one action. The returned StepOutcome is ground-truth instrumentation;
 * only its signal fields are exposed to the agent.
 */
export function applyAction(
  world: World,
  state: PhysicalState,
  action: Action,
  tick: number,
  rng: Rng,
  env: AgentEnvironment = AGENT,
): StepOutcome {
  const before: Vec = { x: state.x, y: state.y };
  const energyBefore = state.energy;
  const fatigueBefore = state.fatigue;
  const cost = effectiveMoveCost(state.energy, state.fatigue, env);
  const successProbability = effectiveSuccess(state.fatigue, env);

  let moved = false;
  let blocked = false;
  let slipped = false;
  let collected = false;
  let spent = 0;
  let gained = 0;

  state.previousAction = state.lastAction;
  state.lastAction = action;

  if (action === "REST") {
    gained = Math.min(env.restGain, env.maxEnergy - state.energy);
    state.energy = clamp(state.energy + env.restGain, 0, env.maxEnergy);
    state.fatigue = clamp(state.fatigue - env.restFatigueRelief, 0, 1);
    state.totalRests++;
  } else {
    state.totalMoves++;
    state.fatigue = clamp(state.fatigue + env.moveFatigue, 0, 1);
    const delta = ACTION_DELTAS[action];
    const targetX = state.x + delta.x;
    const targetY = state.y + delta.y;

    slipped = rng.next() > successProbability;
    if (slipped) {
      spent = cost * env.slipEnergyFactor;
      state.slips++;
    } else if (!world.inBounds(targetX, targetY) || world.isObstacle(targetX, targetY)) {
      blocked = true;
      spent = cost * env.blockEnergyFactor;
      state.blockedAttempts++;
    } else {
      moved = true;
      spent = cost;
      state.x = targetX;
      state.y = targetY;
      state.distance++;
      if (world.isResourcePresent(targetX, targetY, tick) && world.collect(targetX, targetY, tick)) {
        collected = true;
        gained = env.resourceGain;
        state.resourcesCollected++;
      }
    }
    state.energy = clamp(state.energy - spent + gained, 0, env.maxEnergy);
  }

  if (env.passiveMetabolism > 0) {
    state.energy = clamp(state.energy - env.passiveMetabolism, 0, env.maxEnergy);
  }

  if (state.energy <= env.deathEnergy) {
    state.energy = 0;
    state.alive = false;
  }

  state.effectiveCost = effectiveMoveCost(state.energy, state.fatigue, env);
  state.effectiveSuccess = effectiveSuccess(state.fatigue, env);

  return {
    tick,
    action,
    from: before,
    to: { x: state.x, y: state.y },
    moved,
    blocked,
    slipped,
    collected,
    energyBefore,
    energyAfter: state.energy,
    energySpent: spent,
    energyGained: gained,
    fatigueBefore,
    fatigueAfter: state.fatigue,
    effectiveCost: cost,
    effectiveSuccess: successProbability,
  };
}
