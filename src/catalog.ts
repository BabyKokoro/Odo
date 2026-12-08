import type { Interval, Task } from './types.ts';

export const yamahaAerox = 'https://www.yamaha-motor.co.id/product/all-new-aerox155-connected/';
export const yamahaOil = 'https://www.yamaha-motor.co.id/archives/news/product/2024/10/jenis-oli-yang-tepat-untuk-yamaha-aerox-agar-performa-maksimal/';
export const yamahaAeroxManual = 'https://library.ymcapps.net/library/om/contents/pdf/10/BBP-F8199-B0_07.pdf';

interface ServiceRule {
  repeat: Interval;
  first?: Interval;
  manualPages: string;
}

const aeroxRules: Partial<Record<string, ServiceRule>> = {
  oil: { repeat:{km:3000,months:3}, first:{km:1000,months:1}, manualPages:'7-9, 10-6' },
  'gear-oil': { repeat:{km:12000}, first:{km:1000,months:1}, manualPages:'10-6' },
  cvt: { repeat:{km:3000,months:3}, first:{km:4000,months:4}, manualPages:'10-4' },
  'belt-check': { repeat:{km:4000}, first:{km:8000}, manualPages:'10-8' },
  belt: { repeat:{km:25000,months:24}, manualPages:'7-9, 10-8' },
  'brake-check': { repeat:{km:3000,months:3}, first:{km:1000,months:1}, manualPages:'10-4' },
  'brake-fluid': { repeat:{months:24}, manualPages:'10-5' },
  spark: { repeat:{km:8000}, manualPages:'10-2' },
  air: { repeat:{km:12000}, manualPages:'10-4' },
  coolant: { repeat:{km:12000}, manualPages:'10-6' },
  'fuel-filter': { repeat:{km:12000}, manualPages:'10-2, 10-8' },
};

const aeroxSpecs = {engine:'155 cc',capacityMl:5500,serviceOilMl:900,frontTyre:'110/80-14',rearTyre:'140/70-14',seatMm:790};

export const models = [
  { id:'aerox-connected', name:'All New Aerox 155 Connected', variant:'Standard', weightKg:122, ...aeroxSpecs, serviceRules:aeroxRules },
  { id:'aerox-connected-abs', name:'All New Aerox 155 Connected ABS', variant:'ABS', weightKg:125, ...aeroxSpecs, serviceRules:aeroxRules },
] as const;

export const gearOilGuidance = {
  id:'yamaha-gear-oil-range',
  sourceUrl:'https://www.yamaha-motor.co.id/archives/news/product/2024/10/oli-gardan-yamaha-aerox-pentingkah-untuk-diganti-secara-rutin/',
  choices:[8000,12000],
};

export const fuelTypes = [
  { id: 'pertalite', name: 'Pertalite', examplePrice: 10000 },
  { id: 'pertamax', name: 'Pertamax', examplePrice: 12000 },
  { id: 'turbo', name: 'Pertamax Turbo', examplePrice: 14000 },
] as const;

export const tasks: Task[] = [
  { id: 'oil', idName: 'Ganti oli mesin', enName: 'Change engine oil' },
  { id: 'gear-oil', idName: 'Ganti oli gardan', enName: 'Change final drive oil' },
  { id: 'cvt', idName: 'Bersihkan filter rumah CVT', enName: 'Clean the CVT case filter' },
  { id: 'belt-check', idName: 'Periksa V-belt', enName: 'Inspect the V-belt' },
  { id: 'belt', idName: 'Ganti V-belt', enName: 'Replace the V-belt' },
  { id: 'brake-check', idName: 'Periksa rem', enName: 'Inspect the brakes' },
  { id: 'brake-pads', idName: 'Ganti kampas rem sesuai kondisi', enName: 'Replace worn brake pads', conditional: true },
  { id: 'brake-fluid', idName: 'Ganti minyak rem', enName: 'Change brake fluid' },
  { id: 'spark', idName: 'Ganti busi', enName: 'Replace the spark plug' },
  { id: 'air', idName: 'Ganti filter udara', enName: 'Replace the air filter' },
  { id: 'coolant', idName: 'Ganti cairan pendingin', enName: 'Change coolant' },
  { id: 'fuel-filter', idName: 'Periksa filter bensin', enName: 'Inspect the fuel filter' },
];

export function modelFor(id: string) {
  return models.find(model => model.id === id);
}
