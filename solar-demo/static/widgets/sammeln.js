import { api, esc, toast } from '../lib.js?v=cb5c286a';
import { sysShell, sysCall } from '../syslib.js?v=cb5c286a';

// Sammel-Paket: welche Auszuege fuer Claude vorgesehen sind (Sammeln/anfragen.json), wann erzeugt, und ihr Inhalt als Tabelle.
const when = t => t ? new Date(t * 1000).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) : 'noch nicht erzeugt';

export default {
  id: 'sammeln', title: 'Daten für Claude', description: 'Zeigt, welche Auszüge im Sammel-Paket für Claude liegen, und ihren Inhalt als Tabelle', w: 12, h: 10,
  defaults: {}, settings: [],
  render(el, ctx){
    return sysShell(el, false, (box, info, relock) => {
      box.innerHTML = '<p class="muted" style="margin:0">Diese Auszüge landen im Paket <code>fuer-claude.zip</code> (<code>Sammeln\\sammeln.bat</code>). Hier siehst du, was genau drinsteht.</p><div data-list style="display:flex;flex-direction:column;gap:10px"></div><div data-view></div>';
      const list = box.querySelector('[data-list]'), view = box.querySelector('[data-view]');
      let dead = false;
      async function load(){
        let d; try { d = await api.get('/api/system/sammeln'); } catch (e) { list.innerHTML = '<p class="bad">' + esc(e.message) + '</p>'; return; }
        if (dead) return;
        if (d.fehler){ list.innerHTML = '<p class="bad">' + esc(d.fehler) + '</p>'; return; }
        if (!d.eintraege.length){ list.innerHTML = '<p class="muted">Keine Einträge in Sammeln/anfragen.json.</p>'; return; }
        list.innerHTML = '';
        d.eintraege.forEach(e => {
          const c = document.createElement('div'); c.style.cssText = 'border:1px solid var(--line);border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:4px';
          c.innerHTML = '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap"><div><b>' + esc(e.titel) + '</b> '
            + (e.temporaer ? '<span class="warn">temporär</span> ' : '') + (e.neu ? '<span class="ok">neu von Claude</span> ' : '') + '</div>'
            + '<div class="btns"><label style="display:flex;align-items:center;gap:6px;font-size:13px"><input type="checkbox" data-akt' + (e.aktiv ? ' checked' : '') + '> im Paket</label><button class="btn" data-see' + (e.stand ? '' : ' disabled') + '>Ansehen</button><button class="btn active" data-run>Jetzt erzeugen</button></div></div>'
            + '<div style="font-size:13px"><b>Grund:</b> ' + esc(e.grund) + '</div><div style="font-size:13px"><b>Enthält:</b> ' + esc(e.enthaelt) + '</div>'
            + '<div class="muted" style="font-size:12px">' + (e.aktiv ? 'wird ins Paket gepackt' : 'aus') + (e.vom_nutzer ? ' (deine Wahl, gilt bis Claude den Eintrag ändert)' : ' (Vorgabe von Claude)') + ' · Stand: ' + esc(when(e.stand)) + (e.zeilen != null ? ' · ' + e.zeilen + ' Zeilen · ' + Math.round(e.groesse / 1024 + .5) + ' kB' : '') + '</div>';
          c.querySelector('[data-akt]').onchange = async ev => {
            await sysCall(() => api.post('/api/system/sammeln/' + encodeURIComponent(e.id) + '/aktiv', { aktiv: ev.target.checked }), relock); load();
          };
          c.querySelector('[data-see]').onclick = () => show(e);
          if (e.neu) c.querySelector('[data-see]').addEventListener('click', () => api.post('/api/system/sammeln/' + encodeURIComponent(e.id) + '/gesehen', {}).then(load, () => {}));
          c.querySelector('[data-run]').onclick = async ev => {
            const b = ev.target; b.disabled = true; b.textContent = 'läuft …';
            const r = await sysCall(() => api.post('/api/system/sammeln/' + encodeURIComponent(e.id) + '/run', {}), relock);
            if (r && r.ok) toast('Auszug erzeugt'); else if (r) toast('Fehlgeschlagen: ' + (r.fehler || '').slice(0, 120));
            await load(); if (r && r.ok) show(e);
          };
          list.appendChild(c);
        });
      }
      async function show(e){
        view.innerHTML = '<p class="muted">Lade …</p>';
        let d; try { d = await api.get('/api/system/sammeln/' + encodeURIComponent(e.id)); } catch (er) { view.innerHTML = '<p class="bad">' + esc(er.message) + '</p>'; return; }
        if (dead) return;
        if (!d.abschnitte.length && d.text){ view.innerHTML = '<h4 style="margin:6px 0">' + esc(e.titel) + ' · ' + esc(when(d.stand)) + ' <span class="muted">(die letzten 600 Zeilen)</span></h4><pre data-noswipe style="max-height:420px;overflow:auto;font-size:12px;white-space:pre-wrap">' + esc(d.text) + '</pre>'; view.scrollIntoView({ block: 'nearest' }); return; }
        if (!d.abschnitte.length){ view.innerHTML = '<p class="muted">' + esc(d.hinweis || 'Leer.') + '</p>'; return; }
        view.innerHTML = '<h4 style="margin:6px 0">' + esc(e.titel) + ' · ' + esc(when(d.stand)) + '</h4>' + d.abschnitte.map(a => {
          const head = a.kopf.length > 1 ? '<tr>' + a.kopf.map(h => '<th style="text-align:left;padding:2px 8px;white-space:nowrap">' + esc(h) + '</th>').join('') + '</tr>' : '';
          const rows = a.zeilen.map(z => '<tr>' + z.map(v => '<td style="padding:1px 8px;white-space:nowrap">' + esc(v) + '</td>').join('') + '</tr>').join('');
          return '<details open><summary><b>' + esc(a.titel) + '</b> <span class="muted">(' + a.gesamt + (a.gesamt > a.zeilen.length ? ', die letzten ' + a.zeilen.length : '') + ')</span></summary>'
            + '<div data-noswipe style="max-height:300px;overflow:auto;font-size:12px"><table style="border-collapse:collapse">' + head + rows + '</table></div></details>';
        }).join('');
        view.scrollIntoView({ block: 'nearest' });
      }
      load();
      return { destroy(){ dead = true; } };
    });
  },
};
