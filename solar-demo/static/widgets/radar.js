import { api, makeChart, baseOption, noData, cssv } from '../lib.js?v=cb5c286a';

// Regenradar (DWD RV, Analyse + 2 h Vorhersage) auf einer zoom- und verschiebbaren Canvas-Karte.
// Bilder und Metadaten legt das Radar-Fenster (DWD/DWD_rv_qt.py) ab; Server: /api/radar, /api/radar/geo, /api/radar/img/<name>.
// Bedienung: Mausrad/Pinch = Zoom, Ziehen = Verschieben, Doppelklick = Ausschnitt zurück, Regler/Play = Zeitschritte.
const WEIT = { welt: [-17900, -18350, 16300, -950], europa: [-1800, -5600, 1800, -2700] };   // Karten-km wie WORLD_VIEW/EUROPE_VIEW in DWD/dwd_qt_plot.py
const VIEW_KM = 400;          // Breite des Startausschnitts in km (wie im Qt-Fenster)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmtT = t => new Date(t * 1000).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

export default {
  id: 'radar', title: 'Regenradar', description: 'DWD-Regenradar mit Satellitenbild, Zoom, Zeitschritten (Analyse + Vorhersage) und Regenverlauf am Zielpunkt', w: 12, h: 9,
  defaults: { refresh_s: 60, show_sat: true, show_cities: true, chart: true },
  settings: [{ key: 'refresh_s', label: 'Aktualisierung (s)', type: 'number' }, { key: 'show_sat', label: 'Satellitenbild zeigen', type: 'bool' },
             { key: 'show_cities', label: 'Städte beschriften', type: 'bool' }, { key: 'chart', label: 'Regenverlauf unten', type: 'bool' }],
  render(el, ctx){
    el.classList.add('nopad');
    el.style.cssText += ';display:flex;flex-direction:column;position:relative';
    el.innerHTML = `<div class="rtool" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:6px 10px">
        <button class="btn play">▶</button><input type="range" class="sl" min="0" max="0" value="0" style="flex:1;min-width:120px"><b class="lab" style="min-width:150px">–</b>
        <label class="sw"><input type="checkbox" class="csat"> Satellit</label><button class="btn far" data-v="welt" hidden>Welt</button><button class="btn far" data-v="europa" hidden>Europa</button><button class="btn reset">Ausschnitt</button></div>
      <div class="rmap" style="position:relative;flex:1;min-height:160px;touch-action:none"><canvas style="position:absolute;inset:0;width:100%;height:100%"></canvas>
        <div class="msg muted" style="position:absolute;left:12px;top:8px;font-size:12px"></div></div>
      <div class="rch" style="height:${ctx.opts.chart === false ? 0 : 30}%;min-height:${ctx.opts.chart === false ? 0 : 110}px"></div>`;
    const wrap = el.querySelector('.rmap'), cv = wrap.querySelector('canvas'), g = cv.getContext('2d');
    const sl = el.querySelector('.sl'), lab = el.querySelector('.lab'), play = el.querySelector('.play'), csat = el.querySelector('.csat'), msg = el.querySelector('.msg');
    csat.checked = ctx.opts.show_sat !== false;
    let geo = null, meta = null, dead = false, timer = null, anim = null, idx = 0, W = 0, H = 0, dpr = 1;
    let view = null, touched = false;                                  // { cx, cy, s }  Mitte in km, Pixel je km
    const imgs = new Map(); let satImg = null, satFile = null, path = null, raf = 0; const bg = { world: null, eu: null };

    const fit = () => { if (!geo || W < 50) { view = null; return; } const t = geo.target || { x: (geo.extent[0] + geo.extent[2]) / 2, y: (geo.extent[1] + geo.extent[3]) / 2 };
      view = { cx: t.x, cy: t.y, s: Math.max(0.05, W / VIEW_KM) }; draw(); };
    const resize = () => { dpr = window.devicePixelRatio || 1; W = wrap.clientWidth; H = wrap.clientHeight; cv.width = Math.max(1, W * dpr); cv.height = Math.max(1, H * dpr); if (!view || !touched) fit(); else draw(); };
    const ro = new ResizeObserver(resize); ro.observe(wrap);

    const load = file => { if (imgs.has(file)) return imgs.get(file); const im = new Image(); im.onload = () => draw(); im.src = '/api/radar/img/' + file; imgs.set(file, im); return im; };

    function draw(){
      if (raf) return; raf = requestAnimationFrame(() => { raf = 0; paint(); });
    }
    function paint(){
      if (dead || !geo || !view) return;
      const fg = cssv('--fg'), mute = cssv('--mute');
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      g.fillStyle = cssv('--panel2') || '#eee'; g.fillRect(0, 0, W, H);
      const [x0, y0, x1, y1] = geo.extent, s = view.s;
      const sx = x => (x - view.cx) * s + W / 2, sy = y => H / 2 - (y - view.cy) * s;
      const draw_img = (im, smooth) => { if (!im || !im.complete || !im.naturalWidth) return; g.imageSmoothingEnabled = smooth;
        g.drawImage(im, sx(x0), sy(y1), (x1 - x0) * s, (y1 - y0) * s); };
      if (csat.checked){ ['world', 'eu'].forEach(k => { const b = bg[k]; if (!b || !b.im.complete || !b.im.naturalWidth) return; const [bx0, by0, bx1, by1] = b.extent; g.imageSmoothingEnabled = true;
        g.drawImage(b.im, sx(bx0), sy(by1), (bx1 - bx0) * s, (by1 - by0) * s); }); }       // Satelliten-Hintergrund (Welt, darueber Europa), weit herausgezoomt sichtbar
      if (csat.checked && satImg) draw_img(satImg, true);
      const fr = meta && meta.frames[idx]; if (fr) draw_img(load(fr.file), s < 1.2);
      // Grenzen (ein Path2D in km, hier nur transformiert)
      if (!path){ path = new Path2D(); geo.border.forEach(seg => { seg.forEach((p, i) => i ? path.lineTo(p[0], p[1]) : path.moveTo(p[0], p[1])); }); }
      g.save(); g.translate(W / 2, H / 2); g.scale(s, -s); g.translate(-view.cx, -view.cy);
      g.strokeStyle = 'rgba(20,20,20,.85)'; g.lineWidth = 1 / s; g.stroke(path); g.restore();
      // Städte
      if (ctx.opts.show_cities !== false && s > 0.2){ g.font = '12px system-ui,sans-serif'; g.textBaseline = 'bottom'; g.textAlign = 'right';
        (geo.cities || []).forEach(c => { const px = sx(c.x), py = sy(c.y); if (px < -50 || py < -20 || px > W + 50 || py > H + 20) return;
          g.fillStyle = 'rgba(0,0,0,.7)'; g.beginPath(); g.arc(px, py, 3, 0, 7); g.fill();
          const w = g.measureText(c.name).width; g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(px - w - 6, py - 17, w + 4, 15); g.fillStyle = '#111'; g.fillText(c.name, px - 4, py - 3); }); }
      // Zielpunkt
      if (geo.target){ const px = sx(geo.target.x), py = sy(geo.target.y); g.strokeStyle = '#e53935'; g.lineWidth = 2.5; g.beginPath();
        g.moveTo(px - 8, py - 8); g.lineTo(px + 8, py + 8); g.moveTo(px + 8, py - 8); g.lineTo(px - 8, py + 8); g.stroke(); }
      // Legende
      const cb = meta && meta.colorbar; if (cb){ const lh = Math.min(160, H - 50), lx = W - 52, ly = 26; const gr = g.createLinearGradient(0, ly + lh, 0, ly);
        cb.stops.forEach((st, i) => gr.addColorStop(i / (cb.stops.length - 1), `rgb(${st[1]},${st[2]},${st[3]})`));
        g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(lx - 4, ly - 20, 56, lh + 28); g.fillStyle = gr; g.fillRect(lx, ly, 12, lh);
        g.fillStyle = '#111'; g.font = '10px system-ui,sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('mm/h', lx - 2, ly - 5);
        [0.1, 1, 10, 100].forEach(v => { const f = (Math.log10(v) - Math.log10(cb.vmin)) / (Math.log10(cb.vmax) - Math.log10(cb.vmin)); g.fillText(String(v), lx + 16, ly + lh * (1 - f)); }); }
      // Maßstab (weit draußen nicht: dort ist die Karte Robinson, die Karten-km stimmen nur im Radargebiet)
      if (s < 0.05) return;
      const nice = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find(k => k * s >= 60) || 1000; g.strokeStyle = g.fillStyle = '#111'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(12, H - 14); g.lineTo(12 + nice * s, H - 14); g.stroke(); g.font = '11px system-ui,sans-serif'; g.textAlign = 'left'; g.textBaseline = 'bottom'; g.fillText(nice + ' km', 12, H - 17);
    }

    // --- Bedienung: Ziehen, Zoom, Pinch
    const ptr = new Map(); let lastDist = 0;
    const zoomAt = (px, py, f) => { touched = true; const ns = clamp(view.s * f, Math.min(W / 36000, H / 18500), W / 8); const kx = view.cx + (px - W / 2) / view.s, ky = view.cy - (py - H / 2) / view.s;
      view.s = ns; view.cx = kx - (px - W / 2) / ns; view.cy = ky + (py - H / 2) / ns; draw(); };
    cv.addEventListener('pointerdown', e => { touched = true; cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.offsetX, e.offsetY]); lastDist = 0; });
    cv.addEventListener('pointermove', e => {
      if (!ptr.has(e.pointerId) || !view) return; const o = ptr.get(e.pointerId); ptr.set(e.pointerId, [e.offsetX, e.offsetY]);
      if (ptr.size === 1){ view.cx -= (e.offsetX - o[0]) / view.s; view.cy += (e.offsetY - o[1]) / view.s; draw(); }
      else if (ptr.size === 2){ const [a, b] = [...ptr.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (lastDist) zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d / lastDist); lastDist = d; }
    });
    const up = e => { ptr.delete(e.pointerId); lastDist = 0; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => { e.preventDefault(); if (view) zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
    const refit = () => { touched = false; fit(); }; cv.addEventListener('dblclick', refit); el.querySelector('.reset').onclick = refit;
    csat.onchange = draw;
    const far = [...el.querySelectorAll('.far')];                       // erst sichtbar, wenn es den Satelliten-Hintergrund gibt
    far.forEach(b => b.onclick = () => { if (!geo || W < 50) return; const [x0, y0, x1, y1] = WEIT[b.dataset.v]; touched = true;
      view = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, s: Math.min(W / (x1 - x0), H / (y1 - y0)) }; draw(); });

    // --- Zeitschritte
    const show = i => { if (!meta || !meta.frames.length) return; idx = clamp(i, 0, meta.frames.length - 1); sl.value = idx; const f = meta.frames[idx];
      const dm = f.t ? Math.round((f.t - Date.now() / 1000) / 60) : null;
      lab.textContent = (f.t ? fmtT(f.t) : f.label) + (dm == null ? '' : dm > 2 ? '  · Vorhersage +' + dm + ' min' : dm < -2 ? '  · vor ' + (-dm) + ' min' : '  · jetzt');
      draw(); updateMark(); };
    sl.oninput = () => { stop(); show(Number(sl.value)); };
    const stop = () => { if (anim){ clearInterval(anim); anim = null; play.textContent = '▶'; } };
    play.onclick = () => { if (anim) return stop(); if (!meta || !meta.frames.length) return;          // ohne Bilder nichts abspielen
      play.textContent = '❚❚'; anim = setInterval(() => { if (!meta || !meta.frames.length) return stop(); show(idx + 1 >= meta.frames.length ? 0 : idx + 1); }, 600); };

    // --- Regenverlauf
    let mk = null;
    if (ctx.opts.chart !== false){
      mk = makeChart(el.querySelector('.rch'), d => {
        const o = baseOption(); if (!d || !d.ts || !d.ts.t.length) return Object.assign(o, noData('Keine Regendaten'));
        o.grid.top = 22; o.legend = { show: false }; o.yAxis = Object.assign(o.yAxis, { min: 0 }); o.grid.top = 26;
        o.series = [{ type: 'line', data: d.ts.t.map((t, i) => [t * 1000, d.ts.v[i]]), symbol: 'circle', symbolSize: 5, lineStyle: { width: 2 },
          markLine: { symbol: 'none', silent: true, label: { show: false }, data: [{ xAxis: Date.now(), lineStyle: { color: '#d33', type: 'dashed' } }].concat(d.mark ? [{ xAxis: d.mark, lineStyle: { color: '#888' } }] : []) } }];
        o.title = { text: 'Regen am Zielpunkt', left: 4, top: 0, textStyle: { fontSize: 12, color: cssv('--mute'), fontWeight: 'normal' } };
        return o; });
    }
    const updateMark = () => { if (mk && meta) mk.set({ ts: meta.ts, mark: meta.frames[idx] && meta.frames[idx].t ? meta.frames[idx].t * 1000 : null }); };

    // --- Daten holen
    const refresh = async () => {
      if (dead) return;
      try {
        if (!geo){ const gj = await api.get('/api/radar/geo'); if (gj && gj.extent){ geo = gj; path = null; fit(); } }
        const m = await api.get('/api/radar');
        if (!m.available){ msg.textContent = m.hint || 'Keine Radardaten'; }
        else {
          const fresh = !meta || m.updated !== meta.updated;
          meta = m; sl.max = Math.max(0, m.frames.length - 1);
          play.style.display = sl.style.display = m.frames.length > 1 ? '' : 'none';      // nur eine Karte (Standard): kein Film, keine Bedienung noetig
          const age = Math.round((m.now - m.updated) / 60); msg.textContent = age > 25 ? 'Radardaten sind ' + age + ' min alt – läuft das Radar-Fenster?' : '';
          far.forEach(b => { b.hidden = !m.satbg; });
          if (m.satbg) ['world', 'eu'].forEach(k => { const e = m.satbg[k]; if (e && (!bg[k] || bg[k].file !== e.file)){ const im = new Image(); im.onload = () => draw(); im.src = '/api/radar/img/' + e.file; bg[k] = { file: e.file, im, extent: e.extent }; } });
          if (m.sat && m.sat.file !== satFile){ satFile = m.sat.file; const im = new Image(); im.onload = () => { satImg = im; draw(); }; im.src = '/api/radar/img/' + satFile; }
          if (fresh){
            const nowS = Date.now() / 1000; let k = 0; m.frames.forEach((f, i) => { if (f.t && f.t <= nowS + 150) k = i; });
            imgs.clear(); show(k); m.frames.forEach(f => setTimeout(() => load(f.file), 50));
          }
        }
      } catch (e) { msg.textContent = 'Keine Verbindung'; }
      timer = setTimeout(refresh, Math.max(15, ctx.opts.refresh_s || 60) * 1000);
    };
    resize(); refresh();
    return { destroy(){ dead = true; clearTimeout(timer); stop(); ro.disconnect(); if (mk) mk.dispose(); } };
  },
};
