import './style.css';
import { fuelTypes, gearOilGuidance, modelFor, tasks } from './catalog.ts';
import { convertFuel, localDate, localTime, odoEntries, odometerIsConsistent, parsedNumber, positiveInteger, serviceStatuses, validDate } from './domain.ts';
import { disablePush, enablePush, preparePush, pushView, refreshPush } from './push.ts';
import { androidBack } from './navigation.ts';
import { readState, updateState } from './store.ts';
import { acknowledgeRecovery, approveInvite, cancelInvite, collectInvite, createInvite, createSpace, eraseData, inspectInvite, loadRecovery, restoreSpace, runSync, syncChannel, SyncError, syncView } from './sync.ts';
import { scanQr } from './qr.ts';
import type { Entry, FuelPurchase, Interval, Locale, State, Vehicle } from './types.ts';
import { renderView, taskLabel, tr } from './ui.ts';
import type { Route } from './ui.ts';

const container = document.querySelector<HTMLElement>('#app')!;
const routes = new Set<Route>(['home','garage','vehicle','detail','odometer','fuel','recap','service','visit','settings','sync']);
let state: State;
let notice = '';
let noticePath = '';
let modelId = 'aerox-connected';
let offlineReady = false;
let lastDate = localDate();
let focusInterval = '';
let camera: AbortController|undefined;
let collecting = false;
let syncNeedsPaint = false;
const lastProgress = new Map<string,number>();
const back = androidBack(
  () => currentRoute().route==='home',
  () => go('home'),
  visible => {
    const toast=container.querySelector<HTMLElement>('[data-exit-toast]');
    if (toast) toast.hidden=!visible;
  },
);

function currentRoute() {
  const [next, search = ''] = location.hash.slice(1).split(':');
  return { route: routes.has(next as Route) ? next as Route : 'home', search };
}

function t(id: string, en: string) {
  return tr(state.locale,id,en);
}

function activeVehicle(draft = state) {
  return draft.vehicles.find(vehicle => vehicle.id === draft.profile?.activeVehicleId) ?? draft.vehicles[0];
}

function repaint(focus = false) {
  camera?.abort();
  camera=undefined;
  document.documentElement.lang = state.locale;
  container.innerHTML = renderView({
    ...currentRoute(), state, offlineReady, online:navigator.onLine,
    notice: location.hash.slice(1) === noticePath ? notice : '', modelId, push:pushView(state), sync:syncView,
  });
  const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const track of container.querySelectorAll<HTMLElement>('[data-progress-key]')) {
    const key=track.dataset.progressKey!;
    const progress=Number(track.dataset.progress);
    const previous=lastProgress.get(key);
    if (!reducedMotion && previous!==undefined && previous!==progress) {
      track.animate([
        {'--service-progress':previous+'%'},
        {'--service-progress':progress+'%'},
      ],{duration:300,easing:'ease-out'});
    }
    lastProgress.set(key,progress);
  }
  const dialog=container.querySelector<HTMLDialogElement>('[data-delete-dialog]');
  if (dialog && !dialog.open) {
    dialog.showModal();
    dialog.addEventListener('cancel',()=>go('settings'),{once:true});
  }
  if (focusInterval) {
    const opener=container.querySelector<HTMLAnchorElement>('a[href="#service:'+CSS.escape(focusInterval)+'"]');
    focusInterval='';
    if (opener) {
      opener.focus({preventScroll:true});
      return;
    }
  }
  if (focus && !dialog) {
    const interval=container.querySelector<HTMLElement>('[data-interval-editor]');
    if (interval) {
      interval.querySelector('h2')?.focus({preventScroll:true});
      interval.scrollIntoView({block:'center'});
    } else {
      container.querySelector<HTMLElement>('h1')?.focus({preventScroll:true});
      window.scrollTo(0,0);
    }
  }
}

function updateNetworkStatus() {
  const label=navigator.onLine ? 'Online' : 'Offline';
  for (const node of container.querySelectorAll<HTMLElement>('[data-connection]')) {
    node.classList.toggle('is-offline',!navigator.onLine);
    node.setAttribute('aria-label',label);
    node.querySelector('span')!.textContent=label;
  }
  const offline=container.querySelector<HTMLElement>('[data-offline-status]');
  if (offline) offline.textContent=offlineReady
    ? t('Bisa dipakai tanpa internet','Available without internet')
    : t('Menyiapkan akses tanpa internet','Preparing offline access');
}

