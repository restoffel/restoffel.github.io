import { toast } from '../lib.js?v=cb5c286a';
const DAYS = [['mon', 'Mo'], ['tue', 'Di'], ['wed', 'Mi'], ['thu', 'Do'], ['fri', 'Fr'], ['sat', 'Sa'], ['sun', 'So']];
const MODES = [['solar', 'Solar'], ['solar_grid', 'Solar+Netz'], ['off', 'aus']];

export default {
  id: 'week', title: 'Wochenplan', description: 'Ladetage, Abfahrt, Ziel-SoC, Modus, Homeoffice – direkt änderbar, mehrere Tage auf einmal', w: 5, h: 10, defaults: {}, settings: [],
  render(el, ctx){
    el.innerHTML = `<div class="multi" style="margin-bottom:8px"><div class="btns" style="flex-wrap:wrap;gap:4px"></div>
      <div class="btns mrow" style="flex-wrap:wrap;gap:6px;margin-top:6px;align-items:center">
        <label class="sw"><input type="checkbox" class="mc" checked> Laden</label>
        <input type="time" class="mt" value="07:30"><input type="number" class="ms" min="10" max="100" step="5" value="80" style="width:64px"> %
        <select class="mm">${MODES.map(m => `<option value="${m[0]}"${m[0] === 'solar_grid' ? ' selected' : ''}>${m[1]}</option>`).join('')}</select>
        <label class="sw"><input type="checkbox" class="mh"> HO</label>
        <button class="btn mapply">＋ auf gewählte Tage</button></div></div><table class="t wk"><thead><tr><th>Tag</th><th>Laden</th><th>Abfahrt</th><th>Ziel %</th><th>Modus</th><th>HO</th></tr></thead><tbody></tbody></table>`;
    const tb = el.querySelector('tbody');
    const dbar = el.querySelector('.multi .btns');
    const sel = new Set();
    const dayBtns = DAYS.map(([k, name]) => { const b = document.createElement('button'); b.className = 'btn'; b.textContent = name; b.dataset.k = k;
      b.onclick = () => { sel.has(k) ? sel.delete(k) : sel.add(k); b.classList.toggle('active', sel.has(k)); }; dbar.appendChild(b); return b; });
    const pick = keys => { sel.clear(); keys.forEach(k => sel.add(k)); dayBtns.forEach(b => b.classList.toggle('active', sel.has(b.dataset.k))); };
    [['Mo–Fr', DAYS.slice(0, 5)], ['Sa–So', DAYS.slice(5)], ['Alle', DAYS]].forEach(([t, ds]) => { const b = document.createElement('button'); b.className = 'btn'; b.textContent = t; b.onclick = () => pick(ds.map(d => d[0])); dbar.appendChild(b); });
    el.querySelector('.mapply').onclick = async () => {
      if (!sel.size) return toast('Erst Tage wählen (Mo … So, Mo–Fr, Sa–So, Alle).', true);
      try { await ctx.command('days', { days: [...sel], charge: el.querySelector('.mc').checked, departure: el.querySelector('.mt').value,
        target_soc: Number(el.querySelector('.ms').value), mode: el.querySelector('.mm').value, homeoffice: el.querySelector('.mh').checked });
        ctx.bus.emit('settings-changed'); toast(sel.size + ' Tage geändert'); } catch (err) { if (err) toast(err.message, true); }
    };
    DAYS.forEach(([k, name]) => {
      const tr = document.createElement('tr'); tr.dataset.k = k;
      tr.innerHTML = `<td>${name}</td><td><input type="checkbox" data-f="charge"></td><td><input type="time" data-f="departure"></td>
        <td><input type="number" data-f="target_soc" min="10" max="100" step="5" style="width:64px"></td>
        <td><select data-f="mode">${MODES.map(m => `<option value="${m[0]}">${m[1]}</option>`).join('')}</select></td><td><input type="checkbox" data-f="homeoffice"></td>`;
      tb.appendChild(tr);
    });
    let busy = false;
    tb.addEventListener('change', async e => {
      const inp = e.target, f = inp.dataset.f; if (!f) return;
      const k = inp.closest('tr').dataset.k;
      const v = inp.type === 'checkbox' ? inp.checked : (f === 'target_soc' ? Number(inp.value) : inp.value);
      busy = true;
      try { await ctx.command('day', { day: k, [f]: v }); ctx.bus.emit('settings-changed'); }
      catch (err) { if (err) toast(err.message, true); inp.type === 'checkbox' ? (inp.checked = !inp.checked) : null; }
      busy = false;
    });
    const off = ctx.onStatus(s => {
      if (busy || !s.settings || tb.contains(document.activeElement)) return;
      const today = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date().getDay()];
      tb.querySelectorAll('tr').forEach(tr => {
        const d = s.settings.days[tr.dataset.k]; if (!d) return;
        tr.style.background = tr.dataset.k === today ? 'color-mix(in srgb, var(--accent) 12%, transparent)' : '';
        tr.querySelectorAll('[data-f]').forEach(i => { const f = i.dataset.f; if (i.type === 'checkbox') i.checked = !!d[f]; else i.value = d[f]; });
      });
    });
    return { destroy: off };
  },
};
