import { api, esc } from '../lib.js?v=9e712aa5';

export default {
  id: 'table', title: 'Tabelle', description: 'Ereignisse, Sitzungen, Renault-Abfragen, Wirkungsgrad oder eine SQL-Quelle', w: 6, h: 4,
  defaults: { src: 'events', n: 15, refresh_s: 30, hours: 24 },
  settings: [{ key: 'src', label: 'Quelle: events | sessions | renault | efficiency | sql:<name>', type: 'text' },
             { key: 'n', label: 'Zeilen', type: 'number' }, { key: 'hours', label: 'Stunden (nur sql:)', type: 'number' }, { key: 'refresh_s', label: 'Aktualisierung (s)', type: 'number' }],
  render(el, ctx){
    el.classList.add('nopad');
    el.innerHTML = '<div style="overflow:auto;height:100%;padding:0 8px"><table class="t"><thead></thead><tbody></tbody></table></div>';
    let timer = null, dead = false;
    const fmt = c => (typeof c === 'number' && !Number.isInteger(c)) ? c.toFixed(2) : c;
    const poll = async () => {
      if (dead) return;
      try {
        const src = String(ctx.opts.src || 'events');
        const r = src.startsWith('sql:') ? await api.get('/api/sql/' + encodeURIComponent(src.slice(4)) + '?hours=' + (ctx.opts.hours || 24)) : await api.get('/api/table/' + encodeURIComponent(src) + '?n=' + (ctx.opts.n || 15));
        el.querySelector('thead').innerHTML = '<tr>' + r.columns.map(c => '<th>' + esc(c) + '</th>').join('') + '</tr>';
        el.querySelector('tbody').innerHTML = r.rows.map(row => '<tr>' + row.map(c => '<td>' + esc(fmt(c)) + '</td>').join('') + '</tr>').join('');
      } catch (e) { /* weiter */ }
      timer = setTimeout(poll, Math.max(5, ctx.opts.refresh_s || 30) * 1000);
    };
    poll();
    return { destroy(){ dead = true; clearTimeout(timer); } };
  },
};
