import { num, kw, dayhhmm, esc, hhmm } from '../lib.js?v=9e712aa5';

export default {
  id: 'status', title: 'Status', description: 'Ladezustand, Leistung, Quelle, Abfahrt', w: 4, h: 4, defaults: { show_renault: true },
  settings: [{ key: 'show_renault', label: 'Renault-Zeile anzeigen', type: 'bool' }],
  render(el, ctx){
    el.innerHTML = `<div class="st"><div class="ring"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="none" stroke="var(--line)" stroke-width="9"/>
      <circle class="arc" cx="50" cy="50" r="42" fill="none" stroke="var(--ok)" stroke-width="9" stroke-linecap="round" stroke-dasharray="0 264" transform="rotate(-90 50 50)"/>
      <line class="tgt" x1="50" y1="3" x2="50" y2="14" stroke="var(--warn)" stroke-width="3" transform="rotate(0 50 50)"/></svg><div class="v"><span class="soc">–</span><small class="src">SoC</small></div></div>
      <div><div class="big"><span class="pw">–</span></div><div><span class="badge q">–</span> <span class="muted car"></span></div></div>
      <dl class="kv" style="grid-column:1/-1"></dl><div class="reason"></div></div>`;
    const arc = el.querySelector('.arc'), tgt = el.querySelector('.tgt');
    const set = s => {
      const c = s.controller || {}, d = s.decision || {};
      const soc = c.soc_schaetzung_pct;
      el.querySelector('.soc').textContent = soc == null ? '–' : num(soc, 0) + ' %';
      arc.setAttribute('stroke-dasharray', (soc == null ? 0 : 2.64 * soc) + ' 264');
      const tsoc = d.target_soc ?? c.ziel_soc_pct;
      tgt.setAttribute('transform', 'rotate(' + (3.6 * (tsoc || 0)) + ' 50 50)');
      el.querySelector('.src').textContent = (c.soc_herleitung && c.soc_herleitung.quelle) ? String(c.soc_herleitung.quelle).split(' (')[0] : 'SoC';
      el.querySelector('.pw').innerHTML = kw(c.leistung_w, 1);
      const q = el.querySelector('.q'); q.textContent = d.source && d.source !== '-' ? d.source : 'bereit'; q.className = 'badge q ' + (d.source || '');
      el.querySelector('.car').textContent = c.fahrzeugzustand || '';
      const ren = (c.renault || {});
      const rows = [
        ['Ziel', tsoc == null ? '–' : num(tsoc, 0, '%')], ['Überschuss', kw(s.surplus_w, 1)],
        ['Nächste Abfahrt', d.next_departure ? dayhhmm(d.next_departure) : '–'],
        ['Bedarf', d.needed_wh == null ? '–' : num(d.needed_wh / 1000, 1, 'kWh')],
        ['Netzstart ab', d.latest_start ? dayhhmm(d.latest_start) : '–'],
      ];
      const bh = c.box_hand || {};
      if (bh.aktiv) rows.push(['Box', 'Handbetrieb – Automatik pausiert']);
      else if (bh.letzter_eingriff) rows.push(['Box-Eingriff', bh.letzter_eingriff.zeit.slice(11, 16) + ' – Automatik hat übernommen']);
      if (ctx.opts.show_renault){
        const info = ren.details || {};
        rows.push(['Renault', ren.aktiv === false ? 'aus' : (ren.akku_pct != null ? num(ren.akku_pct, 0, '%') + (ren.messzeit ? ' · Messung ' + ren.messzeit : '') : (ren.fehler ? 'Fehler' : (ren.abfrage || '–')))]);
        if (ren.aktiv !== false && ren.letzter_erfolg) rows.push(['Abgefragt', String(ren.letzter_erfolg).slice(0, 5)]);   // Messzeit = Zeit im Auto, abgefragt = letzte erfolgreiche Abfrage
        if (info.reichweite_km != null) rows.push(['Reichweite', num(info.reichweite_km, 0, 'km')]);
      }
      el.querySelector('.kv').innerHTML = rows.map(r => `<dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd>`).join('');
      el.querySelector('.reason').textContent = d.reason || '';
    };
    const off = ctx.onStatus(set);
    return { destroy: off };
  },
};
