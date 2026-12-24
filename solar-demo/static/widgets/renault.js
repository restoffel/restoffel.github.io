import { api, esc, num } from '../lib.js?v=ed9e9bcc';

// Alles, was die Renault-API zuletzt geliefert hat: bekannte Felder + komplette Rohantworten (aufklappbar).
const NAMES = { reichweite_km: ['Reichweite', 'km'], energie_kwh: ['Energie im Akku', 'kWh'], kapazitaet_kwh: ['Kapazität laut Auto', 'kWh'],
  akku_temp_c: ['Akku-Temperatur', '°C'], stecker: ['Stecker', ''], laden: ['Laden', ''], restzeit_min: ['Restzeit', 'min'],
  ladeleistung_kw: ['Ladeleistung', 'kW'], kilometerstand: ['Kilometerstand', 'km'] };

function flat(o, pre, out){
  Object.keys(o || {}).forEach(k => { const v = o[k], key = pre ? pre + '.' + k : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flat(v, key, out); else out.push([key, Array.isArray(v) ? JSON.stringify(v) : v]); });
  return out;
}

export default {
  id: 'renault', title: 'Renault (Auto)', description: 'Alle Informationen der letzten Renault-Abfrage inkl. kompletter Rohdaten', w: 6, h: 8,
  defaults: { refresh_s: 30 }, settings: [{ key: 'refresh_s', label: 'Aktualisierung (s)', type: 'number' }],
  render(el, ctx){
    el.innerHTML = '<div class="rn" style="overflow:auto;height:100%"></div>';
    const box = el.querySelector('.rn'); let dead = false, timer = null;
    const open = new Set();
    const draw = d => {
      if (!d.aktiv && !d.akku_pct){ box.innerHTML = '<p class="muted">Renault-Abfrage ist aus oder noch ohne Daten.</p>'; return; }
      const age = d.epoche ? Math.max(0, Math.round((Date.now() / 1000 - d.epoche) / 60)) : null;
      let h = '<dl class="kv"><dt>SoC laut Auto</dt><dd><b>' + (d.akku_pct == null ? '–' : num(d.akku_pct, 0, '%')) + '</b></dd>'
        + '<dt>Messzeit des Autos</dt><dd>' + esc(d.messzeit || '–') + '</dd>'
        + '<dt>Zuletzt abgefragt</dt><dd>' + esc(d.zeit || '–') + (age != null ? ' (vor ' + age + ' min)' : '') + '</dd>'
        + '<dt>Abfrage-Takt</dt><dd>' + (d.intervall_s ? Math.round(d.intervall_s / 60) + ' min' : 'aus') + '</dd>';
      Object.keys(d.details || {}).forEach(k => { const n = NAMES[k] || [k, '']; const v = d.details[k]; h += '<dt>' + esc(n[0]) + '</dt><dd>' + esc(typeof v === 'number' ? num(v, Math.abs(v) < 100 ? 1 : 0, n[1]) : String(v)) + '</dd>'; });
      if (d.fehler) h += '<dt>Letzter Fehler</dt><dd style="color:var(--bad)">' + esc(d.fehler) + (d.fehler_zeit ? ' (' + esc(d.fehler_zeit) + ')' : '') + '</dd>';
      h += '</dl>';
      Object.keys(d.roh || {}).forEach(ep => {
        const rows = flat(d.roh[ep], '', []);
        h += '<details data-ep="' + esc(ep) + '"' + (open.has(ep) ? ' open' : '') + '><summary><b>' + esc(ep) + '</b> <span class="muted">(' + rows.length + ' Felder)</span></summary><table class="t"><tbody>'
          + rows.map(r => '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1] == null ? '–' : String(r[1])) + '</td></tr>').join('') + '</tbody></table></details>';
      });
      box.innerHTML = h;
      box.querySelectorAll('details').forEach(x => x.ontoggle = () => x.open ? open.add(x.dataset.ep) : open.delete(x.dataset.ep));
    };
    const poll = async () => { if (dead) return; try { draw(await api.get('/api/renault')); } catch (e) { /* naechster Versuch */ } timer = setTimeout(poll, Math.max(5, ctx.opts.refresh_s || 30) * 1000); };
    poll();
    return { destroy(){ dead = true; clearTimeout(timer); } };
  },
};
