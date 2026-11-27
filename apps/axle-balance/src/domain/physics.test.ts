import { describe, expect, it } from 'vitest';

import type { Pallet, Stop, TrailerSpec } from '../model';
import {
  checkLifo,
  checkStacking,
  checkWeighbridge,
  computeAxleLoads,
  loadingSequence,
  optimisePlan,
  palletMomentContribution,
} from './physics';

const SPEC: TrailerSpec = {
  id: 'spec-1',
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

function makeStop(id: string, seq: number): Stop {
  return { id, tripId: 't1', seq, name: `Stop ${seq}`, arriveBy: '2026-12-20T12:00:00Z', plannedBy: 'demo-admin' };
}

function makePallet(overrides: Partial<Pallet> & { id: string; stopId: string }): Pallet {
  return {
    tripId: 't1',
    ref: `PAL-${overrides.id}`,
    weightKg: 600,
    lengthMm: 1200,
    widthMm: 800,
    heightMm: 1200,
    stackable: true,
    fragile: false,
    slot: 1,
    layer: 1,
    plannedBy: 'demo-admin',
    ...overrides,
  };
}

describe('Rule 1: Axle loads by moments about kingpin', () => {
  it('AC1: matches the documented 1000 kg example (500 kg at 5850 mm, 795.2 kg at 8300 mm)', () => {
    const mid = palletMomentContribution(1000, 5850, 1700, 10000);
    expect(Math.abs(mid.axleGroupKg - 500)).toBeLessThan(1);
    expect(Math.abs(mid.kingpinKg - 500)).toBeLessThan(1);

    const rear = palletMomentContribution(1000, 8300, 1700, 10000);
    expect(Math.abs(rear.axleGroupKg - 795.2)).toBeLessThan(1);
    expect(Math.abs(rear.kingpinKg - 204.8)).toBeLessThan(1);
  });

  it('computes tare + payload margins and detects over-limit axle group', () => {
    const pallets = Array.from({ length: 20 }, (_, i) =>
      makePallet({ id: `p${i}`, stopId: 's1', weightKg: 950, slot: 13 + (i % 10), layer: i >= 10 ? 2 : 1 }),
    );
    const res = computeAxleLoads(SPEC, pallets);
    expect(res.payloadKg).toBe(19000);
    expect(res.axleGroupMarginKg).toBeLessThan(0);
    expect(res.overLimitAxes).toContain('axleGroup');
  });
});

describe('Rule 2: LIFO sequence and unload obstructions', () => {
  it('flags when a later stop sits nearer the doors than an earlier stop', () => {
    const stops = [makeStop('s1', 1), makeStop('s2', 2)];
    const pallets = [
      makePallet({ id: 'p1', stopId: 's1', slot: 1 }), // row 0 (nose) - Stop 1 buried!
      makePallet({ id: 'p2', stopId: 's2', slot: 5 }), // row 2 (doors) - Stop 2 blocking!
    ];
    const lifo = checkLifo(stops, pallets);
    expect(lifo.violations).toBe(1);
    expect(lifo.obstructedPalletIds).toEqual(['p1']);
    expect(lifo.obstructingPalletIds).toEqual(['p2']);
  });

  it('passes with zero violations when stop 2 is at nose and stop 1 is at doors', () => {
    const stops = [makeStop('s1', 1), makeStop('s2', 2)];
    const pallets = [
      makePallet({ id: 'p2', stopId: 's2', slot: 1 }),
      makePallet({ id: 'p1', stopId: 's1', slot: 5 }),
    ];
    const lifo = checkLifo(stops, pallets);
    expect(lifo.violations).toBe(0);
  });
});

describe('Rule 3 & 4: Optimiser, stacking, and fragile protection', () => {
  it('AC2 & AC3: brings an over-limit, LIFO-inverted trip within limits with 0 LIFO and 0 fragile violations', () => {
    const stops = [makeStop('s1', 1), makeStop('s2', 2), makeStop('s3', 3)];
    const pallets: Pallet[] = [];
    // 26 pallets: heavy ones wrongly placed at the rear, fragile ones included
    for (let i = 0; i < 26; i++) {
      const stopId = i < 8 ? 's1' : i < 17 ? 's2' : 's3';
      const fragile = i % 7 === 0;
      pallets.push(
        makePallet({
          id: `p${i}`,
          stopId,
          weightKg: i % 3 === 0 ? 900 : 650,
          heightMm: 1100,
          stackable: !fragile,
          fragile,
          slot: 15 + (i % 8), // crammed at the rear
          layer: i >= 13 ? 2 : 1,
        }),
      );
    }

    const opt = optimisePlan(SPEC, stops, pallets);
    expect(opt.evaluation.lifo.violations).toBe(0);
    expect(opt.evaluation.stackingViolations).toHaveLength(0);
    expect(opt.evaluation.loads.allLimitsOk).toBe(true);
    expect(opt.evaluation.loads.lateralOk).toBe(true);

    // AC3: verify no fragile pallet shares a slot with any other pallet
    const bySlot = new Map<number, Pallet[]>();
    for (const p of opt.pallets) {
      const arr = bySlot.get(p.slot!) ?? [];
      arr.push(p);
      bySlot.set(p.slot!, arr);
    }
    for (const group of bySlot.values()) {
      if (group.some((p) => p.fragile)) {
        expect(group).toHaveLength(1);
      }
    }
  });

  it('detects fragile-under-load and height-exceeded stacking violations', () => {
    const p1 = makePallet({ id: 'p1', stopId: 's1', fragile: true, stackable: false, slot: 1, layer: 1, heightMm: 1500 });
    const p2 = makePallet({ id: 'p2', stopId: 's1', fragile: false, stackable: true, slot: 1, layer: 2, heightMm: 1400 });
    const violations = checkStacking([p1, p2]);
    expect(violations.map((v) => v.reason)).toContain('fragile-under-load');
    expect(violations.map((v) => v.reason)).toContain('height-exceeded');
  });

  it('AC4: loadingSequence orders pallets consistently by ascending slot and layer', () => {
    const pallets = [
      makePallet({ id: 'a', stopId: 's1', slot: 4, layer: 1 }),
      makePallet({ id: 'b', stopId: 's1', slot: 1, layer: 2 }),
      makePallet({ id: 'c', stopId: 's1', slot: 1, layer: 1 }),
      makePallet({ id: 'd', stopId: 's1', slot: 2, layer: 1 }),
    ];
    const seq = loadingSequence(pallets);
    expect(seq.map((p) => p.id)).toEqual(['c', 'b', 'd', 'a']);
  });
});

describe('Rule 5: Weighbridge tolerance', () => {
  it('AC5: flags a 4% variance as suspect and does not flag a 2% variance', () => {
    const pallets = [makePallet({ id: 'p1', stopId: 's1', weightKg: 8000, slot: 10, layer: 1 })];
    const predicted = computeAxleLoads(SPEC, pallets);

    const off4 = checkWeighbridge(predicted, {
      kingpinKg: Math.round(predicted.kingpinKg * 1.04),
      axleGroupKg: Math.round(predicted.axleGroupKg * 1.04),
      driveAxleKg: Math.round(predicted.driveAxleKg * 1.04),
    });
    expect(off4.suspect).toBe(true);

    const off2 = checkWeighbridge(predicted, {
      kingpinKg: Math.round(predicted.kingpinKg * 1.02),
      axleGroupKg: Math.round(predicted.axleGroupKg * 1.02),
      driveAxleKg: Math.round(predicted.driveAxleKg * 1.02),
    });
    expect(off2.suspect).toBe(false);
  });
});
