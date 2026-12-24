import { api, makeChart, baseOption, deepMerge, noData, cssv } from '../lib.js?v=9e712aa5';

// Gas-Plots wie im Qt-Fenster (Daten: /api/gas = Gasverbrauch_Visu_Proc.compute_view_data). view: 'gas' | 'bet'
const ORANGE = '#ff9a1f', GREEN = '#2bb673', BLUE = '#2f6fed', GREY = '#8b98a8', BROWN = '#a0643c';
const dash = (c, w = 1) => ({ color: c, width: w, type: 'dashed' });

function seriesFor(view, d, now){
  const S = [];
  const line = (name, data, style, extra) => S.push(Object.assign({ name, type: 'line', data, showSymbol: false, lineStyle: style, connectNulls: false, silent: true, large: false }, extra || {}));
  const dots = (name, data, color, size, extra) => S.push(Object.assign({ name, type: 'scatter', data, symbolSize: size, itemStyle: { color } }, extra || {}));
  if (view === 'gas'){
    const g = d.gas;
    ['Mittel', '+1σ', '−1σ', '+2σ', '−2σ'].forEach((n, i) => line('Standard ' + n, g.std[i], i === 0 ? { color: ORANGE, width: 2 } : dash(i < 3 ? ORANGE : GREEN), { z: 2 }));
    line('Modell', g.model_line, { color: BLUE, width: 1 });
    dots('Modell (Tage)', g.model_pts, BLUE, 4);
    dots('Gemessen', g.measured, ORANGE, 10, { itemStyle: { color: ORANGE, borderColor: '#000', borderWidth: 1 }, z: 6 });
    S.push({ name: 'Tankungen', type: 'line', data: [], silent: true, markLine: { symbol: 'none', silent: true, lineStyle: { color: GREY, type: 'dashed' }, label: { show: false },
      data: g.tanks.map(t => ({ xAxis: t[0] })).concat([{ xAxis: now, lineStyle: { color: '#d33', type: 'dashed' } }]) } });
  } else {
    const b = d.bet;
    b.mvg.forEach((m, i) => line(i === 0 ? 'gleitendes Mittel' : 'gleitendes Mittel ' + (i + 1), m, dash(BROWN), {}));
    dots('Modell (Vergangenheit)', b.model_past, BROWN, 3);
    dots('Modell (Prognose)', b.model_fc, 'rgba(160,100,60,.55)', 2);
    line('Standard', b.std, dash(ORANGE, 2));
    line('geglättet', b.sm, { color: GREEN, width: 2 });
    line('geglättet (Ausblick)', b.sm_extr, dash(GREEN, 2));
    dots('Betriebsstunden/Tag', b.bpt, BLUE, 6);
    dots('Temperatur (Tagesmittel)', b.temp, 'rgba(139,152,168,.75)', 3, { yAxisIndex: 1 });
    dots('Temperatur (Vorhersage)', b.temp_fc, '#555', 4, { yAxisIndex: 1 });
    S.push({ name: 'jetzt', type: 'line', data: [], silent: true, markLine: { symbol: 'none', silent: true, lineStyle: { color: '#d33', type: 'dashed' }, label: { show: false }, data: [{ xAxis: now }] } });
  }
  return S;
}

export default {
  id: 'gas', title: 'Gas', description: 'Gasstand (Modell, Messwerte, Tankungen) bzw. Betriebsstunden pro Tag mit Temperatur – wie das Qt-Gasfenster', w: 12, h: 6,
  defaults: { view: 'gas', refresh_s: 900, echarts: {} },
  settings: [{ key: 'view', label: 'Ansicht: gas | bet', type: 'text' }, { key: 'refresh_s', label: 'Aktualisierung (s)', type: 'number' }, { key: 'echarts', label: 'ECharts-Option (JSON)', type: 'json' }],
  render(el, ctx){
    el.classList.add('nopad');
    el.innerHTML = '<div class="cv" style="height:100%"></div><div class="info muted" style="position:absolute;right:10px;bottom:24px;font-size:11px;pointer-events:none"></div>';
    el.style.position = 'relative';
    const cv = el.querySelector('.cv'), infoEl = el.querySelector('.info');
    const view = ctx.opts.view === 'bet' ? 'bet' : 'gas';
    let dead = false, timer = null;
    const mk = makeChart(cv, d => {
      if (!d || d.error) return Object.assign(baseOption(), { legend: { show: false } }, noData(d ? d.error : 'Lade …'));
      const now = Date.now();
      const o = baseOption();
      o.legend = Object.assign(o.legend, { type: 'scroll' });
      o.tooltip.trigger = 'item'; delete o.tooltip.axisPointer;
      o.grid.right = view === 'bet' ? 8 : 12;
      o.dataZoom = [{ type: 'inside', filterMode: 'none' }, { type: 'slider', height: 14, bottom: 0, filterMode: 'none' }];
      o.grid.bottom = 26; o.grid.top = 58;
      if (view === 'gas'){
        o.yAxis = Object.assign(o.yAxis, { name: 'Füllstand %', min: 0, max: 100 });
      } else {
        o.yAxis = [Object.assign(o.yAxis, { name: 'Betriebsstunden/Tag', min: 0 }),
          Object.assign({}, o.yAxis, { name: '°C', position: 'right', min: null, max: null, splitLine: { show: false } })];
      }
      o.series = seriesFor(view, d, now);
      return deepMerge(o, ctx.opts.echarts || {});
    });
    const load = async () => {
      if (dead) return;
      try {
        const d = await api.get('/api/gas');
        mk.set(d);
        if (!d.error){ const i = d.info || {}; infoEl.textContent = (i.n_tanks != null ? i.n_tanks + ' Tankungen · ' : '') + (i.calc_created ? 'Berechnung ' + i.calc_created : ''); } else infoEl.textContent = '';
      } catch (e) { mk.set({ error: 'Keine Verbindung' }); }
      timer = setTimeout(load, Math.max(30, ctx.opts.refresh_s || 900) * 1000);
    };
    mk.set(null); load();
    return { destroy(){ dead = true; clearTimeout(timer); mk.dispose(); } };
  },
};
