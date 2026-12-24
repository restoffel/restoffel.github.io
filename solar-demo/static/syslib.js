import { api, bus, esc, toast } from './lib.js?v=9e712aa5';

// Gemeinsame Huelle der System-Kacheln: prueft /api/system/info und zeigt je nach Zustand
//   "ausgeschaltet" (Hinweis auf local_config.py), "gesperrt" (PIN-Feld, 12 h gueltig) oder die Kachel selbst.
// build(box, info) baut den Inhalt und gibt { destroy } zurueck.
// In HTTP-Seiten (kein sicherer Kontext, z. B. Heimnetz ohne HTTPS) gibt es navigator.clipboard nicht: Ersatz ueber ein verstecktes Textfeld.
export async function copyText(t){
  if (navigator.clipboard && window.isSecureContext){ await navigator.clipboard.writeText(t); return; }
  const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;width:1px;height:1px';
  document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, t.length);
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
  document.body.removeChild(ta); if (!ok) throw new Error('Zwischenablage nicht verfügbar');
}

export function sysShell(el, needConsole, build){
  el.innerHTML = '<div class="sysbox" style="height:100%;overflow:auto;display:flex;flex-direction:column;gap:8px"></div>';
  const box = el.querySelector('.sysbox');
  let inner = null, dead = false;
  const off = bus.on('sysunlock', () => { if (!dead) start(); });
  const clear = () => { if (inner && inner.destroy) inner.destroy(); inner = null; box.innerHTML = ''; };
  async function start(){
    if (dead) return;
    let info;
    try { info = await api.get('/api/system/info'); } catch (e) { clear(); box.innerHTML = '<p class="bad">' + esc(e.message) + '</p>'; return; }
    clear();
    if (!info.enabled){ box.innerHTML = '<p class="muted">Die System-Funktionen sind ausgeschaltet. In <code>local_config.py</code> setzen: <code>DASH_SYSTEM_ENABLED = True</code>' + (needConsole ? ' und <code>DASH_CONSOLE_ENABLED = True</code>' : '') + ', dann Dashboard neu starten.</p>'; return; }
    if (needConsole && !info.console){ box.innerHTML = '<p class="muted">Die Konsole ist ausgeschaltet. In <code>local_config.py</code> <code>DASH_CONSOLE_ENABLED = True</code> setzen und das Dashboard neu starten. Achtung: Die Konsole führt beliebige Befehle auf dem Rechner aus.</p>'; return; }
    if (!info.unlocked){
      box.innerHTML = '<p>System gesperrt. PIN eingeben (gilt ' + esc(info.unlock_h) + ' h auf diesem Gerät):</p><div style="display:flex;gap:8px;max-width:320px"><input type="password" inputmode="numeric" autocomplete="off" placeholder="PIN"><button class="btn active">Freigeben</button></div><div class="err"></div>';
      const i = box.querySelector('input'), b = box.querySelector('button'), er = box.querySelector('.err');
      const go = async () => { try { await api.post('/api/system/unlock', { pin: i.value }); bus.emit('sysunlock'); } catch (e) { er.textContent = e.message; i.value = ''; } };
      b.onclick = go; i.onkeydown = e => { if (e.key === 'Enter') go(); };
      return;
    }
    (info.warnings || []).forEach(w => { const d = document.createElement('div'); d.className = 'warn'; d.textContent = '⚠ ' + w; box.appendChild(d); });
    const holder = document.createElement('div'); holder.style.cssText = 'flex:1;min-height:0;display:flex;flex-direction:column;gap:8px'; box.appendChild(holder);
    inner = build(holder, info, () => start());
  }
  start();
  return { destroy(){ dead = true; off(); clear(); } };
}

