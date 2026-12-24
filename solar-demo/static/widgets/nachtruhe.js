import { api, esc, toast } from '../lib.js?v=ed9e9bcc';
import { sysShell, sysCall } from '../syslib.js?v=ed9e9bcc';

// Nachtruhe: wann der Rechner schlafen geht und wieder aufwacht, Weckaufgabe in der Windows-Aufgabenplanung, Autostart des Run-Managers.
// Der Dienst "nachtruhe" prueft das alles vor jedem Einschlafen und repariert, was abweicht; "Jetzt prüfen" macht es sofort.
export default {
  id: 'nachtruhe', title: 'Nachtruhe', description: 'Einschlafen/Aufwachen, Weckaufgabe (Aufgabenplanung), Autostart – mit Status und Prüfung', w: 6, h: 9,
  defaults: {}, settings: [],
  render(el){
    return sysShell(el, false, (box, info, relock) => {
      box.innerHTML = '<div class="nr-sum" style="font-size:14px;font-weight:600"></div>'
        + '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px">'
        + '<label class="muted" style="font-size:12px">Einschlafen um<input type="time" data-k="sleep_at" style="width:100%"></label>'
        + '<label class="muted" style="font-size:12px">Aufwachen um<input type="time" data-k="wake_at" style="width:100%"></label>'
        + '<label class="muted" style="font-size:12px">Vorlauf (Min.)<input type="number" min="0" max="120" data-k="lead_min" style="width:100%"></label></div>'
        + '<label><input type="checkbox" data-k="hibernate"> Rechner nachts in den Ruhezustand legen</label>'
        + '<label><input type="checkbox" data-k="wake_task"> Zur Aufwachzeit aufwecken (Aufgabe in der Windows-Aufgabenplanung)</label>'
        + '<label><input type="checkbox" data-k="autostart"> Run-Manager im Windows-Autostart</label>'
        + '<div class="btns"><button class="btn" data-save>Speichern</button><button class="btn" data-check>Status prüfen</button></div>'
        + '<div class="nr-chk" style="font-size:13px"></div><div class="muted nr-meta" style="font-size:12px"></div>'
        + '<div class="muted" style="font-size:12px">Leere Zeiten = kein Ruhefenster, der Rechner bleibt an. Vor dem Einschlafen prüft der Dienst „nachtruhe“ automatisch Ruhezustand, Weckaufgabe, Wecktimer und Autostart und stellt sie bei Abweichung richtig (ohne Administratorrechte, wo möglich).</div>';
      const inp = {}; box.querySelectorAll('[data-k]').forEach(i => { inp[i.dataset.k] = i; });
      const ICO = { true: '<span class="ok">✔</span>', false: '<span class="bad">✘</span>', null: '<span class="muted">?</span>' };
      function draw(d){
        const c = d.config, s = d.status;
        Object.keys(inp).forEach(k => { const i = inp[k]; if (document.activeElement === i) return; if (i.type === 'checkbox') i.checked = !!c[k]; else i.value = c[k] == null ? '' : c[k]; });
        box.querySelector('.nr-sum').textContent = c.sleep_at && c.wake_at ? 'Schlafen ' + c.sleep_at + ' → wach ' + c.wake_at + (c.hibernate ? '' : ' (Ruhezustand aus)') : 'Keine Ruhezeit eingestellt – der Rechner bleibt an';
        box.querySelector('.nr-chk').innerHTML = s && s.checks ? s.checks.map(e => '<div style="padding:3px 0">' + ICO[String(e.ok)] + ' <b>' + esc(e.titel) + '</b>: ' + esc(e.text) + (e.repariert ? ' <span class="warn">(repariert)</span>' : '') + '</div>').join('')
          : '<div class="muted">Noch keine Prüfung – „Status prüfen“ drücken oder auf den Dienst warten.</div>';
        box.querySelector('.nr-meta').textContent = s ? 'Geprüft: ' + s.geprueft + (s.letzter_schlaf ? ' · letzter Schlaf: ' + s.letzter_schlaf : '') + (d.windows ? '' : ' · (Server läuft nicht unter Windows)') : '';
      }
      const ask = async (fn, msg) => { const r = await sysCall(fn, relock); if (r){ draw(r); if (msg) toast(msg); } };
      box.querySelector('[data-save]').onclick = () => ask(() => api.post('/api/system/nachtruhe', {
        sleep_at: inp.sleep_at.value, wake_at: inp.wake_at.value, lead_min: inp.lead_min.value, hibernate: inp.hibernate.checked, wake_task: inp.wake_task.checked, autostart: inp.autostart.checked }), 'Gespeichert und geprüft');
      box.querySelector('[data-check]').onclick = () => ask(() => api.post('/api/system/nachtruhe/check', {}), 'Geprüft');
      let dead = false, timer = null;
      async function poll(){ if (dead) return; const r = await sysCall(() => api.get('/api/system/nachtruhe'), relock); if (r && !dead) draw(r); timer = setTimeout(poll, 20000); }
      poll();
      return { destroy(){ dead = true; clearTimeout(timer); } };
    });
  },
};
