/* Weltwetterkarte – Rechenkern (läuft im Browser des Besuchers, am liebsten in einem Web Worker).
 *
 * Holt die Satellitenbilder von MET Norway (EUMETSAT-Daten) und das Regenradar des DWD (über Bright Sky)
 * und rechnet alles in EINE Karte um:
 *   Deutschland und Umgebung   = exakt das Radargitter des DWD (RADOLAN, polarstereographisch, Kugel)
 *   Übergang über 3000 km      = weiche Mischung
 *   übrige Welt                = Robinson-Projektion, deshalb passt die ganze Erde ins Bild
 * Einheit der Karte: Kilometer im RADOLAN-System (x nach Osten, y nach Norden).
 */
(function (G) {
  'use strict';
  const RAD = Math.PI / 180, R_RADAR = 6370.04, M = R_RADAR * (1 + Math.sin(60 * RAD)), LON0 = 10, R = 6370997;
  const EU = { groesse: [1280, 720], lat0: 54.93385 * RAD, lon0: 0.25372, s: 1.27587e-4, tx: 710.167, ty: 308.166, c: Math.cos(0.004226), n: Math.sin(0.004226) };
  const WELT = { groesse: [2300, 1150], s: 6.75378033e-05, tx: 1150.35602, ty: 576.305993 };
  const ROB_X = [1, .9986, .9954, .99, .9822, .973, .96, .9427, .9216, .8962, .8679, .835, .7986, .7597, .7186, .6732, .6213, .5722, .5322];
  const ROB_Y = [0, .062, .124, .186, .248, .31, .372, .434, .4958, .5571, .6176, .6769, .7346, .7903, .8435, .8936, .9394, .9761, 1];
  // Ausschnitte: x0, y0, x1, y1 (km), km je Pixel
  const RAHMEN = { eu: [-1900, -5900, 1900, -2400, 1.6], world: [-17900, -18350, 16300, -950, 16] };
  const MITTE = [7, -4209], HALB = [560, 610], UEBERGANG = 3000, RAND_KM = 250, RASTER = 8;
  const klemm = (v, a, b) => v < a ? a : v > b ? b : v;

  // ---------- Projektionen
  function lonlatZuKm(lon, lat) { const f = lat * RAD, r = M * Math.cos(f) / (1 + Math.sin(f)), a = (lon - LON0) * RAD; return [r * Math.sin(a), -r * Math.cos(a)]; }
  function kmZuLonlat(x, y) { const q = x * x + y * y; return [Math.atan2(x, -y) / RAD + LON0, Math.asin((M * M - q) / (M * M + q)) / RAD]; }
  function robX(a) { const i = Math.min(17, a / 5 | 0), t = a / 5 - i; return ROB_X[i] + (ROB_X[i + 1] - ROB_X[i]) * t; }
  function robY(a) { const i = Math.min(17, a / 5 | 0), t = a / 5 - i; return ROB_Y[i] + (ROB_Y[i + 1] - ROB_Y[i]) * t; }
  function robinson(lon, lat) { const a = Math.abs(lat); return [0.8487 * R * robX(a) * lon * RAD, 1.3523 * R * robY(a) * Math.sign(lat)]; }
  function robinsonZurueck(x, y) {
    const a = Math.abs(y) / (1.3523 * R); let lat = 90;
    if (a < 1) { let i = 0; while (i < 17 && ROB_Y[i + 1] < a) i++; lat = 5 * (i + (a - ROB_Y[i]) / (ROB_Y[i + 1] - ROB_Y[i])); }
    const lon = x / (0.8487 * R * robX(lat)) / RAD;
    return [lon, lat * Math.sign(y), Math.min(1 - Math.abs(lon) / 180, 1 - a)];
  }
  function anteilRobinson(x, y) {
    const t = klemm(Math.hypot(Math.max(Math.abs(x - MITTE[0]) - HALB[0], 0), Math.max(Math.abs(y - MITTE[1]) - HALB[1], 0)) / UEBERGANG, 0, 1);
    return t * t * t * (t * (6 * t - 15) + 10);
  }
  const MR = robinson.apply(null, kmZuLonlat(MITTE[0], MITTE[1]));
  /** Karten-km -> [Länge, Breite, Rand]; Rand < 0 = außerhalb der Erde */
  function ziel(x, y) {
    const w = anteilRobinson(x, y), p = kmZuLonlat(x, y), a = robinson(p[0], p[1]);
    return robinsonZurueck((1 - w) * a[0] + w * ((x - MITTE[0]) * 1000 + MR[0]), (1 - w) * a[1] + w * ((y - MITTE[1]) * 1000 + MR[1]));
  }
  function zielEbene(x, y) { const w = anteilRobinson(x, y), p = kmZuLonlat(x, y), a = robinson(p[0], p[1]); return [(1 - w) * a[0] + w * ((x - MITTE[0]) * 1000 + MR[0]), (1 - w) * a[1] + w * ((y - MITTE[1]) * 1000 + MR[1])]; }
  /** Länge, Breite -> Karten-km auf der gemischten Karte (Newton-Verfahren; im Radargebiet exakt RADOLAN) */
  function kmVon(lon, lat) {
    const d = lonlatZuKm(lon, lat); if (anteilRobinson(d[0], d[1]) === 0) return d;
    const z = robinson(lon, lat); let x = (z[0] - MR[0]) / 1000 + MITTE[0], y = (z[1] - MR[1]) / 1000 + MITTE[1];
    for (let n = 0; n < 40; n++) {
      const f = zielEbene(x, y), e = f[0] - z[0], h = f[1] - z[1]; if (Math.abs(e) + Math.abs(h) < 50) break;
      const a = zielEbene(x + 1, y), b = zielEbene(x, y + 1), p = a[0] - f[0], q = b[0] - f[0], r = a[1] - f[1], s = b[1] - f[1], D = p * s - q * r; if (!D) break;
      x -= klemm((e * s - q * h) / D, -800, 800); y -= klemm((p * h - r * e) / D, -800, 800);
    }
    return [x, y];
  }
  function euPixel(lon, lat) {
    const f = lat * RAD, l = (lon - EU.lon0) * RAD, s0 = Math.sin(EU.lat0), c0 = Math.cos(EU.lat0), sf = Math.sin(f), cf = Math.cos(f), cl = Math.cos(l);
    const k = R * Math.sqrt(2 / (1 + s0 * sf + c0 * cf * cl)), x = k * cf * Math.sin(l), y = k * (c0 * sf - s0 * cf * cl);
    return [(x * EU.c - y * EU.n) * EU.s + EU.tx, -(x * EU.n + y * EU.c) * EU.s + EU.ty];
  }
  function weltPixel(lon, lat) { const p = robinson(lon, lat); return [p[0] * WELT.s + WELT.tx, -p[1] * WELT.s + WELT.ty]; }

  // ---------- Bild umrechnen (Koordinaten auf grobem Raster genau, dazwischen linear; Farben bilinear)
  function umrechnen(src, sw, sh, art) {
    const [x0, y0, x1, y1, res] = RAHMEN[art], W = Math.ceil((x1 - x0) / res - 1e-9), H = Math.ceil((y1 - y0) / res - 1e-9), eu = art === 'eu', pix = eu ? euPixel : weltPixel;
    const gw = Math.floor((W - 1) / RASTER) + 2, gh = Math.floor((H - 1) / RASTER) + 2, GX = new Float32Array(gw * gh), GY = new Float32Array(gw * gh), GE = new Float32Array(gw * gh);
    for (let j = 0, k = 0; j < gh; j++) for (let i = 0; i < gw; i++, k++) {
      const z = ziel(x0 + i * RASTER * res, y1 - j * RASTER * res), p = pix(z[0], z[1]); GX[k] = p[0]; GY[k] = p[1]; GE[k] = z[2];
    }
    const out = new Uint8ClampedArray(W * H * 4), rx = RAND_KM / res;
    for (let j = 0, o = 0; j < H; j++) {
      const gj = j / RASTER | 0, fy = (j % RASTER) / RASTER, ry = klemm(Math.min(j, H - 1 - j) / rx, 0, 1);
      for (let i = 0; i < W; i++, o += 4) {
        const k = gj * gw + (i / RASTER | 0), fx = (i % RASTER) / RASTER, a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, d = fx * fy;
        const X = GX[k] * a + GX[k + 1] * b + GX[k + gw] * c + GX[k + gw + 1] * d, Y = GY[k] * a + GY[k + 1] * b + GY[k + gw] * c + GY[k + gw + 1] * d;
        if (!(X >= 0 && Y >= 0 && X <= sw - 1 && Y <= sh - 1)) continue;
        let alpha;
        if (eu) alpha = klemm(Math.min(X, sw - 1 - X, Y, sh - 1 - Y) / 60, 0, 1) * ry * klemm(Math.min(i, W - 1 - i) / rx, 0, 1);
        else alpha = klemm((GE[k] * a + GE[k + 1] * b + GE[k + gw] * c + GE[k + gw + 1] * d) / 0.004, 0, 1);
        if (alpha <= 0) continue;
        const u = Math.min(X, sw - 1.001), v = Math.min(Y, sh - 1.001), ui = u | 0, vi = v | 0, du = u - ui, dv = v - vi, q = (vi * sw + ui) * 4, r = q + sw * 4;
        const w1 = (1 - du) * (1 - dv), w2 = du * (1 - dv), w3 = (1 - du) * dv, w4 = du * dv;
        const cr = src[q] * w1 + src[q + 4] * w2 + src[r] * w3 + src[r + 4] * w4, cg = src[q + 1] * w1 + src[q + 5] * w2 + src[r + 1] * w3 + src[r + 5] * w4, cb = src[q + 2] * w1 + src[q + 6] * w2 + src[r + 2] * w3 + src[r + 6] * w4;
        out[o] = cr; out[o + 1] = cg; out[o + 2] = cb; out[o + 3] = alpha * 255;
        if (eu && cr < 1 && cg < 1 && cb < 1 && out[o + 3] > 90) out[o + 3] = 90;      // überdeckte Ecken (Logo, Zeitstempel) fast durchsichtig
      }
    }
    return { px: out, w: W, h: H };
  }
  function leinwand(w, h) {
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
    const c = G.document.createElement('canvas'); c.width = w; c.height = h; return c;
  }
  const satUrl = (gebiet, typ) => 'https://api.met.no/weatherapi/geosatellite/1.4/?area=' + gebiet + '&type=' + typ;
  /** art: 'world' | 'eu'. Gibt { w, h, px, extent, stand (ms), bis (ms) } oder { gleich: true } zurück, wenn sich nichts geändert hat. */
  async function satellit(art, typ, letzterStand) {
    const eu = art === 'eu', r = await fetch(satUrl(eu ? 'europe' : 'global', eu ? (typ || 'infrared') : 'infrared'));   // der Browser-Zwischenspeicher beachtet "Expires"
    if (!r.ok) throw new Error('MET Norway: HTTP ' + r.status);
    const name = /(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)\d\d\.png/.exec(r.headers.get('content-type') || ''), lm = Date.parse(r.headers.get('last-modified') || '');
    const stand = name ? Date.UTC(+name[1], name[2] - 1, +name[3], +name[4], +name[5]) : (lm || Date.now()), bis = Date.parse(r.headers.get('expires') || '') || Date.now() + 6e5;
    if (stand === letzterStand) { if (r.body && r.body.cancel) r.body.cancel().catch(() => {}); return { art, gleich: true, stand, bis }; }
    const bm = await createImageBitmap(await r.blob()), soll = (eu ? EU : WELT).groesse;
    if (bm.width !== soll[0] || bm.height !== soll[1]) throw new Error('MET Norway: unerwartete Bildgröße ' + bm.width + '×' + bm.height);
    const c = leinwand(bm.width, bm.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bm, 0, 0); bm.close();
    if (eu) { g.fillStyle = '#000'; g.fillRect(0, 0, 110, 70); g.fillRect(880, 690, 400, 30); }
    const z = umrechnen(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height, art);
    return { art, w: z.w, h: z.h, px: z.px, extent: RAHMEN[art].slice(0, 4), stand, bis };
  }

  // ---------- Regenradar: Werte in 0,01 mm je 5 min -> mm/h -> Farbe (jet, logarithmisch 0,1 … 100 mm/h)
  const strecke = (t, p) => { for (let i = 1; i < p.length; i++) if (t <= p[i][0]) { const a = p[i - 1], b = p[i]; return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]); } return p[p.length - 1][1]; };
  function jet(t) {
    return [strecke(t, [[0, 0], [.35, 0], [.66, 1], [.89, 1], [1, .5]]), strecke(t, [[0, 0], [.125, 0], [.375, 1], [.64, 1], [.91, 0], [1, 0]]), strecke(t, [[0, .5], [.11, 1], [.34, 1], [.65, 0], [1, 0]])].map(v => Math.round(v * 255));
  }
  const farbeRegen = mmh => jet(klemm((Math.log10(mmh) + 1) / 3, 0, 1));
  const skala = { vmin: 0.1, vmax: 100, stops: Array.from({ length: 12 }, (_, i) => { const v = Math.pow(10, -1 + 3 * i / 11); return [+v.toFixed(3)].concat(farbeRegen(v)); }) };
  const LUT = (() => { const t = new Uint8Array(65536 * 4); for (let i = 1; i < 32768; i++) { const c = farbeRegen(i * 0.12); t[4 * i] = c[0]; t[4 * i + 1] = c[1]; t[4 * i + 2] = c[2]; t[4 * i + 3] = 255; } return new Uint32Array(t.buffer); })();
  async function entpacke(b64) {
    const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return new Uint16Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  }
  const RG = { w: 1100, h: 1200 };
  /** Regen zu einer Zeit (ms, auf 5 min gerundet). Fehlt sie, bis zu zwei Schritte früher. -> { t, w, h, werte (Uint16, 0,01 mm/5 min), extent } */
  async function regen(t, frueher) {
    t = Math.floor(t / 3e5) * 3e5;
    for (let n = 0; n <= (frueher || 0); n++, t -= 3e5) {
      const iso = new Date(t).toISOString().slice(0, 19) + 'Z', r = await fetch('https://api.brightsky.dev/radar?format=compressed&date=' + iso + '&last_date=' + iso);
      if (r.status === 404) continue;
      if (!r.ok) throw new Error('Regenradar: HTTP ' + r.status);
      const j = await r.json(), f = (j.radar || []).find(x => Date.parse(x.timestamp) === t) || (j.radar || [])[0]; if (!f) continue;
      const werte = await entpacke(f.precipitation_5); if (werte.length !== RG.w * RG.h) throw new Error('Regenradar: unerwartetes Format');
      const k = ((j.geometry || {}).coordinates || [[1.4633, 55.86209], [3.56699, 45.69643], [16.58087, 45.68461], [18.73162, 55.84544]]).map(p => lonlatZuKm(p[0], p[1]));   // NW, SW, SO, NO
      return { geholt: Date.now(), t: Date.parse(f.timestamp), w: RG.w, h: RG.h, werte, extent: [(k[0][0] + k[1][0]) / 2, (k[1][1] + k[2][1]) / 2, (k[2][0] + k[3][0]) / 2, (k[0][1] + k[3][1]) / 2] };
    }
    throw new Error('Regenradar: keine Daten');
  }
  function regenBild(werte) { const p = new Uint32Array(werte.length); for (let i = 0; i < p.length; i++) p[i] = LUT[werte[i]]; return new Uint8ClampedArray(p.buffer); }
  /** mm/h an einem Kartenpunkt */
  function regenAn(r, x, y) { const i = Math.floor((x - r.extent[0]) / (r.extent[2] - r.extent[0]) * r.w), j = Math.floor((r.extent[3] - y) / (r.extent[3] - r.extent[1]) * r.h); return i < 0 || j < 0 || i >= r.w || j >= r.h ? null : r.werte[j * r.w + i] * 0.12; }

  const WK = { kmVon, lonlatZuKm, kmZuLonlat, ziel, umrechnen, satellit, satUrl, regen, regenBild, regenAn, skala, farbeRegen, RAHMEN };
  G.WK = WK;

  // ---------- im Worker: Aufträge annehmen
  if (typeof WorkerGlobalScope !== 'undefined' && G instanceof WorkerGlobalScope) {
    G.onmessage = async e => {
      const { id, was, args } = e.data;
      try {
        const r = await WK[was].apply(null, args), tr = [];
        if (r && r.px) tr.push(r.px.buffer);
        if (r && r.werte) { r.px = regenBild(r.werte); tr.push(r.px.buffer, r.werte.buffer); }
        G.postMessage({ id, r }, tr);
      } catch (err) { G.postMessage({ id, fehler: String(err && err.message || err) }); }
    };
    return;
  }
  // ---------- auf der Seite: ruf(was, …) rechnet im Worker, ohne Worker auf der Seite selbst
  const hier = G.document && G.document.currentScript && G.document.currentScript.src;
  let worker, nr = 0; const offen = new Map();
  function starte() {
    if (worker !== undefined) return worker;
    try {
      if (typeof OffscreenCanvas === 'undefined' || !new OffscreenCanvas(1, 1).getContext('2d')) throw 0;
      worker = new Worker(hier);
      worker.onmessage = e => { const o = offen.get(e.data.id); if (!o) return; offen.delete(e.data.id); e.data.fehler ? o[1](new Error(e.data.fehler)) : o[0](e.data.r); };
      worker.onerror = () => { offen.forEach(o => o[1](new Error('Rechen-Thread ausgefallen'))); offen.clear(); worker = null; };
    } catch (e) { worker = null; }
    return worker;
  }
  WK.ruf = function (was) {
    const args = [].slice.call(arguments, 1), w = starte();
    if (!w) return Promise.resolve().then(() => WK[was].apply(null, args)).then(r => { if (r && r.werte) r.px = regenBild(r.werte); return r; });
    return new Promise((ok, no) => { const id = ++nr; offen.set(id, [ok, no]); w.postMessage({ id, was, args }); });
  };
  /** Ergebnis (px, w, h) -> Canvas-Element */
  WK.alsCanvas = function (r) { const c = G.document.createElement('canvas'); c.width = r.w; c.height = r.h; c.getContext('2d').putImageData(new ImageData(r.px, r.w, r.h), 0, 0); return c; };
})(typeof self !== 'undefined' ? self : this);