// Aufruf mit Fehlerbehandlung; bei "gesperrt" (Ablauf der Freigabe) wird die Huelle neu aufgebaut.
export async function sysCall(fn, relock){
  try { return await fn(); } catch (e) { if (e.status === 403) relock && relock(); toast(e.message, true); return null; }
}
// Leiste "Bericht": eine Textdatei mit Zustand, Deploy-Verlauf und allen Dienst-Logs (Konsolenausgaben, Fehler) zum Herunterladen oder Kopieren.
// Bericht laden und in einem Fenster anzeigen (Textfeld, alles markiert; kopieren per Knopf) - auch nach einem Deploy automatisch.
export async function showReportDialog(href, autoCopy){
    let txt; try { const r = await fetch(href, { credentials: 'same-origin' }); if (!r.ok) throw new Error('HTTP ' + r.status); txt = await r.text(); } catch (e) { toast('Bericht nicht ladbar (' + e.message + ')', true); return; }
    const dl = document.createElement('dialog'); dl.style.cssText = 'width:min(96vw,900px);max-height:92vh;padding:10px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--fg)';
    dl.innerHTML = '<div style="display:flex;gap:8px;margin-bottom:8px;flex-wrap:wrap"><button class="btn active" data-sel>Alles markieren und kopieren</button><button class="btn" data-x>Schließen</button><span class="muted" style="font-size:12px;align-self:center">Am Handy: ins Textfeld tippen, lange drücken, "Alles auswählen", "Kopieren".</span></div><textarea readonly data-noswipe style="width:100%;height:70vh;font:12px/1.35 monospace;box-sizing:border-box"></textarea>';
    const ta = dl.querySelector('textarea'); ta.value = txt;
    dl.querySelector('[data-x]').onclick = () => { dl.close(); dl.remove(); };
    dl.querySelector('[data-sel]').onclick = async () => { ta.focus(); ta.select(); ta.setSelectionRange(0, txt.length); try { await copyText(txt); toast('Bericht kopiert'); } catch (e) { toast('Markiert - bitte lange drücken und Kopieren wählen'); } };
    document.body.appendChild(dl); dl.showModal();
    if (autoCopy){ ta.focus(); ta.select(); try { await copyText(txt); toast('Bericht kopiert'); } catch (e) { /* ohne Tipp nicht erlaubt: Knopf nutzen */ } }
}
export function reportBar(){
  const d = document.createElement('div'); d.className = 'btns'; d.style.cssText = 'align-items:center;flex-wrap:wrap';
  d.innerHTML = '<a class="btn active" data-dl style="text-decoration:none;color:#fff" href="/api/system/report?lines=400" download>⬇ Bericht herunterladen</a><button class="btn" data-cp>Kopieren</button><button class="btn" data-show>Anzeigen</button>'
    + '<select data-n title="Zeilen je Log" style="width:auto;min-width:0;flex:0 0 auto"><option value="200">200 Zeilen je Log</option><option value="400" selected>400 Zeilen je Log</option><option value="1500">1500 Zeilen je Log</option><option value="5000">5000 Zeilen je Log</option></select>'
    + '<span class="muted" style="font-size:12px">Passwörter/Token sind unkenntlich gemacht. Datei landet im Download-Ordner.</span>';
  const sel = d.querySelector('[data-n]'), a = d.querySelector('[data-dl]');
  sel.onchange = () => { a.href = '/api/system/report?lines=' + sel.value; };
  d.querySelector('[data-cp]').onclick = async () => {
    try { const r = await fetch(a.href, { credentials: 'same-origin' }); if (!r.ok) throw new Error('HTTP ' + r.status); await copyText(await r.text()); toast('Bericht kopiert'); }
    catch (e) { toast('Kopieren nicht möglich (' + e.message + ') - bitte „Herunterladen“ nutzen', true); }
  };
  // Ohne Datei: Bericht in einem Fenster anzeigen (Textfeld, alles markiert) - hilft, wenn der Download am Handy haengt (HTTP ohne HTTPS).
  d.querySelector('[data-show]').onclick = () => showReportDialog(a.href);
  api.get('/api/me').then(m => {                                   // nur im Run-Manager: Neustart nach einem Deploy (Dateien im DeployHub aufgefrischt)
    if (m.mode !== 'run') return;
    const b = document.createElement('button'); b.className = 'btn'; b.textContent = 'Run-Manager neu starten'; b.title = 'Nach einem Deploy: lädt die frisch kopierte Version';
    b.onclick = async () => { if (!confirm('Run-Manager neu starten? Die Seite ist ein paar Sekunden weg.')) return; try { const r = await api.post('/api/system/runmanager/restart'); toast(r.msg); } catch (e) { toast(e.message, true); } };
    d.insertBefore(b, d.querySelector('select'));
  }).catch(() => {});
  return d;
}
export function fmtDur(s){ if (s == null) return '–'; s = Math.round(s); const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
  return d ? d + ' d ' + h + ' h' : h ? h + ' h ' + m + ' min' : m ? m + ' min' : s + ' s'; }
