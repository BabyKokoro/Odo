import { buildPushPayload } from '@block65/webcrypto-web-push';
import type { PushSubscription } from '@block65/webcrypto-web-push';
import { tasks } from '../src/catalog.ts';
import { clearExpiredSync, handleSync } from './sync.ts';

type Value = string | number | null;
interface Statement {
  bind(...values: Value[]): Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{results:T[]}>;
  run(): Promise<unknown>;
}
export interface Database {
  prepare(sql: string): Statement;
  batch(statements: Statement[]): Promise<unknown>;
}
export interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  NOTIFICATIONS?: Database;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
}

const permittedOrigins=new Set([
  'https://fcm.googleapis.com','https://updates.push.services.mozilla.com',
  'https://web.push.apple.com','https://wns2-db5p.notify.windows.com',
]);
const taskIndex=new Map(tasks.map(task=>[task.id,task]));
const unsigned=/^[A-Za-z0-9_-]+$/;
const sha=/^[0-9a-f]{64}$/;
const deviceId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const payloadSize=64000;
const noStore={'cache-control':'no-store','x-content-type-options':'nosniff'};
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:noStore});

interface Job { id:string; due:number; task:string }
interface Changes {
  revision:number;
  locale:'id'|'en';
  subscription:PushSubscription|null;
  jobs:Job[];
}

function subscriptionFrom(value: unknown): PushSubscription | null | undefined {
  if (value===null) return null;
  if (typeof value!=='object' || !value) return;
  const subscription=value as Partial<PushSubscription>;
  if (typeof subscription.endpoint!=='string' || subscription.endpoint.length>2048) return;
  try {
    const endpoint=new URL(subscription.endpoint);
    if (!permittedOrigins.has(endpoint.origin) || endpoint.username || endpoint.password || endpoint.hash) return;
  } catch { return; }
  const {auth,p256dh}=subscription.keys ?? {};
  if (!auth || !p256dh || auth.length!==22 || p256dh.length!==87 || !unsigned.test(auth) || !unsigned.test(p256dh)) return;
  return {endpoint:subscription.endpoint,expirationTime:null,keys:{auth,p256dh}};
}

export function changesFrom(value: unknown): Changes | undefined {
  if (!value || typeof value!=='object') return;
  const request=value as Partial<Changes>;
  if (!Number.isSafeInteger(request.revision) || request.revision!<1 || request.revision!>2147483647
    || (request.locale!=='id' && request.locale!=='en') || !Array.isArray(request.jobs) || request.jobs.length>300) return;
  const subscription=subscriptionFrom(request.subscription);
  if (subscription===undefined || (!subscription && request.jobs.length)) return;
  const seen=new Set<string>();
  const jobs:Job[]=[];
  for(const job of request.jobs) {
    if (!job || typeof job!=='object' || typeof job.id!=='string' || !sha.test(job.id) || seen.has(job.id)
      || !taskIndex.has(job.task) || !Number.isSafeInteger(job.due) || job.due<0 || job.due>Date.now()+11*366*86400000) return;
    seen.add(job.id);
    jobs.push({id:job.id,due:job.due,task:job.task});
  }
  return {revision:request.revision!,locale:request.locale,subscription,jobs};
}

async function digest(value:string): Promise<string> {
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
}

function ready(env:Env) {
  return Boolean(env.NOTIFICATIONS && env.VAPID_PRIVATE_KEY && env.VAPID_PUBLIC_KEY && env.VAPID_SUBJECT);
}

async function parseBody(request:Request) {
  const reader=request.body?.getReader();
  if (!reader) return;
  const decoder=new TextDecoder();
  let size=0;
  let body='';
  try {
    while(true) {
      const result=await reader.read();
      if (result.done) break;
      size+=result.value.length;
      if(size>payloadSize) {
        await reader.cancel();
        return;
      }
      body+=decoder.decode(result.value,{stream:true});
    }
    return changesFrom(JSON.parse(body+decoder.decode()));
  } catch { return; }
}

