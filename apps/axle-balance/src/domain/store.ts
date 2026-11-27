import { PermissionError, RuleError, type DataStore } from '@x10/shared/data';
import type { Person } from '@x10/shared/identity';

import type { Pallet, Schema, Stop, TrailerSpec, Trip, Weighing } from '../model';
import { checkStacking, optimisePlan, trailerRowCount } from './physics';
import { SLOTS_PER_ROW } from './config';

export interface WorkspaceData {
  specs: TrailerSpec[];
  trips: Trip[];
  stops: Stop[];
  pallets: Pallet[];
  weighings: Weighing[];
}

export async function loadWorkspace(store: DataStore<Schema>): Promise<WorkspaceData> {
  const [specs, trips, stops, pallets, weighings] = await Promise.all([
    store.repo('TrailerSpec').list(),
    store.repo('Trip').list(),
    store.repo('Stop').list(),
    store.repo('Pallet').list(),
    store.repo('Weighing').list(),
  ]);
  return {
    specs,
    trips: [...trips].sort((a, b) => a.departAt.localeCompare(b.departAt)),
    stops: [...stops].sort((a, b) => a.seq - b.seq),
    pallets,
    weighings: [...weighings].sort((a, b) => b.at.localeCompare(a.at)),
  };
}

export async function movePallet(
  store: DataStore<Schema>,
  pallet: Pallet,
  slot: number | null,
  layer: number | null,
  tripPallets: Pallet[],
  spec: TrailerSpec,
): Promise<Pallet> {
  const repo = store.repo('Pallet');
  if (slot !== null) {
    const maxSlots = trailerRowCount(spec) * SLOTS_PER_ROW;
    if (slot < 1 || slot > maxSlots) {
      throw new RuleError(`Slot must be between 1 and ${maxSlots}.`);
    }
    const targetLayer = layer ?? 1;
    if (targetLayer !== 1 && targetLayer !== 2) {
      throw new RuleError('Layer must be 1 or 2.');
    }
    const simulated = tripPallets.map((p) => (p.id === pallet.id ? { ...p, slot, layer: targetLayer } : p));
    const violations = checkStacking(simulated).filter((v) => v.slot === slot);
    if (violations.length > 0) {
      const reason = violations[0].reason;
      const msg =
        reason === 'fragile-under-load' || reason === 'fragile-on-top'
          ? 'Fragile pallets cannot carry or sit under another pallet.'
          : reason === 'height-exceeded'
            ? 'Combined pallet height exceeds 2 700 mm.'
            : reason === 'non-stackable-base'
              ? 'Lower pallet is not stackable.'
              : 'That slot and layer is already occupied.';
      throw new RuleError(msg);
    }
    return repo.update(pallet.id, { slot, layer: targetLayer });
  }
  return repo.update(pallet.id, { slot: null, layer: null });
}

export async function applyOptimisedPlan(
  store: DataStore<Schema>,
  spec: TrailerSpec,
  stops: Stop[],
  tripPallets: Pallet[],
): Promise<void> {
  const optimised = optimisePlan(spec, stops, tripPallets);
  const repo = store.repo('Pallet');
  await Promise.all(
    optimised.pallets.map((p) =>
      repo.update(p.id, {
        slot: p.slot,
        layer: p.layer,
      }),
    ),
  );
}

export async function assignPalletStop(
  store: DataStore<Schema>,
  palletId: string,
  stopId: string,
): Promise<Pallet> {
  return store.repo('Pallet').update(palletId, { stopId });
}

export async function recordWeighing(
  store: DataStore<Schema>,
  me: Person,
  input: {
    tripId: string;
    kingpinKg: number;
    axleGroupKg: number;
    driveAxleKg: number;
  },
): Promise<Weighing> {
  if (input.kingpinKg <= 0 || input.axleGroupKg <= 0 || input.driveAxleKg <= 0) {
    throw new RuleError('All axle readings must be positive numbers in kg.');
  }
  return store.repo('Weighing').create({
    tripId: input.tripId,
    at: new Date().toISOString(),
    kingpinKg: Math.round(input.kingpinKg),
    axleGroupKg: Math.round(input.axleGroupKg),
    driveAxleKg: Math.round(input.driveAxleKg),
    recordedBy: me.sub,
  });
}

export async function importManifestCsv(
  store: DataStore<Schema>,
  me: Person,
  tripId: string,
  stops: Stop[],
  csvText: string,
): Promise<{ created: number }> {
  if (!me.isAdmin) {
    throw new PermissionError('Only transport planners (admin) can import manifests.');
  }
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    throw new RuleError('CSV must include a header row and at least one pallet row.');
  }
  const stopBySeq = new Map(stops.map((s) => [s.seq, s.id]));
  const repo = store.repo('Pallet');
  let created = 0;
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    if (cols.length < 6) continue;
    const [ref, stopSeqStr, weightStr, heightStr, stackableStr, fragileStr] = cols;
    const stopId = stopBySeq.get(Number(stopSeqStr)) ?? stops[0]?.id;
    if (!stopId) throw new RuleError('Trip has no stops to assign imported pallets to.');
    const weightKg = Math.max(50, Math.round(Number(weightStr) || 500));
    const heightMm = Math.max(400, Math.min(2600, Math.round(Number(heightStr) || 1200)));
    const fragile = fragileStr?.toLowerCase() === 'true' || fragileStr === '1';
    const stackable = fragile ? false : stackableStr?.toLowerCase() !== 'false' && stackableStr !== '0';
    await repo.create({
      tripId,
      stopId,
      ref: ref.slice(0, 30) || `IMP-${i}`,
      weightKg,
      lengthMm: 1200,
      widthMm: 800,
      heightMm,
      stackable,
      fragile,
      slot: null,
      layer: null,
      plannedBy: me.sub,
    });
    created++;
  }
  if (created === 0) {
    throw new RuleError('No valid pallet rows found in CSV.');
  }
  return { created };
}