function go(path: string, message = '') {
  notice = message;
  noticePath = path;
  if (path!=='sync:invite') cancelInvite();
  if (back.enabled) {
    history.replaceState(history.state,'','#' + path);
    repaint(true);
    back.reset(!!activeVehicle());
    return;
  }
  if (location.hash === '#' + path) repaint(true);
  else location.hash = path;
}

function failure(id: string, en: string): never {
  throw new InputError(t(id,en));
}

class InputError extends Error {}

function transact(update: (state: State)=>void) {
  const generation=state.generation;
  return updateState(draft=>{
    if (draft.generation!==generation) failure('Data perangkat sudah berubah. Buka ulang formulir.','Device data changed. Reopen the form.');
    update(draft);
  });
}

function syncMessage(code: string) {
  switch (code) {
    case 'offline': return t('Hubungkan perangkat ke internet dulu.','Connect this device to the internet first.');
    case 'local_history': return t('Perangkat ini sudah punya riwayat. Pindai dari perangkat ini dan gunakan QR perangkat baru yang belum punya catatan.','This device already has records. Scan from this device and show a QR on the new, empty device.');
    case 'expired': return t('QR tidak tersedia lagi. Buat QR baru.','This QR is no longer available. Create a new one.');
    case 'invalid_invite': return t('Kode sambungan tidak valid.','The connection code is invalid.');
    case 'invalid_code': return t('Periksa kembali kode pemulihan.','Check your recovery code and try again.');
    case 'invalid_records': return t('Ada catatan yang belum bisa tersinkron. Catatan masih tersimpan di perangkat.','Some records could not sync and are still saved on this device.');
    case 'confirmation_required': return t('Ketik HAPUS untuk mengonfirmasi.','Type HAPUS to confirm.');
    case 'conflict': return t('Data berubah saat proses berjalan. Coba lagi.','Data changed during the operation. Try again.');
    default: return t('Layanan sinkronisasi belum bisa dihubungi. Coba lagi.','The sync service is unavailable. Try again.');
  }
}

function val(data: FormData, key: string) {
  return String(data.get(key) ?? '').trim();
}

function localeValue(value: string): Locale {
  return value === 'en' ? 'en' : 'id';
}

function reading(input: string) {
  const value = parsedNumber(input,state.locale);
  const metres = Math.round(value * 1000);
  if (!Number.isSafeInteger(metres) || metres < 0 || metres > 1000000000) {
    failure('Masukkan angka odometer yang valid.', 'Enter a valid odometer reading.');
  }
  return metres;
}

function dateValue(input: string) {
  if (!validDate(input) || input > localDate()) failure('Masukkan tanggal yang valid hingga hari ini.','Enter a valid date up to today.');
  return input;
}

function makeEntry(vehicleId: string, kind: Entry['kind'], date: string | null, time: string, metres: number | null): Entry {
  return { id:crypto.randomUUID(),vehicleId,kind,date,time,metres,createdAt:Date.now() };
}

function append(draft: State, entry: Entry) {
  if (!odometerIsConsistent(draft.entries,entry)) {
    failure('Odometer atau tanggal di luar urutan. Periksa catatan sebelumnya dan sesudahnya.','The odometer or date is out of order. Check the adjacent entries.');
  }
  draft.entries.push(entry);
}

function purchase(data: FormData): FuelPurchase | undefined {
  const typeId = val(data,'fuelType');
  if (!fuelTypes.some(type=>type.id===typeId)) return;
  return convertFuel(typeId,parsedNumber(val(data,'amount'),state.locale),
    parsedNumber(val(data,'price'),state.locale),val(data,'unit') === 'litres' ? 'litres' : 'idr',val(data,'full') === 'full');
}

