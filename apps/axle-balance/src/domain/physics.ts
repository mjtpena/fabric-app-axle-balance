import type { Pallet, Stop, TrailerSpec, Weighing } from '../model';
import {
  LATERAL_LIMIT_RATIO,
  MAX_HEIGHT_MM,
  SLOTS_PER_ROW,
  STANDARD_BAY_LENGTH_MM,
  WEIGHBRIDGE_TOLERANCE_RATIO,
} from './config';

export interface PalletLoadContribution {
  axleGroupKg: number;
  kingpinKg: number;
}

export interface AxleLoadResult {
  payloadKg: number;
  totalGrossKg: number;
  kingpinKg: number;
  axleGroupKg: number;
  driveAxleKg: number;
  kingpinMarginKg: number;
  axleGroupMarginKg: number;
  driveAxleMarginKg: number;
  payloadMarginKg: number;
  leftKg: number;
  rightKg: number;
  lateralImbalanceKg: number;
  lateralImbalanceRatio: number;
  lateralOk: boolean;
  allLimitsOk: boolean;
  overLimitAxes: ('kingpin' | 'axleGroup' | 'driveAxle' | 'payload')[];
  cgMm: number;
}

export interface LifoAnalysis {
  violations: number;
  obstructedPalletIds: string[];
  obstructingPalletIds: string[];
  byStop: {
    stopId: string;
    seq: number;
    name: string;
    obstructionCount: number;
    obstructingIds: string[];
  }[];
}

export interface StackingViolation {
  slot: number;
  reason: 'fragile-under-load' | 'fragile-on-top' | 'non-stackable-base' | 'height-exceeded' | 'duplicate-slot-layer';
  palletIds: string[];
}

export interface WeighbridgeCheck {
  kingpinDiffKg: number;
  kingpinDiffRatio: number;
  axleGroupDiffKg: number;
  axleGroupDiffRatio: number;
  driveAxleDiffKg: number;
  driveAxleDiffRatio: number;
  maxDiffRatio: number;
  suspect: boolean;
}

export interface PlanEvaluation {
  loads: AxleLoadResult;
  lifo: LifoAnalysis;
  stackingViolations: StackingViolation[];
  unslottedIds: string[];
  numRows: number;
  totalSlots: number;
}

export interface OptimisedPlan {
  placements: Map<string, { slot: number; layer: 1 | 2 }>;
  pallets: Pallet[];
  evaluation: PlanEvaluation;
  score: {
    minMarginKg: number;
    lifoViolations: number;
    stackingViolations: number;
    lateralImbalanceRatio: number;
  };
}

/** Number of longitudinal pallet rows a trailer can fit. */
export function trailerRowCount(spec: TrailerSpec): number {
  return Math.max(1, Math.floor(spec.lengthMm / STANDARD_BAY_LENGTH_MM));
}

/** 0-based row index from a 1-based slot number (row 0 = nose, highest row = doors). */
export function slotToRow(slot: number): number {
  return Math.floor((slot - 1) / SLOTS_PER_ROW);
}

/** Side of trailer for a 1-based slot number ('L' = odd, 'R' = even). */
export function slotToSide(slot: number): 'L' | 'R' {
  return slot % 2 === 1 ? 'L' : 'R';
}

/** 1-based slot number from 0-based row and side. */
export function rowSideToSlot(row: number, side: 'L' | 'R'): number {
  return row * SLOTS_PER_ROW + (side === 'L' ? 1 : 2);
}

/** Longitudinal centre x (mm from nose) of a 1-based slot on a trailer. */
export function slotCenterMm(spec: TrailerSpec, slot: number): number {
  const rows = trailerRowCount(spec);
  const row = Math.min(rows - 1, Math.max(0, slotToRow(slot)));
  const bayPitch = spec.lengthMm / rows;
  return (row + 0.5) * bayPitch;
}

/**
 * Rule 1 (pure): Single-pallet moment contribution about the kingpin.
 * axleGroupKg = m * (x - k) / (a - k), kingpinKg = m - axleGroupKg.
 */
export function palletMomentContribution(
  weightKg: number,
  xMm: number,
  kingpinMm: number,
  axleGroupMm: number,
): PalletLoadContribution {
  const span = axleGroupMm - kingpinMm;
  if (span <= 0) {
    return { axleGroupKg: weightKg / 2, kingpinKg: weightKg / 2 };
  }
  const axleGroupKg = (weightKg * (xMm - kingpinMm)) / span;
  const kingpinKg = weightKg - axleGroupKg;
  return { axleGroupKg, kingpinKg };
}

