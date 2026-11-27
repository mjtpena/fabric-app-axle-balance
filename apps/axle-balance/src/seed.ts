import type { DataStore } from '@x10/shared/data';
import type { SeedContext } from '@x10/shared/runtime';

import { computeAxleLoads, optimisePlan } from './domain/physics';
import type { Pallet, Schema, Stop, TrailerSpec } from './model';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function addHours(base: Date, hours: number): string {
  return new Date(base.getTime() + hours * 3600_000).toISOString();
}

export async function seed(store: DataStore<Schema>, ctx: SeedContext): Promise<void> {
  const rng = mulberry32(3705259);
  const adminSub = ctx.people[0].sub;

  const specs = store.repo('TrailerSpec');
  const trips = store.repo('Trip');
  const stops = store.repo('Stop');
  const pallets = store.repo('Pallet');
  const weighings = store.repo('Weighing');

  const spec: Omit<TrailerSpec, 'id'> = {
    name: '13.6m Tri-Axle Curtainsider',
    lengthMm: 13600,
    widthMm: 2480,
    tareKg: 7200,
    maxPayloadKg: 26000,
    kingpinMm: 1700,
    axleGroupMm: 10000,
    tractorWheelbaseMm: 3800,
    fifthWheelOffsetMm: 400,
    maxKingpinKg: 12000,
    maxAxleGroupKg: 21000,
    maxDriveAxleKg: 11500,
  };
  const createdSpec = await specs.create(spec);

  // ─── Trip 1: Comfortable, balanced (26 pallets) ───────────────────────────
  const trip1 = await trips.create({
    ref: 'TRP-401',
    departAt: addHours(ctx.now, 6),
    specId: createdSpec.id,
    status: 'loading',
    plannedBy: adminSub,
  });
  const t1StopNames = ['Northgate Depot', 'Harbour Retail', 'Midtown Coldstore'];
  const t1Stops: Stop[] = [];
  for (let i = 0; i < t1StopNames.length; i++) {
    t1Stops.push(
      await stops.create({
        tripId: trip1.id,
        seq: i + 1,
        name: t1StopNames[i],
        arriveBy: addHours(ctx.now, 8 + i * 2),
        plannedBy: adminSub,
      }),
    );
  }
  const t1RawPallets: Pallet[] = Array.from({ length: 26 }, (_, i) => {
    const stopIdx = i < 9 ? 0 : i < 18 ? 1 : 2;
    const fragile = i === 4 || i === 14 || i === 22;
    const weightKg = 460 + Math.round(rng() * 260);
    return {
      id: `tmp-1-${i}`,
      tripId: trip1.id,
      stopId: t1Stops[stopIdx].id,
      ref: `NTH-${String(i + 1).padStart(2, '0')}`,
      weightKg,
      lengthMm: 1200,
      widthMm: 800,
      heightMm: fragile ? 1150 : 1100 + Math.round(rng() * 200),
      stackable: !fragile,
      fragile,
      slot: null,
      layer: null,
      plannedBy: adminSub,
    };
  });
  const t1Opt = optimisePlan(createdSpec, t1Stops, t1RawPallets);
  const t1Saved: Pallet[] = [];
  for (const p of t1Opt.pallets) {
    const { id: _id, ...rest } = p;
    t1Saved.push(await pallets.create(rest));
  }
  const t1Pred = computeAxleLoads(createdSpec, t1Saved);
  await weighings.create({
    tripId: trip1.id,
    at: addHours(ctx.now, -0.5),
    kingpinKg: Math.round(t1Pred.kingpinKg * 1.015),
    axleGroupKg: Math.round(t1Pred.axleGroupKg * 1.018),
    driveAxleKg: Math.round(t1Pred.driveAxleKg * 1.012),
    recordedBy: adminSub,
  });

  // ─── Trip 2: Over-limit axle group (~600 kg over) + 4% suspect weighing ──
  const trip2 = await trips.create({
    ref: 'TRP-402',
    departAt: addHours(ctx.now, 2),
    specId: createdSpec.id,
    status: 'planning',
    plannedBy: adminSub,
  });
  const t2StopNames = ['Eastbay Wharf', 'Valley Distribution', 'Southside Market'];
  const t2Stops: Stop[] = [];
  for (let i = 0; i < t2StopNames.length; i++) {
    t2Stops.push(
      await stops.create({
        tripId: trip2.id,
        seq: i + 1,
        name: t2StopNames[i],
        arriveBy: addHours(ctx.now, 4 + i * 2),
        plannedBy: adminSub,
      }),
    );
  }
  const t2Pallets: Pallet[] = [];
  for (let i = 0; i < 28; i++) {
    const stopIdx = i < 10 ? 0 : i < 19 ? 1 : 2;
    const fragile = i === 3 || i === 12 || i === 25;
    const isRear = i < 22;
    const slot = isRear ? 11 + (i % 12) : 5 + (i - 22);
    const layer = isRear && i >= 12 ? 2 : 1;
    const weightKg = isRear ? 810 : 540;
    const created = await pallets.create({
      tripId: trip2.id,
      stopId: t2Stops[stopIdx].id,
      ref: `EST-${String(i + 1).padStart(2, '0')}`,
      weightKg,
      lengthMm: 1200,
      widthMm: 800,
      heightMm: 1150,
      stackable: !fragile,
      fragile,
      slot,
      layer: fragile ? 1 : layer,
      plannedBy: adminSub,
    });
    t2Pallets.push(created);
  }
  const t2Pred = computeAxleLoads(createdSpec, t2Pallets);
  await weighings.create({
    tripId: trip2.id,
    at: addHours(ctx.now, -0.25),
    kingpinKg: Math.round(t2Pred.kingpinKg * 1.041),
    axleGroupKg: Math.round(t2Pred.axleGroupKg * 1.042),
    driveAxleKg: Math.round(t2Pred.driveAxleKg * 1.04),
    recordedBy: adminSub,
  });

  // ─── Trip 3: LIFO inversions across 4 stops + fragile under load + unslotted ─
  const trip3 = await trips.create({
    ref: 'TRP-403',
    departAt: addHours(ctx.now, 3),
    specId: createdSpec.id,
    status: 'planning',
    plannedBy: adminSub,
  });
  const t3StopNames = ['Old Town Grocers', 'Riverbend Hub', 'Highland Bakery', 'Summit Pantry'];
  const t3Stops: Stop[] = [];
  for (let i = 0; i < t3StopNames.length; i++) {
    t3Stops.push(
      await stops.create({
        tripId: trip3.id,
        seq: i + 1,
        name: t3StopNames[i],
        arriveBy: addHours(ctx.now, 5 + i * 1.5),
        plannedBy: adminSub,
      }),
    );
  }
  for (let i = 0; i < 30; i++) {
    const stopIdx = i < 7 ? 0 : i < 15 ? 1 : i < 22 ? 2 : 3;
    const fragile = i === 1 || i === 9 || i === 18;
    const unslotted = i >= 28;
    const slot = unslotted ? null : (i % 22) + 1;
    const layer = unslotted ? null : i >= 22 ? 2 : 1;
    await pallets.create({
      tripId: trip3.id,
      stopId: t3Stops[stopIdx].id,
      ref: `RVR-${String(i + 1).padStart(2, '0')}`,
      weightKg: 500 + Math.round(rng() * 240),
      lengthMm: 1200,
      widthMm: 800,
      heightMm: 1150,
      stackable: !fragile,
      fragile,
      slot,
      layer,
      plannedBy: adminSub,
    });
  }
}