function previewFuel(form: HTMLFormElement) {
  const converted = purchase(new FormData(form));
  const convertingToMoney = new FormData(form).get('unit') === 'litres';
  const field = form.elements.namedItem('amount') as HTMLInputElement;
  const label = field.closest('label')?.querySelector('.field-label');
  if (label) label.textContent = convertingToMoney ? t('Volume (L)','Volume (L)') : t('Nominal (Rp)','Amount (Rp)');
  const result = form.querySelector('[data-fuel-value]');
  if (result) result.textContent = converted
    ? convertingToMoney
      ? 'Rp ' + new Intl.NumberFormat(state.locale === 'id' ? 'id-ID' : 'en-US').format(converted.rupiah)
      : new Intl.NumberFormat(state.locale === 'id' ? 'id-ID' : 'en-US',{ maximumFractionDigits:3 }).format(converted.millilitres/1000) + ' L'
    : '—';
}

async function submit(form: HTMLFormElement, resetInterval = false) {
  const data = new FormData(form);
  let follow = currentRoute().route as string;
  let message = '';
  let refresh = false;
  switch (form.dataset.form) {
    case 'erase': {
      await eraseData(val(data,'scope')==='all' ? 'all' : 'local',String(data.get('confirmation') ?? ''));
      state=await readState();
      go('home',t('Data sudah dihapus.','Data deleted.'));
      return;
    }
    case 'pair-code':
      await inspectInvite(val(data,'invite'));
      go('sync:approve');
      return;
    case 'restore':
      await restoreSpace(val(data,'recovery'));
      state=await readState();
      go('home',t('Catatan sudah dipulihkan.','Your records were restored.'));
      requestPushUpdate();
      return;
    case 'profile': {
      const name = val(data,'name');
      if (!name || name.length > 40) failure('Masukkan nama panggilan yang valid.','Enter a valid nickname.');
      state = await transact(draft=>{
        draft.profile ??= { name, activeVehicleId:'' };
        draft.locale = localeValue(val(data,'locale'));
      });
      follow = 'vehicle';
      break;
    }
    case 'vehicle': {
      const model = modelFor(val(data,'model'));
      if (!model) failure('Pilih model motor.','Choose a motorcycle model.');
      const vehicle: Vehicle = {
        id:crypto.randomUUID(),
        modelId:model.id,
        label:(val(data,'label') || 'Yamaha ' + model.name).slice(0,64),
        factoryNew:val(data,'condition') === 'new',
        intervals:{},
      };
      const start = makeEntry(vehicle.id,'initial',dateValue(val(data,'date')),localTime(),reading(val(data,'odo')));
      state = await transact(draft=>{
        draft.vehicles.push(vehicle);
        draft.entries.push(start);
        draft.profile!.activeVehicleId=vehicle.id;
      });
      follow='home';
      refresh=true;
      break;
    }
    case 'language':
      state=await transact(draft=>{draft.locale=localeValue(val(data,'locale'));});
      message=t('Bahasa tersimpan.','Language saved.');
      refresh=true;
      break;
    case 'interval': {
      const vehicleId = activeVehicle()?.id;
      const task = tasks.find(value=>value.id===val(data,'task')&&!value.conditional);
      if (!vehicleId || !task) return;
      const interval: Interval = {};
      for (const key of ['km','months'] as const) {
        const input=resetInterval ? '' : val(data,key);
        if (!input) continue;
        const number=parsedNumber(input,state.locale);
        if (!positiveInteger(number) || number > (key === 'months' ? 120 : 200000)) {
          failure('Masukkan interval kilometer atau bulan yang valid.','Enter a valid interval in kilometres or months.');
        }
        interval[key]=number;
      }
      state=await transact(draft=>{
        const vehicle=draft.vehicles.find(value=>value.id===vehicleId)!;
        if (interval.km || interval.months) vehicle.intervals[task.id]=interval;
        else delete vehicle.intervals[task.id];
      });
      message=t('Interval tersimpan.','Interval saved.');
      follow='service';
      refresh=true;
      break;
    }
    case 'recommendation': {
      const vehicle=activeVehicle();
      const km=Number(val(data,'km'));
      if (!vehicle || !modelFor(vehicle.modelId) || !gearOilGuidance.choices.includes(km)) {
        failure('Pilih interval yang tersedia.','Choose one of the available intervals.');
      }
      state=await transact(draft=>{
        const target=draft.vehicles.find(value=>value.id===vehicle.id)!;
        target.intervals['gear-oil'] ??= {km,sourceRuleId:gearOilGuidance.id};
      });
      message=t('Interval tersimpan.','Interval saved.');
      follow='service';
      refresh=true;
      break;
    }
    case 'odometer':
    case 'fuel':
    case 'service':
    case 'baseline': {
      const vehicle=activeVehicle();
      if (!vehicle) return;
      const kind=form.dataset.form;
      const baseline=kind==='baseline';
      const odo=val(data,'odo');
      const rawDate=val(data,'date');
      const date=baseline && !rawDate ? null : dateValue(rawDate);
      const metres=baseline && !odo ? null : reading(odo);
      const time=val(data,'time') ? val(data,'time') + ':00' : localTime();
      const entry=makeEntry(vehicle.id,kind,date,time,metres);
      if (kind==='fuel') {
        const converted=purchase(data);
        if (!converted) failure('Masukkan harga dan jumlah bensin yang valid.','Enter a valid fuel price and amount.');
        entry.fuel=converted;
      }
      if (kind==='service' || baseline) {
        entry.tasks=[...new Set(data.getAll('tasks').map(String))].filter(id=>tasks.some(task=>task.id===id));
        if (!entry.tasks.length) failure('Pilih pekerjaan servis.','Select at least one service task.');
        if (baseline && !date && metres===null) failure('Isi minimal tanggal atau odometer servis.','Enter the service date or odometer.');
      }
      state=await transact(draft=>{
        if (baseline) {
          const previous=entry.tasks!;
          draft.entries=draft.entries.filter(record=>{
            if (record.kind!=='baseline' || record.vehicleId!==vehicle.id) return true;
            record.tasks=record.tasks!.filter(id=>!previous.includes(id));
            return record.tasks.length>0;
          });
        }
        append(draft,entry);
      });
      const due=serviceStatuses(vehicle,state.entries,tasks,localDate()).filter(status=>status.status==='due');
      if (kind==='odometer' || kind==='fuel') {
        const saved=kind==='fuel'?t('Pengisian tersimpan.','Refuel saved.'):t('KM tersimpan.','Mileage saved.');
        message=[saved,...due.map(status=>state.locale==='id'
          ? 'Waktunya ' + status.task.idName.toLowerCase() + '!'
          : 'Service due: ' + taskLabel(state.locale,status.task))].join(' ');
        follow=kind==='fuel'?'recap':'home';
      } else {
        follow='service';
        message=t('Catatan servis tersimpan.','Service record saved.');
      }
      refresh=true;
      break;
    }
    default: return;
  }
  go(follow,message);
  if (refresh) {
    requestPushUpdate();
    requestDataSync();
  }
}

