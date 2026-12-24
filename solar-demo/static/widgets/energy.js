import { api, makeChart, baseOption, deepMerge, cssv, noData } from '../lib.js?v=ed9e9bcc';

export default {
  id: 'energy', title: 'Energie je Sitzung', description: 'Geladene kWh pro Ladevorgang: Solar / Netz / Manuell', w: 5, h: 4, defaults: { n: 12, refresh_s: 120, echarts: {} },
  settings: [{ key: 'n', label: 'Letzte Sitzungen', type: 'number' }, { key: 'refresh_s', label: 'Aktualisierung (s)', type: 'number' }, { key: 'echarts', label: 'ECharts-Option (JSON)', type: 'json' }],
  render(el, ctx){
    el.classList.add('nopad');
    el.innerHTML = '<div class="cv" style="height:100%"></div>';
    let timer = null, dead = false;
    const build = rows => {
      const o = baseOption(); const r = rows.slice().reverse();
      o.tooltip.axisPointer = { type: 'shadow' };
      o.xAxis = { type: 'category', data: r.map(x => String(x[0] || '').slice(5, 16)), axisLabel: { color: cssv('--mute'), hideOverlap: true } };
      o.yAxis = { ...baseOption().yAxis, name: 'kWh', nameTextStyle: { color: 'gray', align: 'left' } };
      delete o.dataZoom;
      const bar = (name, idx, color) => ({ name, type: 'bar', stack: 's', data: r.map(x => +((x[idx] || 0) / 1000).toFixed(2)), itemStyle: { color } });
      o.series = [bar('Solar', 4, cssv('--c3')), bar('Netz', 5, cssv('--c1')), bar('Manuell', 6, cssv('--c5'))];
      if (!r.length) Object.assign(o, noData('Noch keine Ladesitzungen'));
      return deepMerge(o, ctx.opts.echarts || {});
    };
    const ch = makeChart(el.querySelector('.cv'), build);
    const poll = async () => { if (dead) return;
      try { ch.set((await api.get('/api/table/sessions?n=' + (ctx.opts.n || 12))).rows); } catch (e) { /* weiter */ }
      timer = setTimeout(poll, Math.max(10, ctx.opts.refresh_s || 120) * 1000); };
    poll();
    return { destroy(){ dead = true; clearTimeout(timer); ch.dispose(); } };
  },
};
