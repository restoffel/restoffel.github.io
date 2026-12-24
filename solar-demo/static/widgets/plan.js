import { api, makeChart, baseOption, deepMerge, cssv, esc } from '../lib.js?v=ed9e9bcc';

// ---- Bilanz als Kacheln: dieselben Zahlen wie der Text (Rechenweg bleibt darunter aufklappbar)
const CSS = `.bk{display:flex;flex-direction:column;gap:6px;padding:6px 8px 2px;font-size:12.5px;line-height:1.35}
.bk .k{background:var(--panel2);border:1px solid var(--line);border-radius:12px;padding:8px 10px}
.bk .kh{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px}
.bk .kt{font-weight:600;color:var(--fg)}.bk .ks{color:var(--mute);font-size:11.5px}
.bk .chip{margin-left:auto;padding:1px 9px;border-radius:999px;font-size:11.5px;font-weight:600;border:1px solid currentColor;white-space:nowrap}
.bk .ok{color:var(--ok)}.bk .warn{color:var(--warn)}.bk .bad{color:var(--bad)}.bk .mu{color:var(--mute)}
.bk .bar{display:grid;grid-template-columns:78px 1fr auto;align-items:center;gap:6px;margin:3px 0}
.bk .bar i{display:block;height:9px;border-radius:5px;background:var(--line);position:relative;overflow:hidden}
.bk .bar i b{position:absolute;left:0;top:0;bottom:0;border-radius:5px}
.bk .bar span{color:var(--mute)}.bk .bar em{font-style:normal;font-weight:600;font-variant-numeric:tabular-nums}
.bk .facts{display:flex;flex-wrap:wrap;gap:4px 12px;color:var(--mute);margin-top:5px}.bk .facts b{color:var(--fg);font-weight:600}
.bk .note{margin-top:5px;padding:4px 8px;border-radius:8px;background:var(--panel);border:1px solid var(--line)}
.bk .gauge{position:relative;height:14px;border-radius:7px;background:var(--line);margin:16px 0 4px}
.bk .gauge b{position:absolute;left:0;top:0;bottom:0;border-radius:7px;background:var(--ok)}
.bk .gauge u{position:absolute;top:-4px;bottom:-4px;width:2px;background:var(--warn);text-decoration:none}
.bk .gauge u::before{content:attr(data-l);position:absolute;top:-14px;left:50%;transform:translateX(-50%);font-size:10.5px;color:var(--warn);white-space:nowrap}
.bk details{color:var(--mute);font-size:11.5px}.bk summary{cursor:pointer;padding:2px 2px}.bk details div{padding:1px 4px}`;
const nf = (x, d = 1) => Number(x).toLocaleString('de-DE', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const kwh = wh => nf(wh / 1000) + ' kWh';
const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
const URTEIL = { genug: ['reicht', 'ok'], teilweise: ['reicht teilweise', 'warn'], nicht: ['reicht nicht', 'bad'], kein_ladetag: ['kein Ladetag', 'mu'], unbekannt: ['unbekannt', 'mu'] };
const bar = (lab, wh, max, color) => `<div class="bar"><span>${lab}</span><i><b style="width:${max > 0 ? Math.min(100, wh / max * 100) : 0}%;background:${color}"></b></i><em>${kwh(wh)}</em></div>`;
function kacheln(b){
  const out = [];
  // 1) heute / morgen: Sonne gegen Bedarf
  const u = URTEIL[b.urteil] || URTEIL.unbekannt;
  let k = `<div class="k"><div class="kh"><span class="kt">${esc(cap(b.tag || 'Heute'))}</span>` + (b.fenster ? `<span class="ks">Solarfenster ${esc(b.fenster[0])}–${esc(b.fenster[1])}</span>` : '') + `<span class="chip ${u[1]}">${u[0]}</span></div>`;
  if (b.bedarf_wh != null){
    const max = Math.max(b.bedarf_wh, b.solar_wh || 0, 1);
    k += bar('Bedarf', b.bedarf_wh, max, 'var(--c1)') + bar('Solar', b.solar_wh || 0, max, 'var(--c3)');
    k += b.rest_wh > 1 ? `<div class="bad"><b>Es fehlen ${kwh(b.rest_wh)}</b> an der Box.</div>`
      : b.bedarf_wh <= 1 ? '<div class="ok"><b>Ziel schon erreicht</b> – es muss nicht geladen werden.</div>' : `<div class="ok"><b>Solar reicht</b> (${kwh((b.solar_wh || 0) - b.bedarf_wh)} Reserve).</div>`;
    k += `<div class="facts"><span>Ziel <b>${nf(b.ziel, 0)} %</b></span><span>jetzt <b>${nf(b.soc, 0)} %</b></span><span>Akku <b>${kwh(b.kapazitaet_wh)}</b></span><span>Wirkungsgrad <b>${b.wirkungsgrad_pct} %</b></span></div>`;
  } else if (b.solar_wh) k += bar('Solar', b.solar_wh, b.solar_wh, 'var(--c3)') + '<div class="mu">Ladestand unbekannt – kein Vergleich möglich.</div>';
  if (b.homeoffice) k += '<div class="note">Homeoffice: kein Zeitdruck, es wird nur mit Solar geladen.' + (b.rest_wh > 1 ? ' Der Rest bleibt für die nächste Abfahrt.' : '') + '</div>';
  if (b.netz) k += `<div class="note warn">Rest per Netz: spätestens ab <b>${esc(b.netz.ab)}</b> (Abfahrt ${esc(b.netz.abfahrt)})</div>`;
  out.push(k + '</div>');
  // 2) PV-Tagesertrag und Akkuregler
  if (b.pv || b.akku_genug_sonne != null){
    let p = '<div class="k"><div class="kh"><span class="kt">PV heute</span><span class="ks">gelernte Kurve (Wetter-Logger)</span>' +
      (b.akku_genug_sonne != null ? `<span class="chip ${b.akku_genug_sonne ? 'ok' : 'warn'}">Hausakku: ${b.akku_genug_sonne ? 'genug Sonne' : 'nicht genug Sonne'}</span>` : '') + '</div>';
    if (b.pv) p += `<div class="facts" style="margin:0"><span>Tagesertrag <b>${nf(b.pv.kwh)} kWh</b></span><span>Stundenverlauf skaliert, Faktor <b>${Number(b.pv.faktor).toFixed(2).replace('.', ',')}</b></span></div>`;
    if (b.akku_genug_sonne != null) p += '<div class="mu" style="margin-top:4px">Laut Akkuregler ' + (b.akku_genug_sonne ? 'genug' : 'nicht genug') + ' Sonne zum Laden des Hausakkus (das Auto hat Vorrang).</div>';
    out.push(p + '</div>');
  }
  // 3) Verbrauch und Abend
  const v = b.verbrauch, a = b.abend || {};
  let q = '<div class="k"><div class="kh"><span class="kt">Fahrverbrauch &amp; Abend</span>';
  const au = a.urteil === 'reicht' ? ['reicht ohne Laden', 'ok'] : a.urteil === 'nachladen' ? ['heute Abend nachladen', 'warn'] : ['unbekannt', 'mu'];
  q += `<span class="chip ${au[1]}">${au[0]}</span></div>`;
  if (v && v.wert != null)
    q += `<div class="facts" style="margin:0 0 2px"><span>Ø <b>${nf(v.lang)} %</b>/Fahrtag (28 Tage)</span><span><b>${nf(v.kurz)} %</b>/Fahrtag (7 Tage)</span><span>angesetzt <b>${nf(v.wert)} %</b>/Fahrtag</span><span class="mu">aus ${v.n} Zwischenfahrten</span></div>`;
  else q += '<div class="mu">Noch keine Ladesitzungen mit Anfangs- und End-SoC – keine Hochrechnung.</div>';
  if (a.noetig_pct != null){
    q += `<div class="gauge"><b style="width:${Math.max(0, Math.min(100, a.soc))}%"></b><u style="left:${Math.max(0, Math.min(100, a.noetig_pct))}%" data-l="nötig ${nf(a.noetig_pct, 0)} %"></u></div>`;
    q += `<div class="facts" style="margin:0"><span>jetzt <b>${nf(a.soc, 0)} %</b></span><span><b>${a.fahrtage}</b> Fahrtag(e) bis ${esc(a.bis)}</span><span>je <b>${nf(a.verbrauch_pct)} %</b> + Reserve <b>${nf(a.reserve_pct, 0)} %</b></span><span>Ziel höchstens <b>${nf(a.ziel_max_pct, 0)} %</b></span></div>`;
    if (a.urteil === 'nachladen') q += `<div class="note warn">Heute Abend <b>${kwh(a.bedarf_wh)}</b> nachladen (bis ${nf(a.noetig_pct, 0)} %, inkl. Wirkungsgrad).</div>`;
  } else q += '<div class="mu" style="margin-top:4px">Abendbilanz: Ladestand oder Verbrauch unbekannt.</div>';
  if ((b.zeilen || []).some(z => z.indexOf('Netzladen ist ausgeschaltet') === 0)) q += '<div class="note bad">Netzladen ist ausgeschaltet – es wird nichts nachgeladen.</div>';
  out.push(q + '</div>');
  return out.join('');
}

export default {
  id: 'plan', title: 'Ladeplan', description: 'Vorschau der Planung inkl. Solarprognose und Abfahrten', w: 7, h: 5, defaults: { hours: 72, refresh_s: 60, echarts: {} },
  settings: [{ key: 'hours', label: 'Vorschau (Stunden, 6–168)', type: 'number' }, { key: 'refresh_s', label: 'Aktualisierung (s)', type: 'number' },
             { key: 'echarts', label: 'ECharts-Option (JSON)', type: 'json' }],
  render(el, ctx){
    el.classList.add('nopad');
    el.innerHTML = '<div style="display:flex;flex-direction:column;height:100%"><div class="bil" style="font-size:12px;line-height:1.4;padding:6px 10px;color:var(--mute)"></div><div class="cv" style="flex:1;min-height:240px"></div></div>';
    const bil = el.querySelector('.bil');
    if (!document.getElementById('plan-bk-css')){ const st = document.createElement('style'); st.id = 'plan-bk-css'; st.textContent = CSS; document.head.appendChild(st); }
    const showBilanz = b => {
      bil.textContent = '';
      if (!b || !b.zeilen) return;
      let html;
      try { html = '<div class="bk">' + kacheln(b) + '</div>'; } catch (e) { html = ''; }          // Notlösung: nur der Text
      bil.innerHTML = html;
      const det = document.createElement('details'); det.className = 'bk'; det.style.padding = '2px 10px 4px';
      det.innerHTML = '<summary>Rechenweg als Text</summary>';
      b.zeilen.forEach(z => { const d = document.createElement('div'); d.textContent = z; det.appendChild(d); });
      if (!html) det.open = true;
      bil.appendChild(det);
    };
    let timer = null, dead = false;
    const build = p => {
      const o = baseOption();
      const by = k => p.t.map((t, i) => [t * 1000, p.source[i] === k ? p.power_w[i] : 0]);
      o.yAxis = [{ ...o.yAxis, name: 'W', nameTextStyle: { color: 'gray', align: 'left' } },
                 { ...o.yAxis, position: 'right', min: 0, max: 100, name: '%', splitLine: { show: false }, nameTextStyle: { color: 'gray', align: 'right' } }];
      const bar = (name, key, color) => ({ name, type: 'line', step: 'end', stack: 'p', showSymbol: false, data: by(key), lineStyle: { width: 0 }, areaStyle: { opacity: .75 }, itemStyle: { color } });
      o.series = [bar('Solar', 'solar', cssv('--c3')), bar('Netz', 'netz', cssv('--c1')), bar('Manuell', 'manuell', cssv('--c5')),
        { name: 'SoC', type: 'line', yAxisIndex: 1, showSymbol: false, data: p.t.map((t, i) => [t * 1000, p.soc[i]]), lineStyle: { width: 2.5 }, itemStyle: { color: cssv('--ok') } }];
      o.series[3].markLine = { symbol: 'none', silent: true, lineStyle: { color: cssv('--bad'), type: 'dashed' }, label: { formatter: 'Abfahrt', color: cssv('--mute'), position: 'insideEndTop' },
        data: [...(p.departures || []).map(d => ({ xAxis: d * 1000 })), { xAxis: Date.now(), lineStyle: { color: cssv('--mute'), type: 'solid' }, label: { formatter: 'jetzt', position: 'insideEndTop' } }] };
      if (!p.mit_prognose) o.graphic = [{ type: 'text', right: 14, bottom: 26, silent: true, style: { text: 'Glockenkurve statt Prognose', fill: cssv('--mute'), fontSize: 10 } }];
      return deepMerge(o, ctx.opts.echarts || {});
    };
    const ch = makeChart(el.querySelector('.cv'), build);
    const refresh = async () => {
      if (dead) return;
      try { const p = await api.get('/api/plan?hours=' + (ctx.opts.hours || 72)); ch.set(p); showBilanz(p.bilanz); } catch (e) { /* spaeter */ }
      timer = setTimeout(refresh, Math.max(10, ctx.opts.refresh_s || 60) * 1000);
    };
    const offSettings = ctx.bus.on('settings-changed', () => { clearTimeout(timer); refresh(); });
    refresh();
    return { destroy(){ dead = true; clearTimeout(timer); offSettings(); ch.dispose(); } };
  },
};
