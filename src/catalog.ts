import type { Task } from './types.ts';

export const yamahaAerox = 'https://www.yamaha-motor.co.id/product/all-new-aerox155-connected/';
export const yamahaOil = 'https://www.yamaha-motor.co.id/archives/news/product/2024/10/jenis-oli-yang-tepat-untuk-yamaha-aerox-agar-performa-maksimal/';
export const yamahaService = 'https://www.yamaha-motor.co.id/service/';

export const models = [
  { id: 'aerox-connected', name: 'All New Aerox 155 Connected', variant: 'Standard', capacityMl: 5500, engine: '155 cc' },
  { id: 'aerox-connected-abs', name: 'All New Aerox 155 Connected ABS', variant: 'ABS', capacityMl: 5500, engine: '155 cc' },
] as const;

export const fuelTypes = [
  { id: 'pertalite', name: 'Pertalite', examplePrice: 10000 },
  { id: 'pertamax', name: 'Pertamax', examplePrice: 12000 },
  { id: 'turbo', name: 'Pertamax Turbo', examplePrice: 14000 },
] as const;

export const tasks: Task[] = [
  { id: 'oil', idName: 'Ganti oli mesin', enName: 'Change engine oil', interval: { km: 3000, months: 3 } },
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
