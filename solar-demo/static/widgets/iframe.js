export default {
  id: 'iframe', title: 'Webseite einbetten', description: 'Fremde Seite (Grafana, Router, Kamera …) – Host muss in DASH_IFRAME_ALLOW stehen', w: 6, h: 5, defaults: { url: '', refresh_s: 0 },
  settings: [{ key: 'url', label: 'Adresse (https://host:port/…)', type: 'text' }, { key: 'refresh_s', label: 'Neu laden alle (s, 0 = nie)', type: 'number' }],
  render(el, ctx){
    el.classList.add('nopad');
    const url = String(ctx.opts.url || '');
    if (!/^https?:\/\//i.test(url)){ el.innerHTML = '<p class="muted" style="padding:12px">Adresse einstellen (⚙ im Bearbeiten-Modus).</p>'; return {}; }
    const f = document.createElement('iframe'); f.className = 'fr'; f.src = url; f.referrerPolicy = 'no-referrer';
    f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups');
    el.appendChild(f);
    const hint = document.createElement('p'); hint.className = 'muted'; hint.style.cssText = 'font-size:11px;margin:2px 8px'; hint.textContent = 'Bleibt die Fläche leer? Dann Host in DASH_IFRAME_ALLOW eintragen oder die Seite verbietet das Einbetten.';
    el.appendChild(hint);
    let t = null; if (ctx.opts.refresh_s > 0) t = setInterval(() => { f.src = url; }, ctx.opts.refresh_s * 1000);
    return { destroy(){ if (t) clearInterval(t); } };
  },
};