function report(error: unknown, target?: HTMLElement | null) {
  const message=error instanceof InputError ? error.message : error instanceof SyncError ? syncMessage(error.code) : t('Perubahan belum tersimpan. Coba lagi.','Changes could not be saved. Try again.');
  if (target) target.textContent=message;
  else {
    notice=message;
    noticePath=location.hash.slice(1);
    repaint();
  }
}

async function runAction(action: string) {
  if (action.startsWith('interval:cancel:')) {
    focusInterval=action.slice('interval:cancel:'.length);
    go('service');
    return;
  }
  if (action==='sync:create') {
    await createSpace();
    state=await readState();
    go('sync:recovery');
    requestDataSync();
    return;
  }
  if (action==='sync:invite') {
    await createInvite();
    go('sync:invite');
    return;
  }
  if (action==='sync:approve') {
    await approveInvite();
    go('sync',t('Sambungan disetujui. Lanjutkan di perangkat baru.','Connection approved. Continue on the new device.'));
    return;
  }
  if (action==='sync:saved') {
    await acknowledgeRecovery();
    state=await readState();
    go('sync');
    return;
  }
  if (action==='sync:now') {
    await runSync();
    state=await readState();
    repaint();
    return;
  }
  if (action==='sync:camera') {
    const video=container.querySelector<HTMLVideoElement>('.qr-video');
    if (!video) return;
    camera?.abort();
    camera=new AbortController();
    video.hidden=false;
    try {
      await scanQr(video,code=>{
        void inspectInvite(code).then(()=>go('sync:approve')).catch(error=>report(error));
      },camera.signal);
    } catch {
      video.hidden=true;
      failure('Kamera belum siap. Kamu bisa memasukkan kode sambungan.','Camera unavailable. You can enter the connection code instead.');
    }
    return;
  }
  if (action.startsWith('go:')) {
    go(action.slice(3));
    return;
  }
  if (action.startsWith('vehicle:')) {
    const id=action.slice(8);
    state=await transact(draft=>{
      if (draft.profile && draft.vehicles.some(vehicle=>vehicle.id===id)) draft.profile.activeVehicleId=id;
    });
    go('home');
    return;
  }
  if (action==='push:on') {
    const outcome=await enablePush();
    state=await readState();
    notice=outcome==='on' ? t('Izin notifikasi tersimpan.','Notification permission was saved.')
      : outcome==='denied' ? t('Izin notifikasi belum diberikan.','Notification permission was not granted.')
      : t('Layanan notifikasi belum tersedia.','The notification service is unavailable.');
    noticePath=location.hash.slice(1);
    repaint();
    requestPushUpdate();
    requestDataSync();
  }
  if (action==='push:off') {
    await disablePush();
    state=await readState();
    notice=t('Notifikasi dimatikan.','Notifications are off.');
    noticePath=location.hash.slice(1);
    repaint();
    requestPushUpdate();
  }
}

