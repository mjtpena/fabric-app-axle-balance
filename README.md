# Axle Balance (Day 3.7)

Plan where each pallet sits on the trailer before the doors close: last stop at the nose, first stop at the doors, axle loads inside legal limits, and fragile freight never under load. Loaders get a printable bay sequence sheet and the weighbridge confirms the physics prediction.

![Screenshot](apps/axle-balance/docs/screenshot.png)


## This repository

```text
apps/axle-balance/   the app: React + Vite frontend, Rayfin data model (rayfin/), tests, demo walkthrough
shared/         shared package (@x10/shared): data store, sign-in runtime, UI kit, charts
tools/          deploy, seed, SQL and secrets-check scripts
```

Quick start (no Fabric tenant needed, runs in demo mode with sample data):

```bash
npm install
npm run dev
```

## The problem & rules

Loads built in a hurry push heavy pallets to the rear (overloading the tri-axle group), bury the first drop behind later stops, and crush fragile pallets under stacks. Axle Balance enforces five pure rules:

1. **Axle moments about the kingpin**: $\text{Axle group} = \sum m_i (x_i - k) / (a - k)$ plus trailer tare share; tractor drive axle follows from kingpin load, fifth-wheel offset, and wheelbase.
2. **LIFO sequence**: every pallet for stop $k$ sits nearer the doors than all pallets for stops after $k$; unload obstructions are counted per stop.
3. **Deterministic optimiser**: assigns contiguous stop bands from the nose and swaps pallets within bands to satisfy every axle limit and minimise lateral imbalance.
4. **Floor, height & fragile**: 2 slots per row, max stack height 2,700 mm, fragile pallets never carry or sit under another pallet.
5. **Lateral balance & weighbridge tolerance**: left/right payload difference within 5%; weighbridge variance over 3% flags pallet weights as suspect.

## What it looks like

The home centrepiece is an enamel-and-steel **Balance Beam** SVG showing the trailer side elevation resting on the kingpin and tri-axle group, with live semicircular weighing-scale needles against legal-limit ticks and a bird's-eye floor plan below. Switch across five lenses (Stop sequence, Weight, Moment arm, Fragile, Dig-out), toggle between Planner and Loader views, or switch to the accessible List view. Tools include **Beam**, **Loader's sheet**, **Weighbridge**, **Stop board**, and **Manifest** CSV import.

## Prerequisites

- Microsoft Fabric Apps workload enabled on a capacity workspace with Edit permission.
- Node 20+ (Node 24 recommended).

## Run locally

```bash
# From repo root
npm install
cd apps/axle-balance
npm run dev          # Demo mode with deterministic seed & persona switcher (port 5259)
npm run dev:fabric   # Connected to Fabric
```

## Deploy

```bash
cd apps/axle-balance
npx rayfin up --workspace-id <workspace-id>
```

## Seed

```bash
cd apps/axle-balance
npm run seed:fabric -- --admin-email you@org.com
```

## How it works

| Entity | Purpose | Row-level security |
| --- | --- | --- |
| `TrailerSpec` | Dimensions, tare, kingpin/axle geometry, legal limits | Read open; writes enforced as admin in domain |
| `Trip` | Departure time, trailer spec, status, planner | `claims.sub.eq(item.plannedBy)` on create/update/delete |
| `Stop` | Sequence number, destination, arrival window | `claims.sub.eq(item.plannedBy)` (denormalised from Trip) |
| `Pallet` | Weight, dimensions, stackable/fragile flags, slot & layer | `claims.sub.eq(item.plannedBy)` on create/update/delete |
| `Weighing` | Gate axle readings & recorder | `claims.sub.eq(item.recordedBy)` on create; immutable (no update/delete) |

## Known limits

- Admin-only `TrailerSpec` writes and `Manifest` CSV imports are enforced in `src/domain/store.ts` because Rayfin RLS checks `claims.sub` rather than app roles.
- Loaders updating pallet slots/layers operate through the domain layer; in Fabric mode, planner ownership on `Pallet` restricts direct GraphQL writes to the trip's `plannedBy`.

## Later

- Multi-compartment temperature zones (chilled vs ambient bulkheads).
- Direct weighbridge serial/webhook ingest.

## Gallery

**Title:** 12 Days of Fabric Apps: Day 3.7 – Axle Balance

**Blurb:** Built for AI at Work, Axle Balance turns trailer loading from guesswork into live physics. Watch the enamel-and-steel balance beam tilt as you drag pallets across floor bays, check kingpin and tri-axle needles against legal ticks, and spot buried first-drop stops with the Dig-out lens. One click optimises the entire load for zero LIFO inversions and safe fragile handling, then hands the bay a printable sequence sheet and verifies actual gate weights against the prediction.

**Tags:** `Partner | 12 Days of Fabric Apps`

## License

MIT. See [LICENSE](LICENSE).
