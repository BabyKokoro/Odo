import type { DeviceKey, SyncState } from './sync-data.ts';

export type Locale = 'id' | 'en';

export interface Profile {
  name: string;
  activeVehicleId: string;
}

export interface Interval {
  km?: number;
  months?: number;
  sourceRuleId?: string;
}

export interface Vehicle {
  id: string;
  modelId: string;
  label: string;
  factoryNew: boolean;
  intervals: Record<string, Interval>;
}

export interface FuelPurchase {
  typeId: string;
  pricePerLitre: number;
  rupiah: number;
  millilitres: number;
  enteredUnit: 'idr' | 'litres';
  full: boolean;
}

export interface Entry {
  id: string;
  vehicleId: string;
  kind: 'initial' | 'odometer' | 'fuel' | 'service' | 'baseline';
  date: string | null;
  time: string;
  metres: number | null;
  createdAt: number;
  fuel?: FuelPurchase;
  tasks?: string[];
}

export interface PushState {
  id: string;
  credential: string;
  revision: number;
  fingerprint: string;
  acknowledgedRevision: number;
  enabled: boolean;
}

export interface State {
  locale: Locale;
  profile?: Profile;
  vehicles: Vehicle[];
  entries: Entry[];
  push?: PushState;
  generation?: string;
  activation?: DeviceKey & {recovery:string};
  recoveryToSave?: string;
  sync?: SyncState & { erasing?: boolean };
  disconnect?: {kind: 'leave'|'retire-push';device: DeviceKey}[];
}

export interface Task {
  id: string;
  idName: string;
  enName: string;
  conditional?: boolean;
}
