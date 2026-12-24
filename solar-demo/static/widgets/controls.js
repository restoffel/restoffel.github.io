import { esc, num, toast } from '../lib.js?v=cb5c286a';

export default {
  id: 'controls', title: 'Steuerung', description: 'Auto / Jetzt laden / Stopp, Netz erlaubt, Box-Handbetrieb, Renault', w: 3, h: 4, defaults: { show_renault: true, show_soc_set: true },
  settings: [{ key: 'show_renault', label: 'Renault-Abfrage-Knopf', type: 'bool' }, { key: 'show_soc_set', label: 'Akku-% manuell setzen', type: 'bool' }],
  render(el, ctx){
    el.innerHTML = `<div class="btns m"></div>
      <label class="sw"><input type="checkbox" class="gr"> Netzstrom bis Abfahrt erlaubt</label>
      <label class="sw" title="Aus: Startet oder stoppt jemand an der Wallbox, übernimmt die Automatik sofort wieder. An: Handbetrieb gilt, Automatik pausiert bis zum Abstecken."><input type="checkbox" class="bx"> Start/Stopp an der Box erlaubt</label>
      <div class="btns extra"></div><p class="muted hint" style="font-size:12px;margin:8px 0 0"></p>`;
    const m = el.querySelector('.m');
    const modes = [['auto', 'Auto', ''], ['charge_now', 'Jetzt laden', ''], ['stop', 'Stopp', 'danger']];
    modes.forEach(([k, t, c]) => { const b = document.createElement('button'); b.className = 'btn ' + c; b.dataset.k = k; b.textContent = t;
      b.onclick = async () => { try { await ctx.command('manual', { mode: k }); ctx.bus.emit('settings-changed'); } catch (e) { if (e) toast(e.message, true); } }; m.appendChild(b); });
    const gr = el.querySelector('.gr'), bx = el.querySelector('.bx');
    bx.onchange = async () => { try { await ctx.command('box_manual', { on: bx.checked }); ctx.bus.emit('settings-changed'); } catch (e) { bx.checked = !bx.checked; if (e) toast(e.message, true); } };
    gr.onchange = async () => { try { await ctx.command('grid_allowed', { on: gr.checked }); ctx.bus.emit('settings-changed'); } catch (e) { gr.checked = !gr.checked; if (e) toast(e.message, true); } };
    const ex = el.querySelector('.extra');
    if (ctx.opts.show_renault){ const b = document.createElement('button'); b.className = 'btn'; b.textContent = 'Renault jetzt abfragen';
      b.onclick = async () => { try { await ctx.command('renault_refresh', {}); toast('Renault-Abfrage gestartet'); } catch (e) { if (e) toast(e.message, true); } }; ex.appendChild(b); }
    if (ctx.opts.show_soc_set){ const b = document.createElement('button'); b.className = 'btn'; b.textContent = 'Akku-% setzen …';
      b.onclick = async () => { const v = await ctx.ask('Akku-Stand laut Fahrzeuganzeige (0–100 %)', '', 'number'); if (v === null) return;
        try { await ctx.command('soc_manual', { pct: Number(v) }); toast('SoC gesetzt'); } catch (e) { if (e) toast(e.message, true); } }; ex.appendChild(b); }
    const off = ctx.onStatus(s => {
      const man = s.manual || (s.settings && s.settings.manual);
      m.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.k === man));
      if (s.settings){ gr.checked = !!s.settings.grid_allowed; bx.checked = !!s.settings.box_manual_ok; }
      const bh = (s.controller || {}).box_hand || {};
      el.querySelector('.hint').textContent = bh.aktiv ? 'HANDBETRIEB an der Box – Automatik pausiert.' : (bh.letzter_eingriff ? 'Letzter Box-Eingriff ' + bh.letzter_eingriff.zeit.slice(11, 16) + ': ' + bh.letzter_eingriff.text : (ctx.unlocked() ? '' : 'Befehle sind gesperrt – 🔒 oben (PIN).'));
    });
    return { destroy: off };
  },
};
