import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { tasks } from '../src/catalog.ts';
import { addMonths, convertFuel, fuelHistory, odometerIsConsistent, parsedNumber, remainingKm, serviceStatuses } from '../src/domain.ts';
import type { Entry, Vehicle } from '../src/types.ts';

const bike: Vehicle = { id:'m1',modelId:'aerox-connected',label:'Aerox',factoryNew:false,intervals:{} };
const entry=(id:string,kind:Entry['kind'],metres:number|null,date:string|null='2026-12-03'):Entry=>
  ({id,vehicleId:bike.id,kind,metres,date,time:'09:00:00',createdAt:Number(id.slice(1)) || 0});
const initial=entry('e1','initial',20000000);
const oil=(vehicle:Vehicle,entries:Entry[],day='2026-12-03')=>
  serviceStatuses(vehicle,entries,tasks,day).find(status=>status.task.id==='oil')!;

test('motor lama menunggu servis pertama meskipun odometer sudah tinggi',()=>{
  const read=entry('e2','odometer',23400000);
  assert.equal(oil(bike,[initial,read]).status,'unknown');
  assert.equal(oil(bike,[initial,read]).dueMetres,undefined);
});

test('motor baru mulai dari odometer dan tanggal awal',()=>{
  const newBike={...bike,factoryNew:true};
  assert.equal(oil(newBike,[initial]).dueDate,'2027-03-03');
  assert.equal(oil(newBike,[initial]).dueMetres,23000000);
  assert.equal(oil(newBike,[initial],'2027-03-03').status,'due');
});

test('servis pertama motor lama dipicu tepat di ambang atau saat terlewati',()=>{
  const serviced={...entry('e2','service',20000000),tasks:['oil']};
  const justBefore=entry('e3','odometer',22999000);
  const crossed=entry('e4','odometer',23000000);
  const skipped=entry('e5','odometer',23400000);
  assert.equal(oil(bike,[initial,serviced,justBefore]).status,'soon');
  assert.equal(oil(bike,[initial,serviced,crossed]).status,'due');
  assert.equal(oil(bike,[initial,serviced,skipped]).dueByKm,true);
  assert.equal(oil(bike,[initial,serviced],'2027-03-03').status,'due');
});

test('patokan tanggal parsial tidak menciptakan batas odometer',()=>{
  const baseline={...entry('e3','baseline',null,'2026-10-01'),tasks:['oil']};
  assert.equal(oil(bike,[initial,baseline]).dueDate,'2027-01-01');
  assert.equal(oil(bike,[initial,baseline]).dueMetres,undefined);
});

test('konfirmasi satu pekerjaan hanya mengubah pekerjaan itu',()=>{
  const vehicle={...bike,intervals:{'gear-oil':{km:8000}}};
  const first={...entry('e2','service',20000000),tasks:['oil','gear-oil']};
  const second={...entry('e3','service',23000000,'2027-01-03'),tasks:['oil']};
  const statuses=serviceStatuses(vehicle,[initial,first,second],tasks,'2027-01-03');
  assert.equal(statuses.find(status=>status.task.id==='oil')!.dueMetres,26000000);
  assert.equal(statuses.find(status=>status.task.id==='gear-oil')!.dueMetres,28000000);
  assert.equal(statuses.find(status=>status.task.id==='brake-pads')!.status,'condition');
});

test('odometer susulan diterima hanya di antara catatan berdekatan',()=>{
  const earlier=entry('e2','odometer',22000000,'2026-12-05');
  const later=entry('e4','odometer',23000000,'2026-12-10');
  assert.equal(odometerIsConsistent([initial,earlier,later],entry('e3','odometer',22500000,'2026-12-07')),true);
  assert.equal(odometerIsConsistent([initial,earlier,later],entry('e3','odometer',24000000,'2026-12-07')),false);
});

test('format lokal, nominal, dan liter menghasilkan nilai yang tepat',()=>{
  assert.equal(parsedNumber('23.000','id'),23000);
  assert.equal(parsedNumber('2,5','id'),2.5);
  assert.equal(parsedNumber('1,234.5','en'),1234.5);
  assert.ok(Number.isNaN(parsedNumber('12.34','id')));
  assert.equal(convertFuel('pertamax',24000,12000,'idr',false)?.millilitres,2000);
  assert.equal(convertFuel('pertamax',2.5,12000,'litres',false)?.rupiah,30000);
  assert.equal(convertFuel('pertamax',0,12000,'litres',false),undefined);
});

