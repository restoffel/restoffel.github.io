import { api, bus, toast, esc, deepMerge, dig } from './lib.js?v=9e712aa5';
import status from './widgets/status.js?v=9e712aa5';
import chart from './widgets/chart.js?v=9e712aa5';
import plan from './widgets/plan.js?v=9e712aa5';
import controls from './widgets/controls.js?v=9e712aa5';
import week from './widgets/week.js?v=9e712aa5';
import value from './widgets/value.js?v=9e712aa5';
import markdown from './widgets/markdown.js?v=9e712aa5';
import iframe from './widgets/iframe.js?v=9e712aa5';
import table from './widgets/table.js?v=9e712aa5';
import energy from './widgets/energy.js?v=9e712aa5';
import overview from './widgets/overview.js?v=9e712aa5';
import ertrag from './widgets/ertrag.js?v=9e712aa5';
import weather from './widgets/weather.js?v=9e712aa5';
import renault from './widgets/renault.js?v=9e712aa5';
import services from './widgets/services.js?v=9e712aa5';
import deploy from './widgets/deploy.js?v=9e712aa5';
import zaehler from './widgets/zaehler.js?v=9e712aa5';
import sammeln from './widgets/sammeln.js?v=9e712aa5';
import konsole from './widgets/console.js?v=9e712aa5';
import gas from './widgets/gas.js?v=9e712aa5';
import radar from './widgets/radar.js?v=9e712aa5';
import satellit from './widgets/satellit.js?v=9e712aa5';
import nachtruhe from './widgets/nachtruhe.js?v=9e712aa5';
import flow from './widgets/flow.js?v=9e712aa5';

const CORE = { status, chart, plan, controls, week, value, markdown, iframe, table, energy, overview, ertrag, weather, renault, gas, radar, satellit, nachtruhe, flow, services, deploy, zaehler, sammeln, console: konsole };
const $ = s => document.querySelector(s);
const PHONE = () => window.innerWidth < 700;
const profile = () => PHONE() ? 'phone' : 'desktop';

let hUnit = 1;                                   // Handy im Anzeigemodus: Zeilen zu 12 px (7 x 12 = alte Zeile 84 px), damit Kacheln genau zum Inhalt passen
let me = { auth: false }, defs = { ...CORE }, pluginMeta = {}, layout = null, grid = null, editing = false;
let latest = null, es = null, saveT = null;
const statusFns = new Set(), inst = new Map();     // id -> {el, wb, def, api, w}

