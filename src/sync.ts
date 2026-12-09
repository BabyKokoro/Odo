import { applyRecords, reconcile, recordsOf, sameRecords, validateRecords } from './sync-data.ts';
import type { DeviceKey, Records } from './sync-data.ts';
import { readState, updateState } from './store.ts';

interface Snapshot {
  records: Records;
  revision: number;
  devices: {id:string;label:string}[];
}

export interface SyncView {
  status: 'idle'|'working'|'ready'|'conflict'|'error';
  devices: Snapshot['devices'];
  invite?: {code:string;expires:number;image:string};
  confirmation?: {code:string;label:string};
  recovery?: string;
}

export const syncView: SyncView={status:'idle',devices:[]};
export const syncChannel=typeof BroadcastChannel==='undefined' ? undefined : new BroadcastChannel('odo-data');
const activeId=(state:Awaited<ReturnType<typeof readState>>)=>state.sync?.id;
const secret=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),byte=>byte.toString(16).padStart(2,'0')).join('');
const key=(): DeviceKey=>({id:crypto.randomUUID(),secret:secret()});
let inviteKey: DeviceKey|undefined;
let active: Promise<boolean>|undefined;
let lastPushLink='';

export class SyncError extends Error {
  constructor(readonly code: string) { super(code); }
}

function localLabel() {
  return /Android|iPhone/i.test(navigator.userAgent) ? 'HP · Browser' : 'Laptop · Browser';
}

async function api<T>(path: string, device: DeviceKey, body?: object): Promise<T> {
  const response=await fetch('/api/sync/'+path,{
    method:body ? 'POST' : 'GET',
    headers:{authorization:'Bearer '+device.id+'.'+device.secret,...(body ? {'content-type':'application/json'} : {})},
    body:body ? JSON.stringify(body) : undefined,
    cache:'no-store',
    signal:AbortSignal.timeout(12000),
  });
  const data=await response.json().catch(()=>({error:'unavailable'}));
  if (!response.ok) throw new SyncError(data.error ?? 'unavailable');
  return data;
}

function requireOnline() {
  if (!navigator.onLine) throw new SyncError('offline');
}

export function hasLocalHistory(state: Awaited<ReturnType<typeof readState>>) {
  return state.vehicles.length>0 || state.entries.length>0 || !!state.sync;
}

function requireEmpty(state: Awaited<ReturnType<typeof readState>>) {
  if (hasLocalHistory(state)) throw new SyncError('local_history');
}

function check(snapshot: Snapshot) {
  if (!validateRecords(snapshot.records) || !Number.isSafeInteger(snapshot.revision)) throw new SyncError('unavailable');
  return snapshot;
}

async function attach(device: DeviceKey, incoming: Snapshot, generation: string|undefined) {
  check(incoming);
  try {
    await updateState(draft=>{
      requireEmpty(draft);
      if (draft.generation!==generation) throw new SyncError('conflict');
      applyRecords(draft,incoming.records);
      draft.sync={...device,base:structuredClone(incoming.records),revision:incoming.revision};
    });
  } catch (error) {
    await api('leave',device,{confirm:'HAPUS'}).catch(()=>undefined);
    throw error;
  }
  syncView.status='ready';
  syncView.devices=incoming.devices;
  syncChannel?.postMessage('changed');
}

export async function createSpace() {
  requireOnline();
  const before=await readState();
  if (before.sync) return;
  const initial=recordsOf(before);
  if (!validateRecords(initial)) throw new SyncError('invalid_records');
  const prepared=await updateState(draft=>{
    if (draft.generation!==before.generation || draft.sync) throw new SyncError('conflict');
    draft.activation ??= {...key(),recovery:secret()};
  });
  const seed=prepared.activation!;
  const result=check(await api<Snapshot>('create',seed,{records:initial,label:localLabel(),recovery:seed.recovery}));
  let accepted=false;
  await updateState(draft=>{
    if (draft.generation!==before.generation || draft.sync || !draft.vehicles.some(vehicle=>initial.vehicles.some(old=>old.id===vehicle.id))) return;
    draft.sync={id:seed.id,secret:seed.secret,base:result.records,revision:result.revision};
    draft.recoveryToSave=seed.recovery;
    delete draft.activation;
    accepted=true;
  });
  if (!accepted) {
    await api('erase',seed,{confirm:'HAPUS'}).catch(()=>undefined);
    throw new SyncError('conflict');
  }
  loadRecovery(seed.recovery);
  syncView.devices=result.devices;
  syncView.status='ready';
  syncChannel?.postMessage('changed');
}

export function loadRecovery(value?: string) {
  syncView.recovery=value?.match(/.{8}/g)?.join('-').toUpperCase();
}

export async function acknowledgeRecovery() {
  await updateState(draft=>{delete draft.recoveryToSave;});
  loadRecovery();
}

export async function createInvite() {
  requireOnline();
  requireEmpty(await readState());
  const device=key();
  const invite=await api<{invite:string;expires:number}>('invite',device,{label:localLabel()});
  const {toDataURL}=await import('qrcode');
  syncView.invite={code:invite.invite,expires:invite.expires,image:await toDataURL('odo:'+invite.invite,{width:224,margin:4})};
  inviteKey=device;
}

export async function collectInvite() {
  if (!inviteKey || !syncView.invite) return false;
  if (Date.now()>=syncView.invite.expires) throw new SyncError('expired');
  requireOnline();
  const before=await readState();
  requireEmpty(before);
  const device=inviteKey;
  const result=await api<Snapshot | {waiting:true}>('take',device,{});
  if ('waiting' in result) return false;
  if (inviteKey?.id!==device.id) {
    await api('leave',device,{confirm:'HAPUS'}).catch(()=>undefined);
    return false;
  }
  await attach(device,result,before.generation);
  cancelInvite();
  return true;
}

