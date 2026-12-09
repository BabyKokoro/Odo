import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';

test.use({baseURL:'http://127.0.0.1:4174'});
const screenshots=process.env.ODO_SCREENSHOTS;
const button=(page: Page,name: string)=>page.getByRole('button',{name,exact:true});
const heading=(page: Page,name: string)=>page.getByRole('heading',{name,exact:true});
async function shot(page: Page,device: string,screen: string) {
  if (!screenshots) return;
  await mkdir(screenshots,{recursive:true});
  await page.screenshot({
    path:join(screenshots,device+'-'+screen+'.png'),animations:'disabled',
    mask:[page.locator('.pair-code,.qr-image,.recovery-code')],
    maskColor:'#e4ded5',
  });
}
async function syncSettings(page: Page) {
  await page.getByRole('link',{name:'Pengaturan',exact:true}).click();
  await button(page,'Buka sinkronisasi').click();
  await expect(heading(page,'Sinkronisasi perangkat')).toBeVisible();
}
async function onboard(page: Page) {
  await page.goto('/');
  await page.locator('input[name=name]').fill('Ari');
  await button(page,'Lanjut').click();
  await page.locator('input[name=label]').fill('Aerox Merah');
  await page.locator('input[name=odo]').fill('20.000');
  await button(page,'Simpan motor').click();
  await expect(heading(page,'Beranda')).toBeVisible();
}
async function recordMileage(page: Page,value: string) {
  await button(page,'Catat KM').click();
  await page.locator('input[name=odo]').fill(value);
  await button(page,'Simpan KM').click();
  await expect(heading(page,'Beranda')).toBeVisible();
}
async function erase(page: Page,scope: 'local'|'all') {
  await page.getByRole('link',{name:'Pengaturan',exact:true}).click();
  const danger=page.getByRole('region',{name:'Zona Bahaya'});
  await button(page,scope==='local'?'Hapus data':'Hapus semua data').click();
  const name=scope==='local'?'Hapus data di perangkat ini':'Hapus data dari semua perangkat';
  const dialog=page.getByRole('dialog',{name});
  const confirm=dialog.getByRole('button',{name,exact:true});
  await expect(confirm).toBeDisabled();
  await dialog.getByRole('textbox').fill('hapus');
  await expect(confirm).toBeDisabled();
  await dialog.getByRole('textbox').fill('HAPUS');
  await expect(confirm).toBeEnabled();
  await shot(page,scope==='local'?'laptop':'hp','hapus-'+scope);
  await confirm.click();
  await expect(heading(page,'Nama panggilan')).toBeVisible();
  await expect(danger).toBeHidden();
}

