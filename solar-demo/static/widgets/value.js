import { api, dig, num, esc, lastValue, makeChart, baseOption, watt } from '../lib.js?v=cb5c286a';

// src: status:<pfad im Live-Status, z. B. controller.leistung_w> | series:<name> | laden:<feld> | http:<quelle>:<pfad>
export default {
  id: 'value', title: 'Wert', description: 'Eine Zahl aus beliebiger Quelle mit Einheit, Farbgrenzen und Mini-Verlauf', w: 2, h: 2,
  defaults: { src: 'status:controller.leistung_w', label: 'Ladeleistung', unit: 'W', decimals: 0, scale: 1, warn_below: null, warn_above: null, spark_hours: 0, refresh_s: 20 },
  settings: [
    { key: 'src', label: 'Quelle (status:pfad | series:name | laden:feld | http:name:pfad)', type: 'text' },
    { key: 'label', label: 'Beschriftung', type: 'text' }, { key: 'unit', label: 'Einheit', type: 'text' },
    { key: 'decimals', label: 'Nachkommastellen', type: 'number' }, { key: 'scale', label: 'Faktor (z. B. 0.001 für W→kW)', type: 'number' },
    { key: 'warn_below', label: 'Gelb unter …', type: 'number' }, { key: 'warn_above', label: 'Gelb über …', type: 'number' },
    { key: 'spark_hours', label: 'Mini-Verlauf (Stunden, 0 = aus; nur series:/laden:)', type: 'number' }, { key: 'refresh_s', label: 'Aktualisierung (s, nicht für status:)', type: 'number' }],
  render(el, ctx){
    const o = ctx.opts;
    el.innerHTML = `<div class="muted" style="font-size:12px">${esc(o.label)}</div><div class="big"><span class="v">–</span><span class="unit">${esc(o.unit)}</span></div><div class="sp" style="height:42px;margin-top:2px"></div>`;
    const v = el.querySelector('.v'), sp = el.querySelector('.sp');
    const show = raw => {
      let x = raw === null || raw === undefined ? null : Number(raw) * (o.scale ?? 1);
      if (o.unit === 'W' && !(o.scale ?? 1 !== 1)){ v.textContent = watt(x); el.querySelector('.unit').textContent = ''; }    // Leistung: ab 1 kW als kW, sonst ganze Watt
      else v.textContent = x === null || isNaN(x) ? '–' : num(x, o.decimals ?? 0);
      v.className = 'v' + ((x !== null && ((o.warn_below != null && x < o.warn_below) || (o.warn_above != null && x > o.warn_above))) ? ' warn' : '');
    };
    let timer = null, dead = false, ch = null;
    const src = String(o.src || '');
    if (o.spark_hours > 0 && (src.startsWith('series:') || src.startsWith('laden:'))){
      ch = makeChart(sp, d => { const b = baseOption(); return { ...b, grid: { left: 0, right: 0, top: 2, bottom: 0 }, legend: { show: false }, tooltip: { show: false }, dataZoom: [],
        xAxis: { type: 'time', show: false }, yAxis: { type: 'value', show: false, scale: true }, series: [{ type: 'line', data: d, showSymbol: false, areaStyle: { opacity: .15 }, lineStyle: { width: 1.5 } }] }; });
    } else sp.style.display = 'none';
    if (src.startsWith('status:')){
      const off = ctx.onStatus(s => show(dig(s, src.slice(7))));
      return { destroy(){ off(); if (ch) ch.dispose(); } };
    }
    const poll = async () => {
      if (dead) return;
      try {
        const h = Math.max(0.1, o.spark_hours || 0.25);
        if (src.startsWith('series:')){ const r = await api.get('/api/series/' + encodeURIComponent(src.slice(7)) + '?hours=' + h); show(lastValue(r.v)); if (ch) ch.set(r.ts.map((t, i) => [t * 1000, r.v[i]])); }
        else if (src.startsWith('laden:')){ const f = src.slice(6); const r = await api.get('/api/history?hours=' + h + '&fields=' + f); show(lastValue(r.fields[f])); if (ch) ch.set(r.ts.map((t, i) => [t * 1000, r.fields[f][i]])); }
        else if (src.startsWith('http:')){ const [, name, ...path] = src.split(':'); const r = await api.get('/api/http/' + encodeURIComponent(name)); show(dig(r.data, path.join(':'))); }
      } catch (e) { show(null); }
      timer = setTimeout(poll, Math.max(5, o.refresh_s || 20) * 1000);
    };
    poll();
    return { destroy(){ dead = true; clearTimeout(timer); if (ch) ch.dispose(); } };
  },
};