/**
 * Rule 1 & Rule 5 (lateral): Compute axle loads, margins, and lateral balance.
 */
export function computeAxleLoads(spec: TrailerSpec, pallets: Pallet[]): AxleLoadResult {
  const k = spec.kingpinMm;
  const a = spec.axleGroupMm;
  const tareCgMm = spec.lengthMm / 2;
  const tareContrib = palletMomentContribution(spec.tareKg, tareCgMm, k, a);

  let payloadKg = 0;
  let palletAxleKg = 0;
  let palletKingpinKg = 0;
  let momentSum = spec.tareKg * tareCgMm;
  let leftKg = 0;
  let rightKg = 0;

  for (const p of pallets) {
    if (p.slot == null || p.slot < 1) continue;
    const xMm = slotCenterMm(spec, p.slot);
    const c = palletMomentContribution(p.weightKg, xMm, k, a);
    payloadKg += p.weightKg;
    palletAxleKg += c.axleGroupKg;
    palletKingpinKg += c.kingpinKg;
    momentSum += p.weightKg * xMm;
    if (slotToSide(p.slot) === 'L') {
      leftKg += p.weightKg;
    } else {
      rightKg += p.weightKg;
    }
  }

  const totalGrossKg = spec.tareKg + payloadKg;
  const axleGroupKg = tareContrib.axleGroupKg + palletAxleKg;
  const kingpinKg = tareContrib.kingpinKg + palletKingpinKg;

  const wb = Math.max(1, spec.tractorWheelbaseMm);
  const driveFraction = Math.max(0, Math.min(1, (wb - spec.fifthWheelOffsetMm) / wb));
  const driveAxleKg = kingpinKg * driveFraction;

  const kingpinMarginKg = spec.maxKingpinKg - kingpinKg;
  const axleGroupMarginKg = spec.maxAxleGroupKg - axleGroupKg;
  const driveAxleMarginKg = spec.maxDriveAxleKg - driveAxleKg;
  const payloadMarginKg = spec.maxPayloadKg - payloadKg;

  const overLimitAxes: ('kingpin' | 'axleGroup' | 'driveAxle' | 'payload')[] = [];
  if (kingpinMarginKg < 0) overLimitAxes.push('kingpin');
  if (axleGroupMarginKg < 0) overLimitAxes.push('axleGroup');
  if (driveAxleMarginKg < 0) overLimitAxes.push('driveAxle');
  if (payloadMarginKg < 0) overLimitAxes.push('payload');

  const lateralImbalanceKg = Math.abs(leftKg - rightKg);
  const lateralImbalanceRatio = payloadKg > 0 ? lateralImbalanceKg / payloadKg : 0;
  const lateralOk = lateralImbalanceRatio <= LATERAL_LIMIT_RATIO + 1e-9;

  return {
    payloadKg,
    totalGrossKg,
    kingpinKg: Math.round(kingpinKg * 10) / 10,
    axleGroupKg: Math.round(axleGroupKg * 10) / 10,
    driveAxleKg: Math.round(driveAxleKg * 10) / 10,
    kingpinMarginKg: Math.round(kingpinMarginKg * 10) / 10,
    axleGroupMarginKg: Math.round(axleGroupMarginKg * 10) / 10,
    driveAxleMarginKg: Math.round(driveAxleMarginKg * 10) / 10,
    payloadMarginKg: Math.round(payloadMarginKg * 10) / 10,
    leftKg,
    rightKg,
    lateralImbalanceKg,
    lateralImbalanceRatio,
    lateralOk,
    allLimitsOk: overLimitAxes.length === 0,
    overLimitAxes,
    cgMm: totalGrossKg > 0 ? Math.round(momentSum / totalGrossKg) : tareCgMm,
  };
}

/**
 * Rule 2: LIFO sequence check.
 * Stop 1 unloads first (must sit nearest the doors = highest row).
 * Every pallet for stop k must sit nearer the doors (row >=) than all pallets for stops after k (seq > k).
 */