async function updateInstallation(request:Request,db:Database,id:string) {
  const secret=request.headers.get('authorization')?.match(/^Bearer ([0-9a-f]{64})$/)?.[1];
  if (!secret) return json({error:'unauthorized'},401);
  const changes=await parseBody(request);
  if (!changes) return json({error:'invalid_request'},400);
  const hash=await digest(secret);
  const changeKey=await digest(JSON.stringify(changes));
  const existing=await db.prepare('SELECT credential_hash FROM installations WHERE id = ?').bind(id).first<{cred?:string; credential_hash:string}>();
  if (existing && existing.credential_hash!==hash) return json({error:'unauthorized'},401);
  const sub=changes.subscription;
  const jobJson=JSON.stringify(changes.jobs);
  await db.batch([
    db.prepare(
      'INSERT INTO installations(id,credential_hash,revision,change_key,locale,endpoint,p256dh,auth) VALUES(?,?,?,?,?,?,?,?)'
      +' ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,change_key=excluded.change_key,locale=excluded.locale,'
      +' endpoint=excluded.endpoint,p256dh=excluded.p256dh,auth=excluded.auth'
      +' WHERE installations.credential_hash=excluded.credential_hash AND excluded.revision>installations.revision',
    ).bind(id,hash,changes.revision,changeKey,changes.locale,sub?.endpoint ?? null,sub?.keys.p256dh ?? null,sub?.keys.auth ?? null),
    db.prepare(
      'DELETE FROM reminders WHERE installation_id=? AND sent_at IS NULL'
      +' AND id NOT IN (SELECT json_extract(value,\'$.id\') FROM json_each(?))'
      +' AND EXISTS(SELECT 1 FROM installations WHERE id=? AND revision=? AND change_key=? AND credential_hash=?)',
    ).bind(id,jobJson,id,changes.revision,changeKey,hash),
    db.prepare(
      'INSERT INTO reminders (installation_id,id,due,task)'
      +' SELECT i.id,json_extract(j.value,\'$.id\'),json_extract(j.value,\'$.due\'),json_extract(j.value,\'$.task\')'
      +' FROM installations i, json_each(?) j WHERE i.id=? AND i.revision=? AND i.change_key=? AND i.credential_hash=?'
      +' ON CONFLICT(installation_id,id) DO UPDATE SET due=excluded.due,task=excluded.task,attempts=CASE WHEN reminders.due=excluded.due THEN reminders.attempts ELSE 0 END,'
      +' next_attempt=CASE WHEN reminders.due=excluded.due THEN reminders.next_attempt ELSE 0 END'
      +' WHERE reminders.sent_at IS NULL',
    ).bind(jobJson,id,changes.revision,changeKey,hash),
  ]);
  const result=await db.prepare('SELECT revision,credential_hash,change_key FROM installations WHERE id=?').bind(id)
    .first<{revision:number;credential_hash:string;change_key:string}>();
  if (!result || result.credential_hash!==hash) return json({error:'unauthorized'},401);
  if (result.revision!==changes.revision || result.change_key!==changeKey) return json({error:'stale_revision',revision:result.revision},409);
  return json({revision:result.revision});
}