// ---------------------------------------------------------------- Reiter & Standard-Layouts
let tabs = [{ id: 'laden', title: 'Laden' }], tab = 'laden';
const layoutKey = () => tab === 'laden' ? profile() : tab + '-' + profile();     // "laden" behaelt die alten Dateinamen
const HELP = `**Auto (Planung)** – Normalbetrieb: lädt mit Solar-Überschuss; reicht die Sonne bis zur Abfahrt nicht (und „Netzstrom erlaubt“ ist an), wird rechtzeitig mit Netzstrom bis zum Ziel-SoC aufgefüllt.
**Jetzt laden** – sofort mit voller Leistung bis zum Ziel. **Stopp** – es wird nicht geladen.

**Akkustand** – Die Wahrheit ist immer der neueste Wert von Renault (alle 5 Minuten abgefragt). Dazwischen wird ab dem Zeitstempel dieses Werts mit der geladenen Energie weitergerechnet; ein neuerer Wert ersetzt die Rechnung, egal ob höher oder niedriger. „Akku-% setzen“ nur, wenn Renault ausfällt.

**Wochenplan** – je Tag Laden ja/nein, Abfahrt, Ziel, Modus (aus / Solar / Solar+Netz). Oben Tage wählen (Mo–Fr, Sa–So, Alle …) und auf alle gleichzeitig anwenden. **HO** = Homeoffice: Auto bleibt da, nur Solar.

**Start/Stopp an der Box** – aus: die Automatik nimmt jeden Eingriff an der Wallbox sofort zurück und meldet es; an: dein Eingriff gilt, die Automatik pausiert bis zum Abstecken.`;
const DEFAULT_LAYOUT = {
  uebersicht: {
    desktop: [['flow', 0, 0, 5, 6], ['chart', 5, 0, 7, 4, { title: 'Heute bisher', opts: { hours: 14, ranges: [6, 14, 24], series: [{ src: 'series:netz_w', name: 'Netz', unit: 'W', type: 'line' }, { src: 'laden:leistung_w', name: 'Auto', unit: 'W', type: 'line', step: true }, { src: 'series:pv_w', name: 'Solar', unit: 'W', type: 'line', area: true }] } }],
      ['weather', 0, 6, 5, 5, { title: 'Wetter', opts: { preset: 'wetter' } }], ['status', 5, 4, 4, 5, { title: 'Auto' }],
      ['gas', 9, 4, 3, 5, { title: 'Gasstand', opts: { view: 'gas' } }], ['radar', 5, 9, 4, 6, { title: 'Radar' }], ['overview', 9, 9, 3, 6, { title: 'Autoladen: Solar- und Netzanteil' }]],
    phone: [['flow', 0, 0, 2, 6], ['status', 0, 6, 2, 5, { title: 'Auto' }], ['chart', 0, 11, 2, 5, { title: 'Heute bisher', opts: { hours: 14, ranges: [6, 14, 24], series: [{ src: 'series:netz_w', name: 'Netz', unit: 'W', type: 'line' }, { src: 'laden:leistung_w', name: 'Auto', unit: 'W', type: 'line', step: true }, { src: 'series:pv_w', name: 'Solar', unit: 'W', type: 'line', area: true }] } }],
      ['weather', 0, 16, 2, 5, { title: 'Wetter', opts: { preset: 'wetter' } }], ['gas', 0, 21, 2, 5, { title: 'Gasstand', opts: { view: 'gas' } }], ['radar', 0, 26, 2, 6, { title: 'Radar' }]],
  },
  laden: {
    desktop: [['flow', 0, 0, 5, 6, { title: 'Energiefluss' }], ['status', 5, 0, 3, 6], ['controls', 8, 0, 4, 6],
      ['plan', 0, 6, 7, 8], ['week', 7, 6, 5, 10],
      ['chart', 7, 16, 5, 8], ['energy', 0, 14, 7, 5], ['table', 0, 19, 7, 5, { title: 'Ladesitzungen', opts: { src: 'sessions' } }],
      ['renault', 0, 24, 6, 8, { title: 'Renault – alle Daten' }], ['table', 6, 24, 6, 8, { title: 'Renault-Abfragen (Verlauf)', opts: { src: 'renault', n: 40 } }],
      ['markdown', 0, 32, 12, 6, { title: 'So funktioniert’s', opts: { text: HELP } }]],
    phone: [['status', 0, 0, 2, 5], ['controls', 0, 5, 2, 5], ['flow', 0, 10, 2, 6, { title: 'Energiefluss' }], ['plan', 0, 16, 2, 8], ['week', 0, 24, 2, 12], ['chart', 0, 36, 2, 5], ['energy', 0, 41, 2, 4],
      ['table', 0, 45, 2, 4, { title: 'Ladesitzungen', opts: { src: 'sessions' } }], ['renault', 0, 49, 2, 9, { title: 'Renault – alle Daten' }], ['markdown', 0, 58, 2, 9, { title: 'So funktioniert’s', opts: { text: HELP } }]] },
  solar: [['flow', 12, 5, { title: 'Energiefluss' }], ['ertrag', 12, 5, { title: 'Solar-Ertrag je Tag/Woche/Monat/Jahr', opts: { by: 'day' } }], ['overview', 12, 5, { title: 'Autoladen: Solar- und Netzanteil gegen Solarertrag', opts: { by: 'day', stack: false, series: [{ key: 'solar', name: 'Solar geladen', src: 'sessions:wh_solar', fn: 'sum', scale: 0.001, unit: 'kWh', type: 'bar' }, { key: 'netz', name: 'Netz geladen', src: 'sessions:wh_netz', fn: 'sum', scale: 0.001, unit: 'kWh', type: 'bar' }, { key: 'pv', name: 'Solarertrag gesamt', src: 'series:pv_w', fn: 'integral_kwh', unit: 'kWh', type: 'line' }] } }], ['chart', 12, 6, { title: 'PV-Ertrag gemessen vs. Prognose', opts: { hours: 336, ahead: 400, ranges: [48, 168, 336, 720], series: [{ src: 'pvmess', name: 'PV gemessen', unit: 'W', type: 'scatter', size: 3, color: '#f5a524' }, { src: 'forecast:kalib', name: 'Voraussage WR-Leistung', unit: 'W', type: 'line', color: '#4aa3ff' }] } }], ['weather', 12, 5, { title: 'Sonne & PV-Prognose', opts: { preset: 'sonne', hours_back: 336, ahead: 400 } }]],
  wetter: {
    desktop: [['weather', 0, 0, 6, 6, { title: 'Wetter', opts: { preset: 'wetter' } }], ['radar', 6, 0, 6, 8, { title: 'Regenradar' }], ['satellit', 0, 6, 6, 8, { title: 'Satellit Europa', opts: { area: 'europe', type: 'visible' } }],
      ['satellit', 6, 8, 6, 8, { title: 'Satellit Welt', opts: { area: 'global', type: 'infrared' } }], ['weather', 0, 14, 6, 5, { title: 'Alle Spalten', opts: { preset: 'alle' } }]],
    phone: [['weather', 0, 0, 2, 6, { title: 'Wetter', opts: { preset: 'wetter' } }], ['radar', 0, 6, 2, 8, { title: 'Regenradar' }], ['satellit', 0, 14, 2, 8, { title: 'Satellit Europa', opts: { area: 'europe', type: 'visible' } }],
      ['satellit', 0, 22, 2, 8, { title: 'Satellit Welt', opts: { area: 'global', type: 'infrared' } }], ['weather', 0, 30, 2, 5, { title: 'Alle Spalten', opts: { preset: 'alle' } }]] },
  haus: {
    desktop: [['gas', 0, 0, 6, 6, { title: 'Gasstand', opts: { view: 'gas' } }], ['gas', 6, 0, 6, 6, { title: 'Betriebsstunden pro Tag', opts: { view: 'bet' } }], ['zaehler', 0, 6, 12, 20, { title: 'Zähler: Strom · Gas · Wasser' }]],
    phone: [['gas', 0, 0, 2, 6, { title: 'Gasstand', opts: { view: 'gas' } }], ['gas', 0, 6, 2, 6, { title: 'Betriebsstunden pro Tag', opts: { view: 'bet' } }], ['zaehler', 0, 12, 2, 40, { title: 'Zähler: Strom · Gas · Wasser' }]] },
  system: [['services', 12, 8, { title: 'Systemmanager' }], ['deploy', 12, 9, { title: 'Deploy' }], ['nachtruhe', 12, 9, { title: 'Nachtruhe' }], ['sammeln', 12, 10, { title: 'Daten für Claude' }], ['console', 12, 10, { title: 'Konsole' }]],
};
function defaultLayout(){
  const d = DEFAULT_LAYOUT[tab];
  let rows = [];
  if (d && d.desktop) rows = d[profile()].map(r => r.length > 5 ? r : [...r, {}]);
  else if (d){                                                   // Kacheln der Reihe nach nebeneinander (Desktop) bzw. untereinander (Handy)
    let x = 0, y = 0, rowH = 0;
    rows = d.map(([type, w, h, o]) => {
      if (PHONE()){ const r = [type, 0, y, 2, Math.min(h, 6), o]; y += r[4]; return r; }
      if (x + w > 12){ x = 0; y += rowH; rowH = 0; }
      const r = [type, x, y, w, h, o]; x += w; rowH = Math.max(rowH, h); return r;
    });
  }
  return { v: 1, widgets: rows.map(([type, x, y, w, h, o], i) => ({ id: 'w' + i + type, type, x, y, w, h, title: o.title || defs[type].title,
    opts: Object.assign(JSON.parse(JSON.stringify(defs[type].defaults || {})), o.opts || {}) })) };
}
const IC = d => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>';
const ICON = {
  uebersicht: IC('<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>'), laden: IC('<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>'),
  solar: IC('<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>'), wetter: IC('<path d="M7 18a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 9a4 4 0 0 1 0 9z"/>'),
  satell: IC('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>'), radar: IC('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12 18 6"/>'), gas: IC('<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z"/>'),
  haus: IC('<path d="M4 11 12 4l8 7M6 10v10h12V10M10 20v-5h4v5"/>'), zaehl: IC('<path d="M4 17a8 8 0 1 1 16 0M12 17l4-5"/>'), auto: IC('<path d="M5 16v-5l2-4h10l2 4v5M5 16h14M5 16v2h3v-2M16 16v2h3v-2"/>'),
  system: IC('<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>'), _: IC('<circle cx="12" cy="12" r="3"/>'),
};
function renderTabs(){
  const nav = $('#tabs'); nav.innerHTML = '';
  document.body.classList.toggle('onetab', tabs.length < 2);                       // Run-Manager: nur ein Reiter -> keine Leiste
  tabs.forEach(t => { const b = document.createElement('button'); b.innerHTML = (ICON[t.id] || ICON._) + '<span></span>'; b.lastChild.textContent = t.title; b.className = t.id === tab ? 'on' : ''; b.onclick = () => switchTab(t.id); nav.appendChild(b); });
  const add = document.createElement('button'); add.className = 'tabadd'; add.textContent = '＋'; add.title = 'Reiter hinzufügen'; add.onclick = addTab; nav.appendChild(add);
}
async function saveTabs(){ try { await api.put('/api/tabs', { tabs }); } catch (e) { toast('Reiter nicht gespeichert: ' + (e && e.message), true); } }
async function switchTab(id){
  if (id === tab) return;
  if (editing){ collect(); clearTimeout(saveT); try { await api.put('/api/layout/' + layoutKey(), layout); } catch (e) { /* egal */ } }
  tab = id; try { localStorage.setItem('dash.tab', id); } catch (e) { /* egal */ }
  renderTabs(); await loadLayout(); buildGrid(); pullStatus();
}
async function addTab(){
  const t = await ask('Name des neuen Reiters'); if (!t || !t.trim()) return;
  let id = t.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'tab'; let n = 2; while (tabs.some(x => x.id === id)) id = id.slice(0, 6) + n++;
  tabs.push({ id, title: t.trim().slice(0, 24) }); await saveTabs(); tab = ''; await switchTab(id);
}
async function renameTab(){
  const t = await ask('Neuer Name', (tabs.find(x => x.id === tab) || {}).title); if (!t || !t.trim()) return;
  tabs.find(x => x.id === tab).title = t.trim().slice(0, 24); await saveTabs(); renderTabs();
}
async function deleteTab(){
  if (tab === 'laden') return toast('Der Reiter „Laden“ bleibt.', true);
  if (await dialog('Reiter löschen?', 'Reiter „' + esc(tabs.find(x => x.id === tab).title) + '“ mit allen Kacheln entfernen?', [{ label: 'Abbrechen' }, { label: 'Löschen', cls: 'btn danger', value: true }]) !== true) return;
  tabs = tabs.filter(x => x.id !== tab); await saveTabs(); tab = ''; await switchTab('laden');
}
async function loadLayout(){
  let l = null; try { l = await api.get('/api/layout/' + layoutKey()); } catch (e) { /* Standard */ }
  layout = l && Array.isArray(l.widgets) ? l : defaultLayout();
  layout.widgets = layout.widgets.filter(w => !REMOVED_TYPES.has(w.type));      // Kacheltypen, die es nicht mehr gibt, nicht als Fehlerkachel zeigen
  if (tab === 'system' && l && !layout.nr_seen && !layout.widgets.some(w => w.type === 'nachtruhe')){          // einmalig: neue Kachel "Nachtruhe" in ein gespeichertes System-Layout aufnehmen
    const nw = defaultLayout().widgets.find(w => w.type === 'nachtruhe');
    if (nw) layout.widgets.push(Object.assign({}, nw, { id: 'wnr', y: layout.widgets.reduce((m, w) => Math.max(m, (w.y || 0) + (w.h || 1)), 0) }));
    layout.nr_seen = true;
  }
}
const REMOVED_TYPES = new Set(['snapshot']);

