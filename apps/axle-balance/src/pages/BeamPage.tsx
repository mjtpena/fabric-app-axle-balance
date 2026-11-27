import { useCallback, useMemo, useState } from 'react';
import { AppShell, useApp } from '@x10/shared/runtime';
import { useAsync, usePolling } from '@x10/shared/lib';
import {
  Badge,
  Button,
  DataState,
  Legend,
  LensBar,
  Select,
  StagePage,
  Table,
  TableWrap,
  Td,
  Th,
  TodayPanel,
  Tr,
  ViewAsSwitch,
  ViewToggle,
  type TodayItem,
} from '@x10/shared/ui';

import { BalanceBeamSvg, type BeamLens } from '../components/BalanceBeamSvg';
import { DEPARTURE_URGENT_HOURS } from '../domain/config';
import { checkWeighbridge, evaluatePlan, loadingSequence } from '../domain/physics';
import { applyOptimisedPlan, loadWorkspace, movePallet } from '../domain/store';
import type { Schema } from '../model';

const LENSES: { value: BeamLens; label: string }[] = [
  { value: 'sequence', label: 'Stop sequence' },
  { value: 'weight', label: 'Weight' },
  { value: 'moment', label: 'Moment arm' },
  { value: 'fragile', label: 'Fragile' },
  { value: 'digout', label: 'Dig-out' },
];

