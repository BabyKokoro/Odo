import { validateRecords } from '../src/sync-data.ts';
import type { DeviceKey } from '../src/sync-data.ts';
import type { Database } from './index.ts';

const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const secretPattern=/^[0-9a-f]{64}$/;
const maximumBody=1_200_000;
const response=(body: unknown,status=200)=>Response.json(body,{
  status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'},
});
const error=(code: string,status: number)=>response({error:code},status);

interface SpaceRow {
  id: string;
  records: string;
  revision: number;
}

async function hash(text: string) {
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
}

function credentials(request: Request): DeviceKey|undefined {
  const [id,secret]=request.headers.get('authorization')?.replace(/^Bearer /,'').split('.') ?? [];
  if (id && secret && uuid.test(id) && secretPattern.test(secret)) return {id,secret};
}

async function readBody(request: Request) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) return;
  const reader=request.body?.getReader();
  if (!reader) return;
  let size=0;
  let body='';
  const decoder=new TextDecoder();
  while (true) {
    const chunk=await reader.read();
    if (chunk.done) break;
    size+=chunk.value.byteLength;
    if (size>maximumBody) {
      await reader.cancel();
      return;
    }
    body+=decoder.decode(chunk.value,{stream:true});
  }
  try {
    const value=JSON.parse(body+decoder.decode()) as Record<string,unknown>;
    if (value && typeof value==='object' && !Array.isArray(value)) return value;
  } catch { /* The caller handles invalid JSON. */ }
}

function labelOf(value: unknown) {
  return typeof value==='string' && value.trim() ? value.trim().slice(0,64) : 'Odo';
}

async function spaceFor(db: Database, id: string, credential: string) {
  return db.prepare('SELECT s.* FROM sync_spaces s JOIN sync_devices d ON d.space_id=s.id WHERE d.id=? AND d.credential_hash=?')
    .bind(id,credential).first<SpaceRow>();
}

async function dataFor(db: Database, room: SpaceRow) {
  const devices=await db.prepare('SELECT id,label FROM sync_devices WHERE space_id=? ORDER BY label,id LIMIT 30')
    .bind(room.id).all<{id:string;label:string}>();
  return {records:JSON.parse(room.records),revision:room.revision,devices:devices.results};
}

async function rateLimit(db: Database, route: string, request: Request) {
  const interval=Math.floor(Date.now()/60000);
  const bucket=await hash([route,interval,request.headers.get('cf-connecting-ip') ?? 'local'].join('/'));
  const result=await db.prepare(
    'INSERT INTO sync_attempts(bucket,expires,count) VALUES(?,?,1) '
    +'ON CONFLICT(bucket) DO UPDATE SET count=count+1 WHERE count<25 RETURNING count',
  ).bind(bucket,(interval+2)*60000).first<{count:number}>();
  return !!result;
}

export async function clearExpiredSync(db: Database) {
  await db.batch([
    db.prepare('DELETE FROM sync_invites WHERE expires<?').bind(Date.now()),
    db.prepare('DELETE FROM sync_attempts WHERE expires<?').bind(Date.now()),
  ]);
}

