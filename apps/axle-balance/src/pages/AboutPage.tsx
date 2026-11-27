import { AppShell } from '@x10/shared/runtime';
import { Callout, PageHeader, Section, Table, TableWrap, Td, Th, Tr } from '@x10/shared/ui';

import {
  DEPARTURE_URGENT_HOURS,
  LATERAL_LIMIT_RATIO,
  MAX_HEIGHT_MM,
  SLOTS_PER_ROW,
  WEIGHBRIDGE_TOLERANCE_RATIO,
} from '../domain/config';

export function AboutPage() {
  return (
    <AppShell>
      <div className="space-y-6 max-w-3xl">
        <PageHeader title="About Axle Balance" />

        <Section title="The problem">
          <p className="text-sm text-muted leading-relaxed">
            Loads are often built in a hurry: heavy pallets end up at the rear pushing the axle group over its legal
            limit, the first drop is buried behind the last, and fragile freight is crushed under a stack. Axle Balance
            plans every pallet position on the trailer before the doors close, prints a load sequence sheet for the
            bay, and compares the weighbridge ticket against the physics prediction.
          </p>
        </Section>

        <Section title="Rules and thresholds">
          <TableWrap>
            <Table>
              <thead>
                <Tr>
                  <Th>Rule</Th>
                  <Th>Threshold / Formula</Th>
                </Tr>
              </thead>
              <tbody>
                <Tr>
                  <Td className="font-medium">Axle moments about kingpin</Td>
                  <Td className="font-mono text-xs">Axle group = Σ mᵢ(xᵢ − k) ÷ (a − k) + tare share</Td>
                </Tr>
                <Tr>
                  <Td className="font-medium">LIFO sequence</Td>
                  <Td>Stop 1 nearest doors; later stops never obstruct earlier stops</Td>
                </Tr>
                <Tr>
                  <Td className="font-medium">Stack height & fragile</Td>
                  <Td className="font-mono text-xs">Max {MAX_HEIGHT_MM.toLocaleString()} mm · {SLOTS_PER_ROW} slots/row · fragile never stacked</Td>
                </Tr>
                <Tr>
                  <Td className="font-medium">Lateral balance</Td>
                  <Td className="font-mono text-xs">≤ {(LATERAL_LIMIT_RATIO * 100).toFixed(0)}% left/right payload difference</Td>
                </Tr>
                <Tr>
                  <Td className="font-medium">Weighbridge tolerance</Td>
                  <Td className="font-mono text-xs">&gt; {(WEIGHBRIDGE_TOLERANCE_RATIO * 100).toFixed(0)}% variance flags pallet weights as suspect</Td>
                </Tr>
                <Tr>
                  <Td className="font-medium">Urgent departure window</Td>
                  <Td className="font-mono text-xs">{DEPARTURE_URGENT_HOURS} hours</Td>
                </Tr>
              </tbody>
            </Table>
          </TableWrap>
        </Section>

        <Callout tone="info" title="Operational guidance">
          Axle Balance supports trailer load planning and axle-weight estimation; it does not replace certified
          weighbridge verification or legal road-transport compliance sign-off.
        </Callout>
      </div>
    </AppShell>
  );
}
