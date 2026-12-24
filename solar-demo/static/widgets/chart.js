import { api, makeChart, baseOption, deepMerge, noData, wattAxis } from '../lib.js?v=cb5c286a';

// Quellen:  laden:<feld> (Verlauf aus laden.db) | series:<name> (eingespielt) | forecast (Solarprognose; forecast:kalib = auf die Messung skaliert) | pvmess (gemessene PV-Leistung aus der Vorberechnung) | csv:<name>:<spalte> | sql:<name>:<spalte> (erste Spalte = Zeit)
async function load(srcs, hours, ahead){
  const out = new Array(srcs.length);
  const ladenFields = [...new Set(srcs.filter(s => s.startsWith('laden:')).map(s => s.slice(6)))];
  let hist = null;
  if (ladenFields.length) hist = await api.get('/api/history?hours=' + hours + '&fields=' + ladenFields.join(','));
  await Promise.all(srcs.map(async (s, i) => {
    try {
      if (s.startsWith('laden:')){ const f = s.slice(6); out[i] = hist.ts.map((t, k) => [t * 1000, hist.fields[f][k]]); }
      else if (s.startsWith('series:')){ const r = await api.get('/api/series/' + encodeURIComponent(s.slice(7)) + '?hours=' + hours); out[i] = r.ts.map((t, k) => [t * 1000, r.v[k]]); }
      else if (s === 'forecast' || s === 'forecast:kalib'){ const r = await api.get('/api/forecast?hours=' + Math.max(24, ahead || 48) + '&back=' + Math.ceil(hours) + (s === 'forecast:kalib' ? '&kalib=1' : '')); out[i] = r.ts.map((t, k) => [t * 1000, r.v[k]]); }
      else if (s === 'pvmess'){ const r = await api.get('/api/pvmess?hours=' + hours); out[i] = r.ts.map((t, k) => [t * 1000, r.v[k]]); }
      else if (s.startsWith('csv:')){ const [, name, ...col] = s.split(':'); const r = await api.get('/api/csv/' + encodeURIComponent(name) + '?hours=' + hours + '&col=' + encodeURIComponent(col.join(':'))); out[i] = r.ts.map((t, k) => [t * 1000, r.v[k]]); }
      else if (s.startsWith('sql:')){ const [, name, col] = s.split(':'); const r = await api.get('/api/sql/' + encodeURIComponent(name) + '?hours=' + hours);
        const ci = Math.max(1, r.columns.indexOf(col)); out[i] = r.rows.map(row => [(typeof row[0] === 'number' ? row[0] : Date.parse(String(row[0]).replace(' ', 'T')) / 1000) * 1000, row[ci]]); }
      else out[i] = [];
    } catch (e) { out[i] = []; }
  }));
  return out;
}

export default {
  id: 'chart', title: 'Diagramm', description: 'Beliebige Zeitreihen: Verlauf, eingespielte Serien, Prognose, SQL', w: 6, h: 5,
  defaults: { hours: 6, ahead: 48, refresh_s: 30, ranges: [1, 6, 24, 72], zoom: true,
    series: [{ src: 'laden:leistung_w', name: 'Leistung', unit: 'W', type: 'line', area: true, step: true, axis: 0 },
             { src: 'laden:soc_pct', name: 'SoC', unit: '%', type: 'line', axis: 1 }],
    echarts: {} },
  settings: [
    { key: 'hours', label: 'Zeitraum (Stunden)', type: 'number' },
    { key: 'ahead', label: 'Stunden voraus (Prognose-Reihen)', type: 'number' },
    { key: 'refresh_s', label: 'Aktualisierung (s)', type: 'number' },
    { key: 'series', label: 'Serien (JSON): src, name, unit, type (line|bar|scatter), area, step, axis (0|1), color, stack', type: 'json' },
    { key: 'echarts', label: 'ECharts-Option (JSON, wird darübergemischt – alles möglich)', type: 'json' },
  ],
  render(el, ctx){
    el.classList.add('nopad');
    el.innerHTML = '<div class="cv" style="height:100%"></div>';
    const cv = el.querySelector('.cv'), rangeEl = ctx.header || document.createElement('span');
    let hours = ctx.opts.hours || 6, timer = null, dead = false;
    const sers = ctx.opts.series || [];
    const build = data => {
      const axes = Math.max(...sers.map(s => s.axis || 0), 0) + 1;
      const opt = baseOption();
      opt.yAxis = Array.from({ length: axes }, (_, i) => ({ ...baseOption().yAxis, position: i ? 'right' : 'left', splitLine: i ? { show: false } : baseOption().yAxis.splitLine,
        name: [...new Set(sers.filter(s => (s.axis || 0) === i && s.unit).map(s => s.unit))].join(' / '), nameTextStyle: { color: 'gray', align: i ? 'right' : 'left' }, scale: false,
        ...(sers.some(s => (s.axis || 0) === i && s.unit === 'W') ? { name: '', axisLabel: { color: baseOption().yAxis.axisLabel.color, formatter: wattAxis } } : {}) }));
      opt.series = sers.map((s, i) => ({ name: s.name || s.src, type: s.type || 'line', yAxisIndex: s.axis || 0, data: data[i] || [], showSymbol: false, symbolSize: s.type === 'scatter' ? (s.size || 3) : undefined, step: s.step ? 'end' : false,
        stack: s.stack || undefined, smooth: !s.step && s.type !== 'bar', lineStyle: { width: 2 }, areaStyle: s.area ? { opacity: .18 } : undefined,
        itemStyle: s.color ? { color: s.color } : undefined, connectNulls: false }));
      if (!ctx.opts.zoom) delete opt.dataZoom;
      if (!data.some(d => d && d.length)) Object.assign(opt, noData('Keine Daten im Zeitraum'));
      return deepMerge(opt, ctx.opts.echarts || {});
    };
    const ch = makeChart(cv, build);
    const refresh = async () => {
      if (dead) return;
      try { ch.set(await load(sers.map(s => s.src), hours, ctx.opts.ahead)); } catch (e) { /* naechster Versuch */ }
      timer = setTimeout(refresh, Math.max(5, ctx.opts.refresh_s || 30) * 1000);
    };
    (ctx.opts.ranges || []).forEach(h => {
      const b = document.createElement('button'); b.textContent = h >= 24 ? (h / 24) + ' T' : h + ' h'; if (h === hours) b.className = 'on';
      b.onclick = () => { hours = h; [...rangeEl.children].forEach(x => x.className = ''); b.className = 'on'; clearTimeout(timer); refresh(); };
      rangeEl.appendChild(b);
    });
    refresh();
    return { destroy(){ dead = true; clearTimeout(timer); ch.dispose(); } };
  },
};
