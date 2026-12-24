import { api, lastValue, num, esc, watt } from '../lib.js?v=ed9e9bcc';

// Energiefluss: Solar, Netz, Haus, Batterie, Auto als Knoten, dazwischen wandernde Wellenfronten (Breite, Dichte und Tempo = Leistung).
// Auto-Leistung und Ladestand kommen aus dem Live-Status des Lademanagers. Solar, Haus, Netz und Batterie kommen aus eingespielten Serien
// (POST /api/ingest/<name>, Werte in Watt; Netz: + Bezug, - Einspeisung; Batterie: + laedt, - entlaedt; batt_pct in Prozent). Fehlt eine Serie, zeigt der Knoten "–".
const NS = 'http://www.w3.org/2000/svg';
const P = { pv: [84, 31], gr: [256, 31], ho: [170, 129], ba: [84, 221], ca: [256, 221] };
const IC = { pv: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>', gr: '<path d="M12 3v18M7 21l5-10 5 10M8 9h8M9.5 14h5"/>',
  ho: '<path d="M4 11l8-7 8 7v9H4zM10 20v-5h4v5"/>', ba: '<path d="M3 8h14v8H3zM17 11h3v2h-3M6 10.5v3M9 10.5v3"/>', ca: '<path d="M5 16v-5l2-4h10l2 4v5M5 16h14M5 16v2h3v-2M16 16v2h3v-2"/>' };
const kwTxt = w => w == null ? '–' : watt(Math.abs(w));
function el(n, a, p){ const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; }