// ---------------------------------------------------------------- Dialoge
function dialog(title, body, actions){
  return new Promise(resolve => {
    const d = $('#dlg'); $('#dlg-title').textContent = title;
    const b = $('#dlg-body'); b.innerHTML = ''; typeof body === 'string' ? (b.innerHTML = body) : b.appendChild(body);
    const a = $('#dlg-actions'); a.innerHTML = '';
    let done = false;
    const close = v => { if (done) return; done = true; d.close(); resolve(v); };
    actions.forEach(x => { const btn = document.createElement('button'); btn.type = 'button'; btn.className = x.cls || 'btn'; btn.textContent = x.label;
      btn.onclick = async () => { const r = x.run ? await x.run() : undefined; if (r !== false) close(x.value !== undefined ? x.value : r); }; a.appendChild(btn); });
    d.oncancel = () => { done = true; resolve(undefined); };
    d.onclose = () => { if (!done && !d.open) { done = true; resolve(undefined); } };   // close-Ereignis kommt verzoegert: nicht ein neu geoeffnetes Fenster beenden
    d.showModal();
    const first = b.querySelector('input,select,textarea'); if (first) setTimeout(() => first.focus(), 30);
  });
}
async function ask(label, def = '', type = 'text'){
  const w = document.createElement('div'); w.className = 'fld';
  w.innerHTML = `<label>${esc(label)}</label><input type="${type}" value="${esc(def)}">`;
  const i = w.querySelector('input'); let val = null;
  i.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); $('#dlg-actions .primary').click(); } });
  const r = await dialog('Eingabe', w, [{ label: 'Abbrechen', value: null }, { label: 'OK', cls: 'primary', value: true, run: () => { val = i.value; } }]);
  return r === undefined || r === null ? null : val;
}
async function pinDialog(){
  if (!me.pin_set){ toast('Kein PIN eingerichtet: python Dashboard/set_password.py --pin', true); return false; }
  const w = document.createElement('div'); w.className = 'fld';
  w.innerHTML = '<label>PIN für Befehle</label><input type="password" inputmode="numeric" autocomplete="off"><div class="err pe"></div>';
  const i = w.querySelector('input');
  i.addEventListener('keydown', e => { if (e.key === 'Enter'){ e.preventDefault(); $('#dlg-actions .primary').click(); } });
  const r = await dialog('Befehle freigeben', w, [{ label: 'Abbrechen', value: false }, { label: 'Freigeben', cls: 'primary', value: true, run: async () => {
    try { await api.post('/api/unlock', { pin: i.value }); await refreshMe(); return true; } catch (e) { w.querySelector('.pe').textContent = e.message; return false; } } }]);
  return r === true;
}
async function command(cmd, data){
  try { const r = await api.post('/api/command/' + cmd, data); pullStatus(); return r; }
  catch (e) {
    if (e.status === 403){
      if (await pinDialog()){ const r = await api.post('/api/command/' + cmd, data); pullStatus(); return r; }
      throw null;
    }
    throw e;
  }
}

