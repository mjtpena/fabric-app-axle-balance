import { useCallback, useMemo, useState } from 'react';
import { AdminOnly, AppShell, useApp } from '@x10/shared/runtime';
import { useAsync } from '@x10/shared/lib';
import { Button, Callout, Card, DataState, Field, InlineError, PageHeader, Select, TextArea } from '@x10/shared/ui';

import { importManifestCsv, loadWorkspace } from '../domain/store';
import type { Schema } from '../model';

const SAMPLE_CSV = `ref,stopSeq,weightKg,heightMm,stackable,fragile
IMP-01,1,620,1200,true,false
IMP-02,2,740,1150,true,false
IMP-03,3,480,1100,false,true`;

export function ManifestPage() {
  const { store, me } = useApp<Schema>();
  const [tripId, setTripId] = useState<string>('');
  const [csv, setCsv] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  const load = useCallback(() => loadWorkspace(store), [store]);
  const state = useAsync(load, [load]);
  const data = state.data;

  const activeTrip = useMemo(() => {
    if (!data || data.trips.length === 0) return null;
    return data.trips.find((t) => t.id === tripId) ?? data.trips[0];
  }, [data, tripId]);

  const stops = useMemo(
    () => (data && activeTrip ? data.stops.filter((s) => s.tripId === activeTrip.id).sort((a, b) => a.seq - b.seq) : []),
    [data, activeTrip],
  );

  const handleImport = async () => {
    if (!activeTrip) return;
    setBusy(true);
    setError(null);
    setResultMsg(null);
    try {
      const res = await importManifestCsv(store, me, activeTrip.id, stops, csv);
      setResultMsg(`Imported ${res.created} pallets into ${activeTrip.ref} (unslotted — open Beam to optimise).`);
      setCsv('');
      await state.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      <DataState state={state}>
        {() =>
          activeTrip ? (
            <div className="space-y-6 max-w-3xl">
              <PageHeader
                title="Manifest import"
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

              {!me.isAdmin ? (
                <Callout tone="warn" title="Planner permission required">
                  Switch to Transport planner to import pallet manifests.
                </Callout>
              ) : (
                <AdminOnly>
                  <Card className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-fg">CSV columns: ref, stopSeq, weightKg, heightMm, stackable, fragile</span>
                      <Button variant="secondary" size="sm" onClick={() => setCsv(SAMPLE_CSV)}>
                        Use sample CSV
                      </Button>
                    </div>
                    <Field label="Manifest CSV" htmlFor="manifest-csv">
                      <TextArea
                        id="manifest-csv"
                        rows={6}
                        value={csv}
                        onChange={(e) => setCsv(e.target.value)}
                        placeholder={SAMPLE_CSV}
                        className="font-mono text-xs"
                      />
                    </Field>
                    {error && <InlineError error={error} />}
                    {resultMsg && <Callout tone="ok" title="Import complete">{resultMsg}</Callout>}
                    <div className="flex justify-end">
                      <Button variant="primary" onClick={handleImport} disabled={busy || !csv.trim()}>
                        {busy ? 'Importing…' : 'Import pallets'}
                      </Button>
                    </div>
                  </Card>
                </AdminOnly>
              )}
            </div>
          ) : null
        }
      </DataState>
    </AppShell>
  );
}