export function cancelInvite() {
  inviteKey=undefined;
  syncView.invite=undefined;
}

export async function inspectInvite(input: string) {
  requireOnline();
  const device=(await readState()).sync;
  if (!device) throw new SyncError('not_connected');
  const code=input.trim().replace(/^odo:/i,'').toLowerCase();
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(code)) throw new SyncError('invalid_invite');
  const result=await api<{label:string}>('inspect',device,{invite:code});
  syncView.confirmation={code,label:result.label};
}

export async function approveInvite() {
  const device=(await readState()).sync;
  const confirmation=syncView.confirmation;
  if (!device || !confirmation) throw new SyncError('expired');
  await api('approve',device,{invite:confirmation.code});
  syncView.confirmation=undefined;
}

export async function restoreSpace(input: string) {
  requireOnline();
  const before=await readState();
  requireEmpty(before);
  const recovery=input.trim().replace(/[\s-]/g,'').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(recovery)) throw new SyncError('invalid_code');
  const device=key();
  const result=await api<Snapshot>('restore',device,{recovery,label:localLabel()});
  await attach(device,result,before.generation);
}

async function unsubscribe() {
  if (!('serviceWorker' in navigator)) return;
  const registration=await navigator.serviceWorker.getRegistration().catch(()=>undefined);
  const subscription=await registration?.pushManager.getSubscription().catch(()=>undefined);
  await subscription?.unsubscribe().catch(()=>false);
}

function pushKey(state: Awaited<ReturnType<typeof readState>>): DeviceKey|undefined {
  return state.push && {id:state.push.id,secret:state.push.credential};
}

async function clearLocal(expected: string|undefined, leave: boolean) {
  let cleared=false;
  await updateState(draft=>{
    if (activeId(draft)!==expected) return;
    const push=pushKey(draft);
    const pending=draft.disconnect ?? [];
    if (draft.sync && leave) pending.push({kind:'leave',device:{id:draft.sync.id,secret:draft.sync.secret}});
    if (push) pending.push({kind:'retire-push',device:push});
    draft.disconnect=pending;
    delete draft.profile;
    delete draft.activation;
    delete draft.recoveryToSave;
    delete draft.sync;
    delete draft.push;
    draft.vehicles=[];
    draft.entries=[];
    draft.generation=crypto.randomUUID();
    cleared=true;
  });
  if (!cleared) return false;
  cancelInvite();
  syncView.recovery=undefined;
  syncView.confirmation=undefined;
  syncView.devices=[];
  syncView.status='idle';
  syncChannel?.postMessage('cleared');
  await unsubscribe();
  return true;
}

async function flushDisconnect() {
  const state=await readState();
  for (const task of state.disconnect ?? []) {
    try {
      await api(task.kind,task.device,{confirm:'HAPUS'});
    } catch (error) {
      if (!(error instanceof SyncError && error.code==='erased')) continue;
    }
    await updateState(draft=>{
      draft.disconnect=draft.disconnect?.filter(item=>item.kind!==task.kind || item.device.id!==task.device.id);
    });
  }
}

export async function eraseData(scope: 'local'|'all', confirmation: string) {
  if (confirmation!=='HAPUS') throw new SyncError('confirmation_required');
  const state=await readState();
  if (scope==='local') {
    await clearLocal(activeId(state),true);
    if (navigator.onLine) void runSync();
    return;
  }
  requireOnline();
  if (!state.sync) throw new SyncError('not_connected');
  await updateState(draft=>{
    if (draft.sync?.id===state.sync!.id) draft.sync.erasing=true;
  });
  const result=await api<{erased:boolean}>('erase',state.sync,{confirm:confirmation});
  if (result.erased) await clearLocal(state.sync.id,false);
}

async function performSync() {
  if (!navigator.onLine) return false;
  await flushDisconnect();
  const before=await readState();
  const device=before.sync;
  if (!device) return false;
  try {
    if (device.erasing) {
      const erased=await api<{erased:boolean}>('erase',device,{confirm:'HAPUS'});
      return erased.erased && await clearLocal(device.id,false);
    }
    const local=recordsOf(before);
    const remote=check(await api<Snapshot>('state',device));
    const candidate=reconcile(device.base,local,remote.records);
    syncView.devices=remote.devices;
    if (!candidate) {
      syncView.status='conflict';
      return false;
    }
    const acknowledged=sameRecords(candidate,remote.records) ? remote
      : check(await api<Snapshot>('write',device,{revision:remote.revision,records:candidate}));
    let changed=false;
    let conflict=false;
    await updateState(draft=>{
      if (draft.sync?.id!==device.id || draft.sync.erasing || draft.sync.revision>acknowledged.revision) return;
      const current=recordsOf(draft);
      const applied=reconcile(local,current,acknowledged.records);
      if (!applied) {
        conflict=true;
        return;
      }
      changed=!sameRecords(current,applied);
      if (changed) applyRecords(draft,applied);
      draft.sync={...device,base:structuredClone(acknowledged.records),revision:acknowledged.revision};
    });
    syncView.status=conflict ? 'conflict' : 'ready';
    if (changed) syncChannel?.postMessage('changed');
    const push=pushKey(before);
    if (push && lastPushLink!==device.id+push.id) {
      await api('link-push',device,{push}).then(()=>{lastPushLink=device.id+push.id;}).catch(()=>undefined);
    }
    return changed;
  } catch (error) {
    if (error instanceof SyncError && error.code==='erased') return clearLocal(device.id,false);
    syncView.status=error instanceof SyncError && error.code==='conflict' ? 'working' : 'error';
    return false;
  }
}

export function runSync() {
  active ??= performSync().catch(()=>false).finally(()=>{active=undefined;});
  return active;
}