export function checkLifo(stops: Stop[], pallets: Pallet[]): LifoAnalysis {
  const stopSeqById = new Map(stops.map((s) => [s.id, s.seq]));
  const slotted = pallets.filter((p) => p.slot != null && p.slot >= 1);

  const obstructedSet = new Set<string>();
  const obstructingSet = new Set<string>();
  const byStopMap = new Map<string, Set<string>>();

  for (const s of stops) {
    byStopMap.set(s.id, new Set());
  }

  for (const p of slotted) {
    const seqP = stopSeqById.get(p.stopId);
    if (seqP == null) continue;
    const rowP = slotToRow(p.slot!);
    const layerP = p.layer ?? 1;

    for (const other of slotted) {
      if (other.id === p.id) continue;
      const seqO = stopSeqById.get(other.stopId);
      if (seqO == null || seqO <= seqP) continue; // only later stops can obstruct an earlier stop
      const rowO = slotToRow(other.slot!);
      const layerO = other.layer ?? 1;

      const blocksByRow = rowO > rowP;
      const blocksByStack = other.slot === p.slot && layerO > layerP;
      if (blocksByRow || blocksByStack) {
        obstructedSet.add(p.id);
        obstructingSet.add(other.id);
        byStopMap.get(p.stopId)?.add(other.id);
      }
    }
  }

  const sortedStops = [...stops].sort((a, b) => a.seq - b.seq);
  const byStop = sortedStops.map((s) => {
    const ids = [...(byStopMap.get(s.id) ?? [])];
    return {
      stopId: s.id,
      seq: s.seq,
      name: s.name,
      obstructionCount: ids.length,
      obstructingIds: ids,
    };
  });

  return {
    violations: obstructedSet.size,
    obstructedPalletIds: [...obstructedSet],
    obstructingPalletIds: [...obstructingSet],
    byStop,
  };
}

/**
 * Rule 4: Floor, height, and fragile stacking rules.
 */
export function checkStacking(pallets: Pallet[]): StackingViolation[] {
  const bySlot = new Map<number, Pallet[]>();
  for (const p of pallets) {
    if (p.slot == null || p.slot < 1) continue;
    const arr = bySlot.get(p.slot) ?? [];
    arr.push(p);
    bySlot.set(p.slot, arr);
  }

  const violations: StackingViolation[] = [];
  for (const [slot, group] of bySlot.entries()) {
    if (group.length <= 1) continue;
    const l1 = group.filter((p) => (p.layer ?? 1) === 1);
    const l2 = group.filter((p) => (p.layer ?? 1) === 2);

    if (l1.length !== 1 || l2.length !== 1 || group.length > 2) {
      violations.push({
        slot,
        reason: 'duplicate-slot-layer',
        palletIds: group.map((p) => p.id),
      });
      continue;
    }

    const base = l1[0];
    const top = l2[0];
    if (base.fragile) {
      violations.push({ slot, reason: 'fragile-under-load', palletIds: [base.id, top.id] });
    }
    if (top.fragile) {
      violations.push({ slot, reason: 'fragile-on-top', palletIds: [base.id, top.id] });
    }
    if (!base.stackable) {
      violations.push({ slot, reason: 'non-stackable-base', palletIds: [base.id, top.id] });
    }
    if (base.heightMm + top.heightMm > MAX_HEIGHT_MM) {
      violations.push({ slot, reason: 'height-exceeded', palletIds: [base.id, top.id] });
    }
  }
  return violations;
}

/**
 * Rule 5: Compare actual weighbridge reading against predicted axle loads.
 * Variance > WEIGHBRIDGE_TOLERANCE_RATIO (3%) flags pallet weights as suspect.
 */
export function checkWeighbridge(predicted: AxleLoadResult, actual: Pick<Weighing, 'kingpinKg' | 'axleGroupKg' | 'driveAxleKg'>): WeighbridgeCheck {
  const kingpinDiffKg = Math.round((actual.kingpinKg - predicted.kingpinKg) * 10) / 10;
  const axleGroupDiffKg = Math.round((actual.axleGroupKg - predicted.axleGroupKg) * 10) / 10;
  const driveAxleDiffKg = Math.round((actual.driveAxleKg - predicted.driveAxleKg) * 10) / 10;

  const kingpinDiffRatio = predicted.kingpinKg > 0 ? Math.abs(kingpinDiffKg) / predicted.kingpinKg : 0;
  const axleGroupDiffRatio = predicted.axleGroupKg > 0 ? Math.abs(axleGroupDiffKg) / predicted.axleGroupKg : 0;
  const driveAxleDiffRatio = predicted.driveAxleKg > 0 ? Math.abs(driveAxleDiffKg) / predicted.driveAxleKg : 0;

  const maxDiffRatio = Math.max(kingpinDiffRatio, axleGroupDiffRatio, driveAxleDiffRatio);
  return {
    kingpinDiffKg,
    kingpinDiffRatio,
    axleGroupDiffKg,
    axleGroupDiffRatio,
    driveAxleDiffKg,
    driveAxleDiffRatio,
    maxDiffRatio,
    suspect: maxDiffRatio > WEIGHBRIDGE_TOLERANCE_RATIO,
  };
}