function requestPushUpdate() {
  void refreshPush().then(async ()=>{
    state=await readState();
    if (currentRoute().route==='settings' && !container.contains(document.activeElement)) repaint();
  }).catch(()=>{ /* Pending changes remain on the device. */ });
}

function requestDataSync() {
  void (async()=>{
    const previousStatus=syncView.status;
    const previousDevices=JSON.stringify(syncView.devices);
    const changed=await runSync();
    const latest=await readState();
    const wiped=state.generation!==latest.generation;
    state=latest;
    if (wiped) go('home',t('Data sudah dihapus.','Data deleted.'));
    else {
      syncNeedsPaint ||= changed || currentRoute().route==='sync' &&
        (previousStatus!==syncView.status || previousDevices!==JSON.stringify(syncView.devices));
      const editing=document.activeElement?.closest('form');
      if (syncNeedsPaint && !editing && !camera && !container.querySelector('dialog[open]')) {
        syncNeedsPaint=false;
        repaint();
      }
    }
    if (changed && state.profile) requestPushUpdate();
  })().catch(()=>undefined);
}

async function checkInvite() {
  if (collecting || currentRoute().search!=='invite' || !syncView.invite) return;
  collecting=true;
  try {
    if (await collectInvite()) {
      state=await readState();
      go('home',t('Perangkat tersambung.','Device connected.'));
    }
  } catch (error) {
    if (error instanceof SyncError && ['expired','local_history'].includes(error.code)) {
      cancelInvite();
      go('sync',syncMessage(error.code));
    }
  } finally { collecting=false; }
}

