import { modelFor } from './catalog.ts';
import type { Entry, FuelPurchase, Interval, Locale, Task, Vehicle } from './types.ts';

export function localDate(now = new Date()): string {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part, index) => String(part).padStart(index ? 2 : 4, '0')).join('-');
}

export function localTime(now = new Date()): string {
  return [now.getHours(), now.getMinutes(), now.getSeconds()]
    .map(part => String(part).padStart(2, '0')).join(':');
}

export function parsedNumber(text: string, locale: Locale): number {
  const stripped = text.trim();
  if (!stripped) return NaN;
  const group = locale === 'id' ? '.' : ',';
  const decimal = locale === 'id' ? ',' : '.';
  const parts = stripped.split(decimal);
  if (parts.length > 2 || !/^\d*$/.test(parts[1] ?? '')) return NaN;
  const integerGroups = parts[0].split(group);
  if (!/^\d+$/.test(integerGroups[0])) return NaN;
  if (integerGroups.length > 1 && (integerGroups[0].length > 3
    || integerGroups.slice(1).some(part => !/^\d{3}$/.test(part)))) return NaN;
  return Number(integerGroups.join('') + (parts.length === 2 ? '.' + parts[1] : ''));
}

export function positiveInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}

export function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T12:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function ordered(entries: Entry[]): Entry[] {
  return [...entries].sort((a, b) =>
    (a.date ?? '').localeCompare(b.date ?? '') || a.time.localeCompare(b.time)
    || a.createdAt - b.createdAt || a.id.localeCompare(b.id));
}

export function odoEntries(entries: Entry[]): Entry[] {
  return ordered(entries.filter(event => event.kind !== 'baseline' && event.date && event.metres !== null));
}

export function odometerIsConsistent(entries: Entry[], candidate: Entry): boolean {
  if (candidate.kind === 'baseline') return true;
  const first = entries.find(event => event.vehicleId === candidate.vehicleId && event.kind === 'initial');
  if (first?.date && candidate.date && candidate.kind !== 'initial' && candidate.date < first.date) return false;
  const timeline = odoEntries([...entries.filter(event => event.vehicleId === candidate.vehicleId && event.id !== candidate.id), candidate]);
  return timeline.every((entry, index) => index === 0 || entry.metres! >= timeline[index - 1].metres!);
}

export function convertFuel(typeId: string, input: number, price: number, unit: FuelPurchase['enteredUnit'], full: boolean): FuelPurchase | undefined {
  if (!positiveInteger(price) || !Number.isFinite(input) || input <= 0) return;
  if (unit === 'idr' && !positiveInteger(input)) return;
  const millilitres = unit === 'litres' ? Math.round(input * 1000) : Math.round(input * 1000 / price);
  const rupiah = unit === 'idr' ? input : Math.round(millilitres * price / 1000);
  if (!positiveInteger(millilitres) || !positiveInteger(rupiah)) return;
  return { typeId, pricePerLitre: price, rupiah, millilitres, enteredUnit: unit, full };
}

export interface Period {
  first: Entry;
  last: Entry;
  partialIds: string[];
  km: number;
  litres: number;
  litresPerKm: number;
  kmPerLitre: number;
}

export function fuelHistory(entries: Entry[]) {
  const fills = ordered(entries.filter(entry => entry.kind === 'fuel' && entry.fuel && entry.metres !== null));
  const periods: Period[] = [];
  let anchor: Entry | undefined;
  let totalMl = 0;
  let partialIds: string[] = [];
  for (const fill of fills) {
    if (anchor) {
      totalMl += fill.fuel!.millilitres;
      if (fill.fuel!.full) {
        const km = (fill.metres! - anchor.metres!) / 1000;
        const litres = totalMl / 1000;
        if (km > 0 && litres > 0) periods.push({
          first: anchor, last: fill, partialIds, km, litres, litresPerKm: litres / km, kmPerLitre: km / litres,
        });
      } else partialIds.push(fill.id);
    }
    if (fill.fuel!.full) {
      anchor = fill;
      totalMl = 0;
      partialIds = [];
    }
  }
  return { fills, periods, anchor };
}

