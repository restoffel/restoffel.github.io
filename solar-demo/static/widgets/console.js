import { api, esc, toast } from '../lib.js?v=9e712aa5';
import { sysShell } from '../syslib.js?v=9e712aa5';

export default {
  id: 'console', title: 'Konsole', description: 'Befehle auf dem Rechner ausführen (Fernsteuerung, kein Terminal)', w: 12, h: 10,
  defaults: {}, settings: [],
  render(el){
    return sysShell(el, true, (box, info, relock) => {
      box.innerHTML = '<pre data-out style="flex:1;min-height:120px;overflow:auto;margin:0;padding:8px;background:#000;color:#ddd;border-radius:8px;font-size:12.5px;white-space:pre-wrap;word-break:break-all"></pre>'
        + '<div style="display:flex;gap:6px;align-items:center"><span data-cwd class="muted" style="font-size:12px;max-width:45%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span>'
        + '<input data-cmd type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Befehl, Enter zum Ausführen (↑/↓ Verlauf)" style="flex:1;font-family:ui-monospace,Consolas,monospace">'
        + '<button class="btn active" data-go>Ausführen</button><button class="btn danger" data-kill disabled>Abbrechen</button></div>'
        + '<div class="muted" style="font-size:11px">Läuft wie das Dashboard-Konto auf dem Rechner. Kein Terminal: keine Vollbild-Programme (vim, top), Rückfragen über das Eingabefeld, solange ein Befehl läuft. <code>cd</code> wirkt für dieses Gerät.</div>';
      const out = box.querySelector('[data-out]'), inp = box.querySelector('[data-cmd]'), cwdEl = box.querySelector('[data-cwd]'), kill = box.querySelector('[data-kill]'), go = box.querySelector('[data-go]');
      let dead = false, job = null, since = 0, hist = [], hi = -1, timer = null;
      try { hist = JSON.parse(localStorage.getItem('dash-console-hist') || '[]'); } catch (e) { hist = []; }
      const add = (t, cls) => { const stick = out.scrollTop + out.clientHeight >= out.scrollHeight - 30; const s = document.createElement('span'); if (cls) s.style.color = cls; s.textContent = t; out.appendChild(s); if (out.childNodes.length > 2000) out.removeChild(out.firstChild); if (stick) out.scrollTop = out.scrollHeight; };
      const setCwd = c => { cwdEl.textContent = c || ''; cwdEl.title = c || ''; };
      const err = e => { if (e.status === 403) relock(); toast(e.message, true); };
      api.get('/api/console/state').then(s => setCwd(s.cwd)).catch(err);
      async function pollJob(){
        if (dead || !job) return;
        try {
          const d = await api.get('/api/console/job/' + job + '?since=' + since);
          if (d.out) add(d.out);
          since = d.next;
          if (!d.running){ add('\n[beendet, Code ' + d.rc + ']\n', '#8aa'); job = null; kill.disabled = true; inp.placeholder = 'Befehl, Enter zum Ausführen (↑/↓ Verlauf)'; return; }
        } catch (e) { err(e); job = null; kill.disabled = true; return; }
        timer = setTimeout(pollJob, 400);
      }
      async function submit(){
        const v = inp.value;
        if (job){ if (v === '' && false) return; try { await api.post('/api/console/input', { id: job, text: v }); add(v + '\n', '#9c9'); } catch (e) { err(e); } inp.value = ''; return; }
        if (!v.trim()) return;
        hist = hist.filter(x => x !== v); hist.push(v); hist = hist.slice(-50); hi = -1;
        try { localStorage.setItem('dash-console-hist', JSON.stringify(hist)); } catch (e) { /* privat */ }
        add('\n' + (cwdEl.textContent || '') + '> ' + v + '\n', '#6cf'); inp.value = '';
        try {
          const r = await api.post('/api/console/run', { cmd: v });
          if (r.cwd) setCwd(r.cwd);
          if (r.cd){ setCwd(r.cd); return; }
          job = r.id; since = 0; kill.disabled = false; inp.placeholder = 'Eingabe an den laufenden Befehl senden …'; pollJob();
        } catch (e) { add(e.message + '\n', '#f88'); err(e); }
      }
      go.onclick = submit;
      kill.onclick = async () => { if (job) try { await api.post('/api/console/kill', { id: job }); } catch (e) { err(e); } };
      inp.onkeydown = e => {
        if (e.key === 'Enter'){ e.preventDefault(); submit(); }
        else if (e.key === 'ArrowUp' && !job && hist.length){ hi = hi < 0 ? hist.length - 1 : Math.max(0, hi - 1); inp.value = hist[hi]; e.preventDefault(); }
        else if (e.key === 'ArrowDown' && !job && hi >= 0){ hi++; inp.value = hi >= hist.length ? '' : hist[hi]; if (hi >= hist.length) hi = -1; e.preventDefault(); }
      };
      return { destroy(){ dead = true; clearTimeout(timer); } };
    });
  },
};
