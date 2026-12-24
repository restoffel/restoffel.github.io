import { api, esc, toast } from '../lib.js?v=9e712aa5';
import { sysShell, sysCall, fmtDur, reportBar } from '../syslib.js?v=9e712aa5';

export default {
  id: 'services', title: 'Systemmanager', description: 'Dienste auf dem Rechner: Status, Start/Stopp, alle starten/stoppen, Log', w: 12, h: 8,
  defaults: { refresh_s: 3 }, settings: [{ key: 'refresh_s', label: 'Aktualisierung (s)', type: 'number' }],
  render(el, ctx){
    return sysShell(el, false, (box, info, relock) => {
      box.innerHTML = '<div data-mach style="font-size:13px;font-weight:600;margin-bottom:4px"></div><div data-warn></div><div class="btns" data-g></div><div style="overflow:auto;flex:1;min-height:80px"><table class="t"><thead><tr><th>Dienst</th><th>Status</th></tr></thead><tbody></tbody></table></div>'
        + '<div class="muted" data-cfg style="font-size:12px"></div><details data-logd><summary><b data-lt>Log</b></summary><pre data-log style="max-height:220px;overflow:auto;font-size:12px;white-space:pre-wrap;margin:4px 0"></pre></details>';
      box.insertBefore(reportBar(), box.firstChild);
      const tb = box.querySelector('tbody'), logEl = box.querySelector('[data-log]'), lt = box.querySelector('[data-lt]');
      let dead = false, timer = null, logName = null, busy = false;
      box.querySelector('[data-logd]').addEventListener('toggle', ev => { if (ev.target.open && !logName){ const b = box.querySelector('[data-l]'); if (b) b.click(); else logEl.textContent = '(Dienst wählen)'; } });
      const act = async (action, name, confirmMsg) => {
        if (confirmMsg && !confirm(confirmMsg)) return;
        busy = true;
        const r = await sysCall(() => api.post('/api/system/service', { action, name }), relock);
        if (r) toast('Auftrag gestartet: ' + action + (name ? ' ' + name : '') + (r.note ? ' – ' + r.note : ''));
        setTimeout(() => { busy = false; poll(true); }, 1500);
      };
      const g = box.querySelector('[data-g]');
      g.innerHTML = '<button class="btn" data-a="start-all">Alle starten</button><button class="btn" data-a="restart-all">Alle neu starten</button><button class="btn danger" data-a="stop-all">Alle stoppen</button>';
      g.querySelectorAll('button').forEach(b => b.onclick = () => act(b.dataset.a, null,
        b.dataset.a === 'start-all' ? null : 'Wirklich ' + (b.dataset.a === 'stop-all' ? 'ALLE Dienste stoppen' : 'alle Dienste neu starten') + '? Dazu gehört evtl. dieses Dashboard selbst – es ist kurz weg und startet nur wieder, wenn „autostart“ gesetzt ist.'));
      async function showLog(){
        if (!logName) return;
        const r = await sysCall(() => api.get('/api/system/services/' + encodeURIComponent(logName) + '/log'), relock);
        if (r){ const stick = logEl.scrollTop + logEl.clientHeight >= logEl.scrollHeight - 8; logEl.textContent = r.log || '(leer)'; if (stick) logEl.scrollTop = logEl.scrollHeight; }
      }
      function draw(d){
        box.querySelector('[data-cfg]').textContent = d.error ? '' : 'Konfiguration: ' + d.config;
        const mc = d.machine || {}; box.querySelector('[data-mach]').textContent = d.error || mc.cpu_pct == null && mc.ram_total_mb == null ? '' :
          'Rechner gesamt: CPU ' + (mc.cpu_pct == null ? '…' : mc.cpu_pct + ' %') + (mc.ram_total_mb ? ' · Arbeitsspeicher ' + (mc.ram_used_mb / 1024).toFixed(1).replace('.', ',') + ' von ' + (mc.ram_total_mb / 1024).toFixed(1).replace('.', ',') + ' GB' : '');
        if (d.error){ tb.innerHTML = '<tr><td colspan="2" class="bad">' + esc(d.error) + '</td></tr>'; return; }
        const pm = {}; (d.procs || []).forEach(p => { pm[p.name] = p; });
        box.querySelector('[data-warn]').innerHTML = (d.procs || []).filter(p => p.loop || p.hangs || p.stale).map(p => '<div class="warn">⚠ <b>' + esc(p.name) + '</b>: '
          + (p.loop ? 'Endlosschleife – ' + p.crashes_recent + ' Abstürze in 10 min' : p.hangs ? 'Hauptschleife meldet sich nicht mehr (hängt?)' : 'kein Lebenszeichen mehr')
          + (p.last_error ? ' · letzter Fehler: ' + esc(p.last_error) : '') + '</div>').join('');
        tb.innerHTML = d.services.map(s => {
          const p = pm[s.name] || {}, n = esc(s.name);
          const info = s.running
            ? ['CPU ' + (s.cpu_pct == null ? '…' : s.cpu_pct + ' %'), (s.threads == null ? '' : s.threads + ' Threads' + (s.nprocs > 1 ? ' / ' + s.nprocs + ' Proz.' : '')), 'Prio ' + ({ low: 'niedrig', idle: 'Leerlauf' }[s.priority] || 'normal'),
               'seit ' + fmtDur(s.uptime_s), 'PID ' + s.pid, s.autostart ? 'Autostart' : ''].filter(Boolean).join(' · ')
            : 'Prio ' + ({ low: 'niedrig', idle: 'Leerlauf' }[s.priority] || 'normal') + (s.autostart ? ' · Autostart' : '');
          return '<tr><td style="white-space:normal"><b>' + esc(s.title) + '</b><div class="muted" style="font-size:11px">' + n + (s.group ? ' · ' + esc(s.group) : '') + '</div>'
            + '<div style="font-size:12px;margin:3px 0">' + esc(info) + '</div>'
            + '<div class="btns" style="flex-wrap:wrap;gap:4px">'
            + '<button class="btn" data-a="start" data-n="' + n + '"' + (s.running || !s.enabled ? ' disabled' : '') + '>Start</button>'
            + '<button class="btn" data-a="stop" data-n="' + n + '"' + (!s.running ? ' disabled' : '') + '>Stopp</button>'
            + '<button class="btn" data-a="restart" data-n="' + n + '"' + (!s.enabled ? ' disabled' : '') + '>Neu</button>'
            + '<button class="btn" data-l="' + n + '">Log</button>'
            + '<button class="btn' + (s.autostart ? ' active' : '') + '" data-as="' + n + '" data-v="' + (s.autostart ? 0 : 1) + '" title="Autostart: wird vom Run-Manager beim Start und nach jedem Deploy gestartet">Autostart: ' + (s.autostart ? 'an' : 'aus') + '</button></div></td>'
            + '<td class="' + (s.running ? 'ok' : s.enabled ? 'bad' : 'muted') + '" style="vertical-align:top">' + (s.running ? '● läuft' : s.enabled ? '○ gestoppt' : '– abgeschaltet')
            + (p.restarts ? '<div class="muted" style="font-size:11px" title="' + esc(p.last_error || '') + '">↻ ' + p.restarts + ' Selbst-Neustarts</div>' : '') + '</td></tr>'; }).join('') || '<tr><td colspan="2" class="muted">Keine Dienste konfiguriert (services.json).</td></tr>';
        tb.querySelectorAll('[data-a]').forEach(b => b.onclick = () => act(b.dataset.a, b.dataset.n, b.dataset.a === 'start' ? null : (b.dataset.n === 'laden' || /dashboard|laden/i.test(b.dataset.n) ? 'Dieser Dienst enthält vermutlich dieses Dashboard – es ist kurz weg. Fortfahren?' : null)));
        tb.querySelectorAll('[data-as]').forEach(b => b.onclick = async () => { const r = await sysCall(() => api.post('/api/system/service/autostart', { name: b.dataset.as, autostart: b.dataset.v === '1' }), relock); if (r){ toast('Autostart für ' + r.name + ': ' + (r.autostart ? 'an' : 'aus') + ' (wird gemerkt)'); poll(true); } });
        tb.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { logName = b.dataset.l; lt.textContent = 'Log: ' + logName; box.querySelector('[data-logd]').open = true; showLog(); });
      }
      async function poll(){
        if (dead) return;
        const d = await sysCall(() => api.get('/api/system/services'), relock);
        if (d && !dead) draw(d);
        if (!busy) showLog();
        timer = setTimeout(poll, Math.max(2, ctx.opts.refresh_s || 3) * 1000);
      }
      poll();
      return { destroy(){ dead = true; clearTimeout(timer); } };
    });
  },
};