export function BeamPage() {
  const { store, me } = useApp<Schema>();
  const [view, setView] = useState<'stage' | 'list'>('stage');
  const [lens, setLens] = useState<BeamLens>('sequence');
  const [roleView, setRoleView] = useState<'planner' | 'loader'>(me.isAdmin ? 'planner' : 'loader');
  const [selectedTripId, setSelectedTripId] = useState<string>('');
  const [selectedPalletId, setSelectedPalletId] = useState<string | null>(null);
  const [loaderStep, setLoaderStep] = useState<number>(0);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const load = useCallback(() => loadWorkspace(store), [store]);
  const state = useAsync(load, [load]);
  usePolling(state.reload, 5000);

  const data = state.data;
  const activeTrip = useMemo(() => {
    if (!data || data.trips.length === 0) return null;
    return data.trips.find((t) => t.id === selectedTripId) ?? data.trips[0];
  }, [data, selectedTripId]);

  const activeSpec = useMemo(() => {
    if (!data || !activeTrip) return null;
    return data.specs.find((s) => s.id === activeTrip.specId) ?? data.specs[0] ?? null;
  }, [data, activeTrip]);

  const tripStops = useMemo(
    () => (data && activeTrip ? data.stops.filter((s) => s.tripId === activeTrip.id).sort((a, b) => a.seq - b.seq) : []),
    [data, activeTrip],
  );

  const tripPallets = useMemo(
    () => (data && activeTrip ? data.pallets.filter((p) => p.tripId === activeTrip.id) : []),
    [data, activeTrip],
  );

  const evaluation = useMemo(() => {
    if (!activeSpec) return null;
    return evaluatePlan(activeSpec, tripStops, tripPallets);
  }, [activeSpec, tripStops, tripPallets]);

  const loadSeq = useMemo(() => loadingSequence(tripPallets), [tripPallets]);
  const currentLoaderPallet = roleView === 'loader' ? loadSeq[Math.min(loaderStep, Math.max(0, loadSeq.length - 1))] ?? null : null;

  // Build Today panel items across all trips
  const todayItems: TodayItem[] = useMemo(() => {
    if (!data) return [];
    const items: TodayItem[] = [];
    const nowMs = Date.now();
    for (const trip of data.trips) {
      const spec = data.specs.find((s) => s.id === trip.specId);
      if (!spec) continue;
      const stops = data.stops.filter((s) => s.tripId === trip.id);
      const pallets = data.pallets.filter((p) => p.tripId === trip.id);
      const ev = evaluatePlan(spec, stops, pallets);
      const hoursToDepart = (new Date(trip.departAt).getTime() - nowMs) / 3600_000;

      if (!ev.loads.allLimitsOk) {
        const overKg = Math.round(Math.abs(ev.loads.axleGroupMarginKg < 0 ? ev.loads.axleGroupMarginKg : ev.loads.kingpinMarginKg));
        items.push({
          id: `over-${trip.id}`,
          title: `${trip.ref} axle over limit by ${overKg} kg`,
          meta: hoursToDepart <= DEPARTURE_URGENT_HOURS ? 'Departs within 4h' : 'Needs rebalance',
          severity: 'bad',
        });
      }
      if (ev.lifo.violations > 0) {
        items.push({
          id: `lifo-${trip.id}`,
          title: `${trip.ref} has ${ev.lifo.violations} LIFO inversions`,
          meta: `${ev.lifo.byStop.filter((s) => s.obstructionCount > 0).length} stops obstructed`,
          severity: 'warn',
        });
      }
      if (ev.stackingViolations.length > 0) {
        items.push({
          id: `stack-${trip.id}`,
          title: `${trip.ref} fragile or height violation`,
          meta: `${ev.stackingViolations.length} slot(s) unsafe`,
          severity: 'bad',
        });
      }
      if (ev.unslottedIds.length > 0) {
        items.push({
          id: `unslotted-${trip.id}`,
          title: `${trip.ref} has ${ev.unslottedIds.length} unslotted pallets`,
          meta: 'Assign to floor bays',
          severity: 'warn',
        });
      }
      const latestWeigh = data.weighings.find((w) => w.tripId === trip.id);
      if (latestWeigh) {
        const wc = checkWeighbridge(ev.loads, latestWeigh);
        if (wc.suspect) {
          items.push({
            id: `weigh-${trip.id}`,
            title: `${trip.ref} weighbridge ${(wc.maxDiffRatio * 100).toFixed(1)}% off`,
            meta: 'Pallet weights suspect (>3%)',
            severity: 'bad',
          });
        }
      }
    }
    return items.slice(0, 5);
  }, [data]);

  const handleSelectToday = (item: TodayItem) => {
    const id = item.id;
    const tripId = id.replace(/^(over|lifo|stack|unslotted|weigh)-/, '');
    setSelectedTripId(tripId);
    if (id.startsWith('lifo-')) setLens('digout');
    else if (id.startsWith('stack-')) setLens('fragile');
    else if (id.startsWith('over-')) setLens('weight');
  };

  const handleOptimise = async () => {
    if (!activeSpec || !activeTrip) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await applyOptimisedPlan(store, activeSpec, tripStops, tripPallets);
      await state.reload();
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Optimisation failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDropPallet = async (palletId: string, targetSlot: number, targetLayer: 1 | 2) => {
    if (!activeSpec) return;
    const pallet = tripPallets.find((p) => p.id === palletId);
    if (!pallet) return;
    setErrorMsg(null);
    try {
      await movePallet(store, pallet, targetSlot, targetLayer, tripPallets, activeSpec);
      await state.reload();
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Cannot move pallet there');
    }
  };

  const stopNameById = useMemo(() => new Map(tripStops.map((s) => [s.id, `S${s.seq} ${s.name}`])), [tripStops]);

  const legendItems = useMemo(() => {
    if (lens === 'sequence') {
      return tripStops.map((s, i) => ({
        label: `S${s.seq} ${s.name}`,
        color: ['#0e7490', '#2563eb', '#b45309', '#6d28d9', '#475569'][i % 5],
      }));
    }
    if (lens === 'fragile') {
      return [
        { label: 'Fragile (single layer only)', color: '#b45309' },
        { label: 'Fragile under load (violation)', color: '#dc2626' },
        { label: 'Standard pallet', color: '#64748b' },
      ];
    }
    if (lens === 'digout') {
      return [
        { label: 'Obstructing (must dig out)', color: '#b45309' },
        { label: 'Buried earlier stop', color: '#dc2626' },
        { label: 'Clear for unload', color: '#475569' },
      ];
    }
    return [
      { label: 'Heavy / High moment', color: '#0e7490' },
      { label: 'Medium', color: '#0891b2' },
      { label: 'Light / Low moment', color: '#67e8f9' },
    ];
  }, [lens, tripStops]);

  return (
    <AppShell immersive>
      <DataState state={state}>
        {() =>
          activeTrip && activeSpec && evaluation ? (
            <StagePage
              label="Trailer balance beam"
              view={view}
              title={activeTrip.ref}
              meta={`${tripPallets.length} pallets · ${evaluation.loads.allLimitsOk ? 'Within limits' : 'Over limit'} · ${evaluation.lifo.violations} LIFO`}
              breadcrumb={[{ label: 'Beam', onClick: () => setSelectedPalletId(null) }]}
              topRight={
                <div className="flex items-center gap-2 flex-wrap">
                  <Select
                    aria-label="Active trip"
                    value={activeTrip.id}
                    onChange={(e) => {
                      setSelectedTripId(e.target.value);
                      setSelectedPalletId(null);
                      setLoaderStep(0);
                    }}
                    className="w-36"
                  >
                    {data!.trips.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.ref}
                      </option>
                    ))}
                  </Select>
                  <Button variant="primary" size="sm" onClick={handleOptimise} disabled={busy}>
                    {busy ? 'Balancing…' : 'Optimise load'}
                  </Button>
                  <ViewToggle value={view} onChange={setView} stageLabel="Beam" glass={view === 'stage'} />
                </div>
              }
              lenses={<LensBar lenses={LENSES} value={lens} onChange={(v) => setLens(v as BeamLens)} />}
              legend={<Legend title="Key" items={legendItems} collapsible />}
              bottomRight={
                <ViewAsSwitch
                  options={[
                    { value: 'planner', label: 'Planner' },
                    { value: 'loader', label: 'Loader' },
                  ]}
                  value={roleView}
                  onChange={(v) => setRoleView(v as 'planner' | 'loader')}
                />
              }
              side={
                <div className="flex flex-col gap-3">
                  {errorMsg && (
                    <div className="p-2.5 rounded-md bg-danger/10 text-danger text-xs font-medium">{errorMsg}</div>
                  )}
                  <TodayPanel bare items={todayItems} onSelect={handleSelectToday} />
                </div>
              }
              sideCount={todayItems.length}
              stage={
                <div className="relative w-[calc(100%-var(--side-w,0px))] h-full flex items-center justify-center">
                  {roleView === 'loader' && currentLoaderPallet && (
                    <div
                      className="absolute top-3 left-3 z-20 p-3 rounded-lg border border-border bg-surface/95 backdrop-blur-sm shadow-sm space-y-1.5 max-w-xs"
                      data-testid="loader-stepper"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-muted">
                        <span>
                          Load step {loaderStep + 1} of {loadSeq.length}
                        </span>
                        <Badge tone="info">Slot #{currentLoaderPallet.slot} · L{currentLoaderPallet.layer ?? 1}</Badge>
                      </div>
                      <div className="font-semibold text-sm text-fg">
                        {currentLoaderPallet.ref} ({currentLoaderPallet.weightKg} kg)
                      </div>
                      <div className="text-xs text-muted">{stopNameById.get(currentLoaderPallet.stopId)}</div>
                      <div className="flex gap-2 pt-1">
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={loaderStep === 0}
                          onClick={() => setLoaderStep((s) => Math.max(0, s - 1))}
                        >
                          Prev
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={loaderStep >= loadSeq.length - 1}
                          onClick={() => setLoaderStep((s) => Math.min(loadSeq.length - 1, s + 1))}
                        >
                          Next pallet
                        </Button>
                      </div>
                    </div>
                  )}
                  <BalanceBeamSvg
                    spec={activeSpec}
                    stops={tripStops}
                    pallets={tripPallets}
                    evaluation={evaluation}
                    lens={lens}
                    selectedPalletId={selectedPalletId}
                    loaderHighlightId={currentLoaderPallet?.id ?? null}
                    onSelectPallet={setSelectedPalletId}
                    onDropPallet={handleDropPallet}
                  />
                </div>
              }
              list={
                <div className="p-4 max-w-5xl mx-auto">
                  <TableWrap>
                    <Table>
                      <thead>
                        <Tr>
                          <Th>Pallet</Th>
                          <Th>Stop</Th>
                          <Th numeric>Slot</Th>
                          <Th numeric>Layer</Th>
                          <Th numeric>Weight (kg)</Th>
                          <Th numeric>Height (mm)</Th>
                          <Th>Flags</Th>
                        </Tr>
                      </thead>
                      <tbody>
                        {loadingSequence(tripPallets)
                          .concat(tripPallets.filter((p) => p.slot == null))
                          .map((p) => (
                            <Tr key={p.id}>
                              <Td className="font-mono font-medium">{p.ref}</Td>
                              <Td>{stopNameById.get(p.stopId) ?? '—'}</Td>
                              <Td numeric>{p.slot ?? 'Unslotted'}</Td>
                              <Td numeric>{p.layer ?? '—'}</Td>
                              <Td numeric>{p.weightKg}</Td>
                              <Td numeric>{p.heightMm}</Td>
                              <Td>
                                {p.fragile ? (
                                  <Badge tone="warn">Fragile</Badge>
                                ) : p.stackable ? (
                                  <Badge tone="neutral">Stackable</Badge>
                                ) : (
                                  <Badge tone="neutral">Base only</Badge>
                                )}
                              </Td>
                            </Tr>
                          ))}
                      </tbody>
                    </Table>
                  </TableWrap>
                </div>
              }
            />
          ) : null
        }
      </DataState>
    </AppShell>
  );
}
