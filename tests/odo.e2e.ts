import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

async function screenshot(page:Page, device:string, name:string) {
  const dir=process.env.ODO_SCREENSHOTS;
  if (!dir) return;
  await mkdir(dir,{recursive:true});
  await page.screenshot({path:join(dir,device+'-'+name+'.png'),fullPage:true,animations:'disabled'});
}

async function navigate(page:Page, path:string) {
  await page.evaluate(target=>{ location.hash=target; },path);
}

for (const [device, viewport] of Object.entries({
  android:{width:390,height:844}, laptop:{width:1280,height:860},
})) {
  test.describe(device,()=>{
    test.use({viewport,permissions:['notifications']});
    test(device+' records service and fuel and keeps local records offline',async({page,context})=>{
    const jsErrors:string[]=[];
    let jobs:{task:string;due:number}[]=[];
    page.on('pageerror',error=>jsErrors.push(error.message));
    await page.route('**/api/push/config',route=>route.fulfill({json:{publicKey:'B'+'a'.repeat(86)}}));
    await page.route('**/api/push/installations/*',route=>{
      const data=route.request().postDataJSON();
      jobs=data.jobs;
      return route.fulfill({json:{revision:data.revision}});
    });
    await page.addInitScript(()=>{
      Object.defineProperty(PushManager.prototype,'getSubscription',{value:async()=>({toJSON:()=>({
        endpoint:'https://fcm.googleapis.com/fcm/send/browser-test',
        keys:{auth:'a'.repeat(22),p256dh:'b'.repeat(87)},
      })})});
    });
    await page.clock.install({time:new Date('2026-12-03T10:00:00+07:00')});
    if (process.env.ODO_SCREENSHOTS) {
      let load!: () => void;
      const delayed = new Promise<void>(resolve => { load = resolve; });
      const bundle = '**/assets/index-*.js';
      await page.route(bundle, async route => { await delayed; await route.continue(); },{times:1});
      await page.goto('/',{waitUntil:'commit'});
      try {
        await expect(page.locator('.splash img')).toBeVisible();
        await page.locator('.splash img').evaluate(img => (img as HTMLImageElement).decode());
        await screenshot(page,device,'pembuka');
      } finally { load(); }
    } else await page.goto('/');
    await expect(page.getByRole('heading',{name:'Nama panggilan'})).toBeVisible();
    await screenshot(page,device,'profil');
    await page.locator('input[name=name]').fill('Ari');
    await page.getByRole('button',{name:'Lanjut'}).click();
    await expect(page.getByRole('heading',{name:'Pilih motor'})).toBeVisible();
    await page.locator('input[name=label]').fill('Aerox Merah');
    await page.locator('input[name=odo]').fill('20.000');
    await expect(page.locator('select[name=condition]')).toHaveValue('used');
    await screenshot(page,device,'pilih-motor');
    await page.getByRole('button',{name:'Simpan motor'}).click();
    await expect(page.getByRole('heading',{name:'Beranda'})).toBeVisible();
    await page.evaluate(()=>navigator.serviceWorker.ready);
    await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true);
    await page.reload();
    await expect(page.getByRole('heading',{name:'Beranda'})).toBeVisible();
    await expect(page.locator('.hero .reading')).toContainText('20.000');
    await expect(page.getByRole('button',{name:'Online',exact:true})).toBeVisible();
    await expect(page.getByText('Waktunya ganti oli mesin!')).toHaveCount(0);
    await screenshot(page,device,'beranda');

    await navigate(page,'settings');
    await page.getByRole('button',{name:'Aktifkan notifikasi',exact:true}).click();
    await expect(page.getByText('Notifikasi aktif.',{exact:true})).toBeVisible();
    await navigate(page,'service');
    const oil=page.locator('.service-task').filter({hasText:'Ganti oli mesin'});
    await expect(oil.getByText('Riwayat belum diketahui',{exact:true}).first()).toBeVisible();
    const interval=page.locator('form[data-form=interval]');
    for (const [task,km,months] of [
      ['Bersihkan filter rumah CVT','3.000','3'],
      ['Periksa V-belt','4.000',''],
      ['Ganti V-belt','25.000','24'],
    ]) {
      const settings=page.getByRole('link',{name:'Atur interval '+task,exact:true});
      await settings.click();
      await expect(page.getByRole('heading',{name:'Atur interval · '+task,exact:true})).toBeVisible();
      await expect(interval.locator('input[name=km]')).toHaveValue(km);
      await expect(interval.locator('input[name=months]')).toHaveValue(months);
    }
    await expect(page.getByText('Interval bawaan · 25.000 km atau 24 bulan',{exact:true})).toBeVisible();
    await screenshot(page,device,'atur-interval-vbelt');
    await interval.locator('input[name=km]').fill('22.000');
    await interval.locator('input[name=months]').fill('18');
    await screenshot(page,device,'batas-pribadi-vbelt');
    await interval.getByRole('button',{name:'Simpan interval'}).click();
    await expect(page.getByText('Interval pilihanmu · 22.000 km atau 18 bulan',{exact:true})).toBeVisible();
    await page.getByRole('link',{name:'Atur interval Ganti V-belt',exact:true}).click();
    await interval.getByRole('button',{name:'Pakai jadwal bawaan'}).click();
    await expect(page.getByText('Interval bawaan · 25.000 km atau 24 bulan',{exact:true})).toBeVisible();

    await page.getByRole('button',{name:'Catat servis'}).click();
    const form=page.locator('form[data-form=service]');
    await form.getByRole('checkbox',{name:'Ganti oli mesin',exact:true}).check();
    await expect(form.locator('input[name=odo]')).toHaveValue('20.000');
    await screenshot(page,device,'catat-servis');
    await form.getByRole('button',{name:'Simpan servis'}).click();
    await expect(oil.getByText('Terjadwal',{exact:true})).toBeVisible();

    const gear=page.locator('.service-task').filter({hasText:'Ganti oli gardan'});
    await expect(gear.getByText('Interval bawaan · 12.000 km',{exact:true})).toBeVisible();
    await gear.getByRole('link',{name:'Atur interval Ganti oli gardan',exact:true}).click();
    await gear.getByText('Pakai rekomendasi',{exact:true}).click();
    await expect(gear.getByLabel('Interval yang akan disimpan')).toHaveValue('8000');
    await screenshot(page,device,'pilih-rekomendasi');
    await gear.getByRole('button',{name:'Simpan rekomendasi'}).click();
    await expect(gear.getByRole('link',{name:'Panduan umum Yamaha'})).toBeVisible();

    await navigate(page,'odometer');
    await page.locator('input[name=odo]').fill('21.500');
    await page.getByRole('button',{name:'Simpan KM'}).click();
    await expect(page.getByRole('progressbar',{name:'Ganti oli mesin'})).toHaveAttribute('aria-valuenow','50');
    await expect(page.getByText('Sisa 1.500 km',{exact:false})).toBeVisible();
    await screenshot(page,device,'beranda-progres');
    await navigate(page,'service');
    await expect(oil.getByRole('progressbar')).toHaveAttribute('aria-valuenow','50');
    await screenshot(page,device,'servis-progres');

    await navigate(page,'odometer');
    await expect(page.getByRole('heading',{name:'Catat KM'})).toBeVisible();
    await page.locator('input[name=odo]').fill('23.000');
    await screenshot(page,device,'catat-km');
    await page.getByRole('button',{name:'Simpan KM'}).click();
    await expect(page.getByRole('heading',{name:'Waktunya ganti oli mesin!'})).toBeVisible();
    const now=await page.evaluate(()=>Date.now());
    await expect.poll(()=>jobs.find(job=>job.task==='oil')?.due ?? Infinity).toBeLessThanOrEqual(now);
    await screenshot(page,device,'km-tersimpan');
    await navigate(page,'service');
    await expect(page.getByRole('button',{name:'Sudah dikerjakan'})).toBeVisible();
    await screenshot(page,device,'servis');

    async function fill(odo:string, amount:string, full:boolean) {
      await navigate(page,'fuel');
      const form=page.locator('form[data-form=fuel]');
      await expect(form).toBeVisible();
      await form.locator('input[name=odo]').fill(odo);
      await form.locator('input[name=price]').fill('12.000');
      await form.locator('input[name=amount]').fill(amount);
      if (full) await form.getByRole('radio',{name:'Penuh',exact:true}).check();
      if (odo==='23.200') await screenshot(page,device,'bensin');
      await form.getByRole('button',{name:'Simpan pengisian'}).click();
      await expect(page.getByRole('heading',{name:'Rekap pengisian'})).toBeVisible();
    }

    await fill('23.000','48.000',true);
    await expect(page.getByText('Patokan awal',{exact:true})).toBeVisible();
    await fill('23.100','24.000',false);
    await expect(page.getByText('Menunggu isi penuh',{exact:true})).toBeVisible();
    await fill('23.200','36.000',true);
    await expect(page.locator('.reading').filter({hasText:'0,025'})).toContainText('L/km');
    await expect(page.getByText('40 km/L · 200 km · 5 L')).toBeVisible();
    await screenshot(page,device,'rekap');

    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('.reading').filter({hasText:'0,025'})).toContainText('L/km');
    await navigate(page,'odometer');
    await page.locator('input[name=odo]').fill('23.250');
    await page.getByRole('button',{name:'Simpan KM'}).click();
    await expect(page.locator('.hero .reading')).toContainText('23.250');
    await page.reload();
    await expect(page.locator('.hero .reading')).toContainText('23.250');
    await expect(page.getByRole('button',{name:'Offline',exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Detail motor'}).click();
    await expect(page.getByRole('heading',{name:'Detail motor'})).toBeVisible();
    await expect(page.getByText('110/80-14',{exact:true})).toBeVisible();
    await expect(page.getByText('122 kg',{exact:true})).toBeVisible();
    await screenshot(page,device,'detail-motor-offline');
    await page.getByRole('button',{name:'Kembali',exact:true}).click();
    await page.getByRole('button',{name:'Ganti motor'}).click();
    await page.getByRole('button',{name:'Tambah motor'}).click();
    await page.locator('input[name=label]').fill('Aerox Baru');
    await page.locator('select[name=model]').selectOption('aerox-connected-abs');
    await page.locator('input[name=odo]').fill('0');
    await page.locator('select[name=condition]').selectOption('new');
    await page.getByRole('button',{name:'Simpan motor'}).click();
    await expect(page.locator('.hero .reading')).toContainText('0');
    await page.getByRole('button',{name:'Detail motor'}).click();
    await expect(page.getByText('125 kg',{exact:true})).toBeVisible();
    await navigate(page,'service');
    await expect(page.locator('.service-task').filter({hasText:'Ganti oli mesin'}).getByText('Terjadwal',{exact:true})).toBeVisible();
    await navigate(page,'settings');
    await expect(page.getByText('Bisa dipakai tanpa internet',{exact:true})).toBeVisible();
    await screenshot(page,device,'pengaturan');
    await page.locator('select[name=locale]').selectOption('en');
    await page.getByRole('button',{name:'Simpan bahasa'}).click();
    await expect(page.getByRole('heading',{name:'Settings'})).toBeVisible();
    await navigate(page,'garage');
    await page.locator('.list-row').filter({hasText:'Aerox Merah'}).getByRole('button',{name:'Select',exact:true}).click();
    await expect(page.locator('.hero .reading')).toContainText('23,250');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    expect(jsErrors).toEqual([]);
  });
  });
}

test('Odo membaca interval lama dan menangani Back di mode Android terpasang',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(()=>{
    const original=window.matchMedia.bind(window);
    window.matchMedia=query=>query==='(display-mode: standalone)'
      ? new Proxy(original(query),{get(target,key){return key==='matches' ? true : Reflect.get(target,key,target);}})
      : original(query);
    Object.defineProperty(navigator,'userAgent',{get:()=> 'Mozilla/5.0 (Linux; Android 15)'});
  });
  await page.goto('/');
  await expect(page.getByRole('heading',{name:'Nama panggilan'})).toBeVisible();
  await page.evaluate(()=>new Promise<void>((resolve,reject)=>{
    const request=indexedDB.open('odo',1);
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result;
      const transaction=db.transaction('local','readwrite');
      transaction.objectStore('local').put({
        locale:'id',
        profile:{name:'Ari',activeVehicleId:'old-vehicle'},
        vehicles:[{id:'old-vehicle',modelId:'aerox-connected',label:'Aerox Lama',factoryNew:false,intervals:{oil:{km:2500}}}],
        entries:[{id:'old-service',vehicleId:'old-vehicle',kind:'service',metres:20000000,date:'2026-11-20',time:'09:00:00',createdAt:1,tasks:['oil']}],
      },'state');
      transaction.oncomplete=()=>{db.close();resolve();};
      transaction.onabort=()=>{db.close();reject(transaction.error);};
    };
  }));
  await page.reload();
  await expect(page.getByRole('heading',{name:'Beranda'})).toBeVisible();
  await expect(page.getByText('22.500 km',{exact:true})).toBeVisible();
  await page.getByRole('link',{name:'Bensin',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Bensin',exact:true})).toBeVisible();
  await page.getByRole('link',{name:'Servis',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Servis',exact:true})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading',{name:'Beranda'})).toBeVisible();
  await page.clock.install();
  await page.keyboard.press('Escape');
  const exit=page.getByText('Tekan sekali lagi untuk keluar aplikasi',{exact:true});
  await expect(exit).toBeVisible();
  await screenshot(page,'android','back');
  await page.keyboard.press('Escape');
  await page.clock.fastForward(2001);
  await expect(exit).toBeHidden();
});
