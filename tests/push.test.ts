import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker, { changesFrom, processDue } from '../worker/index.ts';
import type { Env } from '../worker/index.ts';

const validEndpoint='https://fcm.googleapis.com/fcm/send/mock-subscription';
const subscription={endpoint:validEndpoint,keys:{auth:'a'.repeat(22),p256dh:'b'.repeat(87)}};
const id='75d5b21f-7ba1-442c-a505-18d1b7e9513c';
const secret='0'.repeat(64);
const job={id:'1'.repeat(64),due:Date.now()-60000,task:'oil'};

function environment() {
  const db=new DatabaseSync(':memory:');
  db.exec(readFileSync('worker/migrations/0001_push.sql','utf8'));
  const binding={
    prepare(sql:string) {
      const statement=db.prepare(sql);
      let values:(string|number|null)[]=[];
      const wrap={
        bind(...args:(string|number|null)[]){values=args;return wrap;},
        run:async()=>statement.run(...values),
        first:async<T>()=>(statement.get(...values) as T|undefined) ?? null,
        all:async<T>()=>({results:statement.all(...values) as T[]}),
      };
      return wrap;
    },
    async batch(statements: ReturnType<typeof binding.prepare>[]) {
      db.exec('BEGIN');
      try {
        const results=[];
        for(const statement of statements) results.push(await statement.run());
        db.exec('COMMIT');
        return results;
      } catch(error) { db.exec('ROLLBACK'); throw error; }
    },
  };
  const env:Env={ASSETS:{fetch:async()=>new Response('Odo')},NOTIFICATIONS:binding,
    VAPID_PUBLIC_KEY:'fixture-public',VAPID_PRIVATE_KEY:'fixture-private',VAPID_SUBJECT:'mailto:fixture@example.test'};
  return {db,env};
}

function sync(env:Env,revision:number,jobs=[job],credential=secret,sub:typeof subscription|null=subscription) {
  return worker.fetch(new Request('https://odo.example.test/api/push/installations/'+id,{
    method:'PUT',headers:{authorization:'Bearer '+credential,'content-type':'application/json'},
    body:JSON.stringify({revision,locale:'id',subscription:sub,jobs}),
  }),env);
}

test('Web Push menolak penyedia di luar daftar dan pekerjaan ganda',()=>{
  assert.equal(changesFrom({revision:1,locale:'id',subscription:{...subscription,endpoint:'https://untrusted.example.test/'},jobs:[job]}),undefined);
  assert.equal(changesFrom({revision:1,locale:'id',subscription,jobs:[job,job]}),undefined);
  assert.ok(changesFrom({revision:1,locale:'id',subscription,jobs:[job]}));
});

test('Worker memproses satu pengingat sekali walau revisi identik dikirim lagi',async()=>{
  const {db,env}=environment();
  assert.equal((await sync(env,1)).status,200);
  assert.equal((await sync(env,2,[job],'a'.repeat(64))).status,401);
  let count=0;
  const send=async()=>{count+=1;return 201;};
  await processDue(env,Date.now(),send);
  assert.equal(count,1);
  assert.equal((await sync(env,2)).status,200);
  assert.equal((await sync(env,1,[])).status,409);
  await processDue(env,Date.now(),send);
  assert.equal(count,1);
  db.close();
});

test('jadwal dicabut oleh revisi terbaru dan tidak hidup kembali akibat revisi lama',async()=>{
  const {db,env}=environment();
  assert.equal((await sync(env,1)).status,200);
  assert.equal((await sync(env,2,[],secret,null)).status,200);
  assert.equal((await sync(env,1)).status,409);
  await processDue(env,Date.now(),async()=>{assert.fail('revoked delivery');});
  assert.equal((db.prepare('select count(*) as n from reminders').get()!).n,0);
  db.close();
});

test('pengiriman gagal dicoba lagi dan langganan kedaluwarsa dihapus',async()=>{
  const {db,env}=environment();
  assert.equal((await sync(env,1)).status,200);
  const now=Date.now();
  let attempts=0;
  await processDue(env,now,async()=>{attempts+=1;return 503;});
  await processDue(env,now+1000,async()=>{attempts+=1;return 503;});
  assert.equal(attempts,1);
  await processDue(env,now+360000,async()=>{attempts+=1;return 410;});
  assert.equal(attempts,2);
  assert.equal((db.prepare('select endpoint from installations').get()!).endpoint,null);
  assert.equal((db.prepare('select count(*) as n from reminders').get()!).n,0);
  db.close();
});

test('Worker mengirim pengingat dengan format Web Push standar',async({mock})=>{
  const {db,env}=environment();
  const vapid=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  const receiver=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
  env.VAPID_PUBLIC_KEY=Buffer.from(await crypto.subtle.exportKey('raw',vapid.publicKey)).toString('base64url');
  env.VAPID_PRIVATE_KEY=(await crypto.subtle.exportKey('jwk',vapid.privateKey)).d;
  const sub={endpoint:validEndpoint,keys:{
    auth:Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url'),
    p256dh:Buffer.from(await crypto.subtle.exportKey('raw',receiver.publicKey)).toString('base64url'),
  }};
  assert.equal((await sync(env,1,[job],secret,sub)).status,200);

  const send=mock.method(globalThis,'fetch',async(_url:RequestInfo | URL,_request?:RequestInit)=>new Response(null,{status:201}));
  const now=Date.now();
  await worker.scheduled(undefined,env);
  assert.equal(send.mock.callCount(),1);
  const [endpoint,request]=send.mock.calls[0].arguments;
  assert.equal(endpoint,validEndpoint);
  assert.equal(request?.redirect,'manual');
  const headers=new Headers(request?.headers);
  assert.equal(headers.get('content-encoding'),'aes128gcm');
  assert.match(headers.get('authorization') ?? '',/^vapid t=[\w.-]+,\s*k=[\w-]+$/i);
  assert.ok(Number(db.prepare('SELECT sent_at FROM reminders').get()?.sent_at)>=now);
  db.close();
});
