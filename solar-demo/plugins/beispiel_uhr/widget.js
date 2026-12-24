// Beispiel-Plugin. Jede Kachel ist ein ES-Modul mit einem Standardexport { render(el, ctx) }.
// ctx: opts (Einstellungen), onStatus(fn) (Live-Status, gibt eine Abmeldefunktion zurueck), api.get/post, bus, echarts, command(cmd, daten), unlocked(), ask(frage), makeChart (aus lib.js)
import { forecastPeak } from './helper.js?v=ed9e9bcc';

export default {
  render(el, ctx){
    el.innerHTML = '<div class="big"><span class="clock">–</span></div><div class="muted peak"></div>';
    const tick = () => { el.querySelector('.clock').textContent = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }); };
    tick();
    const iv = setInterval(tick, 10000);
    forecastPeak(ctx.api).then(t => { el.querySelector('.peak').textContent = t; });
    return { destroy(){ clearInterval(iv); } };
  },
};
