import { fuelTypes, gearOilGuidance, models, modelFor, tasks, yamahaAerox, yamahaAeroxManual, yamahaOil } from './catalog.ts';
import { fuelHistory, localDate, odoEntries, remainingKm, serviceStatuses } from './domain.ts';
import type { ServiceStatus, ServiceState } from './domain.ts';
import type { Entry, Interval, Locale, State, Vehicle } from './types.ts';

const glyphs = {
  home: '<path d="m3 10 9-7 9 7v10h-6v-6H9v6H3z"/>',
  fuel: '<path d="M4 21V4h10v17M3 21h13M5 6h8v5H5m9 4h2v2a2 2 0 0 0 4 0v-6l-3-3"/>',
  service: '<path d="M21 6a5 5 0 0 1-7 6L6 20a2 2 0 0 1-3-3l8-8a5 5 0 0 1 6-7l-3 3 4 4z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="m9 3-1 3-3 1-2 3 2 2-1 3 2 3 3-1 3 3 3-2 3 1 2-3-2-3 2-2-2-3-3-1-1-3z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12 4 4 10-10"/>',
} as const;

export function escape(value: string | number) {
  const symbols = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value).replace(/[&<>"']/g, character => symbols[character as keyof typeof symbols]);
}

function icon(name: keyof typeof glyphs, size = 19) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${glyphs[name]}</svg>`;
}

function button(text: string, action?: string, kind = 'primary', symbol?: keyof typeof glyphs) {
  return `<button type="${action ? 'button' : 'submit'}" ${action ? `data-action="${escape(action)}"` : ''} class="${kind}">${symbol ? icon(symbol,18) : ''}${escape(text)}</button>`;
}

const logo = '<div class="brand"><img src="/images/odo.webp" alt="" width="44" height="44"><span>Odo</span></div>';
const alert = '<div role="alert" class="form-alert" data-form-error></div>';
const card = (title: string, body: string, style = '') =>
  `<section class="card ${style}">${title ? `<h2>${escape(title)}</h2>` : ''}${body}</section>`;
const split = (left: string, right: string) => `<div class="split">${left}${right}</div>`;
const chip = (text: string, kind = '') => `<span class="chip ${kind}">${escape(text)}</span>`;
const row = (heading: string, subtitle: string, action = '') =>
  `<div class="list-row"><div><strong>${escape(heading)}</strong><small>${escape(subtitle)}</small></div>${action}</div>`;
const stat = (label: string, amount: string, unit: string, note: string) =>
  `<div class="stat"><small>${escape(label)}</small><div class="reading">${escape(amount)}<span>${escape(unit)}</span></div><small>${escape(note)}</small></div>`;
const field = (label: string, name: string, value = '', opts: { type?: string; required?: boolean; decimal?: boolean; maxLength?: number; hint?: string; suffix?: string } = {}) =>
  `<label class="field"><span class="field-label">${escape(label)}</span><span class="unit-wrap"><input name="${name}" type="${opts.type ?? 'text'}" ${opts.decimal ? 'inputmode="decimal"' : ''} ${opts.required === false ? '' : 'required'} ${opts.maxLength ? `maxlength="${opts.maxLength}"` : ''} value="${escape(value)}">${opts.suffix ? `<small>${escape(opts.suffix)}</small>` : ''}</span>${opts.hint ? `<small>${escape(opts.hint)}</small>` : ''}</label>`;
const options = (items: { id: string; label: string }[], selected?: string) =>
  items.map(item => `<option value="${escape(item.id)}" ${item.id === selected ? 'selected' : ''}>${escape(item.label)}</option>`).join('');
const select = (label: string, name: string, items: { id: string; label: string }[], selected?: string) =>
  `<label class="field"><span class="field-label">${escape(label)}</span><select name="${name}">${options(items, selected)}</select></label>`;
const check = (text: string, name: string, value = 'yes', checked = false) =>
  `<label class="check-line"><input type="checkbox" name="${name}" value="${escape(value)}" ${checked ? 'checked' : ''}>${escape(text)}</label>`;
const segments = (label: string, name: string, items: { id: string; label: string }[]) =>
  `<div role="group" aria-label="${escape(label)}" class="segments">${items.map((item,index) =>
    `<label><input type="radio" name="${name}" value="${item.id}" ${index === 0 ? 'checked' : ''}><span>${escape(item.label)}</span></label>`).join('')}</div>`;
const form = (kind: string, body: string) =>
  `<form class="form" data-form="${kind}">${alert}${body}</form>`;
const hidden = (name: string, value: string) => `<input type="hidden" name="${name}" value="${escape(value)}">`;

export type Route = 'home' | 'garage' | 'vehicle' | 'detail' | 'odometer' | 'fuel' | 'recap' | 'service' | 'visit' | 'settings';
export type PushView = 'off' | 'on' | 'waiting' | 'denied' | 'unavailable';
export const tr = (locale: Locale, id: string, en: string) => locale === 'id' ? id : en;
export const taskLabel = (locale: Locale, task: { idName: string; enName: string }) => tr(locale, task.idName, task.enName);

export interface ViewModel {
  state: State;
  route: Route;
  offlineReady: boolean;
  online: boolean;
  push: PushView;
  search: string;
  notice: string;
  modelId: string;
}

export function renderView({ state, route, offlineReady, online, push, search, notice, modelId }: ViewModel): string {
  const locale = state.locale;
  const t = (id: string, en: string) => tr(locale, id, en);
  const num = (number: number, places = 0) => new Intl.NumberFormat(locale === 'id' ? 'id-ID' : 'en-US', { maximumFractionDigits: places }).format(number);
  const money = (rupiah: number) => 'Rp ' + num(rupiah);
  const fmt = (date: string | null) => date ? new Intl.DateTimeFormat(locale === 'id' ? 'id-ID' : 'en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
  }).format(new Date(date + 'T12:00:00')) : '—';
  const language = () => select(t('Bahasa', 'Language'), 'locale', [
    { id: 'id', label: 'Indonesia' }, { id: 'en', label: 'English' },
  ], locale);
  const connectionLabel=online ? 'Online' : 'Offline';
  const connection=`<button type="button" class="connection${online?'':' is-offline'}" data-connection aria-label="${connectionLabel}"><span aria-hidden="true">${connectionLabel}</span></button>`;
  const page = (title: string, right = '') => `<header class="page-header"><h1 tabindex="-1">${escape(title)}</h1><div class="page-actions">${right}${connection}</div></header>`;
  const offlineLabel=offlineReady ? t('Bisa dipakai tanpa internet','Available without internet')
    : t('Menyiapkan akses tanpa internet','Preparing offline access');
  const selectedVehicle = state.vehicles.find(vehicle => vehicle.id === state.profile?.activeVehicleId) ?? state.vehicles[0];
  const entries = state.entries.filter(entry => entry.vehicleId === selectedVehicle?.id);
  const odometers = odoEntries(entries);
  const latest = odometers.at(-1);
  const previous = odometers.at(-2);
  const delta = latest && previous ? (latest.metres! - previous.metres!) / 1000 : undefined;
  const now = localDate();
  const chosenTask = tasks.find(task => task.id === search);
  const statuses = selectedVehicle ? serviceStatuses(selectedVehicle,entries,tasks,now) : [];
  const fuel = fuelHistory(entries);
  const currentPeriod = fuel.periods.at(-1);
  const stateLabels: Record<ServiceState,string> = {
    due: t('Jatuh tempo', 'Due'),
    soon: t('Mendekati jadwal','Due soon'),
    scheduled: t('Terjadwal','Scheduled'),
    unknown: t('Riwayat belum diketahui','Unknown history'),
    unverified: t('Jadwal belum terverifikasi','Schedule not verified'),
    condition: t('Sesuai kondisi','As needed'),
  };
  const styleFor: Partial<Record<ServiceState,string>> = { due: 'due', soon: 'near', scheduled: 'ok' };
  const taskName = (value: { idName: string; enName: string }) => taskLabel(locale, value);
  const taskDueTitle = (status: ServiceStatus) => locale === 'id'
    ? 'Waktunya ' + status.task.idName.toLowerCase() + '!'
    : 'Service due: ' + status.task.enName;
  const statusDetails = (status: ServiceStatus) => {
    const date = status.dueDate ? t('Batas waktu ','Date limit ') + fmt(status.dueDate) : '';
    if (status.dueByKm) return t('Batas ', 'Reached ') + num(status.dueMetres! / 1000) + t(' km tercapai', ' km');
    if (status.progress) {
      const remaining=status.progress.basis==='distance'
        ? num(status.progress.remaining/1000,3) + ' km'
        : num(status.progress.remaining) + t(' hari',' days');
      return [t('Sisa ','Remaining ') + remaining,date].filter(Boolean).join(' · ');
    }
    const bounds = [
      status.dueMetres !== undefined ? num(status.dueMetres / 1000) + ' km' : '',
      status.dueDate ? fmt(status.dueDate) : '',
    ].filter(Boolean).join(t(' atau ', ' or '));
    return bounds || stateLabels[status.status];
  };
  const formatNumberInput = (metres: number | null | undefined) => metres == null ? '' : num(metres / 1000, 3);

  if (!state.profile) return `<main class="startup profile"><div class="profile-shell"><aside class="profile-hero">${logo}</aside>${
    card('', logo + '<h1>' + t('Nama panggilan','Your nickname') + '</h1>' + form('profile',
      field(t('Nama panggilan','Nickname'),'name','',{ maxLength:40 }) + language()
      + button(t('Lanjut','Continue'),undefined,'primary action')), 'profile-card')
  }</div></main>`;

  const navLinks = [
    ['home',t('Beranda','Home')], ['fuel',t('Bensin','Fuel')], ['service',t('Servis','Service')], ['settings',t('Pengaturan','Settings')],
  ] as const;
  const currentNav = route === 'recap' ? 'fuel' : route === 'visit' ? 'service' : ['garage','vehicle','detail','odometer'].includes(route) ? 'home' : route;
  const nav = () => navLinks.map(([id,label]) => `<a class="navitem ${id === currentNav ? 'active' : ''}" href="#${id}" ${id === currentNav ? 'aria-current="page"' : ''}>${icon(id)}<span>${escape(label)}</span></a>`).join('');
  const vehicleHint = selectedVehicle ? `<span class="header-note">${escape(selectedVehicle.label)}</span>` : '';
  const art = `<div class="gallery"><img src="/images/aerox.webp" alt="${t('Ilustrasi Aerox merah-hitam','Illustration of a red and black Aerox')}"><small class="caption">${t('Ilustrasi motor','Motorcycle illustration')}</small></div>`;

  function vehiclePage() {
    const model = modelFor(modelId) ?? models[0];
    return page(t('Pilih motor','Choose motorcycle')) + split(
      card(t('Model motor','Motorcycle model'), art + `<strong>Yamaha ${escape(model.name)}</strong><div class="specs"><div><small>${t('Mesin','Engine')}</small><strong>${model.engine}</strong></div><div><small>${t('Kapasitas tangki','Tank capacity')}</small><strong>${num(model.capacityMl / 1000,1)} L</strong></div></div><small class="meta"><a href="${yamahaAerox}" target="_blank" rel="noopener">${t('Spesifikasi Yamaha','Yamaha specifications')}</a></small>`),
      card(t('Catatan awal','Starting record'), form('vehicle',
        select(t('Model','Model'),'model',models.map(value=>({id:value.id,label:value.name})),model.id)
        + field(t('Nama motor','Motorcycle label'),'label','',{required:false,maxLength:44})
        + field(t('Odometer awal','Starting odometer'),'odo','',{decimal:true,suffix:'km'})
        + field(t('Tanggal odometer awal','Starting odometer date'),'date',now,{type:'date'})
         + select(t('Kondisi motor','Motorcycle condition'),'condition',[{id:'used',label:t('Motor lama','Previously used')},{id:'new',label:t('Motor baru','New motorcycle')}])
        + button(t('Simpan motor','Save motorcycle'),undefined,'primary action','check'))),
    );
  }

  function vehicleDetails(vehicle: Vehicle) {
    const model=modelFor(vehicle.modelId);
    const title=page(t('Detail motor','Motorcycle details'),button(t('Kembali','Back'),'go:home','secondary'));
    if (!model) return title + card(t('Spesifikasi','Specifications'),`<p>${t('Spesifikasi untuk model ini belum tersedia.','Specifications for this model are unavailable.')}</p>`);
    const specs=[
      [t('Mesin','Engine'),model.engine],
      [t('Tangki bensin','Fuel tank'),num(model.capacityMl/1000,1)+' L'],
      [t('Oli mesin berkala','Engine oil for periodic changes'),num(model.serviceOilMl/1000,2)+' L'],
      [t('Transmisi','Transmission'),t('V-belt otomatis','Automatic V-belt')],
      [t('Ban depan','Front tyre'),model.frontTyre],
      [t('Ban belakang','Rear tyre'),model.rearTyre],
      [t('Berat isi','Wet weight'),num(model.weightKg)+' kg'],
      [t('Tinggi jok','Seat height'),num(model.seatMm)+' mm'],
    ];
    return title + split(
      card('',art+`<h2>Yamaha ${escape(model.name)}</h2><small>${escape(model.variant)} · ${escape(vehicle.label)}</small>`),
      card(t('Spesifikasi','Specifications'),`<div class="specs detail-specs">${specs.map(([label,value])=>
        `<div><small>${escape(label)}</small><strong>${escape(value)}</strong></div>`).join('')}</div>
        <small class="meta">${t('Sumber spesifikasi Yamaha Motor Indonesia','Specifications from Yamaha Motor Indonesia')}</small>`),
    );
  }

  function serviceProgress(status: ServiceStatus, vehicle: Vehicle) {
    if (!status.progress || !status.anchor) return '';
    const percent=Math.floor(status.progress.fraction*10000)/100;
    const distance=status.progress.basis==='distance';
    const from=distance ? formatNumberInput(status.anchor.metres)+' km' : fmt(status.anchor.date);
    const to=distance ? formatNumberInput(status.dueMetres)+' km' : fmt(status.dueDate ?? null);
    const key=vehicle.id + ':' + status.task.id + ':' + status.anchor.id;
    return `<div class="service-track" style="--service-progress:${percent}%" data-progress-key="${escape(key)}" data-progress="${percent}"
      role="progressbar" aria-label="${escape(taskName(status.task))}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}">
      <span class="service-fill"></span><img src="/images/aerox.webp" alt=""></div>
      <div class="service-points"><span>${escape(from)}</span><span>${escape(to)}</span></div>`;
  }

  function eventFields() {
    return `<div class="two">${field(t('Tanggal','Date'),'date',now,{ type:'date' })}
      ${field('Odometer','odo',formatNumberInput(latest?.metres),{decimal:true,suffix:'km'})}</div><details class="details"><summary>${t('Ubah jam catatan','Adjust entry time')}</summary>${field(t('Jam','Time'),'time','',{type:'time',required:false,hint:t('Kosongkan untuk memakai jam sekarang.','Leave blank to use the current time.')})}</details>`;
  }

  function homePage(vehicle: Vehicle) {
    const estimate = remainingKm(entries,modelFor(vehicle.modelId)?.capacityMl ?? 0);
    const next = statuses.find(value => value.status === 'due' || value.status === 'soon' || value.status === 'scheduled');
    const hero = `<section class="hero"><img src="/images/aerox.webp" alt=""><div class="hero-body"><small>${t('Motor aktif','Active motorcycle')}</small><h2>${escape(vehicle.label)}</h2><div class="reading">${latest ? num(latest.metres!/1000,3) : '—'}<span>km</span></div><small>Odometer · ${fmt(latest?.date ?? null)}</small><div class="hero-actions">${button(t('Catat KM','Log mileage'),'go:odometer','primary','plus')}${button(t('Detail motor','Motorcycle details'),'go:detail','ghost')}</div></div></section>`;
    const stats = '<div class="stats">' + stat(t('Jarak terakhir','Last distance'),delta === undefined ? '—' : num(delta,1),'km',t('Sejak catatan sebelumnya','Since the previous entry'))
      + stat(t('Konsumsi','Fuel economy'),currentPeriod ? num(currentPeriod.kmPerLitre,1) : '—','km/L',t('Periode penuh terakhir','Latest full-tank period'))
      + stat(t('Sisa jarak','Remaining range'),estimate === undefined ? '—' : num(estimate),'km',estimate === undefined ? t('Data bensin belum cukup','Waiting for fuel history') : t('Perkiraan bensin','Estimated range')) + '</div>';
    const upcoming = next ? card(next.status === 'due' ? taskDueTitle(next) : t('Servis terdekat','Next service'),
      `<div class="service-line"><div class="service-title"><strong>${escape(taskName(next.task))}</strong><small>${escape(statusDetails(next))}</small></div>${chip(stateLabels[next.status],styleFor[next.status])}</div>
      ${serviceProgress(next,vehicle)}<div class="control-group"><a class="dash-link" href="#service">${t('Lihat servis','View service')}</a></div>`,
      next.status === 'due' ? 'due-card' : '') : card(t('Servis terdekat','Next service'),`<small>${t('Belum ada jadwal yang dapat dihitung.','No service schedule can be calculated yet.')}</small><a href="#service">${t('Lihat servis','View service')}</a>`);
    return page(t('Beranda','Home'),button(t('Ganti motor','Switch motorcycle'),'go:garage','secondary')) + hero + stats + upcoming;
  }

  function historyRows() {
    return odometers.slice(-6).reverse().map(entry => {
      const position = odometers.indexOf(entry);
      const diff = position ? (entry.metres! - odometers[position - 1].metres!) / 1000 : null;
      return row(num(entry.metres! / 1000,3) + ' km',fmt(entry.date),
        diff === null ? chip(t('Catatan awal','Starting record')) : chip('+' + num(diff,1) + ' km'));
    }).join('');
  }

  function fuelPage() {
    const lastFill = fuel.fills.at(-1);
    const defaultFuel = fuelTypes.find(value => value.id === lastFill?.fuel?.typeId) ?? fuelTypes[1];
    const preview = '<div class="summary" aria-live="polite" data-fuel-result><small>' + t('Hasil konversi','Converted amount') + '</small><div class="reading" data-fuel-value>—</div></div>';
    return page(t('Bensin','Fuel'),vehicleHint) + split(
      card(t('Catat pengisian','Log a refuel'),form('fuel',
        '<div class="two">' + select(t('Jenis bensin','Fuel type'),'fuelType',fuelTypes.map(value=>({id:value.id,label:value.name})),defaultFuel.id)
        + field(t('Harga per liter','Price per litre'),'price',num(lastFill?.fuel?.pricePerLitre ?? defaultFuel.examplePrice),{decimal:true,suffix:'Rp'}) + '</div>'
        + `<small>${t('Cocokkan harga contoh dengan harga di pom bensin.','Check the example price against the pump price.')}</small>`
        + segments(t('Satuan masukan','Input unit'),'unit',[{id:'idr',label:t('Masukkan rupiah','Enter rupiah')},{id:'litres',label:t('Masukkan liter','Enter litres')}])
        + '<div class="two">' + field(t('Nominal','Amount'),'amount','',{decimal:true}) + preview + '</div>'
        + eventFields()
        + segments(t('Isi tangki','Tank fill'),'full',[{id:'partial',label:t('Sebagian','Partial')},{id:'full',label:t('Penuh','Full')}])
        + button(t('Simpan pengisian','Save refuel'),undefined,'primary action','check'))),
      card(t('Pengisian terakhir','Latest refuel'),lastFill
        ? row(money(lastFill.fuel!.rupiah) + ' · ' + num(lastFill.fuel!.millilitres / 1000,3) + ' L',fmt(lastFill.date))
          + `<a class="dash-link" href="#recap">${t('Lihat rekap','View recap')}</a>`
        : `<small>${t('Isi penuh pertama menjadi patokan konsumsi.','The first full tank starts the consumption record.')}</small>`),
    );
  }

  function recapPage() {
    const groups = [...fuel.periods].reverse().map(period => card(fmt(period.first.date) + ' – ' + fmt(period.last.date),
      `<div class="reading">${num(period.litresPerKm,4)}<span>L/km</span></div><small>${num(period.kmPerLitre,2)} km/L · ${num(period.km,2)} km · ${num(period.litres,3)} L</small>`)).join('');
    const firstFull = fuel.fills.find(entry => entry.fuel!.full);
    const rows = [...fuel.fills].reverse().map(entry => {
      const purchase = entry.fuel!;
      const name = fuelTypes.find(value => value.id === purchase.typeId)?.name ?? '';
      const report = fuel.periods.find(period => period.last.id === entry.id);
      const attached = fuel.periods.some(period => period.partialIds.includes(entry.id));
      const label = report ? t('Rekap selesai','Period complete') : entry.id === firstFull?.id
        ? t('Patokan awal','Starting fill') : attached ? t('Masuk rekap periode','Included in period')
        : purchase.full ? t('Data belum cukup','Insufficient data') : t('Menunggu isi penuh','Waiting for full tank');
      return row(name + ' · ' + num(purchase.millilitres / 1000,3) + ' L',
        fmt(entry.date) + ' · ' + num(entry.metres! / 1000,3) + ' km · ' + money(purchase.rupiah) + ' · ' + (purchase.full ? t('Penuh','Full') : t('Sebagian','Partial')),
        chip(label, report ? 'ok' : ''));
    }).join('');
    return page(t('Rekap pengisian','Refuelling recap'),vehicleHint) + split(
      `<div class="stack">${groups || card(t('Data bensin belum cukup','Waiting for fuel history'),`<small>${t('Dua pengisian penuh diperlukan untuk menghitung konsumsi.','Two full fills are needed to calculate fuel economy.')}</small>`)}</div>`,
      card(t('Riwayat pengisian','Refuelling history'),rows || `<small>${t('Belum ada pengisian.','No refuels yet.')}</small>`),
    );
  }

  function servicePage(vehicle: Vehicle) {
    const due = statuses.find(status=>status.status === 'due');
    const rules=modelFor(vehicle.modelId)?.serviceRules;
    const intervalText=(interval:Interval)=>[
      interval.km ? num(interval.km) + ' km' : '',
      interval.months ? num(interval.months) + t(' bulan',interval.months===1?' month':' months') : '',
    ].filter(Boolean).join(t(' atau ',' or '));
    const items = statuses.map(status => {
      const id = status.task.id;
      const taskTitle=taskName(status.task);
      const customise = !status.task.conditional
        ? `<a href="#service:${id}" class="small-link" aria-label="${escape(t('Atur interval ','Set interval for ')+taskTitle)}">${t('Atur interval','Set interval')}</a>` : '';
      const assistant = status.status === 'due'
        ? button(t('Sudah dikerjakan','Mark completed'),'go:visit:' + id,'secondary','check')
        : status.status === 'unknown'
          ? `<a class="small-link" href="#visit:baseline-${id}">${t('Isi patokan servis','Enter service baseline')}</a>` : '';
      const saved=vehicle.intervals[id];
      const rule=rules?.[id];
      const manual=rule?.manualPages;
      const isRecommendation=saved?.sourceRuleId===gearOilGuidance.id;
      const source = isRecommendation
        ? `<a class="small-link" href="${gearOilGuidance.sourceUrl}" target="_blank" rel="noopener">${t('Panduan umum Yamaha','Yamaha maintenance guidance')}</a>`
        : saved ? ''
        : manual ? `<a class="small-link" href="${yamahaAeroxManual}" target="_blank" rel="noopener">${t('Buku Yamaha, hlm. ','Yamaha manual, p. ')}${manual}</a>`
          + (id==='oil' ? ` <a class="small-link" href="${yamahaOil}" target="_blank" rel="noopener">${t('Panduan waktu ganti oli','Oil change timing guide')}</a>` : '') : '';
      const recommendation = id==='gear-oil' && rules && !saved
        ? `<details class="recommendation"><summary>${t('Pakai rekomendasi','Use recommendation')}</summary>
          <p>${t('Panduan umum Yamaha menyarankan 8.000–12.000 km.','Yamaha’s general guidance suggests 8,000–12,000 km.')}</p>
          ${form('recommendation',select(t('Interval yang akan disimpan','Interval to save'),'km',gearOilGuidance.choices.map(km=>({id:String(km),label:num(km)+' km'})),String(gearOilGuidance.choices[0]))
            + button(t('Simpan rekomendasi','Save recommendation'),undefined,'secondary'))}</details>` : '';
      const intervalLabel=saved ? t('Interval pilihanmu','Your interval')
        : rule?.first===status.interval ? t('Servis pertama','First service') : t('Interval bawaan','Default interval');
      const intervalSummary=status.interval ? `<small class="service-interval">${intervalLabel} · ${intervalText(status.interval)}</small>` : '';
      const beltSource=id==='belt' && rule && !saved
        ? `<small>${t('Batas kilometer dari Yamaha. Batas usia dari Odo.','Mileage limit from Yamaha. Age limit from Odo.')}</small>` : '';
      const editor=chosenTask?.id===id && !chosenTask.conditional
        ? `<section class="interval-editor" data-interval-editor>
          <h2 tabindex="-1">${t('Atur interval','Set interval')} · ${escape(taskTitle)}</h2>
          ${form('interval',hidden('task',id)
            + (rule ? `<small>${t('Jadwal rutin bawaan','Default recurring interval')} · ${intervalText(rule.repeat)}</small>` : '')
            + '<div class="two">' + field(t('Jarak','Distance'),'km',status.interval?.km ? num(status.interval.km) : '',{required:false,decimal:true,suffix:'km'})
            + field(t('Waktu','Time'),'months',String(status.interval?.months ?? ''),{required:false,decimal:true,suffix:t('bulan','months')}) + '</div>'
            + `<div class="control-group">${button(t('Simpan interval','Save interval'),undefined,'primary','check')}
              ${saved ? `<button type="submit" class="secondary" data-reset-interval>${t('Pakai jadwal bawaan','Use default schedule')}</button>` : ''}</div>`)}
          ${recommendation}</section>` : '';
      return `<article class="card service-task"><div class="service-line"><div><strong>${escape(taskTitle)}</strong>
      ${intervalSummary}${beltSource}
      ${status.progress || statusDetails(status)!==stateLabels[status.status] ? `<small>${escape(statusDetails(status))}</small>` : ''}</div>
      ${chip(stateLabels[status.status],styleFor[status.status])}</div>${serviceProgress(status,vehicle)}
      <div class="control-group">${assistant}${customise}${source}</div>${editor}</article>`;
    }).join('');
    const serviceHistory = entries.filter(value=>value.kind==='service').slice().sort((a,b)=>(b.date ?? '').localeCompare(a.date ?? '') || b.createdAt-a.createdAt).slice(0,8)
      .map(entry=>row(entry.tasks!.map(id=>tasks.find(task=>task.id===id)).filter(task=>task!==undefined).map(taskName).join(', '),fmt(entry.date)+' · '+formatNumberInput(entry.metres)+' km')).join('');
    return page(t('Servis','Service'),button(t('Catat servis','Log service'),'go:visit','primary','plus')) + split(
      `<div class="stack">${due ? card(taskDueTitle(due),`<small>${escape(statusDetails(due))}</small>`,'due-card') : ''}
      <section class="stack" aria-label="${t('Jadwal servis','Service schedule')}">${items}</section></div>`,
      card(t('Riwayat servis','Service history'),serviceHistory || `<small>${t('Pekerjaan muncul setelah kamu mengonfirmasi servis selesai.','Completed service appears after you confirm it.')}</small>`)
      + `<p class="meta"><a href="${yamahaAeroxManual}" target="_blank" rel="noopener">${t('Buku pemilik Aerox · Yamaha Indonesia','Aerox owner’s manual · Yamaha Indonesia')}</a></p>`,
    );
  }

  function visitPage() {
    const baseline = search.startsWith('baseline-');
    const selected = baseline ? search.slice(9) : search;
    const task = tasks.find(value=>value.id===selected);
    const inputs = baseline
      ? field(t('Tanggal terakhir','Last service date'),'date','',{type:'date',required:false})
        + field(t('Odometer terakhir','Last service odometer'),'odo','',{required:false,decimal:true,suffix:'km'})
      : eventFields();
    return page(baseline ? t('Isi patokan servis','Enter service baseline') : task ? t('Konfirmasi servis','Confirm service') : t('Catat servis','Log service'),vehicleHint)
      + card(t('Pekerjaan servis','Service tasks'),form(baseline ? 'baseline' : 'service',
        (task ? hidden('tasks',task.id) + `<strong>${escape(taskName(task))}</strong>` : tasks.map(value=>check(taskName(value),'tasks',value.id)).join(''))
        + inputs + button(t('Simpan servis','Save service'),undefined,'primary action','check')));
  }

  function settingsPage() {
    const messages: Record<PushView,string> = {
      off: t('Izinkan pengingat saat Odo ditutup.','Allow reminders while Odo is closed.'),
      on: t('Notifikasi aktif.','Notifications are enabled.'),
      waiting: t('Menunggu pembaruan jadwal terkirim.','Waiting to send schedule changes.'),
      denied: t('Izin ditolak. Ubah izin situs di pengaturan browser.','Permission denied. Update the site permission in your browser.'),
      unavailable: t('Notifikasi memerlukan browser yang mendukung dan pemasangan layanan Web Push.','Notifications need a supported browser and a configured Web Push service.'),
    };
    return page(t('Pengaturan','Settings')) + split(
      `<div class="stack">${card(t('Bahasa','Language'),form('language',language()+button(t('Simpan bahasa','Save language'),undefined,'secondary')))}
        ${card(t('Notifikasi servis','Service notifications'),`<p>${messages[push]}</p><div class="control-group">${state.push?.enabled
          ? button(t('Nonaktifkan notifikasi','Turn off notifications'),'push:off','secondary')
          : button(t('Aktifkan notifikasi','Enable notifications'),'push:on','secondary')}</div>`)}</div>`,
      card(t('Penyimpanan perangkat','Device storage'),`<strong data-offline-status>${offlineLabel}</strong><small>${t('Catatan disimpan di perangkat ini.','Records are stored on this device.')}</small>`
       ),
    );
  }

  const activeRoute = !selectedVehicle && route !== 'settings' ? 'vehicle' : route;
  const body = activeRoute === 'vehicle' ? vehiclePage()
    : activeRoute === 'detail' ? vehicleDetails(selectedVehicle!)
    : activeRoute === 'garage' ? page(t('Garasi','Garage'),button(t('Tambah motor','Add motorcycle'),'go:vehicle','primary','plus'))
      + card(t('Motor tersimpan','Saved motorcycles'),state.vehicles.map(vehicle=>row(vehicle.label,modelFor(vehicle.modelId)?.name ?? '',
        button(vehicle.id === selectedVehicle?.id ? t('Aktif','Active') : t('Pilih','Select'),'vehicle:' + vehicle.id,'secondary'))).join(''))
    : activeRoute === 'odometer' ? page(t('Catat KM','Log mileage'),vehicleHint) + split(
      card(t('Odometer baru','New odometer reading'),form('odometer',eventFields()+button(t('Simpan KM','Save mileage'),undefined,'primary action','check'))),
      card(t('Riwayat kilometer','Mileage history'),historyRows()))
    : activeRoute === 'fuel' ? fuelPage()
    : activeRoute === 'recap' ? recapPage()
    : activeRoute === 'service' ? servicePage(selectedVehicle!)
    : activeRoute === 'visit' ? visitPage()
    : activeRoute === 'settings' ? settingsPage()
    : homePage(selectedVehicle!);
  return `<div class="app"><aside class="rail">${logo}<nav class="navi" aria-label="${t('Menu utama','Main menu')}">${nav()}</nav></aside><div><div class="mobilebar">${logo}${connection}</div><main class="pane">${notice ? `<div class="callout" role="status">${escape(notice)}</div>` : ''}${body}</main></div><nav class="bottom" aria-label="${t('Menu utama','Main menu')}">${nav()}</nav><div class="back-toast" role="status" data-exit-toast hidden>${t('Tekan sekali lagi untuk keluar aplikasi','Press back again to exit')}</div></div>`;
}