export function remainingKm(entries: Entry[], capacityMl: number): number | undefined {
  const { fills, anchor, periods } = fuelHistory(entries);
  const rate = periods.at(-1)?.kmPerLitre;
  const latest = odoEntries(entries).at(-1);
  if (!rate || !anchor || !latest || !positiveInteger(capacityMl)) return;
  const capacity = capacityMl / 1000;
  const clamp = (litres: number) => Math.max(0, Math.min(litres, capacity));
  let remaining = capacity;
  let reference = anchor;
  for (const fill of fills.slice(fills.indexOf(anchor) + 1)) {
    remaining = clamp(remaining - (fill.metres! - reference.metres!) / 1000 / rate + fill.fuel!.millilitres / 1000);
    reference = fill;
  }
  return Math.floor(clamp(remaining - (latest.metres! - reference.metres!) / 1000 / rate) * rate);
}

export function addMonths(date: string, months: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const start = new Date(Date.UTC(year, month - 1 + months, 1));
  const maxDay = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
  start.setUTCDate(Math.min(day, maxDay));
  return start.toISOString().slice(0, 10);
}

export type ServiceState = 'due' | 'soon' | 'scheduled' | 'unknown' | 'unverified' | 'condition';
export interface ServiceStatus {
  task: Task;
  interval?: Interval;
  status: ServiceState;
  anchor?: Entry;
  dueMetres?: number;
  dueDate?: string;
  dueByKm: boolean;
  progress?: {
    basis: 'distance' | 'time';
    fraction: number;
    remaining: number;
  };
}

const urgency: Record<ServiceState, number> = { due: 0, soon: 1, scheduled: 2, unknown: 3, unverified: 4, condition: 5 };

export function serviceStatuses(vehicle: Vehicle, entries: Entry[], tasks: Task[], today: string): ServiceStatus[] {
  const timeline = ordered(entries.filter(entry => entry.vehicleId === vehicle.id));
  const initial = timeline.find(entry => entry.kind === 'initial');
  const current = odoEntries(timeline).at(-1)?.metres;
  const rules = modelFor(vehicle.modelId)?.serviceRules;
  return tasks.map((task): ServiceStatus => {
    const done = timeline.findLast(entry => entry.kind === 'service' && entry.tasks?.includes(task.id));
    const baseline = timeline.findLast(entry => entry.kind === 'baseline' && entry.tasks?.includes(task.id));
    const anchor = done ?? baseline ?? (vehicle.factoryNew ? initial : undefined);
    const rule = rules?.[task.id];
    const first = !done && !baseline && anchor?.metres != null && rule?.first?.km
      && anchor.metres <= rule.first.km * 1000 ? rule.first : undefined;
    const saved = vehicle.intervals[task.id];
    const interval = saved ?? first ?? rule?.repeat;
    const base = { task, interval, dueByKm:false };
    if (task.conditional) return { ...base, status:'condition' };
    if (!interval) return { ...base, status:'unverified' };
    if (!anchor) return { ...base, status: 'unknown' };
    const dueMetres = interval.km && anchor.metres !== null
      ? (first && !saved ? 0 : anchor.metres) + interval.km * 1000 : undefined;
    const dueDate = interval.months && anchor.date ? addMonths(anchor.date, interval.months) : undefined;
    if (!dueDate && dueMetres === undefined) return { ...base, anchor, status: 'unknown' };
    const dueByKm = dueMetres !== undefined && current != null && current >= dueMetres;
    const days = dueDate ? (Date.parse(dueDate) - Date.parse(today)) / 86400000 : Infinity;
    const metresLeft = dueMetres !== undefined && current != null ? dueMetres - current : Infinity;
    const status = dueByKm || days <= 0 ? 'due' : days <= 7 || metresLeft <= 300000 ? 'soon' : 'scheduled';
    let progress: ServiceStatus['progress'];
    if (dueMetres !== undefined && anchor.metres !== null && Number.isFinite(metresLeft)) {
      progress = progressValue('distance', metresLeft, dueMetres - anchor.metres);
    } else if (dueDate && anchor.date) {
      progress = progressValue('time', days, (Date.parse(dueDate) - Date.parse(anchor.date)) / 86400000);
    }
    return { task, interval, status, dueByKm, anchor, dueDate, dueMetres, progress };
  }).sort((a, b) => urgency[a.status] - urgency[b.status]);
}

function progressValue(basis: 'distance' | 'time', remaining: number, total: number): NonNullable<ServiceStatus['progress']> {
  const fraction = total > 0 ? Math.max(0, Math.min(1, 1 - remaining / total)) : 1;
  return {basis, fraction, remaining:Math.max(0,remaining)};
}