test('Android dan laptop menyambung, menyimpan offline, pulih, dan menghapus dengan D1 lokal',async({browser})=>{
  test.setTimeout(100_000);
  const phoneContext=await browser.newContext({
    viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'Asia/Jakarta',
    userAgent:'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36',
  });
  const laptopContext=await browser.newContext({viewport:{width:1280,height:860},timezoneId:'Asia/Jakarta'});
  const spareContext=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Jakarta'});
  const phone=await phoneContext.newPage();
  const laptop=await laptopContext.newPage();
  const spare=await spareContext.newPage();
  const errors: string[]=[];
  for (const page of [phone,laptop,spare]) page.on('pageerror',error=>errors.push(error.message));
  try {
    await onboard(phone);
    await phone.evaluate(()=>navigator.serviceWorker.ready);
    await expect(phone.locator('.mobilebar').getByText('v0.2.0',{exact:true})).toBeVisible();
    await shot(phone,'hp','beranda-020');
    await syncSettings(phone);
    await shot(phone,'hp','sinkronisasi');
    await button(phone,'Aktifkan sinkronisasi').click();
    await expect(heading(phone,'Simpan kode pemulihan')).toBeVisible();
    const code=await phone.locator('.recovery-code').innerText();
    await shot(phone,'hp','kode-pemulihan');
    await button(phone,'Sudah kusimpan').click();
    await laptop.goto('/');
    await button(laptop,'Tampilkan QR').click();
    await expect(heading(laptop,'Sambungkan perangkat')).toBeVisible();
    const qr=laptop.getByRole('img',{name:'QR sambungan'});
    await expect(qr).toBeVisible();
    const image=(await qr.getAttribute('src'))!;
    await shot(laptop,'laptop','qr');
    await phone.evaluate(source=>{
      navigator.mediaDevices.getUserMedia=async()=>{
        const canvas=document.createElement('canvas');
        canvas.width=224;
        canvas.height=224;
        const img=new Image();
        img.src=source;
        await img.decode();
        const context=canvas.getContext('2d')!;
        const stream=canvas.captureStream(10);
        context.drawImage(img,0,0);
        const timer=setInterval(()=>{
          if (stream.getVideoTracks()[0].readyState==='ended') clearInterval(timer);
          else context.drawImage(img,0,0);
        },100);
        return stream;
      };
    },image);
    await button(phone,'Pindai QR').click();
    await button(phone,'Aktifkan kamera').click();
    await expect(heading(phone,'Setujui sambungan')).toBeVisible();
    await shot(phone,'hp','setujui-sambungan');
    await button(phone,'Sambungkan perangkat').click();
    await expect(heading(laptop,'Beranda')).toBeVisible({timeout:12_000});
    await expect(laptop.locator('.hero .reading')).toContainText('20.000');
    await shot(laptop,'laptop','beranda-020');

    await phoneContext.setOffline(true);
    await phone.getByRole('link',{name:'Beranda',exact:true}).click();
    await recordMileage(phone,'20.350');
    await expect(laptop.locator('.hero .reading')).toContainText('20.000');
    await phoneContext.setOffline(false);
    await expect(laptop.locator('.hero .reading')).toContainText('20.350',{timeout:20_000});

    await spare.goto('/');
    await button(spare,'Pulihkan data').click();
    await spare.getByRole('textbox',{name:'Kode pemulihan',exact:true}).fill('KODE-SALAH');
    await button(spare,'Pulihkan catatan').click();
    await expect(spare.getByText('Periksa kembali kode pemulihan.')).toBeVisible();
    await shot(spare,'hp','pulihkan');
    await spare.getByRole('textbox',{name:'Kode pemulihan',exact:true}).fill(code);
    await button(spare,'Pulihkan catatan').click();
    await expect(spare.locator('.hero .reading')).toContainText('20.350');

    await laptop.getByRole('link',{name:'Servis',exact:true}).click();
    const top=await laptop.locator('.rail').evaluate(element=>element.getBoundingClientRect().top);
    await laptop.evaluate(()=>window.scrollTo(0,600));
    expect(await laptop.locator('.rail').evaluate(element=>element.getBoundingClientRect().top)).toBe(top);
    await laptop.getByRole('link',{name:'Atur interval Ganti oli mesin',exact:true}).click();
    const interval=laptop.locator('[data-interval-editor]');
    await interval.locator('input[name=km]').fill('4.500');
    await shot(laptop,'laptop','batal-interval');
    await interval.getByRole('button',{name:'Batal',exact:true}).click();
    await expect(interval).toHaveCount(0);
    await expect(laptop.getByRole('link',{name:'Atur interval Ganti oli mesin',exact:true})).toBeFocused();
    await laptop.getByRole('link',{name:'Atur interval Ganti oli mesin',exact:true}).click();
    await expect(interval.locator('input[name=km]')).toHaveValue('3.000');
    await erase(laptop,'local');
    await expect(spare.locator('.hero .reading')).toContainText('20.350');

    await spareContext.setOffline(true);
    await recordMileage(spare,'20.700');
    await erase(phone,'all');
    await expect(spare.locator('.hero .reading')).toContainText('20.700');
    await spareContext.setOffline(false);
    await expect(heading(spare,'Nama panggilan')).toBeVisible({timeout:18_000});
    await button(spare,'Pulihkan data').click();
    await spare.getByRole('textbox',{name:'Kode pemulihan',exact:true}).fill(code);
    await button(spare,'Pulihkan catatan').click();
    await expect(spare.getByText('Periksa kembali kode pemulihan.')).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await Promise.all([phoneContext.close(),laptopContext.close(),spareContext.close()]);
  }
});

test('Worker membatasi akses, menjaga satu revisi saat penulisan serentak, dan menolak permintaan lama',async({request})=>{
  const key=()=>({id:randomUUID(),secret:randomBytes(32).toString('hex')});
  const owner=key();
  const other=key();
  const laptop=key();
  const headers=(device: typeof owner)=>({authorization:'Bearer '+device.id+'.'+device.secret});
  const post=(path: string,device: typeof owner,data: object)=>request.post('/api/sync/'+path,{headers:headers(device),data});
  const records={
    name:'Ari',vehicles:[{id:'motor',modelId:'aerox-connected',label:'Aerox',factoryNew:true,intervals:{}}],
    entries:[{id:'start',vehicleId:'motor',kind:'initial',date:'2026-12-01',time:'08:00:00',metres:1000,createdAt:1}],
  };
  const recovery=randomBytes(32).toString('hex');
  expect((await post('create',owner,{records,recovery,label:'HP'})).status()).toBe(201);
  expect((await request.get('/api/sync/state',{headers:headers(other)})).status()).toBe(401);
  expect((await post('invite',laptop,{label:'Laptop'})).status()).toBe(201);
  expect((await post('take',laptop,{})).status()).toBe(202);
  expect((await post('approve',other,{invite:laptop.id})).status()).toBe(401);
  expect((await post('approve',owner,{invite:laptop.id})).status()).toBe(200);
  expect((await post('approve',owner,{invite:laptop.id})).status()).toBe(409);
  expect((await post('take',laptop,{})).status()).toBe(200);
  const writes=await Promise.all([owner,laptop].map((device,index)=>post('write',device,{
    revision:1,records:{...records,name:'Ari '+index},
  })));
  expect(writes.map(response=>response.status()).sort()).toEqual([200,409]);
  expect((await post('erase',laptop,{confirm:'hapus'})).status()).toBe(400);
  expect((await post('erase',owner,{confirm:'HAPUS'})).status()).toBe(200);
  expect((await post('write',laptop,{records,revision:2})).status()).toBe(410);
  expect((await post('erase',owner,{confirm:'HAPUS'})).status()).toBe(200);
  expect((await post('restore',other,{recovery})).status()).toBe(404);
});