export async function handleSync(request: Request, db: Database) {
  const url=new URL(request.url);
  if (request.headers.get('origin') && request.headers.get('origin')!==url.origin) return error('invalid_origin',403);
  const route=url.pathname.slice('/api/sync/'.length);
  const key=credentials(request);
  if (!key) return error('unauthorized',401);
  if (request.method!=='POST' && !(request.method==='GET' && route==='state')) return error('not_found',404);
  const proof=await hash(key.secret);
  const body=request.method==='POST' ? await readBody(request) : {};
  if (!body) return error('invalid_request',400);
  const room=await spaceFor(db,key.id,proof);
  const erased=await db.prepare('SELECT id FROM sync_erased_devices WHERE id=? AND credential_hash=?')
    .bind(key.id,proof).first<{id:string}>();
  if (erased) return route==='erase' ? response({erased:true}) : error('erased',410);

  if (['create','invite','restore','retire-push'].includes(route) && !await rateLimit(db,route,request)) {
    return error('try_later',429);
  }

  if (route==='retire-push') {
    await db.batch([
      db.prepare('INSERT OR IGNORE INTO sync_retired_push(id) SELECT id FROM installations WHERE id=? AND credential_hash=?')
        .bind(key.id,proof),
      db.prepare('DELETE FROM installations WHERE id=? AND credential_hash=?').bind(key.id,proof),
    ]);
    return response({retired:true});
  }

  if (route==='create') {
    if (room?.id===key.id) return response(await dataFor(db,room));
    const recovery=body.recovery;
    if (room || typeof recovery!=='string' || !secretPattern.test(recovery) || !validateRecords(body.records)) {
      return error('invalid_records',400);
    }
    await db.batch([
      db.prepare('INSERT INTO sync_spaces(id,records,recovery_hash,revision) VALUES(?,?,?,1)')
        .bind(key.id,JSON.stringify(body.records),await hash(recovery)),
      db.prepare('INSERT INTO sync_devices(id,space_id,credential_hash,label) VALUES(?,?,?,?)')
        .bind(key.id,key.id,proof,labelOf(body.label)),
    ]);
    const created=await spaceFor(db,key.id,proof);
    return created ? response(await dataFor(db,created),201) : error('retry',409);
  }

  if (route==='invite') {
    if (room) return error('already_connected',409);
    const expires=Date.now()+5*60_000;
    await db.prepare('INSERT INTO sync_invites(id, proof_hash, label,expires,device_id) VALUES(?,?,?,?,?)')
      .bind(key.id,proof,labelOf(body.label),expires,key.id).run();
    return response({invite:key.id,expires},201);
  }

  if (route==='restore') {
    if (room) return response(await dataFor(db,room));
    const recovery=body.recovery;
    if (typeof recovery!=='string' || !secretPattern.test(recovery)) return error('invalid_code',400);
    await db.prepare(
      'INSERT OR IGNORE INTO sync_devices(id,space_id,credential_hash,label) '
      +'SELECT ?,id,?,? FROM sync_spaces WHERE recovery_hash=? '
      +'AND (SELECT count(*) FROM sync_devices WHERE space_id=sync_spaces.id)<30',
    ).bind(key.id,proof,labelOf(body.label),await hash(recovery)).run();
    const restored=await spaceFor(db,key.id,proof);
    return restored ? response(await dataFor(db,restored)) : error('invalid_code',404);
  }

  if (route==='take') {
    const now=Date.now();
    if (room) return response(await dataFor(db,room));
    const invite=await db.prepare('SELECT space_id,label FROM sync_invites WHERE id=? AND proof_hash=? AND expires>? AND consumed IS NULL')
      .bind(key.id,proof,now).first<{space_id:string|null;label:string}>();
    if (!invite) return error('expired',404);
    if (!invite.space_id) return response({waiting:true},202);
    await db.batch([
      db.prepare(
        'INSERT OR IGNORE INTO sync_devices(id,space_id,credential_hash,label) '
        +'SELECT id,space_id,proof_hash,label FROM sync_invites WHERE id=? AND proof_hash=? AND expires>? AND consumed IS NULL '
        +'AND (SELECT count(*) FROM sync_devices WHERE space_id=sync_invites.space_id)<30',
      ).bind(key.id,proof,now),
      db.prepare('UPDATE sync_invites SET consumed=? WHERE id=? AND proof_hash=? AND EXISTS(SELECT 1 FROM sync_devices WHERE id=? AND credential_hash=?)')
        .bind(now,key.id,proof,key.id,proof),
    ]);
    const joined=await spaceFor(db,key.id,proof);
    return joined ? response(await dataFor(db,joined)) : error('expired',404);
  }

  if (!room) return route==='leave' ? response({left:true}) : error('unauthorized',401);
  if (route==='state') return response(await dataFor(db,room));

  if (route==='write') {
    if (!validateRecords(body.records) || !Number.isSafeInteger(body.revision)) return error('invalid_records',422);
    const updated=await db.prepare(
      'UPDATE sync_spaces SET records=?,revision=revision+1 WHERE id=? AND revision=? '
      +'AND EXISTS(SELECT 1 FROM sync_devices WHERE id=? AND credential_hash=? AND space_id=sync_spaces.id) RETURNING *',
    ).bind(JSON.stringify(body.records),room.id,Number(body.revision),key.id,proof).first<SpaceRow>();
    return updated ? response(await dataFor(db,updated)) : error('conflict',409);
  }

  if (route==='inspect' || route==='approve') {
    const invite=body.invite;
    if (typeof invite!=='string' || !uuid.test(invite)) return error('invalid_invite',400);
    const now=Date.now();
    if (route==='inspect') {
      const pending=await db.prepare('SELECT label FROM sync_invites WHERE id=? AND expires>? AND space_id IS NULL')
        .bind(invite,now).first<{label:string}>();
      return pending ? response(pending) : error('expired',404);
    }
    const approved=await db.prepare(
      'UPDATE sync_invites SET space_id=? WHERE id=? AND expires>? AND space_id IS NULL '
      +'AND EXISTS(SELECT 1 FROM sync_devices WHERE id=? AND credential_hash=? AND space_id=?) '
      +'AND (SELECT count(*) FROM sync_devices WHERE space_id=?)<30 RETURNING id',
    ).bind(room.id,invite,now,key.id,proof,room.id,room.id).first<{id:string}>();
    return approved ? response({approved:true}) : error('expired',409);
  }

  if (route==='link-push') {
    const push=body.push as Partial<DeviceKey> | undefined;
    if (!push?.id || !push.secret || !uuid.test(push.id) || !secretPattern.test(push.secret)) return error('invalid_request',400);
    const linked=await db.prepare(
      'UPDATE sync_devices SET push_id=? WHERE id=? AND credential_hash=? '
      +'AND EXISTS(SELECT 1 FROM installations WHERE id=? AND credential_hash=?) RETURNING id',
    ).bind(push.id,key.id,proof,push.id,await hash(push.secret)).first<{id:string}>();
    return linked ? response({linked:true}) : error('not_ready',409);
  }

  if (route==='erase' || route==='leave') {
    if (body.confirm!=='HAPUS') return error('confirmation_required',400);
    const membership='EXISTS(SELECT 1 FROM sync_devices WHERE id=? AND credential_hash=? AND space_id=?)';
    const erase=route==='erase';
    const selection=erase ? 'space_id=?' : 'id=?';
    const subject=erase ? room.id : key.id;
    const values=[subject,key.id,proof,room.id];
    await db.batch([
      db.prepare('INSERT OR IGNORE INTO sync_retired_push(id) SELECT push_id FROM sync_devices WHERE push_id IS NOT NULL AND '+selection+' AND '+membership)
        .bind(...values),
      db.prepare('DELETE FROM installations WHERE id IN (SELECT push_id FROM sync_devices WHERE '+selection+' AND '+membership+')')
        .bind(...values),
      ...(erase ? [
        db.prepare('INSERT OR IGNORE INTO sync_erased_devices(id,credential_hash) SELECT id,credential_hash FROM sync_devices WHERE '+selection+' AND '+membership)
          .bind(...values),
        db.prepare('DELETE FROM sync_spaces WHERE id=? AND '+membership).bind(...values),
      ] : [db.prepare('DELETE FROM sync_devices WHERE id=? AND '+membership).bind(...values)]),
    ]);
    if (!erase) return response({left:true});
    const receipt=await db.prepare('SELECT id FROM sync_erased_devices WHERE id=? AND credential_hash=?')
      .bind(key.id,proof).first<{id:string}>();
    return receipt ? response({erased:true}) : error('unauthorized',401);
  }
  return error('not_found',404);
}
