import type { EntityDefs } from '@x10/shared/data';
import { AppMarkerDef, PersonDef, type AppMarker, type Person } from '@x10/shared/identity';

export type TripStatus = 'planning' | 'loading' | 'sealed' | 'departed';

export const limits = {
  specNameMax: 40,
  tripRefMax: 30,
  stopNameMax: 60,
  palletRefMax: 30,
} as const;

export interface TrailerSpec {
  id: string;
  name: string;
  lengthMm: number;
  widthMm: number;
  tareKg: number;
  maxPayloadKg: number;
  kingpinMm: number;
  axleGroupMm: number;
  tractorWheelbaseMm: number;
  fifthWheelOffsetMm: number;
  maxKingpinKg: number;
  maxAxleGroupKg: number;
  maxDriveAxleKg: number;
}

export interface Trip {
  id: string;
  ref: string;
  departAt: string;
  specId: string;
  status: TripStatus;
  plannedBy: string;
}

export interface Stop {
  id: string;
  tripId: string;
  seq: number;
  name: string;
  arriveBy: string;
  plannedBy: string;
}

export interface Pallet {
  id: string;
  tripId: string;
  stopId: string;
  ref: string;
  weightKg: number;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  stackable: boolean;
  fragile: boolean;
  slot: number | null;
  layer: number | null;
  plannedBy: string;
}

export interface Weighing {
  id: string;
  tripId: string;
  at: string;
  kingpinKg: number;
  axleGroupKg: number;
  driveAxleKg: number;
  recordedBy: string;
}

export type Schema = {
  Person: Person;
  AppMarker: AppMarker;
  TrailerSpec: TrailerSpec;
  Trip: Trip;
  Stop: Stop;
  Pallet: Pallet;
  Weighing: Weighing;
};

export const defs: EntityDefs<Schema> = {
  Person: PersonDef,
  AppMarker: AppMarkerDef,
  TrailerSpec: {
    name: 'TrailerSpec',
    fields: {
      id: 'uuid',
      name: 'text',
      lengthMm: 'int',
      widthMm: 'int',
      tareKg: 'int',
      maxPayloadKg: 'int',
      kingpinMm: 'int',
      axleGroupMm: 'int',
      tractorWheelbaseMm: 'int',
      fifthWheelOffsetMm: 'int',
      maxKingpinKg: 'int',
      maxAxleGroupKg: 'int',
      maxDriveAxleKg: 'int',
    },
  },
  Trip: {
    name: 'Trip',
    fields: { id: 'uuid', ref: 'text', departAt: 'date', specId: 'uuid', status: 'set', plannedBy: 'text' },
  },
  Stop: {
    name: 'Stop',
    fields: { id: 'uuid', tripId: 'uuid', seq: 'int', name: 'text', arriveBy: 'date', plannedBy: 'text' },
  },
  Pallet: {
    name: 'Pallet',
    fields: {
      id: 'uuid',
      tripId: 'uuid',
      stopId: 'uuid',
      ref: 'text',
      weightKg: 'int',
      lengthMm: 'int',
      widthMm: 'int',
      heightMm: 'int',
      stackable: 'bool',
      fragile: 'bool',
      slot: 'int',
      layer: 'int',
      plannedBy: 'text',
    },
  },
  Weighing: {
    name: 'Weighing',
    fields: {
      id: 'uuid',
      tripId: 'uuid',
      at: 'date',
      kingpinKg: 'int',
      axleGroupKg: 'int',
      driveAxleKg: 'int',
      recordedBy: 'text',
    },
  },
};