// ---------------------------------------------------------------- Status-Strom
function pushStatus(s){ latest = s; statusFns.forEach(f => { try { f(s); } catch (e) { console.error(e); } }); }
async function pullStatus(){ try { pushStatus(await api.get('/api/status')); } catch (e) { /* SSE kuemmert sich */ } }
function connect(){
  if (es) es.close();
  es = new EventSource('/api/stream');
  es.addEventListener('status', e => { $('#dot').classList.add('on'); pushStatus(JSON.parse(e.data)); });
  es.onerror = () => { $('#dot').classList.remove('on'); es.close(); es = null; setTimeout(async () => { await refreshMe(); if (me.auth) connect(); }, 3000); };
}
function ctxFor(w, def){
  return { id: w.id, opts: w.opts, def, api, bus, header: (inst.get(w.id) || {}).el ? inst.get(w.id).el.querySelector('.wx') : null, echarts: window.echarts, ask, command,
    unlocked: () => !!me.unlocked,
    onStatus(fn){ statusFns.add(fn); if (latest) { try { fn(latest); } catch (e) { console.error(e); } } return () => statusFns.delete(fn); },
    setTitle(t){ w.title = t; const x = inst.get(w.id); if (x) x.el.querySelector('.wt').textContent = t; } };
}

// ---------------------------------------------------------------- Kacheln
function mountWidget(w){
  const x = inst.get(w.id); const def = defs[w.type];
  const wb = x.wb; wb.innerHTML = ''; wb.classList.remove('nopad'); x.el.querySelector('.wx').innerHTML = '';
  if (x.api && x.api.destroy) { try { x.api.destroy(); } catch (e) { console.error(e); } }
  x.api = null;
  if (!def){ wb.innerHTML = '<p class="muted">Unbekannter Kacheltyp „' + esc(w.type) + '“ (Plugin entfernt?)</p>'; return; }
  try { x.api = def.render(wb, ctxFor(w, def)) || {}; }
  catch (e) { console.error(e); wb.innerHTML = '<p class="bad">Fehler in der Kachel: ' + esc(e.message) + '</p>'; }
}
function createItem(w){
  const el = document.createElement('div'); el.className = 'grid-stack-item';
  el.setAttribute('gs-x', w.x); el.setAttribute('gs-y', w.y * hUnit); el.setAttribute('gs-w', w.w); el.setAttribute('gs-h', w.h * hUnit); el.setAttribute('gs-id', w.id);
  el.dataset.wid = w.id;
  el.innerHTML = '<div class="grid-stack-item-content"><div class="wh"><span class="wt"></span><span class="wx"></span><span class="wa"><button class="gear" title="Einstellungen">⚙</button><button class="del" title="Entfernen">✕</button></span></div><div class="wb"></div></div>';
  el.querySelector('.wt').textContent = w.title || (defs[w.type] || {}).title || w.type;
  el.querySelector('.gear').onclick = () => editWidget(w.id);
  el.querySelector('.del').onclick = () => removeWidget(w.id);
  return el;
}
const FINE = 7;
function chartTile(wb){ return !!wb.querySelector('canvas, .cv, [_echarts_instance_], .echarts'); }
function fitTile(id){
  const x = inst.get(id); if (!x || hUnit === 1 || editing || !grid) return;
  const wb = x.wb, content = x.el.querySelector('.grid-stack-item-content'), wh = content.querySelector('.wh');
  const node = x.el.gridstackNode; if (!node) return;
  const chrome = (wh ? wh.offsetHeight : 0) + 12;                                   // Kopfzeile + Rand (2 x 5 px Einschub + Rahmen)
  let need;
  if (chartTile(wb)) { if (wb.scrollHeight <= wb.clientHeight + 2) return; need = chrome + wb.scrollHeight; }      // Diagramme: nur wachsen, wenn etwas abgeschnitten ist
  else {
    const keep = wb.style.cssText; wb.style.cssText = keep + ';flex:none;overflow:visible;height:auto';
    need = chrome + wb.offsetHeight; wb.style.cssText = keep;
  }
  const rows = Math.max(2, Math.ceil(need / 12));
  if (rows !== node.h) { fitting = true; try { grid.update(x.el, { h: rows }); } finally { setTimeout(() => { fitting = false; }, 50); } }
}
let fitting = false, fitT = null;
function fitAll(){ clearTimeout(fitT); fitT = setTimeout(() => { inst.forEach((x, id) => fitTile(id)); }, 120); }
function watchFit(id){
  const x = inst.get(id); if (!x || !window.MutationObserver) return;
  x.mo = new MutationObserver(fitAll); x.mo.observe(x.wb, { childList: true, subtree: true, characterData: true });
  [200, 800, 2500].forEach(ms => setTimeout(fitAll, ms));
}
// Vollbild (Querformat) fuer Diagramm- und Radarkacheln: Knopf neben dem Titel
function toggleFs(target){
  if (document.fullscreenElement || target.classList.contains('fs-fake')){
    target.classList.remove('fs-fake'); document.body.classList.remove('fs-open');
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    try { screen.orientation.unlock(); } catch (e) { /* egal */ }
    return;
  }
  const lock = () => { try { screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* nicht unterstuetzt */ } };
  if (target.requestFullscreen) target.requestFullscreen().then(lock).catch(() => { target.classList.add('fs-fake'); document.body.classList.add('fs-open'); lock(); });
  else { target.classList.add('fs-fake'); document.body.classList.add('fs-open'); lock(); }
}
document.addEventListener('fullscreenchange', () => {
  const on = !!document.fullscreenElement;
  document.querySelectorAll('.fsb').forEach(b => { b.textContent = (on && b.closest('.grid-stack-item-content') === document.fullscreenElement) ? '✕' : '⛶'; });
  if (!on) { try { screen.orientation.unlock(); } catch (e) { /* egal */ } }
  setTimeout(() => window.dispatchEvent(new Event('resize')), 150);
});
function addFs(id){
  const x = inst.get(id); if (!x || x.fs) return;
  if (!(chartTile(x.wb) || x.wb.querySelector('.rmap'))) return;
  const wh = x.el.querySelector('.wh'); if (!wh) return;
  const b = document.createElement('button'); b.className = 'fsb'; b.textContent = '⛶'; b.title = 'Vollbild (Querformat)';
  b.onclick = ev => { ev.stopPropagation(); toggleFs(x.el.querySelector('.grid-stack-item-content')); };
  wh.insertBefore(b, wh.querySelector('.wa')); x.fs = true;
}
function addToGrid(w){
  const el = createItem(w);
  $('#grid').appendChild(el);
  grid.makeWidget(el);
  inst.set(w.id, { el, wb: el.querySelector('.wb'), api: null });
  mountWidget(w);
  watchFit(w.id);
  [400, 1500, 4000].forEach(ms => setTimeout(() => addFs(w.id), ms));
}
function buildGrid(){
  if (grid) { grid.destroy(false); }
  inst.forEach(x => { if (x.api && x.api.destroy) try { x.api.destroy(); } catch (e) { /* egal */ } });
  inst.clear(); $('#grid').innerHTML = ''; statusFns.clear();
  hUnit = PHONE() && !editing ? FINE : 1;
  grid = GridStack.init({ column: PHONE() ? 2 : 12, cellHeight: PHONE() ? (hUnit > 1 ? 12 : 84) : 72, margin: 2, float: false, staticGrid: !editing, animate: true,
    draggable: { handle: '.wh' }, disableOneColumnMode: true }, '#grid');
  grid.on('change', () => { if (!fitting) scheduleSave(); });
  layout.widgets.forEach(addToGrid);
  $('#empty').hidden = layout.widgets.length > 0;
}
function collect(){
  if (hUnit > 1) return;                      // Handy-Anzeige (feine Zeilen): nichts zurueckschreiben, sonst gehen Reihenfolge und Hoehen verloren (gleiche gerundete y)
  const byId = new Map(layout.widgets.map(w => [w.id, w]));
  grid.engine.nodes.forEach(n => { const w = byId.get(n.el.dataset.wid); if (w) { w.x = n.x; w.w = n.w; w.y = Math.floor(n.y / hUnit); w.h = Math.max(1, Math.ceil(n.h / hUnit)); } });
}
function scheduleSave(){
  if (hUnit > 1) return;                      // in der Handy-Anzeige aendert sich das gespeicherte Layout nie
  clearTimeout(saveT);
  saveT = setTimeout(async () => { try { collect(); await api.put('/api/layout/' + layoutKey(), layout); } catch (e) { toast('Layout nicht gespeichert: ' + (e && e.message), true); } }, 700);
}
function removeWidget(id){
  const x = inst.get(id); if (!x) return;
  if (x.api && x.api.destroy) try { x.api.destroy(); } catch (e) { /* egal */ }
  grid.removeWidget(x.el, true); inst.delete(id);
  layout.widgets = layout.widgets.filter(w => w.id !== id);
  $('#empty').hidden = layout.widgets.length > 0; scheduleSave();
}
function fieldHtml(f, v){
  const id = 'f_' + f.key;
  if (f.type === 'bool') return `<div class="fld"><label class="chk"><input type="checkbox" id="${id}" ${v ? 'checked' : ''}> ${esc(f.label)}</label></div>`;
  if (f.type === 'number') return `<div class="fld"><label>${esc(f.label)}</label><input type="number" step="any" id="${id}" value="${v ?? ''}"></div>`;
  if (f.type === 'select') return `<div class="fld"><label>${esc(f.label)}</label><select id="${id}">${(f.options || []).map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
  if (f.type === 'json' || f.type === 'textarea') return `<div class="fld"><label>${esc(f.label)}</label><textarea id="${id}" spellcheck="false">${esc(f.type === 'json' ? JSON.stringify(v ?? null, null, 1) : (v ?? ''))}</textarea></div>`;
  return `<div class="fld"><label>${esc(f.label)}</label><input type="text" id="${id}" value="${esc(v ?? '')}"></div>`;
}
async function editWidget(id){
  const w = layout.widgets.find(x => x.id === id), def = defs[w.type];
  const box = document.createElement('div');
  const merged = deepMerge(def ? (def.defaults || {}) : {}, w.opts || {});
  box.innerHTML = `<div class="fld"><label>Titel</label><input type="text" id="f_title" value="${esc(w.title || '')}"></div>` +
    ((def && def.settings) || []).map(f => fieldHtml(f, dig(merged, f.key))).join('') +
    `<details><summary class="muted">Alle Einstellungen als JSON</summary><div class="fld"><textarea id="f_raw" spellcheck="false">${esc(JSON.stringify(merged, null, 1))}</textarea></div></details><div class="err" id="f_err"></div>`;
  const rawStart = box.querySelector('#f_raw').value;
  await dialog('Kachel einstellen: ' + (def ? def.title : w.type), box, [
    { label: 'Abbrechen' },
    { label: 'Speichern', cls: 'primary', run: () => {
      let opts;
      try {
        const raw = box.querySelector('#f_raw').value;
        opts = raw !== rawStart ? JSON.parse(raw) : JSON.parse(rawStart);
        if (raw === rawStart) for (const f of (def.settings || [])) {
          const e = box.querySelector('#f_' + f.key); let v;
          if (f.type === 'bool') v = e.checked; else if (f.type === 'number') v = e.value === '' ? null : Number(e.value);
          else if (f.type === 'json') v = JSON.parse(e.value || 'null'); else v = e.value;
          opts[f.key] = v;
        }
      } catch (e) { box.querySelector('#f_err').textContent = 'Ungültiges JSON: ' + e.message; return false; }
      w.opts = opts; w.title = box.querySelector('#f_title').value || (def && def.title) || w.type;
      inst.get(w.id).el.querySelector('.wt').textContent = w.title;
      mountWidget(w); scheduleSave();
    } }]);
}
async function addDialog(){
  const list = document.createElement('div'); list.className = 'list';
  Object.entries(defs).forEach(([type, d]) => {
    const it = document.createElement('div'); it.className = 'item';
    it.innerHTML = `<div><b>${esc(d.title)}</b><small>${esc(d.description || '')}${pluginMeta[type] ? ' · Plugin' : ''}</small></div><span>＋</span>`;
    it.onclick = () => { $('#dlg').close(); list.dispatchEvent(new CustomEvent('pick', { detail: type })); };
    list.appendChild(it);
  });
  const pick = new Promise(res => list.addEventListener('pick', e => res(e.detail)));
  dialog('Kachel hinzufügen', list, [{ label: 'Abbrechen' }]);
  const type = await Promise.race([pick, new Promise(r => $('#dlg').addEventListener('close', () => setTimeout(() => r(null), 50), { once: true }))]);
  if (!type) return;
  collect();
  const d = defs[type];
  const maxY = layout.widgets.reduce((m, w) => Math.max(m, w.y + w.h), 0);
  const w = { id: 'w' + Date.now().toString(36), type, x: 0, y: maxY, w: Math.min(d.w || 4, PHONE() ? 2 : 12), h: d.h || 3, title: d.title, opts: JSON.parse(JSON.stringify(d.defaults || {})) };
  layout.widgets.push(w); addToGrid(w); $('#empty').hidden = true; scheduleSave();
  if ((d.settings || []).length) editWidget(w.id);
}

// ---------------------------------------------------------------- Menue
async function menu(){
  const items = [
    ['🎨 Farbschema: ' + ({ auto: 'automatisch', light: 'hell', dark: 'dunkel' }[localStorage.getItem('dash.theme') || 'auto']), cycleTheme],
    ['📱 Geräte & Anmeldungen', devicesDialog], ['📜 Protokoll (Anmeldungen, Befehle)', auditDialog],
    ['✎ Reiter umbenennen', renameTab], ['🗑 Reiter löschen', deleteTab], ['⬇ Layout exportieren / ⬆ importieren', layoutIo], ['↺ Layout zurücksetzen', resetLayout], ['⟳ Plugins neu laden', () => location.reload()], ['⎋ Abmelden', logout]];
  const list = document.createElement('div'); list.className = 'list'; let chosen = null;
  items.forEach(([t, fn]) => { const it = document.createElement('div'); it.className = 'item'; it.textContent = t; it.onclick = () => { chosen = fn; $('#dlg').close(); }; list.appendChild(it); });
  await dialog('Menü', list, [{ label: 'Schließen' }]);
  if (chosen) setTimeout(chosen, 0);
}
function cycleTheme(){
  const cur = localStorage.getItem('dash.theme') || 'auto', nxt = { auto: 'light', light: 'dark', dark: 'auto' }[cur];
  try { localStorage.setItem('dash.theme', nxt); } catch (e) { /* egal */ }
  applyTheme(); toast('Farbschema: ' + { auto: 'automatisch', light: 'hell', dark: 'dunkel' }[nxt]);
}
function applyTheme(){
  let t = 'auto'; try { t = localStorage.getItem('dash.theme') || 'auto'; } catch (e) { /* egal */ }
  if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  setTimeout(() => bus.emit('theme'), 30);
}
async function devicesDialog(){
  const r = await api.get('/api/devices');
  const box = document.createElement('div'); box.className = 'list';
  r.devices.forEach(d => { const it = document.createElement('div'); it.className = 'item';
    it.innerHTML = `<div><b>${esc(d.name)}</b>${d.current ? ' <span class="badge">dieses Gerät</span>' : ''}<small>${esc(d.ip)} · zuletzt ${new Date(d.last * 1000).toLocaleString('de-DE')} · gültig bis ${new Date(d.expires * 1000).toLocaleDateString('de-DE')}</small></div>`;
    const b = document.createElement('button'); b.className = 'btn danger'; b.textContent = 'Sperren';
    b.onclick = async e => { e.stopPropagation(); try { await command_plain('/api/devices/revoke', { id: d.id }); it.remove(); } catch (er) { if (er) toast(er.message, true); } };
    it.appendChild(b); box.appendChild(it); });
  await dialog('Angemeldete Geräte', box, [{ label: 'Alle sperren', cls: 'btn danger', run: async () => { try { await command_plain('/api/devices/revoke', { all: true }); location.reload(); } catch (er) { if (er) toast(er.message, true); return false; } } }, { label: 'Schließen' }]);
}
async function command_plain(url, body){
  try { return await api.post(url, body); } catch (e) { if (e.status === 403 && await pinDialog()) return api.post(url, body); throw e; }
}
async function auditDialog(){
  let lines;
  try { lines = (await (async () => { try { return await api.get('/api/audit'); } catch (e) { if (e.status === 403 && await pinDialog()) return api.get('/api/audit'); throw e; } })()).lines; }
  catch (e) { if (e) toast(e.message, true); return; }
  const pre = document.createElement('pre'); pre.style.cssText = 'max-height:50vh;overflow:auto;font-size:12px;white-space:pre-wrap'; pre.textContent = lines.reverse().join('\n') || '(leer)';
  await dialog('Protokoll', pre, [{ label: 'Schließen' }]);
}
async function layoutIo(){
  collect();
  const box = document.createElement('div');
  box.innerHTML = '<div class="fld"><label>Layout (JSON) – zum Sichern kopieren, zum Importieren ersetzen und „Importieren“</label><textarea id="io" style="min-height:220px" spellcheck="false"></textarea></div><div class="err" id="ioe"></div>';
  box.querySelector('#io').value = JSON.stringify(layout, null, 1);
  await dialog('Layout', box, [{ label: 'Schließen' }, { label: 'Importieren', cls: 'primary', run: async () => {
    try { const l = JSON.parse(box.querySelector('#io').value); if (!l || !Array.isArray(l.widgets)) throw new Error('„widgets“ fehlt'); layout = l; await api.put('/api/layout/' + layoutKey(), layout); buildGrid(); toast('Importiert'); }
    catch (e) { box.querySelector('#ioe').textContent = e.message; return false; } } }]);
}
async function resetLayout(){
  const r = await dialog('Layout zurücksetzen?', 'Alle Kacheln dieses Reiters (Geräteprofil ' + profile() + ') werden auf den Standard gesetzt.', [{ label: 'Abbrechen' }, { label: 'Zurücksetzen', cls: 'btn danger', value: true }]);
  if (r !== true) return;
  layout = defaultLayout(); buildGrid(); await api.put('/api/layout/' + layoutKey(), layout); toast('Zurückgesetzt');
}
async function logout(){ try { await api.post('/api/logout'); } catch (e) { /* egal */ } location.reload(); }

// ---------------------------------------------------------------- Start
async function refreshMe(){
  try { me = await api.get('/api/me'); } catch (e) { return me; }
  $('#title').textContent = me.title || 'Laden & Solar'; document.title = me.title || document.title;
  document.querySelectorAll('.xlink').forEach(n => n.remove());                 // Link zur anderen App (Dashboard <-> Run-Manager)
  (me.links || []).forEach(l => { const x = document.createElement('a'); x.className = 'tb xlink'; x.href = l.url; x.textContent = '↗ ' + l.title; x.title = l.title + ' öffnen'; x.style.textDecoration = 'none'; $('#btn-edit').before(x); });
  if (me.mode === 'run') $('#btn-edit').hidden = true;
  const b = $('#btn-lock'); b.textContent = me.unlocked ? '🔓' : '🔒'; b.classList.toggle('unlocked', !!me.unlocked);
  b.title = me.unlocked ? ('Befehle freigegeben' + (me.unlock_until ? ' bis ' + new Date(me.unlock_until * 1000).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '')) : 'Befehle freigeben (PIN)';
  return me;
}
async function loadPlugins(){
  try {
    const r = await api.get('/api/plugins');
    for (const p of r.plugins){
      try {
        const m = await import(p.script);
        const mod = m.default || {};
        defs['plugin:' + p.id] = { id: 'plugin:' + p.id, title: p.title, description: p.description, w: p.w, h: p.h, defaults: p.defaults, settings: mod.settings || Object.keys(p.defaults || {}).map(k => ({ key: k, label: k, type: typeof p.defaults[k] === 'number' ? 'number' : (typeof p.defaults[k] === 'boolean' ? 'bool' : 'text') })), render: mod.render };
        pluginMeta['plugin:' + p.id] = p;
      } catch (e) { console.error('Plugin', p.id, e); toast('Plugin ' + p.id + ': ' + e.message, true); }
    }
  } catch (e) { /* keine Plugins */ }
}
async function boot(){
  $('#login').hidden = true;
  await loadPlugins();
  try { tabs = (await api.get('/api/tabs')).tabs; } catch (e) { /* ein Reiter */ }
  let want = 'uebersicht'; try { want = localStorage.getItem('dash.tab') || 'uebersicht'; } catch (e) { /* egal */ }
  tab = tabs.some(x => x.id === want) ? want : tabs[0].id;
  renderTabs();
  try { await loadLayout(); buildGrid(); }
  catch (e) { console.error(e); showErr('Aufbau von „' + tab + '“ fehlgeschlagen: ' + (e && e.message || e)); }
  diagGrid();
  if (me.mode === 'run') $('#dot').classList.add('on'); else { pullStatus(); connect(); }     // Run-Manager hat keinen Live-Datenstrom
  setInterval(refreshMe, 30000);
}
// sichtbare Fehlermeldung (am Handy gibt es keine Entwicklerkonsole)
function showErr(msg){
  let b = document.getElementById('errbar');
  if (!b){ b = document.createElement('div'); b.id = 'errbar'; b.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99999;background:#7a1f1f;color:#fff;font:12px/1.3 monospace;padding:6px 8px;max-height:30vh;overflow:auto;white-space:pre-wrap'; b.onclick = () => b.remove(); document.body.appendChild(b); }
  b.textContent += (b.textContent ? '\n' : '') + msg;
}
window.addEventListener('error', e => /ResizeObserver loop/.test(e.message || '') ? null : showErr('Fehler: ' + e.message + (e.filename ? ' (' + String(e.filename).split('/').pop() + ':' + e.lineno + ')' : '')));
window.addEventListener('unhandledrejection', e => showErr('Fehler: ' + (e.reason && e.reason.message || e.reason)));
function diagGrid(){
  setTimeout(() => {
    const n = document.querySelectorAll('#grid .grid-stack-item').length, want = layout ? layout.widgets.length : -1;
    if (want !== n) showErr('Kacheln: Layout hat ' + want + ', im Gitter ' + n + ' (Reiter ' + tab + ', Profil ' + profile() + ')');
  }, 1500);
}
function showLogin(){
  $('#login').hidden = false; $('#login-title').textContent = me.title || 'Anmelden'; $('#pw').focus();
}
$('#login-form').addEventListener('submit', async e => {
  e.preventDefault(); $('#login-err').textContent = '';
  try {
    await api.post('/api/login', { password: $('#pw').value, remember: $('#remember').checked, name: (navigator.userAgentData && navigator.userAgentData.platform || navigator.platform || '') + ' – ' + (/Android|iPhone|Mobile/.test(navigator.userAgent) ? 'Handy' : 'PC') });
    $('#pw').value = ''; await refreshMe(); boot();
  } catch (er) { $('#login-err').textContent = er.message; }
});
bus.on('unauth', async () => { await refreshMe(); if (!me.auth) { if (es) es.close(); showLogin(); } });
$('#btn-edit').onclick = () => {
  collect();                                                       // mit der Einheit des alten Modus sichern, bevor sie wechselt
  editing = !editing; document.body.classList.toggle('editing', editing); $('#btn-edit').classList.toggle('on', editing);
  $('#btn-add').hidden = !editing;
  if (PHONE()) buildGrid(); else grid.setStatic(!editing);          // Handy: Zeileneinheit wechselt (Bearbeiten grob, Anzeige fein und passend zum Inhalt)
  if (!editing) { clearTimeout(saveT); api.put('/api/layout/' + layoutKey(), layout).catch(() => {}); }
};
$('#btn-add').onclick = addDialog;
$('#btn-menu').onclick = menu;
$('#btn-lock').onclick = async () => {
  if (me.unlocked && me.pin_set) { await api.post('/api/lock'); await refreshMe(); toast('Befehle gesperrt'); }
  else if (me.unlocked) toast('Befehle sind ohne PIN freigegeben (DASH_COMMANDS_WITHOUT_PIN)');
  else if (await pinDialog()) toast('Befehle freigegeben');
};
let lastProfile = profile();
window.addEventListener('resize', () => { fitAll(); clearTimeout(window._rz); window._rz = setTimeout(() => { if (document.fullscreenElement || document.body.classList.contains('fs-open')) return;      // Vollbild/Querformat: Seite nicht neu aufbauen (sonst endet das Vollbild sofort)
    if (me.auth && profile() !== lastProfile){ lastProfile = profile(); boot(); } }, 400); });
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => bus.emit('theme'));
(async () => { applyTheme(); await refreshMe(); if (me.auth) boot(); else showLogin(); })();
window.__dash = { get layout(){ return layout; }, get grid(){ return grid; }, inst };
