import { useCallback, useMemo, useState } from 'react';
import { AppShell, useApp } from '@x10/shared/runtime';
import { useAsync, usePolling } from '@x10/shared/lib';
import {
  Badge,
  Button,
  Card,
  DataState,
  Field,
  InlineError,
  Input,
  PageHeader,
  Section,
  Select,
  Stat,
  StatStrip,
  Table,
  TableWrap,
  Td,
  Th,
  Tr,
} from '@x10/shared/ui';

import { checkWeighbridge, computeAxleLoads } from '../domain/physics';
import { loadWorkspace, recordWeighing } from '../domain/store';
import type { Schema } from '../model';

export function WeighbridgePage() {
  const { store, me } = useApp<Schema>();
  const [tripId, setTripId] = useState<string>('');
  const [kingpinKg, setKingpinKg] = useState<string>('');
  const [axleGroupKg, setAxleGroupKg] = useState<string>('');
  const [driveAxleKg, setDriveAxleKg] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const tripPallets = useMemo(
    () => (data && activeTrip ? data.pallets.filter((p) => p.tripId === activeTrip.id) : []),
    [data, activeTrip],
  );

  const predicted = useMemo(() => (spec ? computeAxleLoads(spec, tripPallets) : null), [spec, tripPallets]);

  const tripWeighings = useMemo(
    () => (data && activeTrip ? data.weighings.filter((w) => w.tripId === activeTrip.id) : []),
    [data, activeTrip],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTrip) return;
    setSaving(true);
    setError(null);
    try {
      await recordWeighing(store, me, {
        tripId: activeTrip.id,
        kingpinKg: Number(kingpinKg),
        axleGroupKg: Number(axleGroupKg),
        driveAxleKg: Number(driveAxleKg),
      });
      setKingpinKg('');
      setAxleGroupKg('');
      setDriveAxleKg('');
      await state.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record weighing');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <DataState state={state}>
        {() =>
          activeTrip && spec && predicted ? (
            <div className="space-y-6">
              <PageHeader
                title="Weighbridge"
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
                <Stat label="Predicted kingpin" value={`${Math.round(predicted.kingpinKg).toLocaleString()} kg`} />
                <Stat label="Predicted axle group" value={`${Math.round(predicted.axleGroupKg).toLocaleString()} kg`} />
                <Stat label="Predicted drive axle" value={`${Math.round(predicted.driveAxleKg).toLocaleString()} kg`} />
                <Stat label="Tolerance" value="±3.0%" />
              </StatStrip>

              <Section title="Record actual reading">
                <Card>
                  <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
                    <Field label="Kingpin (kg)" htmlFor="w-kingpin">
                      <Input
                        id="w-kingpin"
                        type="number"
                        required
                        min={100}
                        value={kingpinKg}
                        onChange={(e) => setKingpinKg(e.target.value)}
                        placeholder={String(Math.round(predicted.kingpinKg))}
                      />
                    </Field>
                    <Field label="Axle group (kg)" htmlFor="w-axle">
                      <Input
                        id="w-axle"
                        type="number"
                        required
                        min={100}
                        value={axleGroupKg}
                        onChange={(e) => setAxleGroupKg(e.target.value)}
                        placeholder={String(Math.round(predicted.axleGroupKg))}
                      />
                    </Field>
                    <Field label="Drive axle (kg)" htmlFor="w-drive">
                      <Input
                        id="w-drive"
                        type="number"
                        required
                        min={100}
                        value={driveAxleKg}
                        onChange={(e) => setDriveAxleKg(e.target.value)}
                        placeholder={String(Math.round(predicted.driveAxleKg))}
                      />
                    </Field>
                    <Button type="submit" variant="primary" disabled={saving}>
                      {saving ? 'Recording…' : 'Record weighing'}
                    </Button>
                  </form>
                  {error && <InlineError error={error} className="mt-3" />}
                </Card>
              </Section>

              <Section title="Recorded readings">
                <TableWrap>
                  <Table>
                    <thead>
                      <Tr>
                        <Th>Recorded at</Th>
                        <Th numeric>Kingpin (kg)</Th>
                        <Th numeric>Axle group (kg)</Th>
                        <Th numeric>Drive axle (kg)</Th>
                        <Th numeric>Max variance</Th>
                        <Th>Status</Th>
                      </Tr>
                    </thead>
                    <tbody>
                      {tripWeighings.map((w) => {
                        const check = checkWeighbridge(predicted, w);
                        return (
                          <Tr key={w.id}>
                            <Td className="font-mono text-xs">{new Date(w.at).toLocaleString()}</Td>
                            <Td numeric>{w.kingpinKg.toLocaleString()}</Td>
                            <Td numeric>{w.axleGroupKg.toLocaleString()}</Td>
                            <Td numeric>{w.driveAxleKg.toLocaleString()}</Td>
                            <Td numeric>{(check.maxDiffRatio * 100).toFixed(1)}%</Td>
                            <Td>
                              {check.suspect ? (
                                <Badge tone="bad">Suspect weights (&gt;3%)</Badge>
                              ) : (
                                <Badge tone="ok">Verified</Badge>
                              )}
                            </Td>
                          </Tr>
                        );
                      })}
                      {tripWeighings.length === 0 && (
                        <Tr>
                          <Td colSpan={6} className="text-center text-muted py-6">
                            No weighbridge readings recorded for {activeTrip.ref} yet.
                          </Td>
                        </Tr>
                      )}
                    </tbody>
                  </Table>
                </TableWrap>
              </Section>
            </div>
          ) : null
        }
      </DataState>
    </AppShell>
  );
}