test('rekap setiap pasangan penuh menghitung isi sebagian dan menjaga rentang terpisah',()=>{
  const fill=(id:string,km:number,litres:number,full:boolean):Entry=>({
    ...entry(id,'fuel',km*1000),fuel:convertFuel('pertamax',litres,12000,'litres',full),
  });
  const history=[fill('e2',20000,4,true),fill('e3',20100,2,false),fill('e4',20200,3,true),fill('e5',20380,5,true)];
  assert.equal(fuelHistory(history.slice(0,2)).periods.length,0);
  const [first,second]=fuelHistory(history).periods;
  assert.deepEqual([first.km,first.litres,first.kmPerLitre,first.litresPerKm],[200,5,40,.025]);
  assert.deepEqual(first.partialIds,['e3']);
  assert.deepEqual([second.km,second.litres,second.kmPerLitre],[180,5,36]);
  assert.equal(remainingKm(history.slice(0,3),5500),220);
  assert.deepEqual(fuelHistory([...history,fill('e6',20500,1,false)]).periods.map(item=>item.last.id),['e4','e5']);
});

test('waktu servis bulanan menyesuaikan hari terakhir bulan tujuan',()=>{
  assert.equal(addMonths('2024-01-31',1),'2024-02-29');
  assert.equal(addMonths('2026-11-30',3),'2027-02-28');
});

test('katalog Aerox Indonesia memakai ambang awal dan menjaga interval manual lama',()=>{
  const start=entry('e1','initial',600000);
  const example={...bike,factoryNew:true};
  assert.equal(oil(example,[start]).dueMetres,1000000);
  assert.equal(oil(example,[start]).dueDate,'2027-01-03');
  for (const modelId of ['aerox-connected','aerox-connected-abs']) {
    const vehicle={...bike,modelId,intervals:{'gear-oil':{km:5000}}};
    const record={...entry('e2','service',20000000),tasks:['gear-oil','air','belt','coolant']};
    const statuses=serviceStatuses(vehicle,[initial,record],tasks,'2026-12-03');
    assert.equal(statuses.find(item=>item.task.id==='gear-oil')?.dueMetres,25000000);
    assert.equal(statuses.find(item=>item.task.id==='air')?.dueMetres,32000000);
    assert.equal(statuses.find(item=>item.task.id==='belt')?.dueMetres,45000000);
    assert.equal(statuses.find(item=>item.task.id==='coolant')?.dueMetres,32000000);
  }
});

test('progres memakai jarak yang tercatat atau waktu jika hanya ada patokan tanggal',()=>{
  const service={...entry('e2','service',20000000),tasks:['oil']};
  const halfway=entry('e3','odometer',21500000,'2027-01-03');
  assert.deepEqual(oil(bike,[initial,service,halfway],'2027-01-03').progress,
    {basis:'distance',fraction:.5,remaining:1500000});
  assert.equal(oil(bike,[initial,service,halfway],'2027-03-03').status,'due');
  const brake={...entry('e4','baseline',null,'2024-03-01'),tasks:['brake-fluid']};
  const time=serviceStatuses(bike,[initial,brake],tasks,'2025-03-01').find(item=>item.task.id==='brake-fluid');
  assert.deepEqual(time?.progress,{basis:'time',fraction:.5,remaining:365});
});

test('interval semua pekerjaan Aerox 2023 sesuai daftar rujukan',()=>{
  const expected={
    oil:{km:3000,months:3},'gear-oil':{km:12000},cvt:{km:3000,months:3},
    'belt-check':{km:4000},belt:{km:25000,months:24},'brake-check':{km:3000,months:3},
    'brake-pads':undefined,'brake-fluid':{months:24},spark:{km:8000},air:{km:12000},
    coolant:{km:12000},'fuel-filter':{km:12000},
  };
  const first={...expected,
    oil:{km:1000,months:1},'gear-oil':{km:1000,months:1},cvt:{km:4000,months:4},
    'belt-check':{km:8000},'brake-check':{km:1000,months:1},
  };
  for (const modelId of ['aerox-connected','aerox-connected-abs']) {
    const vehicle={...bike,modelId};
    const statuses=serviceStatuses(vehicle,[initial],tasks,'2026-12-03');
    assert.deepEqual(Object.fromEntries(statuses.map(({task,interval})=>[task.id,interval])),expected);
    const newBike=serviceStatuses({...vehicle,factoryNew:true},[{...initial,metres:0}],tasks,'2026-12-03');
    assert.deepEqual(Object.fromEntries(newBike.map(({task,interval})=>[task.id,interval])),first);
  }
});

test('jadwal bawaan V-belt jatuh tempo karena usia sebelum mencapai 25.000 km',()=>{
  const replaced={...entry('e2','service',20000000,'2026-12-03'),tasks:['belt']};
  const dateOnly=serviceStatuses(bike,[initial,replaced],tasks,'2028-12-03').find(status=>status.task.id==='belt');
  assert.equal(dateOnly?.dueMetres,45000000);
  assert.equal(dateOnly?.dueDate,'2028-12-03');
  assert.equal(dateOnly?.status,'due');
  assert.equal(dateOnly?.dueByKm,false);
});