interface StoredJob {
  id:string;
  installation_id:string;
  task:string;
  endpoint:string;
  p256dh:string;
  auth:string;
  locale:'id'|'en';
  attempts:number;
}
export async function processDue(env:Env, now=Date.now(), deliver=sendWebPush) {
  if (!ready(env)) return;
  const db=env.NOTIFICATIONS!;
  const list=await db.prepare(
    'SELECT r.id,r.installation_id,r.task,r.attempts,i.endpoint,i.p256dh,i.auth,i.locale FROM reminders r'
    +' JOIN installations i ON i.id=r.installation_id WHERE i.endpoint IS NOT NULL AND r.sent_at IS NULL'
    +' AND r.due<=? AND r.next_attempt<=? AND r.locked_until<=? AND r.attempts<8 ORDER BY r.due LIMIT 12',
  ).bind(now,now,now).all<StoredJob>();
  for (const job of list.results) {
    const lease=now+120000;
    const claimed=await db.prepare(
      'UPDATE reminders SET locked_until=? WHERE installation_id=? AND id=? AND locked_until<=? AND due<=?'
      +' AND next_attempt<=? AND sent_at IS NULL RETURNING id',
    ).bind(lease,job.installation_id,job.id,now,now,now).first<{id:string}>();
    if (!claimed) continue;
    let status: number | undefined;
    try { status=await deliver(env,job); } catch { /* Count a failed attempt when no provider response is received. */ }
    const delivered=status!==undefined && status>=200 && status<300;
    if (!delivered) {
      console.warn('odo_push_delivery_failed', { status: status ?? null, attempt: job.attempts + 1 });
    }
    if (delivered) {
      await db.prepare('UPDATE reminders SET sent_at=?,locked_until=0 WHERE installation_id=? AND id=? AND locked_until=?')
        .bind(now,job.installation_id,job.id,lease).run();
    } else if (status===404 || status===410) {
      await db.batch([
        db.prepare('DELETE FROM reminders WHERE installation_id=? AND EXISTS(SELECT 1 FROM installations WHERE id=? AND endpoint=?)')
          .bind(job.installation_id,job.installation_id,job.endpoint),
        db.prepare('UPDATE installations SET endpoint=NULL,p256dh=NULL,auth=NULL WHERE id=? AND endpoint=?')
          .bind(job.installation_id,job.endpoint),
      ]);
    } else {
      await db.prepare('UPDATE reminders SET attempts=attempts+1,next_attempt=?,locked_until=0 WHERE installation_id=? AND id=? AND locked_until=?')
        .bind(now+Math.min(60,5*2**job.attempts)*60000,job.installation_id,job.id,lease).run();
    }
  }
}

async function sendWebPush(env:Env,job:StoredJob) {
  const task=taskIndex.get(job.task);
  const subscription=subscriptionFrom({endpoint:job.endpoint,keys:{p256dh:job.p256dh,auth:job.auth}});
  if (!task || !subscription) return 410;
  const title=job.locale==='id'?'Waktunya '+task.idName.toLowerCase()+'!':'Service due: '+task.enName;
  const body=job.locale==='id'?'Buka Odo untuk melihat jadwal servis.':'Open Odo to see the service schedule.';
  const payload=await buildPushPayload({data:{id:job.id,title,body},options:{ttl:86400,topic:job.id.slice(0,32)}},subscription,{
    publicKey:env.VAPID_PUBLIC_KEY,privateKey:env.VAPID_PRIVATE_KEY,subject:env.VAPID_SUBJECT,
  });
  const response=await fetch(subscription.endpoint,{
    method:payload.method,headers:payload.headers,body:Uint8Array.from(payload.body),
    redirect:'manual',signal:AbortSignal.timeout(8000),
  });
  return response.status;
}

export default {
  async fetch(request:Request,env:Env):Promise<Response> {
    const path=new URL(request.url).pathname;
    if (!path.startsWith('/api/')) {
      const asset=await env.ASSETS.fetch(request);
      const headers=new Headers(asset.headers);
      headers.set('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'");
      headers.set('Permissions-Policy','camera=(self), microphone=()');
      return new Response(asset.body,{status:asset.status,statusText:asset.statusText,headers});
    }
    if (path.startsWith('/api/sync/')) {
      if (!env.NOTIFICATIONS) return json({error:'sync_unconfigured'},503);
      try { return await handleSync(request,env.NOTIFICATIONS); }
      catch { return json({error:'service_unavailable'},503); }
    }
    if (path==='/api/push/config' && request.method==='GET') {
      return ready(env) ? json({publicKey:env.VAPID_PUBLIC_KEY}) : json({error:'push_unconfigured'},503);
    }
    const id=path.slice('/api/push/installations/'.length);
    if (!path.startsWith('/api/push/installations/') || !deviceId.test(id) || request.method!=='PUT') return json({error:'not_found'},404);
    if (!ready(env)) return json({error:'push_unconfigured'},503);
    const origin=request.headers.get('origin');
    if (origin && origin!==new URL(request.url).origin) return json({error:'invalid_origin'},403);
    try { return await updateInstallation(request,env.NOTIFICATIONS!,id); }
    catch { return json({error:'service_unavailable'},503); }
  },
  async scheduled(_controller:unknown,env:Env) {
    await processDue(env);
    if (env.NOTIFICATIONS) await clearExpiredSync(env.NOTIFICATIONS).catch(()=>undefined);
  },
};
