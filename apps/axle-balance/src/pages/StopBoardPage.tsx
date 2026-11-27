import { useCallback, useMemo, useState } from 'react';
import { AppShell, useApp } from '@x10/shared/runtime';
import { useAsync, usePolling } from '@x10/shared/lib';
import {
  Badge,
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

import { checkLifo } from '../domain/physics';
import { assignPalletStop, loadWorkspace } from '../domain/store';
import type { Schema } from '../model';

export function StopBoardPage() {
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

  const stops = useMemo(
    () => (data && activeTrip ? data.stops.filter((s) => s.tripId === activeTrip.id).sort((a, b) => a.seq - b.seq) : []),
    [data, activeTrip],
  );
  const pallets = useMemo(
    () => (data && activeTrip ? data.pallets.filter((p) => p.tripId === activeTrip.id) : []),
    [data, activeTrip],
  );
  const lifo = useMemo(() => checkLifo(stops, pallets), [stops, pallets]);

  const handleStopChange = async (palletId: string, stopId: string) => {
    await assignPalletStop(store, palletId, stopId);
    await state.reload();
  };

  return (
    <AppShell>
      <DataState state={state}>
        {() =>
          activeTrip ? (
            <div className="space-y-6">
              <PageHeader
                title="Stop board"
                actions={
                  <Select aria-label="Trip" value={activeTrip.id} onChange={(e) => setTripId(e.target.value)} className="w-36">
                    {data!.trips.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.ref}
                      </option>
                    ))}
                  </Select>
                }
              />

              <StatStrip>
                {lifo.byStop.map((s) => (
                  <Stat
                    key={s.stopId}
                    label={`S${s.seq} ${s.name}`}
                    value={s.obstructionCount === 0 ? 'Clear' : `${s.obstructionCount} blocking`}
                    tone={s.obstructionCount > 0 ? 'warn' : 'ok'}
                  />
                ))}
              </StatStrip>

              <TableWrap>
                <Table>
                  <thead>
                    <Tr>
                      <Th>Pallet</Th>
                      <Th>Assigned stop</Th>
                      <Th numeric>Slot</Th>
                      <Th numeric>Weight (kg)</Th>
                      <Th>LIFO status</Th>
                    </Tr>
                  </thead>
                  <tbody>
                    {pallets.map((p) => {
                      const obstructed = lifo.obstructedPalletIds.includes(p.id);
                      const obstructing = lifo.obstructingPalletIds.includes(p.id);
                      return (
                        <Tr key={p.id}>
                          <Td className="font-mono font-medium">{p.ref}</Td>
                          <Td>
                            <Select
                              aria-label={`Stop for ${p.ref}`}
                              value={p.stopId}
                              onChange={(e) => handleStopChange(p.id, e.target.value)}
                              className="w-52"
                            >
                              {stops.map((s) => (
                                <option key={s.id} value={s.id}>
                                  S{s.seq} · {s.name}
                                </option>
                              ))}
                            </Select>
                          </Td>
                          <Td numeric>{p.slot ? `#${p.slot}` : 'Unslotted'}</Td>
                          <Td numeric>{p.weightKg}</Td>
                          <Td>
                            {obstructed ? (
                              <Badge tone="bad">Buried</Badge>
                            ) : obstructing ? (
                              <Badge tone="warn">Blocks earlier stop</Badge>
                            ) : (
                              <Badge tone="ok">Clear</Badge>
                            )}
                          </Td>
                        </Tr>
                      );
                    })}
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
