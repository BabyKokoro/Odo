import { deepStrictEqual, equal, ok } from 'node:assert/strict';
import { test } from 'node:test';
import { reconcile, validateRecords } from '../src/sync-data.ts';
import type { Records } from '../src/sync-data.ts';
import type { Entry } from '../src/types.ts';

const record=(id: string,date: string,metres: number,kind: Entry['kind']='odometer'): Entry=>({
  id,vehicleId:'aerox',kind,date,metres,time:'09:00:00',createdAt:1,
});
const base=(): Records=>({
  name:'Ari',vehicles:[{id:'aerox',modelId:'aerox-connected',label:'Aerox',intervals:{},factoryNew:false}],
  entries:[record('start','2026-12-01',20000000,'initial')],
});

test('sinkronisasi menyatukan catatan offline dan tidak menggandakan catatan yang sudah diterima',()=>{
  const original=base();
  const local=base();
  const remote=base();
  local.entries.push(record('local','2026-12-03',20200000));
  remote.entries.push(record('remote','2026-12-04',20300000));
  const merged=reconcile(original,local,remote);
  ok(merged);
  equal(merged.entries.length,3);
  deepStrictEqual(reconcile(original,local,merged),merged);
});

test('sinkronisasi mempertahankan perubahan interval untuk pekerjaan yang berbeda dan mendeteksi konflik',()=>{
  const local=base();
  const remote=base();
  local.vehicles[0].intervals.oil={km:2500};
  remote.vehicles[0].intervals['gear-oil']={km:10000};
  deepStrictEqual(reconcile(base(),local,remote)?.vehicles[0].intervals,{'gear-oil':{km:10000},oil:{km:2500}});
  remote.vehicles[0].intervals.oil={months:2};
  equal(reconcile(base(),local,remote),undefined);
});

test('sinkronisasi menahan urutan odometer yang bertentangan dan ID yang tidak terkait motor',()=>{
  const local=base();
  const remote=base();
  local.entries.push(record('local','2026-12-03',20400000));
  remote.entries.push(record('remote','2026-12-04',20300000));
  equal(reconcile(base(),local,remote),undefined);
  remote.entries[1].vehicleId='other';
  equal(validateRecords(remote),false);
});
