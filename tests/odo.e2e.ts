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
    test.use({viewport});
    test(device+' records service and fuel and keeps local records offline',async({page,context})=>{
    const jsErrors:string[]=[];
    page.on('pageerror',error=>jsErrors.push(error.message));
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
    await expect(page.getByText('Waktunya ganti oli mesin!')).toHaveCount(0);
    await screenshot(page,device,'beranda');

    await navigate(page,'service');
    const oil=page.locator('.list-row').filter({hasText:'Ganti oli mesin'});
    await expect(oil.getByText('Riwayat belum diketahui',{exact:true}).first()).toBeVisible();
    await page.getByRole('button',{name:'Catat servis'}).click();
    const form=page.locator('form[data-form=service]');
    await form.getByRole('checkbox',{name:'Ganti oli mesin',exact:true}).check();
    await expect(form.locator('input[name=odo]')).toHaveValue('20.000');
    await screenshot(page,device,'catat-servis');
    await form.getByRole('button',{name:'Simpan servis'}).click();
    await expect(oil.getByText('Terjadwal',{exact:true})).toBeVisible();

    await navigate(page,'odometer');
    await expect(page.getByRole('heading',{name:'Catat KM'})).toBeVisible();
    await page.locator('input[name=odo]').fill('23.000');
    await screenshot(page,device,'catat-km');
    await page.getByRole('button',{name:'Simpan KM'}).click();
    await expect(page.getByRole('heading',{name:'Waktunya ganti oli mesin!'})).toBeVisible();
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
    await page.getByRole('button',{name:'Ganti motor'}).click();
    await page.getByRole('button',{name:'Tambah motor'}).click();
    await page.locator('input[name=label]').fill('Aerox Baru');
    await page.locator('input[name=odo]').fill('0');
    await page.locator('select[name=condition]').selectOption('new');
    await page.getByRole('button',{name:'Simpan motor'}).click();
    await expect(page.locator('.hero .reading')).toContainText('0');
    await navigate(page,'service');
    await expect(page.locator('.list-row').filter({hasText:'Ganti oli mesin'}).getByText('Terjadwal',{exact:true})).toBeVisible();
    await navigate(page,'settings');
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