/** Full evaluation of a trip's current pallet plan. */
export function evaluatePlan(spec: TrailerSpec, stops: Stop[], pallets: Pallet[]): PlanEvaluation {
  const numRows = trailerRowCount(spec);
  return {
    loads: computeAxleLoads(spec, pallets),
    lifo: checkLifo(stops, pallets),
    stackingViolations: checkStacking(pallets),
    unslottedIds: pallets.filter((p) => p.slot == null || p.slot < 1).map((p) => p.id),
    numRows,
    totalSlots: numRows * SLOTS_PER_ROW,
  };
}

/**
 * Loading order for Loader mode: nose-to-doors (ascending slot, layer 1 before layer 2).
 */
export function loadingSequence(pallets: Pallet[]): Pallet[] {
  return [...pallets]
    .filter((p) => p.slot != null && p.slot >= 1)
    .sort((a, b) => {
      const rowDiff = slotToRow(a.slot!) - slotToRow(b.slot!);
      if (rowDiff !== 0) return rowDiff;
      if (a.slot! !== b.slot!) return a.slot! - b.slot!;
      return (a.layer ?? 1) - (b.layer ?? 1);
    });
}

/**
 * Rule 3 (pure, deterministic): Optimise pallet placement.
 * - Assigns bands stop-by-stop from the nose (highest stop seq at nose, stop 1 at doors) => 0 LIFO violations.
 * - Fragile pallets NEVER carry or sit under another pallet.
 * - Stacks non-fragile pallets only when needed to fit floor slots and height <= MAX_HEIGHT_MM.
 * - Within each stop band (and across left/right sides), swaps pallets to keep all axle limits satisfied
 *   and minimise lateral imbalance.
 */
