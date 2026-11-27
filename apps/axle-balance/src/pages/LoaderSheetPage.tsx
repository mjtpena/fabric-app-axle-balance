import { useCallback, useMemo, useState } from 'react';
import { AppShell, useApp } from '@x10/shared/runtime';
import { useAsync, usePolling } from '@x10/shared/lib';
import {
  Badge,
  Button,
  DataState,
  PageHeader,
  Select,
  Stat,
  StatStrip,
  Table,
  TableWrap,
  Td,
  Th,
  Tr,
} from '@x10/shared/ui';

import { evaluatePlan, loadingSequence, slotToRow, slotToSide } from '../domain/physics';
import { loadWorkspace } from '../domain/store';
import type { Schema } from '../model';

export function LoaderSheetPage() {
  const { store } = useApp<Schema>();
  const [tripId, setTripId] = useState<string>('');
  const load = useCallback(() => loadWorkspace(store), [store]);
  const state = useAsync(load, [load]);
  usePolling(state.reload, 5000);

  const data = state.data;
  const activeTrip = useMemo(() => {
    if (!data || data.trips.length === 0) return null;
    return data.trips.find((t) => t.id === tripId) ?? data.trips[0];
  }, [data, tripId]);

  const spec = useMemo(() => {
    if (!data || !activeTrip) return null;
    return data.specs.find((s) => s.id === activeTrip.specId) ?? data.specs[0] ?? null;
  }, [data, activeTrip]);

  const stops = useMemo(
    () => (data && activeTrip ? data.stops.filter((s) => s.tripId === activeTrip.id).sort((a, b) => a.seq - b.seq) : []),
    [data, activeTrip],
  );
  const stopMap = useMemo(() => new Map(stops.map((s) => [s.id, `S${s.seq} · ${s.name}`])), [stops]);

  const pallets = useMemo(
    () => (data && activeTrip ? data.pallets.filter((p) => p.tripId === activeTrip.id) : []),
    [data, activeTrip],
  );
  const seq = useMemo(() => loadingSequence(pallets), [pallets]);
  const evaluation = useMemo(() => (spec ? evaluatePlan(spec, stops, pallets) : null), [spec, stops, pallets]);

  return (
    <AppShell>
      <DataState state={state}>
        {() =>
          activeTrip && spec && evaluation ? (
            <div className="space-y-6">
              <PageHeader
                title="Loader's sheet"
                actions={
                  <div className="flex items-center gap-2">
                    <Select aria-label="Trip" value={activeTrip.id} onChange={(e) => setTripId(e.target.value)} className="w-36">
                      {data!.trips.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.ref}
                        </option>
                      ))}
                    </Select>
                    <Button variant="secondary" onClick={() => window.print()}>
                      Print sheet
                    </Button>
                  </div>
                }
              />

              <StatStrip>
                <Stat label="Payload" value={`${evaluation.loads.payloadKg.toLocaleString()} kg`} />
                <Stat
                  label="Kingpin"
                  value={`${Math.round(evaluation.loads.kingpinKg).toLocaleString()} kg`}
                  tone={evaluation.loads.kingpinMarginKg < 0 ? 'bad' : 'ok'}
                />
                <Stat
                  label="Axle group"
                  value={`${Math.round(evaluation.loads.axleGroupKg).toLocaleString()} kg`}
                  tone={evaluation.loads.axleGroupMarginKg < 0 ? 'bad' : 'ok'}
                />
                <Stat
                  label="LIFO inversions"
                  value={String(evaluation.lifo.violations)}
                  tone={evaluation.lifo.violations > 0 ? 'warn' : 'ok'}
                />
              </StatStrip>

              <TableWrap>
                <Table>
                  <thead>
                    <Tr>
                      <Th numeric>Order</Th>
                      <Th>Pallet</Th>
                      <Th>Bay / Side</Th>
                      <Th numeric>Slot</Th>
                      <Th numeric>Layer</Th>
                      <Th>Stop</Th>
                      <Th numeric>Weight (kg)</Th>
                      <Th>Handling</Th>
                    </Tr>
                  </thead>
                  <tbody>
                    {seq.map((p, idx) => (
                      <Tr key={p.id}>
                        <Td numeric>{idx + 1}</Td>
                        <Td className="font-mono font-medium">{p.ref}</Td>
                        <Td className="font-mono">
                          Row {slotToRow(p.slot!) + 1} · {slotToSide(p.slot!) === 'L' ? 'Left' : 'Right'}
                        </Td>
                        <Td numeric>#{p.slot}</Td>
                        <Td numeric>L{p.layer ?? 1}</Td>
                        <Td>{stopMap.get(p.stopId) ?? '—'}</Td>
                        <Td numeric>{p.weightKg}</Td>
                        <Td>
                          {p.fragile ? (
                            <Badge tone="warn">Fragile — top only, no stack</Badge>
                          ) : p.stackable ? (
                            <Badge tone="neutral">Stackable</Badge>
                          ) : (
                            <Badge tone="neutral">Non-stackable</Badge>
                          )}
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              </TableWrap>
            </div>
          ) : null
        }
      </DataState>
    </AppShell>
  );
}
