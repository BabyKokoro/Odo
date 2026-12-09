import { fuelTypes, modelFor, tasks } from './catalog.ts';
import { odoEntries, positiveInteger, validDate } from './domain.ts';
import type { Entry, State, Vehicle } from './types.ts';

export interface Records {
  name: string;
  vehicles: Vehicle[];
  entries: Entry[];
}

export interface DeviceKey {
  id: string;
  secret: string;
}

export interface SyncState extends DeviceKey {
  base: Records;
  revision: number;
}

export function recordsOf(state: State): Records {
  return {name:state.profile?.name ?? '',vehicles:state.vehicles,entries:state.entries};
}

export function applyRecords(state: State, records: Records) {
  const selected=state.profile?.activeVehicleId;
  const active=records.vehicles.some(vehicle=>vehicle.id===selected) ? selected! : records.vehicles[0]?.id ?? '';
  state.profile={name:records.name,activeVehicleId:active};
  state.vehicles=records.vehicles;
  state.entries=records.entries;
}

export function sameRecords(left: unknown, right: unknown) {
  return JSON.stringify(left)===JSON.stringify(right);
}

const identifier=/^[\w-]{1,80}$/;
const taskIds=new Set(tasks.map(task=>task.id));
const editable=new Set(tasks.filter(task=>!task.conditional).map(task=>task.id));
const fuelIds=new Set<string>(fuelTypes.map(fuel=>fuel.id));
const isText=(value: unknown, limit: number): value is string =>
  typeof value==='string' && value.trim().length>0 && value.length<=limit;
const isId=(value: unknown): value is string=>typeof value==='string' && identifier.test(value);
const isObject=(value: unknown): value is Record<string, unknown>=>!!value && typeof value==='object' && !Array.isArray(value);
const fields=(value: Record<string,unknown>,allowed: string[])=>Object.keys(value).every(key=>allowed.includes(key));

export function validateRecords(input: unknown): input is Records {
  if (!isObject(input) || !fields(input,['name','vehicles','entries']) || !isText(input.name,40) || !Array.isArray(input.vehicles) || !input.vehicles.length
    || !Array.isArray(input.entries) || input.vehicles.length>100 || input.entries.length>12000) return false;
  const vehicles=new Set<string>();
  for (const item of input.vehicles) {
    if (!isObject(item) || !fields(item,['id','modelId','label','factoryNew','intervals']) || !isId(item.id) || vehicles.has(item.id) || !isId(item.modelId) || !modelFor(item.modelId)
      || !isText(item.label,64) || typeof item.factoryNew!=='boolean' || !isObject(item.intervals)) return false;
    for (const [key, value] of Object.entries(item.intervals)) {
      if (!editable.has(key) || !isObject(value) || !fields(value,['km','months','sourceRuleId']) || (value.km===undefined && value.months===undefined)
        || (value.km!==undefined && (typeof value.km!=='number' || !positiveInteger(value.km) || value.km>200000))
        || (value.months!==undefined && (typeof value.months!=='number' || !positiveInteger(value.months) || value.months>120))
        || (value.sourceRuleId!==undefined && !isId(value.sourceRuleId))) return false;
    }
    vehicles.add(item.id);
  }
  const entries=new Set<string>();
  const starters=new Map<string,string>();
  const baselines=new Set<string>();
  for (const item of input.entries) {
    if (!isObject(item) || !fields(item,['id','vehicleId','kind','date','time','metres','createdAt','fuel','tasks']) || !isId(item.id) || entries.has(item.id) || !isId(item.vehicleId) || !vehicles.has(item.vehicleId)
      || !['initial','odometer','fuel','service','baseline'].includes(String(item.kind))
      || !Number.isSafeInteger(item.createdAt) || typeof item.time!=='string' || !/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(item.time)
      || (item.date===null ? item.kind!=='baseline' : typeof item.date!=='string' || !validDate(item.date))
      || (item.metres===null ? item.kind!=='baseline' || item.date===null : !Number.isSafeInteger(item.metres) || Number(item.metres)<0 || Number(item.metres)>1000000000)) return false;
    if (item.kind==='initial') {
      if (starters.has(item.vehicleId)) return false;
      starters.set(item.vehicleId,String(item.date));
    }
    if (item.kind==='fuel') {
      const fuel=item.fuel;
      if (!isObject(fuel) || !fields(fuel,['typeId','pricePerLitre','rupiah','millilitres','enteredUnit','full']) || typeof fuel.typeId!=='string' || !fuelIds.has(fuel.typeId)
        || typeof fuel.full!=='boolean' || !['idr','litres'].includes(String(fuel.enteredUnit))
        || ![fuel.pricePerLitre,fuel.rupiah,fuel.millilitres].every(value=>typeof value==='number' && positiveInteger(value))) return false;
    } else if (item.fuel!==undefined) return false;
    if (item.kind==='service' || item.kind==='baseline') {
      if (!Array.isArray(item.tasks) || !item.tasks.length || new Set(item.tasks).size!==item.tasks.length
        || !item.tasks.every(task=>taskIds.has(task))) return false;
      if (item.kind==='baseline') for (const task of item.tasks) {
        const id=item.vehicleId+'/'+String(task);
        if (baselines.has(id)) return false;
        baselines.add(id);
      }
    } else if (item.tasks!==undefined) return false;
    entries.add(item.id);
  }
  if (starters.size!==vehicles.size) return false;
  const readings=new Map<string, number>();
  for (const entry of odoEntries(input.entries as Entry[])) {
    if (entry.date!<starters.get(entry.vehicleId)! || (readings.get(entry.vehicleId) ?? 0)>entry.metres!) return false;
    readings.set(entry.vehicleId,entry.metres!);
  }
  return true;
}

interface Identified {id: string}

export function reconcile(base: Records, local: Records, remote: Records): Records | undefined {
  let conflict=false;
  function choose<T>(before: T, ours: T, theirs: T): T {
    if (sameRecords(ours,before)) return theirs;
    if (sameRecords(theirs,before) || sameRecords(ours,theirs)) return ours;
    conflict=true;
    return theirs;
  }
  function mergeItems<T extends Identified>(
    before: T[], ours: T[], theirs: T[], merge: (a: T|undefined,b: T|undefined,c: T|undefined)=>T|undefined,
  ): T[] {
    const oldMap=new Map(before.map(item=>[item.id,item]));
    const newMap=new Map(ours.map(item=>[item.id,item]));
    const remoteMap=new Map(theirs.map(item=>[item.id,item]));
    const ids=new Set([...remoteMap.keys(),...newMap.keys()]);
    return [...ids].flatMap(id=>{
      const item=merge(oldMap.get(id),newMap.get(id),remoteMap.get(id));
      return item ? [item] : [];
    });
  }
  const vehicles=mergeItems(base.vehicles,local.vehicles,remote.vehicles,(before,ours,theirs)=>{
    if (!before || !ours || !theirs) return choose(before,ours,theirs);
    const keys=new Set([...Object.keys(theirs.intervals),...Object.keys(ours.intervals)]);
    const intervals=Object.fromEntries([...keys].flatMap(key=>{
      const rule=choose(before.intervals[key],ours.intervals[key],theirs.intervals[key]);
      return rule ? [[key,rule]] : [];
    }));
    return {...theirs,intervals};
  });
  const next={
    name:choose(base.name,local.name,remote.name),
    vehicles,
    entries:mergeItems(base.entries,local.entries,remote.entries,choose),
  };
  return !conflict && validateRecords(next) ? next : undefined;
}