export default {
  id: 'flow', title: 'Energiefluss', description: 'Solar, Netz, Haus, Batterie und Auto mit wandernden Wellenfronten (Quellen: Live-Werte per UDP vom Emulator, sonst eingespielte Serien)', w: 5, h: 7,
  defaults: { pv: 'pv_w', haus: 'haus_w', netz: 'netz_w', batt: 'batt_w', batt_pct: 'batt_pct', refresh_s: 10 },
  settings: [{ key: 'pv', label: 'Serie Solar (W)', type: 'text' }, { key: 'haus', label: 'Serie Haus (W)', type: 'text' }, { key: 'netz', label: 'Serie Netz (W, + Bezug)', type: 'text' },
    { key: 'batt', label: 'Serie Batterie (W, + laedt)', type: 'text' }, { key: 'batt_pct', label: 'Serie Batterie (%)', type: 'text' }, { key: 'refresh_s', label: 'Aktualisierung (s)', type: 'number' }],
  render(el0, ctx){
    const o = ctx.opts;
    el0.classList.add('nopad');
    el0.innerHTML = `<div class="flowbox"><svg viewBox="0 0 340 260" aria-hidden="true"></svg>
      ${[['pv', 'Solar', 84, 31], ['gr', 'Netz', 256, 31], ['ho', 'Haus', 170, 129], ['ba', 'Batterie', 84, 221], ['ca', 'Auto', 256, 221]].map(([k, t, x, y]) =>
        `<div class="fnd" data-k="${k}" style="left:${(x / 3.4).toFixed(2)}%;top:${((y - 25) / 2.6).toFixed(2)}%"><div class="fb f-${k}"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg></div><b>–</b><small>${esc(t)}</small></div>`).join('')}
      </div><div class="muted fnote" style="font-size:12px;padding:0 12px 8px">Mehr Leistung: breitere Fronten, dichter und schneller.</div>`;
    const svg = el0.querySelector('svg'), nodes = {};
    el0.querySelectorAll('.fnd').forEach(n => { nodes[n.dataset.k] = { b: n.querySelector('b'), s: n.querySelector('small') }; });
    const D = { pv: null, ho: null, gr: null, ba: null, bp: null, car: null, soc: null };
    const colors = { pv: 'var(--c3)', ba: 'var(--c5)', ca: 'var(--c2)', gr: 'var(--c1)' };
    let tick = 0;
    function flows(){
      svg.innerHTML = ''; const defs = el('defs', {}, svg); tick++;
      const list = [];
      if (D.pv != null) list.push({ a: P.pv, b: P.ho, c: colors.pv, w: D.pv });
      if (D.ba != null && D.ba > 50) list.push({ a: P.ho, b: P.ba, c: colors.ba, w: D.ba });
      if (D.ba != null && D.ba < -50) list.push({ a: P.ba, b: P.ho, c: colors.ba, w: -D.ba });
      if (D.car != null) list.push({ a: P.ho, b: P.ca, c: colors.ca, w: D.car });
      if (D.gr != null && D.gr > 50) list.push({ a: P.gr, b: P.ho, c: colors.gr, w: D.gr });
      if (D.gr != null && D.gr < -50) list.push({ a: P.ho, b: P.gr, c: colors.gr, w: -D.gr });
      if (!(D.gr != null && Math.abs(D.gr) > 50)) el('path', { d: 'M242 50 L184 112', stroke: 'var(--line)', 'stroke-width': 2.5, 'stroke-dasharray': '1 7', 'stroke-linecap': 'round', fill: 'none' }, svg);
      list.forEach((f, i) => {
        const dx = f.b[0] - f.a[0], dy = f.b[1] - f.a[1], L = Math.hypot(dx, dy), ang = Math.atan2(dy, dx), s = 34, len = L - 2 * s;
        if (f.w < 50){ el('path', { d: `M${f.a[0] + dx * .25} ${f.a[1] + dy * .25} L${f.a[0] + dx * .75} ${f.a[1] + dy * .75}`, stroke: 'var(--line)', 'stroke-width': 2.5, 'stroke-dasharray': '1 7', 'stroke-linecap': 'round', fill: 'none' }, svg); return; }
        const k = Math.min(f.w / 1000, 4), h = 4 + k * 3.2, bulge = h * .55, per = Math.round(22 - Math.min(k, 3) * 4), dur = (2.4 - k * .45).toFixed(2), sw = 1.2 + k * .4, id = 'f' + tick + '_' + i;
        const gr = el('linearGradient', { id: 'g' + id, x1: 0, y1: 0, x2: 1, y2: 0 }, defs);
        [[0, 0], [.25, 1], [.75, 1], [1, 0]].forEach(q => el('stop', { offset: q[0], 'stop-color': '#fff', 'stop-opacity': q[1] }, gr));
        const mk = el('mask', { id: 'm' + id, maskUnits: 'userSpaceOnUse', x: 0, y: -22, width: len, height: 44 }, defs);
        el('rect', { x: 0, y: -22, width: len, height: 44, fill: `url(#g${id})` }, mk);
        const g = el('g', { transform: `translate(${f.a[0] + Math.cos(ang) * s} ${f.a[1] + Math.sin(ang) * s}) rotate(${ang * 180 / Math.PI})` }, svg);
        const grp = el('g', { class: 'wf' }, el('g', { mask: `url(#m${id})` }, g)); grp.style.setProperty('--d', dur + 's'); grp.style.setProperty('--p', per + 'px');
        for (let x = -per; x < len + per; x += per) el('path', { d: `M${x} ${-h} Q${x + bulge * 2} 0 ${x} ${h}`, fill: 'none', stroke: f.c, 'stroke-width': sw, 'stroke-linecap': 'round' }, grp);
      });
    }
    const T = (k, v, sub) => { nodes[k].b.textContent = v; if (sub != null) nodes[k].s.textContent = sub; };
    function paint(){
      T('pv', kwTxt(D.pv)); T('ho', kwTxt(D.ho));
      T('gr', kwTxt(D.gr), D.gr == null ? 'Netz' : (D.gr > 50 ? 'Netzbezug' : (D.gr < -50 ? 'Einspeisung' : 'Netz')));
      T('ba', kwTxt(D.bp), (D.ba == null ? '' : num(D.ba, 0) + ' % ') + (D.bp == null ? 'Batterie' : (D.bp > 50 ? '· lädt' : (D.bp < -50 ? '· entlädt' : 'Batterie'))));
      T('ca', D.car == null ? '–' : kwTxt(D.car), (D.soc == null ? 'Auto' : num(D.soc, 0) + ' % ') + (D.car > 50 ? '· lädt' : ''));
      flows();
    }
    let dead = false, timer = null, liveOk = false;
    const ser = async name => { if (!name) return null; try { const r = await api.get('/api/series/' + encodeURIComponent(name) + '?hours=0.2'); return lastValue(r.v); } catch (e) { return null; } };
    const poll = async () => {
      if (dead) return;
      if (liveOk){ timer = setTimeout(poll, 30000); return; }       // Live-Werte per UDP kommen an: keine Abfragen noetig
      const [pv, ho, gr, bp, bpct] = await Promise.all([ser(o.pv), ser(o.haus), ser(o.netz), ser(o.batt), ser(o.batt_pct)]);
      D.pv = pv; D.ho = ho; D.gr = gr; D.bp = bp; D.ba = bpct;
      if (D.bp != null) D.ba = bpct;                       // Prozent kann fehlen
      paint(); timer = setTimeout(poll, Math.max(3, o.refresh_s || 10) * 1000);
    };
    const off = ctx.onStatus(s => {
      const L = s.live; liveOk = !!L;
      if (L){ D.pv = L.pv ?? null; D.ho = L.ho ?? null; D.gr = L.ne ?? null; D.bp = L.bw ?? null; D.ba = L.bp ?? null; }
      const c = s.controller || {}; const w = c.leistung_w; D.car = w == null ? null : w; D.soc = c.soc_schaetzung_pct == null ? null : c.soc_schaetzung_pct; paint();
    });
    paint(); poll();
    return { destroy(){ dead = true; clearTimeout(timer); off(); } };
  },
};