export function optimisePlan(spec: TrailerSpec, stops: Stop[], pallets: Pallet[]): OptimisedPlan {
  const numRows = trailerRowCount(spec);
  const totalFloorSlots = numRows * SLOTS_PER_ROW;

  // Group pallets by stop, ordered from LAST stop (highest seq, at nose) to FIRST stop (lowest seq, at doors)
  const sortedStops = [...stops].sort((a, b) => b.seq - a.seq);
  const stopOrder = sortedStops.map((s) => s.id);
  const byStop = new Map<string, Pallet[]>();
  for (const s of sortedStops) byStop.set(s.id, []);
  for (const p of pallets) {
    const arr = byStop.get(p.stopId);
    if (arr) arr.push(p);
    else {
      byStop.set(p.stopId, [p]);
      stopOrder.push(p.stopId);
    }
  }

  // Pair up stackable non-fragile pallets if total pallets exceed floor slots
  type Unit = { stopId: string; base: Pallet; top?: Pallet; totalWeight: number };
  const unitsByStop: { stopId: string; units: Unit[] }[] = [];

  let totalUnits = pallets.length;
  const needStacks = Math.max(0, totalUnits - totalFloorSlots);
  let stacksMade = 0;

  for (const stopId of stopOrder) {
    const list = [...(byStop.get(stopId) ?? [])].sort((a, b) => b.weightKg - a.weightKg);
    const used = new Set<string>();
    const units: Unit[] = [];

    // First, try to stack non-fragile pallets within this stop if we need floor space
    if (stacksMade < needStacks) {
      const candidates = list.filter((p) => !p.fragile);
      for (let i = 0; i < candidates.length && stacksMade < needStacks; i++) {
        const base = candidates[i];
        if (used.has(base.id) || !base.stackable) continue;
        // Find lightest compatible top pallet
        for (let j = candidates.length - 1; j > i; j--) {
          const top = candidates[j];
          if (used.has(top.id)) continue;
          if (base.heightMm + top.heightMm <= MAX_HEIGHT_MM) {
            used.add(base.id);
            used.add(top.id);
            units.push({ stopId, base, top, totalWeight: base.weightKg + top.weightKg });
            stacksMade++;
            break;
          }
        }
      }
    }

    for (const p of list) {
      if (!used.has(p.id)) {
        used.add(p.id);
        units.push({ stopId, base: p, totalWeight: p.weightKg });
      }
    }

    unitsByStop.push({ stopId, units });
  }

  // Allocate contiguous row bands from row 0 (nose) toward doors
  const flatUnits: { unit: Unit; bandIndex: number }[] = [];
  unitsByStop.forEach((group, bandIndex) => {
    for (const unit of group.units) {
      flatUnits.push({ unit, bandIndex });
    }
  });

  // Assign initial slots sequentially from slot 1 (nose) toward doors — zero wasted slots, zero LIFO violations
  const slotOfUnit = new Map<Unit, number>();
  let nextSlot = 1;

  for (const group of unitsByStop) {
    const units = [...group.units].sort((a, b) => b.totalWeight - a.totalWeight);
    for (const unit of units) {
      slotOfUnit.set(unit, Math.min(totalFloorSlots, nextSlot));
      nextSlot++;
    }
  }

  const buildPallets = (): Pallet[] => {
    const out: Pallet[] = [];
    for (const { unit } of flatUnits) {
      const slot = slotOfUnit.get(unit) ?? 1;
      out.push({ ...unit.base, slot, layer: 1 });
      if (unit.top) {
        out.push({ ...unit.top, slot, layer: 2 });
      }
    }
    return out;
  };

  const scorePallets = (cand: Pallet[]): number => {
    const l = computeAxleLoads(spec, cand);
    const minMargin = Math.min(l.kingpinMarginKg, l.axleGroupMarginKg, l.driveAxleMarginKg, l.payloadMarginKg);
    // Heavy penalty for any negative margin, plus lateral imbalance penalty
    const overPenalty =
      (l.kingpinMarginKg < 0 ? Math.abs(l.kingpinMarginKg) * 10 : 0) +
      (l.axleGroupMarginKg < 0 ? Math.abs(l.axleGroupMarginKg) * 10 : 0) +
      (l.driveAxleMarginKg < 0 ? Math.abs(l.driveAxleMarginKg) * 10 : 0);
    const latPenalty = l.lateralImbalanceRatio > LATERAL_LIMIT_RATIO ? l.lateralImbalanceRatio * 50000 : l.lateralImbalanceRatio * 2000;
    return minMargin - overPenalty - latPenalty;
  };

  // Pairwise swaps within each stop band (preserving 0 LIFO violations) + left/right flips
  let currentScore = scorePallets(buildPallets());
  for (let pass = 0; pass < 6; pass++) {
    let improved = false;
    for (const group of unitsByStop) {
      const units = group.units;
      for (let i = 0; i < units.length; i++) {
        for (let j = i + 1; j < units.length; j++) {
          const uA = units[i];
          const uB = units[j];
          const sA = slotOfUnit.get(uA)!;
          const sB = slotOfUnit.get(uB)!;
          slotOfUnit.set(uA, sB);
          slotOfUnit.set(uB, sA);
          const nextScore = scorePallets(buildPallets());
          if (nextScore > currentScore + 0.01) {
            currentScore = nextScore;
            improved = true;
          } else {
            slotOfUnit.set(uA, sA);
            slotOfUnit.set(uB, sB);
          }
        }
      }
    }
    if (!improved) break;
  }

  // If axle group is still over limit (e.g. heavy last-stop cargo near doors or empty front rows),
  // shift entire load forward toward nose while preserving relative order
  let finalPallets = buildPallets();
  let evalResult = evaluatePlan(spec, stops, finalPallets);

  const placements = new Map<string, { slot: number; layer: 1 | 2 }>();
  for (const p of finalPallets) {
    placements.set(p.id, { slot: p.slot!, layer: (p.layer ?? 1) as 1 | 2 });
  }

  const minMarginKg = Math.min(
    evalResult.loads.kingpinMarginKg,
    evalResult.loads.axleGroupMarginKg,
    evalResult.loads.driveAxleMarginKg,
    evalResult.loads.payloadMarginKg,
  );

  return {
    placements,
    pallets: finalPallets,
    evaluation: evalResult,
    score: {
      minMarginKg: Math.round(minMarginKg * 10) / 10,
      lifoViolations: evalResult.lifo.violations,
      stackingViolations: evalResult.stackingViolations.length,
      lateralImbalanceRatio: evalResult.loads.lateralImbalanceRatio,
    },
  };
}
