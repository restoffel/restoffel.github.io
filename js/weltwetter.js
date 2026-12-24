// Weltwetterkarte: Anzeige, Bedienung und automatische Aktualisierung. Gerechnet wird in karte/weltkarte-kern.js.
(function () {
    'use strict';
    const $ = id => document.getElementById(id), kasten = $('karte'), cv = $('cv'), g = cv.getContext('2d'), sl = $('sl'), uhr = $('uhr'), stand = $('stand');
    const T = window.T || (d => d), klemm = (v, a, b) => Math.max(a, Math.min(b, v)), MIN5 = 3e5;
    const SICHT = { welt: [-17900, -18350, 16300, -950], europa: [-1900, -5700, 1900, -2700], de: [-390, -4730, 480, -3700] };
    // Orte zur Orientierung: Name, Länge, Breite, ab welchem Maßstab (Pixel je km) sichtbar
    const ORTE = [['Paris', 2.35, 48.86, .09], ['London', -.13, 51.51, .09], ['Madrid', -3.7, 40.42, .09], ['Rom', 12.5, 41.9, .09, 'Rome'], ['Wien', 16.37, 48.21, .13, 'Vienna'], ['Warschau', 21.01, 52.23, .09, 'Warsaw'], ['Oslo', 10.75, 59.91, .09], ['Stockholm', 18.07, 59.33, .09], ['Athen', 23.73, 37.98, .09, 'Athens'], ['Kiew', 30.52, 50.45, .09, 'Kyiv'], ['Lissabon', -9.14, 38.72, .09, 'Lisbon'], ['Dublin', -6.26, 53.35, .09], ['Reykjavík', -21.94, 64.15, .03], ['Istanbul', 28.98, 41.01, .09], ['Helsinki', 24.94, 60.17, .09],
        ['Berlin', 13.4, 52.52, .02, null, .2], ['Kairo', 31.24, 30.04, .02, 'Cairo'], ['Moskau', 37.62, 55.76, .02, 'Moscow'], ['New York', -74, 40.71, .02], ['Los Angeles', -118.24, 34.05, .02], ['Mexiko-Stadt', -99.13, 19.43, .02, 'Mexico City'], ['São Paulo', -46.63, -23.55, .02], ['Buenos Aires', -58.38, -34.6, .02], ['Lagos', 3.38, 6.52, .02], ['Nairobi', 36.82, -1.29, .02], ['Kapstadt', 18.42, -33.92, .02, 'Cape Town'], ['Dubai', 55.27, 25.2, .02], ['Delhi', 77.21, 28.61, .02], ['Peking', 116.41, 39.9, .02, 'Beijing'], ['Tokio', 139.69, 35.68, .02, 'Tokyo'], ['Bangkok', 100.5, 13.76, .02], ['Singapur', 103.82, 1.35, .02, 'Singapore'], ['Sydney', 151.21, -33.87, .02], ['Auckland', 174.76, -36.85, .02], ['Honolulu', -157.86, 21.31, .02], ['Anchorage', -149.9, 61.22, .02]
    ].map(o => { const p = WK.kmVon(o[1], o[2]); return { n: o[0], en: o[4] || o[0], x: p[0], y: p[1], ab: o[3], bis: o[5] || 99 }; });
    let W = 0, H = 0, dpr = 1, sicht = null, name = 'welt', raf = 0, geo = null, ort = null;
    const sat = { world: null, eu: null }, satBis = { world: 0, eu: 0 }, satFehler = { world: null, eu: null };
    const regen = new Map(), imBau = new Map(); let regenCv = null, regenT = null, regenExt = null, regenFehler = null, versatz = 0, film = null, letzterVersuch = 0;
    const jetzt5 = () => Math.floor(Date.now() / MIN5) * MIN5, uhrzeit = t => new Date(t).toLocaleTimeString(T('de-DE', 'en-GB'), { hour: '2-digit', minute: '2-digit' });

    // ---------- Zeichnen
    const zeichne = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; male(); }); };
    function passe(n) {
        name = n; const [x0, y0, x1, y1] = SICHT[n]; let s = Math.min(W / (x1 - x0), H / (y1 - y0)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        if (n === 'welt') { const s2 = H / (y1 - y0) * .62; if (s2 > s) { s = s2; cx = 300; } }        // Hochformat: größer zeigen, Europa/Afrika in der Mitte, Rest per Wischen
        sicht = { cx, cy, s }; knoepfe(); zeichne();
    }
    const knoepfe = () => document.querySelectorAll('[data-v]').forEach(b => { b.classList.toggle('an', b.dataset.v === name); b.setAttribute('aria-pressed', b.dataset.v === name); });
    function groesse() {
        dpr = Math.min(window.devicePixelRatio || 1, 2.5); W = kasten.clientWidth; H = kasten.clientHeight; if (W < 20 || H < 20) return;
        cv.width = W * dpr; cv.height = H * dpr; if (name) passe(name); else zeichne();
    }
    function male() {
        if (!sicht || !W) return;
        const { cx, cy, s } = sicht, sx = x => (x - cx) * s + W / 2, sy = y => H / 2 - (y - cy) * s, bild = (c, e, glatt) => { g.imageSmoothingEnabled = glatt; g.imageSmoothingQuality = 'high'; g.drawImage(c, sx(e[0]), sy(e[3]), (e[2] - e[0]) * s, (e[3] - e[1]) * s); };
        g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#05060d'; g.fillRect(0, 0, W, H);
        if ($('c-sat').checked) { if (sat.world) bild(sat.world.c, sat.world.extent, true); if (sat.eu) bild(sat.eu.c, sat.eu.extent, true); }
        if ($('c-regen').checked && regenCv && regenExt) bild(regenCv, regenExt, s < 1.2);
        const orte = $('c-orte').checked, linie = (p, farbe, b) => { g.save(); g.translate(W / 2, H / 2); g.scale(s, -s); g.translate(-cx, -cy); g.strokeStyle = farbe; g.lineWidth = b / s; g.stroke(p); g.restore(); };
        if (geo && s > .06) { if (s > .25) linie(geo.nb, 'rgba(10,14,26,.6)', .8); linie(geo.de, 'rgba(255,255,255,.55)', s > .25 ? 3 : 1.6); linie(geo.de, 'rgba(10,14,26,.95)', s > .25 ? 1.3 : .8); }
        if (orte) {
            g.font = '600 12px "Segoe UI",system-ui,sans-serif'; g.textBaseline = 'middle'; g.lineJoin = 'round'; const belegt = [];
            const schild = (x, y, t) => { const px = sx(x), py = sy(y); if (px < -40 || py < -10 || px > W + 40 || py > H + 10) return; const b = g.measureText(t).width + 14, k = [px - 4, py - 9, px + b, py + 9];
                if (belegt.some(q => k[0] < q[2] && k[2] > q[0] && k[1] < q[3] && k[3] > q[1])) return; belegt.push(k);
                g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,.8)'; g.lineWidth = 3; g.beginPath(); g.arc(px, py, 2.6, 0, 7); g.stroke(); g.fill(); g.strokeText(t, px + 7, py); g.fillText(t, px + 7, py); };
            if (geo && s > .2) geo.orte.forEach(o => schild(o.x, o.y, T(o.name, { 'München': 'Munich', 'Köln': 'Cologne', 'Nürnberg': 'Nuremberg', 'Hannover': 'Hanover' }[o.name] || o.name)));
            ORTE.forEach(o => { if (s >= o.ab * .6 && s < o.bis && !(geo && s > .2 && o.n === 'Berlin')) schild(o.x, o.y, T(o.n, o.en)); });
        }
        if (ort) { const x = sx(ort.x), y = sy(ort.y); g.lineCap = 'round'; [['#fff', 6], ['#e53935', 3]].forEach(([f, b]) => { g.strokeStyle = f; g.lineWidth = b; g.beginPath(); g.moveTo(x - 8, y - 8); g.lineTo(x + 8, y + 8); g.moveTo(x + 8, y - 8); g.lineTo(x - 8, y + 8); g.stroke(); }); }
        if ($('c-regen').checked && regenCv && s > .06) farbskala();
        if (s >= .2) { const n = [1, 2, 5, 10, 20, 50, 100, 200].find(k => k * s >= 60) || 200; g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 5; g.beginPath(); g.moveTo(14, H - 14); g.lineTo(14 + n * s, H - 14); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); g.font = '12px system-ui'; g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,.8)'; g.lineWidth = 3; g.textBaseline = 'bottom'; g.strokeText(n + ' km', 14, H - 19); g.fillText(n + ' km', 14, H - 19); }
    }
    function farbskala() {
        const c = WK.skala, h = Math.min(150, H - 60), x = W - 48, y = 26, v = g.createLinearGradient(0, y + h, 0, y); c.stops.forEach((q, i) => v.addColorStop(i / (c.stops.length - 1), `rgb(${q[1]},${q[2]},${q[3]})`));
        g.fillStyle = 'rgba(5,6,13,.7)'; g.fillRect(x - 6, y - 20, 48, h + 28); g.fillStyle = v; g.fillRect(x, y, 10, h); g.fillStyle = '#fff'; g.font = '10px system-ui'; g.textBaseline = 'middle'; g.fillText('mm/h', x - 1, y - 10);
        [.1, 1, 10, 100].forEach(q => g.fillText(String(q).replace('.', T(',', '.')), x + 14, y + h * (1 - (Math.log10(q) + 1) / 3)));
    }

    // ---------- Bedienung: Ziehen, Rad, zwei Finger, Doppeltippen
    const zeiger = new Map(); let abstand = 0;
    function zoom(px, py, f) { const s0 = sicht.s, s1 = klemm(s0 * f, Math.min(W / 36000, H / 18500), W / 8), kx = sicht.cx + (px - W / 2) / s0, ky = sicht.cy - (py - H / 2) / s0; sicht = { s: s1, cx: kx - (px - W / 2) / s1, cy: ky + (py - H / 2) / s1 }; frei(); }
    function frei() { if (name) { name = null; knoepfe(); } sicht.cx = klemm(sicht.cx, -17900, 16300); sicht.cy = klemm(sicht.cy, -18350, -950); zeichne(); }
    cv.addEventListener('pointerdown', e => { try { cv.setPointerCapture(e.pointerId); } catch (x) { /* egal */ } zeiger.set(e.pointerId, [e.offsetX, e.offsetY]); abstand = 0; });
    cv.addEventListener('pointermove', e => {
        const o = zeiger.get(e.pointerId); if (!o || !sicht) return; zeiger.set(e.pointerId, [e.offsetX, e.offsetY]);
        if (zeiger.size === 1) { const dx = e.offsetX - o[0], dy = e.offsetY - o[1]; if (dx || dy) { sicht.cx -= dx / sicht.s; sicht.cy += dy / sicht.s; frei(); } }
        else if (zeiger.size === 2) { const [a, b] = [...zeiger.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (abstand) zoom((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d / abstand); abstand = d; }
    });
    ['pointerup', 'pointercancel'].forEach(t => cv.addEventListener(t, e => { zeiger.delete(e.pointerId); abstand = 0; }));
    cv.addEventListener('wheel', e => { e.preventDefault(); if (sicht) zoom(e.offsetX, e.offsetY, Math.exp(-e.deltaY * .0015)); }, { passive: false });
    cv.addEventListener('dblclick', e => zoom(e.offsetX, e.offsetY, 2));
    document.querySelectorAll('[data-v]').forEach(b => { b.onclick = () => passe(b.dataset.v); });
    ['c-sat', 'c-regen', 'c-orte'].forEach(i => { $(i).onchange = zeichne; });
    $('voll').onclick = () => { const k = document.querySelector('main'); if (document.fullscreenElement) document.exitFullscreen(); else if (k.requestFullscreen) k.requestFullscreen().catch(() => {}); };
    $('ort').onclick = () => {
        if (ort) { ort = null; $('ort').classList.remove('an'); return texte(), zeichne(); }
        if (!navigator.geolocation) return;
        navigator.geolocation.getCurrentPosition(p => { const k = WK.kmVon(p.coords.longitude, p.coords.latitude); ort = { x: k[0], y: k[1] }; $('ort').classList.add('an'); sicht = { cx: ort.x, cy: ort.y, s: Math.max(sicht.s, W / 500) }; name = null; knoepfe(); texte(); zeichne(); },
            () => { stand.dataset.ort = '1'; texte(); }, { maximumAge: 6e5, timeout: 15000 });
    };

    // ---------- Regen: Zeitpunkte einzeln laden, wenn sie gebraucht werden
    async function holeRegen(t) {
        if (regen.has(t)) return regen.get(t); if (imBau.has(t)) return imBau.get(t);
        const p = WK.ruf('regen', t, t === jetzt5() ? 3 : 0).then(r => { delete r.px; regen.set(t, r); return r; }).finally(() => imBau.delete(t)); imBau.set(t, p); return p;
    }
    async function zeigeRegen(v) {
        versatz = v; const t = jetzt5() + v * MIN5; texte();
        try {
            const r = await holeRegen(t); if (versatz !== v) return;
            if (!regenCv) { regenCv = document.createElement('canvas'); regenCv.width = r.w; regenCv.height = r.h; }
            regenCv.getContext('2d').putImageData(new ImageData(WK.regenBild(r.werte), r.w, r.h), 0, 0); regenExt = r.extent; regenT = r.t; regenFehler = null;
        } catch (e) { if (versatz === v) { regenFehler = String(e.message || e); if (!regenCv || v) regenT = null; } }
        texte(); zeichne();
    }
    sl.oninput = () => { halt(); zeigeRegen(+sl.value); };
    const halt = () => { if (film) { film = null; $('play').textContent = '▶'; $('play').classList.remove('an'); } };
    $('play').onclick = async () => {
        if (film) { halt(); sl.value = 0; return zeigeRegen(0); }
        const f = film = {}; $('play').textContent = '❚❚'; $('play').classList.add('an'); if (!name || name === 'welt') passe('de'); $('c-regen').checked = true;
        let v = -12;
        while (film === f) {
            sl.value = v; const n = v + 2 > 24 ? -12 : v + 2; holeRegen(jetzt5() + n * MIN5).catch(() => {});
            await Promise.all([zeigeRegen(v), new Promise(r => setTimeout(r, v === 24 ? 1400 : 450))]); if (document.hidden) halt(); v = n;
        }
    };

    // ---------- Satellit
    async function holeSat(art) {
        satBis[art] = Date.now() + 9e4;                                    // doppelte Aufrufe vermeiden
        try {
            const r = await WK.ruf('satellit', art, 'infrared', sat[art] && sat[art].stand); satFehler[art] = null;
            satBis[art] = Math.max(r.bis, Date.now() + 6e4) + 1000 + Math.random() * 6e4;      // erst nach Ablauf und nicht alle Besucher gleichzeitig (Regeln von MET Norway)
            if (!r.gleich) sat[art] = { c: WK.alsCanvas(r), extent: r.extent, stand: r.stand };
        } catch (e) { satFehler[art] = String(e.message || e); satBis[art] = Date.now() + 12e4; }
        texte(); zeichne();
    }
    // ---------- Aktuell halten: beim Öffnen, beim Zurückkehren auf die Seite und solange sie sichtbar ist
    function takt() {
        if (document.hidden) return; const t = Date.now();
        ['eu', 'world'].forEach(a => { if (t >= satBis[a]) holeSat(a); });
        [...regen.keys()].forEach(k => { if (k < jetzt5() - 13 * MIN5 || (k > jetzt5() - MIN5 && regen.get(k).geholt < t - 10 * 6e4)) regen.delete(k); });
        if (!film && t - letzterVersuch > 55e3 && (regenT === null || jetzt5() + versatz * MIN5 !== regenT)) { letzterVersuch = t; if (regenT !== null) regen.delete(jetzt5()); zeigeRegen(versatz); }
        texte();
    }
    function texte() {
        const z = jetzt5() + versatz * MIN5, d = versatz * 5; uhr.innerHTML = '';
        const b = document.createElement('b'), k = document.createElement('small'); b.textContent = uhrzeit(z) + T(' Uhr', ''); k.textContent = d === 0 ? T('jetzt', 'now') : d < 0 ? T('vor ' + -d + ' min', -d + ' min ago') : T('Vorhersage +', 'forecast +') + d + ' min'; uhr.append(b, k);
        const zeilen = [], s = sat.world || sat.eu;
        zeilen.push(sat.eu || sat.world ? T('Satellit ', 'Satellite ') + [sat.eu && T('Europa ', 'Europe ') + uhrzeit(sat.eu.stand), sat.world && T('Welt ', 'world ') + uhrzeit(sat.world.stand)].filter(Boolean).join(' · ') : (satFehler.world && satFehler.eu ? '' : T('Satellitenbild wird geladen und umgerechnet …', 'Loading and reprojecting the satellite image …')));
        if (satFehler.world && satFehler.eu && !s) zeilen.push('!' + T('Satellitenbild gerade nicht erreichbar, neuer Versuch in 2 Minuten.', 'Satellite image unavailable right now, retrying in 2 minutes.'));
        if (regenT) zeilen.push(T('Regen ', 'Rain ') + uhrzeit(regenT) + (ort && regen.get(z) ? (() => { const q = WK.regenAn(regen.get(z), ort.x, ort.y); return q === null ? T(' · dein Ort liegt außerhalb des Radars', ' · your location is outside radar coverage') : ' · ' + T('bei dir ', 'at your location ') + (q ? q.toFixed(1).replace('.', T(',', '.')) + ' mm/h' : T('trocken', 'dry')); })() : ''));
        else zeilen.push(regenFehler ? '!' + T('Regenradar für diesen Zeitpunkt nicht verfügbar.', 'Rain radar not available for this time.') : T('Regenradar wird geladen …', 'Loading rain radar …'));
        if (stand.dataset.ort && !ort) zeilen.push('!' + T('Standort nicht freigegeben.', 'Location access not granted.'));
        stand.innerHTML = ''; zeilen.filter(Boolean).forEach(t => { const e = document.createElement('div'); if (t[0] === '!') { e.className = 'fehl'; t = t.slice(1); } e.textContent = t; stand.append(e); });
    }
    fetch('karte/grenzen.json').then(r => r.json()).then(j => { const p = l => { const q = new Path2D(); l.forEach(s => s.forEach((k, i) => i ? q.lineTo(k[0], k[1]) : q.moveTo(k[0], k[1]))); return q; }; geo = { de: p(j.border), nb: p(j.nachbar), orte: j.cities }; zeichne(); }).catch(() => {});
    new ResizeObserver(groesse).observe(kasten); groesse(); takt(); setInterval(takt, 15000);
    document.addEventListener('visibilitychange', takt); window.addEventListener('online', takt); window.addEventListener('focus', takt);
    window.addEventListener('sprache', () => { texte(); zeichne(); });
    window.__karte = { sat, regen, get sicht() { return sicht; } };
})();
