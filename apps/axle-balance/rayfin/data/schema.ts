import { AppMarker } from './AppMarker.js';
import { Pallet } from './Pallet.js';
import { Person } from './Person.js';
import { Stop } from './Stop.js';
import { TrailerSpec } from './TrailerSpec.js';
import { Trip } from './Trip.js';
import { Weighing } from './Weighing.js';

export type AppSchema = {
  Person: Person;
  AppMarker: AppMarker;
  TrailerSpec: TrailerSpec;
  Trip: Trip;
  Stop: Stop;
  Pallet: Pallet;
  Weighing: Weighing;
};

export const schema = [Person, AppMarker, TrailerSpec, Trip, Stop, Pallet, Weighing];
