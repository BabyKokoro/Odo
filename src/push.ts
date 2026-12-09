import { tasks } from './catalog.ts';
import { localDate, odoEntries, serviceStatuses } from './domain.ts';
import { readState, updateState } from './store.ts';
import { runSync, syncView } from './sync.ts';
import type { State } from './types.ts';
import type { PushView } from './ui.ts';

let publicKey = '';
let pending = false;
let activeTask: Promise<void> | undefined;
let needsRefresh = false;

function supported() {
  return 'Notification' in globalThis && 'PushManager' in globalThis && 'serviceWorker' in navigator;
}

export function pushView(state: State): PushView {
  if (!supported()) return 'unavailable';
  if (Notification.permission === 'denied') return 'denied';
  if (!publicKey) return 'unavailable';
  if (!state.push?.enabled) return 'off';
  return pending || !navigator.onLine || state.push.acknowledgedRevision !== state.push.revision ? 'waiting' : 'on';
}

export async function preparePush() {
  if (!supported() || !navigator.onLine) return;
  try {
    const response = await fetch('/api/push/config',{ cache:'no-store' });
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return;
    const result = await response.json() as { publicKey?: string };
    if (result.publicKey && /^[A-Za-z0-9_-]{87}$/.test(result.publicKey)) publicKey=result.publicKey;
  } catch { /* The app is still usable offline. */ }
}

export async function enablePush(): Promise<'on' | 'denied' | 'unavailable'> {
  if (!supported() || !publicKey) return 'unavailable';
  try {
    if (await Notification.requestPermission() !== 'granted') return 'denied';
    const registration=await navigator.serviceWorker.ready;
    const applicationServerKey=Uint8Array.from(atob(publicKey.replace(/-/g,'+').replace(/_/g,'/')+'='), value=>value.charCodeAt(0));
    const subscription=await registration.pushManager.getSubscription()
      ?? await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey});
    if (!subscription) return 'unavailable';
    await updateState(state=>{
      const previous=state.push;
      state.push=previous ? { ...previous,enabled:true,fingerprint:'' } : {
        enabled:true,id:crypto.randomUUID(),credential:Array.from(crypto.getRandomValues(new Uint8Array(32)),byte=>byte.toString(16).padStart(2,'0')).join(''),
        revision:0,fingerprint:'',acknowledgedRevision:-1,
      };
    });
    return 'on';
  } catch {
    return 'unavailable';
  }
}

export async function disablePush() {
  await updateState(state=>{
    if (state.push) {
      state.push.enabled=false;
      state.push.fingerprint='';
    }
  });
  if (!supported()) return;
  const registration=await navigator.serviceWorker.getRegistration();
  const subscription=await registration?.pushManager.getSubscription();
  await subscription?.unsubscribe().catch(()=>false);
}

async function hash(value: string) {
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
}

async function buildJobs(state: State) {
  const jobs: {id:string; due:number; task:string}[]=[];
  for (const vehicle of state.vehicles) {
    const entries=state.entries.filter(entry=>entry.vehicleId===vehicle.id);
    const odometers=odoEntries(entries);
    const scheduled=serviceStatuses(vehicle,entries,tasks,localDate());
    for (const status of scheduled) {
      if (!status.anchor) continue;
      const dueDate=status.dueDate ? new Date(status.dueDate+'T08:00:00').getTime() : Infinity;
      const crossed=status.dueByKm ? odometers.find(entry=>entry.metres!>=status.dueMetres!) : undefined;
      const dueByKm=crossed?.date ? new Date(crossed.date+'T'+crossed.time).getTime() : Infinity;
      const due=Math.min(dueDate,dueByKm);
      if (!Number.isFinite(due)) continue;
      jobs.push({ id:await hash([vehicle.id,status.task.id,status.anchor.id].join('/')),due,task:status.task.id });
    }
  }
  return jobs.sort((a,b)=>a.id.localeCompare(b.id));
}

async function sync() {
  let state=await readState();
  if (!state.push || !navigator.onLine || !supported()) return;
  if (state.sync) {
    const id=state.sync.id;
    await runSync();
    state=await readState();
    if (state.sync?.id!==id || state.sync.erasing || !state.push || syncView.status==='error') return;
  }
  if (!publicKey) await preparePush();
  if (!publicKey) return;
  const registration=await navigator.serviceWorker.getRegistration();
  const subscription=state.push.enabled && Notification.permission==='granted'
    ? await registration?.pushManager.getSubscription() : undefined;
  const body={ locale:state.locale, subscription:subscription?.toJSON() ?? null, jobs:subscription ? await buildJobs(state) : [] };
  const fingerprint=await hash(JSON.stringify(body));
  if (state.push.fingerprint===fingerprint && state.push.revision===state.push.acknowledgedRevision) {pending=false;return;}
  const prepared=await updateState(latest=>{
    if (latest.push && latest.push.id===state.push!.id && latest.push.enabled===state.push!.enabled && latest.push.fingerprint!==fingerprint) {
      latest.push.revision+=1;
      latest.push.fingerprint=fingerprint;
    }
  });
  const push=prepared.push;
  if (!push || push.fingerprint!==fingerprint) return;
  pending=true;
  const response=await fetch('/api/push/installations/'+push.id,{
    method:'PUT',headers:{'content-type':'application/json','authorization':'Bearer '+push.credential},
    body:JSON.stringify({...body,revision:push.revision}),
  });
  if (!response.ok) return;
  await updateState(latest=>{
    if (latest.push?.id===push.id && latest.push.revision===push.revision) {
      latest.push.acknowledgedRevision=push.revision;
    }
  });
  pending=false;
  if (state.sync) void runSync();
}

export function refreshPush(): Promise<void> {
  needsRefresh=true;
  if (!activeTask) {
    activeTask=(async()=>{
      while(needsRefresh) {
        needsRefresh=false;
        await sync().catch(()=>{pending=true;});
      }
    })().finally(()=>{activeTask=undefined;});
  }
  return activeTask;
}