function wire() {
  container.addEventListener('submit',event=>{
    const target=event.target as HTMLFormElement;
    if (!target.dataset.form) return;
    event.preventDefault();
    const button=(event as SubmitEvent).submitter ?? target.querySelector<HTMLButtonElement>('button[type="submit"]');
    const controls=[...target.querySelectorAll<HTMLButtonElement>('button[type="submit"]')];
    if (!(button instanceof HTMLButtonElement) || controls.some(control=>control.disabled)) return;
    for (const control of controls) control.disabled=true;
    void submit(target,button.hasAttribute('data-reset-interval')).catch(error=>report(error,target.querySelector<HTMLElement>('[data-form-error]'))).finally(()=>{
      for (const control of controls) control.disabled=false;
    });
  });
  container.addEventListener('click',event=>{
    const element=event.target as HTMLElement;
    const target=element.closest<HTMLButtonElement>('[data-action]');
    if (!target) {
      const link=element.closest<HTMLAnchorElement>('a[href^="#"]');
      if (back.enabled && link && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
        event.preventDefault();
        go(link.hash.slice(1));
      }
      return;
    }
    if (target.disabled) return;
    target.disabled=true;
    void runAction(target.dataset.action!).catch(error=>report(error)).finally(()=>{target.disabled=false;});
  });
  container.addEventListener('input',event=>{
    const target=event.target as HTMLInputElement;
    if (target.form?.dataset.form==='fuel') previewFuel(target.form);
    if (target.form?.dataset.form==='erase' && target.name==='confirmation') {
      const confirm=target.form.querySelector<HTMLButtonElement>('button[type="submit"]');
      if (confirm) confirm.disabled=target.value!=='HAPUS';
    }
  });
  container.addEventListener('change',event=>{
    const target=event.target as HTMLInputElement;
    const targetForm=target.form;
    if (target.name==='model' && targetForm?.dataset.form==='vehicle') {
      const values=new FormData(targetForm);
      modelId=target.value;
      repaint();
      const newForm=container.querySelector<HTMLFormElement>('[data-form="vehicle"]');
      for (const name of ['label','odo','date']) {
        const input=newForm?.elements.namedItem(name) as HTMLInputElement | null;
        if (input) input.value=val(values,name);
      }
      const condition=newForm?.elements.namedItem('condition') as HTMLSelectElement | null;
      if (condition) condition.value=val(values,'condition');
      newForm?.querySelector('select')?.focus();
    }
    if (targetForm?.dataset.form==='fuel') {
      if (target.name==='fuelType') {
        const selected=fuelTypes.find(fuel=>fuel.id===target.value);
        const active=activeVehicle();
        const recent=odoEntries(state.entries.filter(entry=>entry.vehicleId===active?.id))
          .findLast(entry=>entry.fuel?.typeId===target.value);
        if (selected) {
          const input=targetForm.elements.namedItem('price') as HTMLInputElement;
          input.value=new Intl.NumberFormat(state.locale==='id'?'id-ID':'en-US').format(recent?.fuel?.pricePerLitre ?? selected.examplePrice);
        }
      }
      previewFuel(targetForm);
    }
  });
  window.addEventListener('hashchange',()=>{
    if (currentRoute().search!=='invite') cancelInvite();
    repaint(true);
    back.reset(!!activeVehicle());
  });
  for (const name of ['online','offline']) window.addEventListener(name,()=>{
    updateNetworkStatus();
    if (navigator.onLine) {
      requestPushUpdate();
      requestDataSync();
    }
  });
  window.setInterval(()=>{ void checkInvite(); },1800);
  window.setInterval(()=>{ if (document.visibilityState==='visible') requestDataSync(); },8000);
  syncChannel?.addEventListener('message',event=>{
    if (event.data==='cleared') void readState().then(latest=>{
      state=latest;
      go('home',t('Data sudah dihapus.','Data deleted.'));
    }).catch(()=>undefined);
    else requestDataSync();
  });
  window.setInterval(()=>{
    const today=localDate();
    if (today!==lastDate) {
      lastDate=today;
      if (!container.querySelector('form')) repaint();
      requestPushUpdate();
    }
  },30000);
  document.addEventListener('visibilitychange',()=>{
    if (document.visibilityState==='visible') {
      lastDate=localDate();
      void readState().then(latest=>{
        state=latest;
        if (!container.querySelector('form')) repaint();
        back.reset(!!activeVehicle());
        requestPushUpdate();
        requestDataSync();
      });
    }
  });
}

async function start() {
  try {
    state=await readState();
    loadRecovery(state.recoveryToSave);
    const progress=container.querySelector('progress');
    if (progress) progress.value=100;
    wire();
    repaint();
    requestDataSync();
    back.reset(!!activeVehicle());
    if ('serviceWorker' in navigator && import.meta.env.PROD) {
      navigator.serviceWorker.addEventListener('message',event=>{
        if (event.data?.kind==='odo-offline-ready') {
          offlineReady=true;
          updateNetworkStatus();
        }
      });
      void navigator.serviceWorker.register('/sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{
        offlineReady=true;
        updateNetworkStatus();
        return preparePush();
      }).then(()=>{
        if (currentRoute().route==='settings') repaint();
        requestPushUpdate();
      }).catch(()=>updateNetworkStatus());
    }
  } catch {
    container.innerHTML=' <main class="startup"><div class="card"><h1>Odo</h1><p>Penyimpanan lokal belum bisa dibuka.</p><a href="/">Coba lagi</a></div></main>';
  }
}

void start();
