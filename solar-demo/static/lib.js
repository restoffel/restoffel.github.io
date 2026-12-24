// Gemeinsame Hilfen fuer App und Kacheln (Plugins duerfen sie ebenfalls importieren: import {...} from './lib.js?v=cb5c286a')
export class ApiError extends Error { constructor(status, msg){ super(msg || ('HTTP ' + status)); this.status = status; } }

const listeners = {};
export const bus = {
  on(ev, fn){ (listeners[ev] = listeners[ev] || new Set()).add(fn); return () => listeners[ev].delete(fn); },
  emit(ev, data){ (listeners[ev] || []).forEach(fn => { try { fn(data); } catch (e) { console.error(e); } }); },
};

async function call(method, url, body){
  const opt = { method, credentials: 'same-origin', headers: {} };
  if (body !== undefined){ opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
  const r = await fetch(url, opt);
  let data = null; try { data = await r.json(); } catch (e) { /* leer */ }
  if (r.status === 401) bus.emit('unauth');
  if (!r.ok) throw new ApiError(r.status, data && data.error);
  return data;
}
export const api = { get: u => call('GET', u), post: (u, b) => call('POST', u, b === undefined ? {} : b), put: (u, b) => call('PUT', u, b) };

export const nf = (d = 0) => new Intl.NumberFormat('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
export function num(v, d = 0, unit = ''){ return (v === null || v === undefined || isNaN(v)) ? '–' : nf(d).format(v) + (unit ? '\u202f' + unit : ''); }
// Leistung lesbar: ab 1 kW "1,2 kW" (eine Nachkommastelle), darunter ganze Watt "51 W"
export function watt(w){ if (w === null || w === undefined || isNaN(w)) return '–'; const a = Math.abs(w); return a >= 1000 ? nf(1).format(w / 1000) + '\u202fkW' : nf(0).format(Math.round(w)) + '\u202fW'; }
export const wattAxis = v => Math.abs(v) >= 1000 ? nf(1).format(v / 1000) + ' kW' : nf(0).format(Math.round(v)) + ' W';
export function kw(w){ return watt(w); }
export function hhmm(t){ if (!t) return '–'; const d = new Date(t); return d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }); }
export function dayhhmm(t){ if (!t) return '–'; const d = new Date(t); return d.toLocaleString('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit' }); }
export function esc(s){ return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
export const cssv = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
export const colors = () => [1, 2, 3, 4, 5, 6].map(i => cssv('--c' + i));

export function dig(obj, path){
  let cur = obj;
  for (const p of String(path || '').split('.')){ if (p === '') continue; if (cur == null) return undefined; cur = cur[p]; }
  return cur;
}
export function deepMerge(a, b){
  if (b === undefined) return a;
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)){
    const o = { ...a }; for (const k of Object.keys(b)) o[k] = deepMerge(a[k], b[k]); return o;
  }
  return b;
}

// ---------- Diagramme (ECharts) ----------
export function baseOption(){
  const fg = cssv('--fg'), mute = cssv('--mute'), line = cssv('--line');
  return {
    color: colors(), backgroundColor: 'transparent', textStyle: { color: fg, fontFamily: 'inherit' },
    animationDuration: 300, grid: { left: 8, right: 12, top: 30, bottom: 6, containLabel: true },
    legend: { top: 0, textStyle: { color: mute }, icon: 'roundRect', itemWidth: 12, itemHeight: 6 },
    tooltip: { show: false, trigger: 'none' },                       // keine Einblendung beim Antippen (fuellte auf dem Handy den Bildschirm): nur Zoomen und Schieben
    xAxis: { type: 'time', axisLine: { lineStyle: { color: line } }, axisLabel: { color: mute, hideOverlap: true }, splitLine: { show: false } },
    yAxis: { type: 'value', axisLine: { show: false }, axisLabel: { color: mute }, splitLine: { lineStyle: { color: line, type: 'dashed' } } },
    dataZoom: [{ type: 'inside', filterMode: 'none' }],
  };
}
// Erzeugt ein Diagramm, das mit der Kachel mitwaechst und beim Hell/Dunkel-Wechsel neu aufgebaut wird.
export function makeChart(el, build){
  el.classList.add('chart');
  let chart = null, last = null, dead = false;
  const init = () => {
    if (dead) return;
    if (chart) chart.dispose();
    chart = echarts.init(el, null, { renderer: 'svg' });          // Vektor-Grafik
    if (last) chart.setOption(build(last), true);
  };
  init();
  const ro = new ResizeObserver(() => { if (chart && el.clientWidth > 0) chart.resize(); });
  ro.observe(el);
  const off = bus.on('theme', init);
  return {
    get chart(){ return chart; },
    set(data){ last = data; if (chart) chart.setOption(build(data), true); },
    dispose(){ dead = true; ro.disconnect(); off(); if (chart) chart.dispose(); chart = null; },
  };
}

// Lange Meldungen (z. B. Dateipfade) umbrechen, sonst laufen sie ueber den Kachelrand
const wrapText = (s, n) => String(s).split('\n').map(l => l.length <= n ? l : l.replace(new RegExp('(.{1,' + n + '})(\\s+|\\\\|/|$)', 'g'), '$1$2\n').replace(/\n+$/, '')).join('\n');
export const noData = text => ({ graphic: [{ type: 'text', left: 'center', top: 'middle', silent: true, style: { text: wrapText(text || 'Keine Daten', 34), fill: cssv('--mute'), fontSize: 13, textAlign: 'center', lineHeight: 18 } }] });

export function toast(msg, bad = false){
  const t = document.getElementById('toast');
  t.textContent = msg; t.className = 'show' + (bad ? ' bad' : '');
  clearTimeout(toast._t); toast._t = setTimeout(() => { t.className = ''; }, 3200);
}

export function lastValue(arr){ for (let i = arr.length - 1; i >= 0; i--) if (arr[i] !== null && arr[i] !== undefined) return arr[i]; return null; }
export const sleep = ms => new Promise(r => setTimeout(r, ms));
