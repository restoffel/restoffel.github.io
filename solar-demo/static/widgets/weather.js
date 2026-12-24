import { api, makeChart, baseOption, deepMerge, noData, esc, wattAxis } from '../lib.js?v=9e712aa5';

// Spalten der Wettervorhersage-Datei (FORECAST_DIR) – jede Spalte per Knopf zu- und abschaltbar.
const META = {
  direct_radiation: ['Direktstrahlung', 'W/m²', 'line', true], diffuse_radiation: ['Diffusstrahlung', 'W/m²', 'line', true],
  pv_w: ['PV-Leistung (Prognose)', 'W', 'line', true], ueberschuss_w: ['Überschuss (Prognose)', 'W', 'line', true],
  temperature_2m: ['Temperatur', '°C', 'line', false], rain: ['Regen', 'mm', 'bar', false, null, '#bcbd22'], snowfall: ['Schnee', 'cm', 'bar', false, null, '#00e5ff'],
  visibility: ['Sichtweite', 'km', 'line', false, v => v / 1000, '#8f9aa6'], cloud_cover: ['Bewölkung', '%', 'line', true], cloud_cover_low: ['Wolken tief', '%', 'line', false],
  cloud_cover_mid: ['Wolken mittel', '%', 'line', false], cloud_cover_high: ['Wolken hoch', '%', 'line', false],
  precipitation: ['Niederschlag', 'mm', 'bar', false], wind_speed_10m: ['Wind', 'km/h', 'line', false], relative_humidity_2m: ['Luftfeuchte', '%', 'line', false],
};
const PRESETS = {
  sonne: ['direct_radiation', 'diffuse_radiation', 'pv_w', 'ueberschuss_w', 'visibility', 'snowfall', 'rain'],
  wetter: ['temperature_2m', 'rain', 'snowfall', 'visibility', 'cloud_cover', 'precipitation'],
  alle: null,
};
const store = {
  get(k){ try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* egal */ } },
};

export default {
  id: 'weather', title: 'Wettervorhersage', description: 'Spalten der Wetter-Prognosedatei (Strahlung, Temperatur, Regen, Wolken …) und die daraus berechnete PV-Leistung – einzeln zu-/abschaltbar', w: 6, h: 5,
  defaults: { preset: 'sonne', cols: [], hours_back: 336, ahead: 400, refresh_s: 300, echarts: {} },
  settings: [
    { key: 'preset', label: 'Auswahl: sonne | wetter | alle', type: 'text' },
    { key: 'cols', label: 'Oder feste Spalten (JSON-Liste, z. B. ["temperature_2m","pv_w"])', type: 'json' },
    { key: 'hours_back', label: 'Stunden zurück', type: 'number' }, { key: 'ahead', label: 'Stunden voraus', type: 'number' },
    { key: 'refresh_s', label: 'Aktualisierung (s)', type: 'number' },
    { key: 'echarts', label: 'ECharts-Option (JSON)', type: 'json' },
  ],
  render(el, ctx){
    el.classList.add('nopad');
    el.innerHTML = '<div class="cv" style="height:100%"></div>';
    const cv = el.querySelector('.cv'), head = ctx.header || document.createElement('span');
    const key = 'dash.sel.' + ctx.id; head.classList.add('scroll');
    let data = null, dead = false, timer = null;
    let sel = store.get(key);                                    // zuletzt gewaehlte Spalten dieses Geraets
    const available = () => data ? Object.keys(data.cols) : [];
    const defaultSel = () => {
      const av = available(), o = ctx.opts;
      if (Array.isArray(o.cols) && o.cols.length) return o.cols.filter(c => av.includes(c));
      const p = PRESETS[o.preset]; return p ? p.filter(c => av.includes(c)) : av;
    };
    const chips = () => {
      head.innerHTML = '';
      available().forEach(c => {
        const b = document.createElement('button'); b.textContent = (META[c] || [c])[0]; b.title = c;
        b.className = sel.includes(c) ? 'on' : '';
        b.onclick = () => { sel = sel.includes(c) ? sel.filter(x => x !== c) : [...sel, c]; store.set(key, sel); b.className = sel.includes(c) ? 'on' : ''; ch.set(data); };
        head.appendChild(b);
      });
    };
    const build = d => {
      const cols = (sel || []).filter(c => d.cols[c]);
      const opt = baseOption(); opt.legend = { ...opt.legend, type: 'scroll' }; opt.grid = { ...opt.grid, top: 52 };
      const units = [...new Set(cols.map(c => (META[c] || [c, ''])[1]))];
      const ax = u => Math.min(units.indexOf(u), 1);
      opt.yAxis = [0, 1].slice(0, Math.max(1, Math.min(2, units.length))).map(i => ({ ...baseOption().yAxis, position: i ? 'right' : 'left', splitLine: i ? { show: false } : baseOption().yAxis.splitLine,
        name: units.filter((u, k) => Math.min(k, 1) === i).join(' / '), nameTextStyle: { color: 'gray', align: i ? 'right' : 'left' },
        ...(units.filter((u, k) => Math.min(k, 1) === i).every(u => u === 'W') && units.some((u, k) => Math.min(k, 1) === i) ? { name: '', axisLabel: { color: baseOption().yAxis.axisLabel.color, formatter: wattAxis } } : {}) }));
      opt.series = cols.map(c => { const m = META[c] || [c, '', 'line', false, null], f = m[4];
        return { name: m[0], type: m[2], yAxisIndex: ax(m[1]), showSymbol: false, smooth: m[2] !== 'bar', areaStyle: m[3] && m[2] === 'line' ? { opacity: .15 } : undefined, lineStyle: { width: 2, color: m[5] }, itemStyle: m[5] ? { color: m[5] } : undefined,
          data: d.ts.map((t, i) => { const v = d.cols[c][i]; return [t * 1000, v === null ? null : (f ? f(v) : v)]; }) }; });
      if (!d.ts.length) Object.assign(opt, noData(d.info && d.info.fehler ? d.info.fehler : 'Keine Prognose-Datei (FORECAST_DIR oder PATH_WETTER_DATA in local_config.py)'));
      else if (!cols.length) Object.assign(opt, noData('Oben Werte zuschalten'));
      return deepMerge(opt, ctx.opts.echarts || {});
    };
    const ch = makeChart(cv, build);
    const refresh = async () => {
      if (dead) return;
      try {
        data = await api.get('/api/weather?hours=' + (ctx.opts.hours_back || 336) + '&ahead=' + (ctx.opts.ahead || 400));
        if (!Array.isArray(sel)) sel = defaultSel();
        chips(); ch.set(data);
      } catch (e) { /* naechster Versuch */ }
      timer = setTimeout(refresh, Math.max(30, ctx.opts.refresh_s || 300) * 1000);
    };
    refresh();
    return { destroy(){ dead = true; clearTimeout(timer); ch.dispose(); } };
  },
};
