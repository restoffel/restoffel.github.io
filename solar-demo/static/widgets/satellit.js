// Satellitenbilder von MET Norway (EUMETSAT-Daten, api.met.no) ueber den Dashboard-Server (kein Fremdhost im Browser).
// Europa: sichtbar und Infrarot; Welt: Infrarot und sichtbar. Tippen = Bild gross (scroll-/zoombar), Link = Seite von MET Norway.
const ARTEN = [['europe', 'visible', 'Europa sichtbar'], ['europe', 'infrared', 'Europa Infrarot'], ['global', 'infrared', 'Welt Infrarot']];

export default {
  id: 'satellit', title: 'Satellitenbild (MET Norway)', description: 'Wolkenbild aus dem All: Europa oder Welt, sichtbar oder Infrarot (MET Norway / EUMETSAT)', w: 12, h: 9,
  defaults: { area: 'europe', type: 'visible', refresh_s: 600 },
  settings: [{ key: 'area', label: 'Gebiet (europe / global)', type: 'text' }, { key: 'type', label: 'Art (visible / infrared)', type: 'text' }, { key: 'refresh_s', label: 'Aktualisierung (s)', type: 'number' }],
  render(el, ctx){
    el.classList.add('nopad');
    el.style.cssText += ';display:flex;flex-direction:column';
    let area = ctx.opts.area || 'europe', typ = ctx.opts.type || 'visible';
    el.innerHTML = '<div class="stool" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:6px 10px"></div>' +
      '<div class="simg" style="flex:1;min-height:160px;overflow:auto;text-align:center;touch-action:pan-x pan-y pinch-zoom"><img alt="Satellitenbild" style="max-width:100%;max-height:100%;object-fit:contain"><div class="muted smsg" style="padding:8px"></div></div>';
    const tool = el.querySelector('.stool'), img = el.querySelector('img'), msg = el.querySelector('.smsg');
    const laden = () => { msg.textContent = 'Lädt …'; img.src = '/api/sat?area=' + area + '&type=' + typ + '&_=' + Date.now(); };
    img.onload = () => { msg.textContent = ''; };
    img.onerror = () => { msg.textContent = 'Bild nicht erreichbar (MET Norway oder Internet des Laptops).'; };
    const knoepfe = () => {
      tool.innerHTML = '';
      ARTEN.forEach(([a, t, name]) => { const b = document.createElement('button'); b.className = 'btn' + (a === area && t === typ ? ' on' : ''); b.textContent = name; b.style.cssText = 'min-height:32px;padding:4px 10px;font-size:12px'; b.onclick = () => { area = a; typ = t; knoepfe(); laden(); }; tool.appendChild(b); });
      const d = document.createElement('a'); d.href = '/api/sat?area=' + area + '&type=' + typ; d.download = 'satellit-' + area + '-' + typ + '.png'; d.textContent = '⬇ Bild speichern'; d.style.cssText = 'margin-left:auto;font-size:12px'; tool.appendChild(d);
      const l = document.createElement('a'); l.href = 'https://www.met.no/en/weather-and-climate/satellite-images'; l.target = '_blank'; l.rel = 'noopener noreferrer'; l.textContent = 'MET Norway ↗'; l.style.cssText = 'font-size:12px'; tool.appendChild(l);
    };
    img.onclick = () => { img.style.maxWidth = img.style.maxWidth ? '' : '100%'; img.style.maxHeight = img.style.maxHeight ? '' : '100%'; img.style.objectFit = img.style.maxWidth ? 'contain' : 'none'; };
    knoepfe(); laden();
    const s = Math.max(60, Number(ctx.opts.refresh_s) || 600); const t = setInterval(laden, s * 1000);
    return { destroy(){ clearInterval(t); } };
  },
};
