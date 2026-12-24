import { api, makeChart, baseOption, deepMerge, noData, esc, num, cssv, toast } from '../lib.js?v=ed9e9bcc';

const PER = { hour: 'Std', day: 'Tag', week: 'Woche', month: 'Monat', year: 'Jahr', all: 'Gesamt' };      // Gesamt = alle Monate (bis 400), mit Summen in der Zeile darunter
const DEF_N = { hour: 48, day: 30, week: 26, month: 12, year: 5, all: 400 };
const API_BY = { all: 'month' };
function isoWeek(d){ const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return Math.ceil(((t - y0) / 864e5 + 1) / 7); }
function label(ts, by){
  const d = new Date(ts * 1000);
  if (by === 'hour') return d.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  if (by === 'day') return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
  if (by === 'week') return 'KW ' + isoWeek(d);
  if (by === 'month' || by === 'all') return d.toLocaleDateString('de-DE', { month: 'short', year: '2-digit' });
  return String(d.getFullYear());
}
const sum = a => a.reduce((s, v) => s + (v ?? 0), 0);

export default {
  id: 'overview', title: 'Übersicht', description: 'Tag/Woche/Monat/Jahr: Summen, Mittel, Zählerdifferenzen … – jede Reihe per Knopf zu-/abschaltbar', w: 8, h: 6,
  defaults: {
    by: 'month', periods: null, view: 'chart', stack: false, echarts: {},
    series: [
      { key: 'solar', name: 'Solar geladen', src: 'sessions:wh_solar', fn: 'sum', scale: 0.001, unit: 'kWh', type: 'bar' },
      { key: 'netz', name: 'Netz geladen', src: 'sessions:wh_netz', fn: 'sum', scale: 0.001, unit: 'kWh', type: 'bar' },
    ],
  },
  settings: [
    { key: 'by', label: 'Zeitraum (hour | day | week | month | year)', type: 'select', options: ['hour', 'day', 'week', 'month', 'year'] },
    { key: 'periods', label: 'Anzahl Abschnitte (leer = Standard je Zeitraum)', type: 'number' },
    { key: 'stack', label: 'Balken stapeln', type: 'bool' },
    { key: 'series', label: 'Datenreihen (JSON): key, name, src, fn (sum|mean|min|max|first|last|count|delta|integral_kwh|integral), scale (Faktor), offset, unit, type, axis, color, total, hide (am Anfang ausgeblendet)', type: 'json' },
    { key: 'echarts', label: 'ECharts-Option (JSON)', type: 'json' },
  ],
  render(el, ctx){
    el.classList.add('nopad');
    el.innerHTML = '<div class="ov" style="display:flex;flex-direction:column;height:100%"><div class="cv" style="flex:1;min-height:100px"></div><div class="tot muted" style="font-size:12px;padding:4px 12px"></div><div class="tb" style="display:none;overflow:auto;flex:1"></div></div>';
    const o = ctx.opts, rangeEl = ctx.header || document.createElement('span'), cv = el.querySelector('.cv'), tot = el.querySelector('.tot'), tbl = el.querySelector('.tb');
    let by = o.by || 'month', view = o.view || 'chart', rows = null, dead = false;
    const allSeries = o.series || [];
    const skey = 'dash.ov.' + ctx.id;
    let off = null; try { off = JSON.parse(localStorage.getItem(skey)); } catch (e) { /* egal */ }
    if (!Array.isArray(off)) off = allSeries.filter(s => s.hide).map(s => s.key);          // ausgeschaltete Reihen (pro Gerät gemerkt)
    const visible = () => allSeries.filter(s => !off.includes(s.key));
    const build = d => {
      const op = baseOption(); const ser = visible();
      const axes = Math.max(...ser.map(s => s.axis || 0), 0) + 1;
      op.xAxis = { type: 'category', data: d.labels, axisLabel: { color: cssv('--mute'), hideOverlap: true }, axisLine: { lineStyle: { color: cssv('--line') } } };
      op.tooltip.axisPointer = { type: 'shadow' }; delete op.dataZoom;
      op.yAxis = Array.from({ length: axes }, (_, i) => ({ ...baseOption().yAxis, position: i ? 'right' : 'left', splitLine: i ? { show: false } : baseOption().yAxis.splitLine,
        name: [...new Set(ser.filter(s => (s.axis || 0) === i && s.unit).map(s => s.unit))].join(' / '), nameTextStyle: { color: 'gray', align: i ? 'right' : 'left' } }));
      op.series = ser.map(s => ({ name: s.name || s.key, type: s.type || 'bar', yAxisIndex: s.axis || 0, data: d.vals[s.key], stack: (o.stack && (s.type || 'bar') === 'bar') ? 's' : undefined,
        itemStyle: s.color ? { color: s.color } : undefined, showSymbol: false, smooth: s.type === 'line', connectNulls: false, barMaxWidth: 36 }));
      if (!d.labels.length) Object.assign(op, noData('Keine Daten im Zeitraum'));
      return deepMerge(op, o.echarts || {});
    };
    const ch = makeChart(cv, build);
    async function load(){
      const n = (by === o.by && o.periods) ? o.periods : DEF_N[by];
      const res = await Promise.all((o.series || []).map(s => api.get('/api/agg?src=' + encodeURIComponent(s.src) + '&by=' + (API_BY[by] || by) + '&fn=' + (s.fn || 'sum') + '&periods=' + n
        + '&scale=' + (s.scale ?? 1) + '&offset=' + (s.offset ?? 0)).catch(e => ({ t: [], v: [], err: e.message }))));
      const errs = res.filter(r => r.err).map(r => r.err); if (errs.length) toast('Übersicht: ' + errs[0], true);
      const T = [...new Set(res.flatMap(r => r.t))].sort((a, b) => a - b);
      const vals = {}; (o.series || []).forEach((s, i) => { const m = new Map(res[i].t.map((t, k) => [t, res[i].v[k]])); vals[s.key] = T.map(t => m.has(t) ? m.get(t) : null); });
      rows = { T, vals, labels: T.map(t => label(t, by)) };
      ch.set(rows); renderTable(); renderTotals();
    }
    function renderTotals(){
      tot.textContent = visible().map(s => { const a = rows.vals[s.key] || []; const how = s.total || (['mean', 'min', 'max', 'last', 'first'].includes(s.fn) ? 'mean' : 'sum');
        if (how === 'none') return null; const v = how === 'sum' ? sum(a) : (a.filter(x => x != null).length ? sum(a) / a.filter(x => x != null).length : null);
        return (s.name || s.key) + ': ' + (how === 'sum' ? 'Σ ' : 'Ø ') + num(v, Math.abs(v || 0) < 10 ? 2 : 0, s.unit || ''); }).filter(Boolean).join('  ·  ');
    }
    function renderTable(){
      const ser = visible();
      tbl.innerHTML = '<table class="t"><thead><tr><th>' + PER[by] + '</th>' + ser.map(s => '<th>' + esc(s.name || s.key) + (s.unit ? ' [' + esc(s.unit) + ']' : '') + '</th>').join('') + '</tr></thead><tbody>'
        + rows.T.map((t, i) => '<tr><td>' + esc(rows.labels[i]) + '</td>' + ser.map(s => '<td>' + (rows.vals[s.key][i] == null ? '–' : esc(num(rows.vals[s.key][i], 2))) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
      cv.style.display = view === 'chart' ? '' : 'none'; tbl.style.display = view === 'chart' ? 'none' : ''; el.querySelector('.ov').dataset.view = view;
    }
    function csv(){
      const ser = visible(); const q = v => '"' + String(v).replace(/"/g, '""') + '"';
      const lines = [[PER[by], ...ser.map(s => s.name || s.key)].map(q).join(';')].concat(rows.T.map((t, i) => [new Date(t * 1000).toISOString().slice(0, 10), ...ser.map(s => rows.vals[s.key][i] == null ? '' : String(rows.vals[s.key][i]).replace('.', ','))].join(';')));
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv' })); a.download = 'uebersicht_' + by + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    const btn = (t, fn, on) => { const b = document.createElement('button'); b.textContent = t; if (on) b.className = 'on'; b.onclick = fn; rangeEl.appendChild(b); return b; };
    Object.keys(PER).forEach(k => { const b = btn(PER[k], () => { by = k; [...rangeEl.children].forEach(x => { if (x.dataset.p) x.className = ''; }); b.className = 'on'; load(); }, k === by); b.dataset.p = 1; });
    allSeries.forEach(s => { const b = btn(s.name || s.key, () => {
      off = off.includes(s.key) ? off.filter(k => k !== s.key) : [...off, s.key]; try { localStorage.setItem(skey, JSON.stringify(off)); } catch (e) { /* egal */ }
      b.className = off.includes(s.key) ? '' : 'on'; if (rows) { ch.set(rows); renderTable(); renderTotals(); } }, !off.includes(s.key)); b.title = 'Reihe zu-/abschalten'; });
    btn('▦', () => { view = view === 'chart' ? 'table' : 'chart'; if (rows) renderTable(); }); btn('CSV', () => { if (rows) csv(); });
    load();
    const t = setInterval(() => { if (!dead) load(); }, 5 * 60 * 1000);
    return { destroy(){ dead = true; clearInterval(t); ch.dispose(); } };
  },
};
