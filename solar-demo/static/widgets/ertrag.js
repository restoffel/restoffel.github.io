import { api, makeChart, baseOption, deepMerge, noData, num } from '../lib.js?v=ed9e9bcc';

// Solar-Ertrag je Tag / Woche / Monat / Jahr aus der Vorberechnung (Dienst ertrag_vb). Sichtbarer Bereich je Einheit laenger
// (Tag: 4 Monate, Woche: 2 Jahre, Monat: 3 Jahre, Jahr: alle), ueber alle Daten verschiebbar und zoombar; Summe des sichtbaren Bereichs darunter.
const UNITS = [['day', 'Tag', 120], ['week', 'Woche', 104], ['month', 'Monat', 36], ['year', 'Jahr', 10]];
const MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const p2 = n => ('0' + n).slice(-2);
function label(ts, by){
  const d = new Date(ts * 1000);
  if (by === 'day' || by === 'week') return p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + '.' + (by === 'week' ? String(d.getFullYear()).slice(2) : '');
  if (by === 'month') return MON[d.getMonth()] + ' ' + String(d.getFullYear()).slice(2);
  return String(d.getFullYear());
}

export default {
  id: 'ertrag', title: 'Solar-Ertrag', description: 'Ertrag je Tag, Woche, Monat oder Jahr (kWh) aus der Vorberechnung, verschiebbar und zoombar, Summe des sichtbaren Bereichs', w: 8, h: 5,
  defaults: { by: 'day', echarts: {} },
  settings: [
    { key: 'by', label: 'Einheit beim Start (day | week | month | year)', type: 'select', options: ['day', 'week', 'month', 'year'] },
    { key: 'echarts', label: 'ECharts-Option (JSON)', type: 'json' },
  ],
  render(el, ctx){
    el.classList.add('nopad');
    el.innerHTML = '<div style="display:flex;flex-direction:column;height:100%"><div class="cv" style="flex:1;min-height:120px"></div><div class="tot muted" style="font-size:13px;padding:4px 10px 6px"></div></div>';
    const cv = el.querySelector('.cv'), tot = el.querySelector('.tot'), head = ctx.header || document.createElement('span');
    let by = ctx.opts.by || 'day', data = null, dead = false, timer = null;
    const show = () => (UNITS.find(u => u[0] === by) || UNITS[0])[2];
    const summe = (i0, i1) => {
      if (!data) return;
      let s = 0, n = 0; for (let i = Math.max(0, i0); i <= Math.min(data.v.length - 1, i1); i++) if (data.v[i] !== null) { s += data.v[i]; n++; }
      tot.textContent = n ? 'Sichtbar: ' + num(s, s >= 100 ? 0 : 1, 'kWh') + ' in ' + n + ' ' + (UNITS.find(u => u[0] === by) || UNITS[0])[1] + '-Abschnitten' : '';
    };
    const build = d => {
      const opt = baseOption(), n = d.t.length, s = Math.max(0, n - show());
      opt.legend = { show: false };
      opt.grid = { ...opt.grid, top: 14, bottom: 4 };
      opt.xAxis = { ...opt.xAxis, type: 'category', data: d.t.map(t => label(t, by)), axisLabel: { ...opt.xAxis.axisLabel, hideOverlap: true } };
      opt.yAxis = { ...opt.yAxis, axisLabel: { ...opt.yAxis.axisLabel, formatter: v => num(v, 0) + ' kWh' } };
      opt.series = [{ name: 'Ertrag', type: 'bar', data: d.v, itemStyle: { color: '#f5a524', borderRadius: [2, 2, 0, 0] }, barCategoryGap: '15%' }];
      opt.dataZoom = [{ type: 'inside', startValue: s, endValue: n - 1, filterMode: 'none' }, { type: 'slider', startValue: s, endValue: n - 1, height: 18, bottom: 0, filterMode: 'none', textStyle: { color: 'gray' } }];
      opt.grid.bottom = 28;
      if (!n) Object.assign(opt, noData(d.info && !d.info.vorhanden ? 'Noch keine Vorberechnung: Dienst ertrag_vb im Run-Manager starten' : 'Keine Daten'));
      summe(s, n - 1);
      return deepMerge(opt, ctx.opts.echarts || {});
    };
    const ch = makeChart(cv, build);
    const hook = () => { const c = ch.chart; if (c) c.on('datazoom', () => { const z = c.getOption().dataZoom[0]; summe(Math.round(z.startValue), Math.round(z.endValue)); }); };
    const refresh = async () => {
      if (dead) return;
      try { data = await api.get('/api/ertrag?by=' + by); ch.set(data); hook(); } catch (e) { /* naechster Versuch */ }
      timer = setTimeout(refresh, 600000);
    };
    UNITS.forEach(([k, txt]) => {
      const b = document.createElement('button'); b.textContent = txt; if (k === by) b.className = 'on';
      b.onclick = () => { by = k; [...head.children].forEach(x => x.className = ''); b.className = 'on'; clearTimeout(timer); refresh(); };
      head.appendChild(b);
    });
    refresh();
    return { destroy(){ dead = true; clearTimeout(timer); ch.dispose(); } };
  },
};
