import { api, esc, toast } from '../lib.js?v=ed9e9bcc';
import { sysShell, sysCall, fmtDur, showReportDialog } from '../syslib.js?v=ed9e9bcc';

const ST = { ok: ['ok', 'erfolgreich'], failed: ['bad', 'fehlgeschlagen'], running: ['warn', 'läuft …'] };

export default {
  id: 'deploy', title: 'Deploy', description: 'git pull + deploy.bat des Projekts auf dem Rechner ausführen', w: 12, h: 9,
  defaults: { refresh_s: 3, auto_report: true }, settings: [{ key: 'refresh_s', label: 'Aktualisierung (s)', type: 'number' }, { key: 'auto_report', label: 'Nach dem Deploy Bericht automatisch anzeigen', type: 'bool' }],
  render(el, ctx){
    return sysShell(el, false, (box, info, relock) => {
      let dead = false, timer = null, logProj = null;
      box.innerHTML = '<div class="muted" style="font-size:12px;margin-bottom:8px">Deploy = git pull, deploy.bat, Dienste neu starten. Danach geht automatisch ein bereinigter Bericht (Logs) an Claude.</div><div class="btns" style="margin-bottom:8px"><button class="btn" data-apk title="Android-App „Solar Home“, Stand des letzten Deploys">📲 App (APK) herunterladen</button></div><div data-list style="display:flex;flex-direction:column;gap:10px"></div><details data-logd><summary><b data-lt>Log</b></summary><pre data-log style="max-height:260px;overflow:auto;font-size:12px;white-space:pre-wrap;margin:4px 0"></pre></details>';
      const list = box.querySelector('[data-list]'), logEl = box.querySelector('[data-log]');
      box.querySelector('[data-logd]').addEventListener('toggle', ev => { if (ev.target.open && !logProj){ const b = box.querySelector('button[data-log]'); if (b) b.click(); else logEl.textContent = '(kein Projekt)'; } });
      box.querySelector('[data-apk]').onclick = async ev => {
        const btn = ev.currentTarget; btn.disabled = true;
        try {
          const r = await fetch('/api/system/apk', { credentials: 'same-origin' });
          if (!r.ok) { let m = 'Fehler ' + r.status; try { m = (await r.json()).error || m; } catch (e) { /* egal */ } toast(m, true); if (r.status === 403) relock(); return; }
          const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = 'SolarHome.apk'; document.body.appendChild(a); a.click();
          setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); toast('App geladen: SolarHome.apk öffnen und installieren');
        } catch (e) { toast('Keine Verbindung', true); }
        finally { btn.disabled = false; }
      };
      async function run(p){
        if (!confirm('Deploy „' + p.title + '“ jetzt ausführen?\n\ngit pull, dann ' + p.hook + ' – danach werden die Dienste neu gestartet (auch dieses Dashboard, falls es dazugehört).')) return;
        const r = await sysCall(() => api.post('/api/system/deploy', { project: p.name }), relock);
        if (r){ toast('Deploy gestartet'); setWait(); logProj = p.name; box.querySelector('[data-logd]').open = true; poll(true); }
      }
      async function check(p, btn){
        if (btn) { btn.disabled = true; btn.textContent = 'prüfe …'; }
        const r = await sysCall(() => api.post('/api/system/deploy/check', { project: p.name }), relock);
        if (r) toast(r.error ? 'Prüfung: ' + r.error : (r.ahead ? r.ahead + ' neue Änderung(en) auf GitHub' : 'Alles aktuell'));
        poll();
      }
      async function report(p){
        if (!confirm('Bericht an Claude senden?\n\nBereinigter Bericht (Deploy-Log, Status, eingeschaltete Einträge aus „Daten für Claude“) wird auf den Zweig „' + p.report_branch + '“ gepusht. Am Laptop ändert sich nichts.')) return;
        const r = await sysCall(() => api.post('/api/system/deploy', { project: p.name, mode: 'bericht' }), relock);
        if (r){ toast('Bericht wird gesendet'); logProj = p.name; box.querySelector('[data-logd]').open = true; poll(); }
      }
      function ago(t){ if (!t) return ''; const m = Math.round((Date.now() / 1000 - t) / 60); return m < 1 ? 'gerade eben' : m < 60 ? 'vor ' + m + ' min' : 'vor ' + Math.round(m / 60) + ' h'; }
      function checkHtml(p, running){
        const c = p.check || {};
        if (!c.checked) return '<div class="muted" style="font-size:12px">Noch nicht auf neue Änderungen geprüft' + (d_checkMin ? ' (automatisch alle ' + d_checkMin + ' min im Run-Manager)' : '') + '.</div>';
        if (c.error) return '<div class="bad" style="font-size:12px">Prüfung ' + esc(ago(c.checked)) + ': ' + esc(c.error) + '</div>';
        if (!c.ahead) return '<div class="ok" style="font-size:12px">✓ Aktuell, keine neuen Änderungen auf GitHub (geprüft ' + esc(ago(c.checked)) + ')</div>';
        return '<div style="border:1px solid var(--line);border-radius:8px;padding:6px 8px"><b class="warn">' + c.ahead + ' neue Änderung' + (c.ahead === 1 ? '' : 'en') + ' bereit</b> <span class="muted" style="font-size:12px">(schon heruntergeladen, geprüft ' + esc(ago(c.checked)) + (running ? '' : ', mit Deploy einspielen') + ')</span>'
          + (c.commits || []).slice(0, 8).map(x => '<div style="font-size:12px">' + esc(x) + '</div>').join('') + '</div>';
      }
      function reportHtml(s){
        const r = s.report; if (!r) return '';
        const cls = r.status === 'ok' ? 'ok' : r.status === 'failed' ? 'bad' : 'warn';
        const txt = r.status === 'ok' ? '✓ Bericht an Claude gepusht (' + esc(r.branch) + ' · ' + esc((r.sha || '').slice(0, 8)) + ')' : r.status === 'failed' ? '✗ Bericht an Claude: ' + esc(r.msg || 'fehlgeschlagen') : '… Bericht an Claude wird gesendet';
        return '<div class="' + cls + '" style="font-size:13px">' + txt + (r.ended ? ' <span class="muted">' + esc(ago(r.ended)) + '</span>' : '') + '</div>';
      }
      let d_checkMin = 0;
      function draw(d){
        d_checkMin = d.check_min || 0;
        if (d.error){ list.innerHTML = '<p class="bad">' + esc(d.error) + '</p><p class="muted">Einmalig auf dem Rechner: <code>Deploy installieren.bat</code> ausführen.</p>'; return; }
        if (!d.projects.length){ list.innerHTML = '<p class="muted">Keine Projekte in deploy.json.</p>'; return; }
        list.innerHTML = '';
        d.projects.forEach(p => {
          const s = p.state || {}, st = ST[s.status] || ['muted', s.status || 'noch nie ausgeführt'];
          const c = document.createElement('div'); c.style.cssText = 'border:1px solid var(--line);border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:6px';
          const steps = (s.steps || []).map(x => '<span class="' + (x.status === 'ok' ? 'ok' : x.status === 'failed' ? 'bad' : 'warn') + '">' + (x.status === 'ok' ? '✓' : x.status === 'failed' ? '✗' : '…') + ' ' + esc(x.name) + '</span>').join(' · ');
          const commits = (s.commits || []).slice(0, 8).map(x => '<div style="font-size:12px">' + esc(x) + '</div>').join('');
          c.innerHTML = '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap"><div><b>' + esc(p.title) + '</b> <span class="' + st[0] + '">' + esc(st[1]) + '</span>'
            + '<div class="muted" style="font-size:12px">' + esc(p.repo) + ' · Zweig ' + esc(p.branch_cfg || 'aktueller') + ' · Hook ' + esc(p.hook) + (p.hook_exists ? '' : ' <span class="bad">(fehlt im Repo!)</span>') + '</div></div>'
            + '<div class="btns"><button class="btn active" data-run' + (s.status === 'running' || !p.hook_exists ? ' disabled' : '') + '>Deploy</button><button class="btn" data-rep title="Bericht an Claude senden, ohne zu deployen">Nur Bericht senden</button><button class="btn" data-log>Log</button></div></div>'
            + (steps ? '<div style="font-size:13px">' + steps + '</div>' : '')
            + (s.before || s.after ? '<div class="muted" style="font-size:12px">Commit: ' + esc((s.before || '–').slice(0, 8)) + ' → ' + esc((s.after || '–').slice(0, 8)) + (s.started ? ' · ' + new Date(s.started * 1000).toLocaleString('de-DE') : '') + (s.finished ? ' · Dauer ' + fmtDur(s.finished - s.started) : '') + '</div>' : '')
            + (s.error ? '<div class="bad" style="font-size:13px">' + esc(s.error) + '</div>' : '') + reportHtml(s) + commits;
          c.querySelector('[data-run]').onclick = () => run(p);
          c.querySelector('[data-rep]').onclick = () => report(p);
          c.querySelector('[data-log]').onclick = () => { logProj = p.name; box.querySelector('[data-logd]').open = true; showLog(); };
          list.appendChild(c);
        });
      }
      async function showLog(){
        if (!logProj) return;
        box.querySelector('[data-lt]').textContent = 'Log: ' + logProj;
        const r = await sysCall(() => api.get('/api/system/deploy/log?project=' + encodeURIComponent(logProj)), relock);
        if (r){ const stick = logEl.scrollTop + logEl.clientHeight >= logEl.scrollHeight - 8; logEl.textContent = r.log || '(leer)'; if (stick) logEl.scrollTop = logEl.scrollHeight; }
      }
      // Nach einem Deploy automatisch den Bericht anzeigen (und kopieren). Die Merkung ueberlebt ein Neuladen der Seite
      // (das Dashboard startet beim Deploy selbst neu), verfaellt nach 20 min.
      const WK = 'dash.deployWait';
      function setWait(){ try { localStorage.setItem(WK, JSON.stringify({ t: Date.now(), seen: false })); } catch (e) {} }
      function getWait(){ try { return JSON.parse(localStorage.getItem(WK) || 'null'); } catch (e) { return null; } }
      function clearWait(){ try { localStorage.removeItem(WK); } catch (e) {} }
      function checkAutoReport(d){
        if (ctx.opts.auto_report === false) return;
        const w = getWait(); if (!w) return;
        if (Date.now() - w.t > 20 * 60 * 1000){ clearWait(); return; }
        const running = (d.projects || []).some(p => (p.state || {}).status === 'running');
        if (running && !w.seen){ w.seen = true; try { localStorage.setItem(WK, JSON.stringify(w)); } catch (e) {} return; }
        if (!running && (w.seen || Date.now() - w.t > 15000)){ clearWait(); showReportDialog('/api/system/report?lines=400', true); }
      }
      async function poll(){
        if (dead) return;
        clearTimeout(timer);
        const d = await sysCall(() => api.get('/api/system/deploy'), relock);
        if (d && !dead){ draw(d); checkAutoReport(d); if (d.projects.some(p => (p.state || {}).status === 'running')) showLog(); }
        timer = setTimeout(poll, Math.max(2, ctx.opts.refresh_s || 3) * 1000);
      }
      poll();
      return { destroy(){ dead = true; clearTimeout(timer); } };
    });
  },
};
