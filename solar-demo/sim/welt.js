// Simuliertes Haus der Demo: Solaranlage, Hausakku, Haushalt, Auto, Wallbox. Das Wetter ist echt (Open-Meteo, Ersatz Bright Sky),
// Ort ist eine beliebige Stelle in der Mitte Deutschlands. Alle Energiewerte sind berechnet, nichts davon ist gemessen.
(function (G) {
  'use strict';
  const ORT = { lat: 51.32, lon: 9.5, name: 'Kassel' }, RAD = Math.PI / 180, H = 36e5, TAG = 864e5, KWP = 9.8, AKKU = 10200, P = G.PLAN;
  const klemm = (v, a, b) => Math.max(a, Math.min(b, v)), zufall = n => { let t = (n | 0) + 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, 1 | t); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const tagNr = t => Math.floor((t - new Date(t).getTimezoneOffset() * 6e4) / TAG), jahrTag = t => { const d = new Date(t); return (t - +new Date(d.getFullYear(), 0, 1)) / TAG; };
  const rausch = (t, takt, saat) => { const x = t / takt, i = Math.floor(x), f = x - i, w = f * f * (3 - 2 * f); return zufall(i * 7 + saat) * (1 - w) + zufall(i * 7 + 7 + saat) * w; };
  function sonne(t) {                                   // Höhe und Azimut der Sonne (Näherung)
    const n = t / TAG - 10957.5, L = (280.46 + .9856474 * n) % 360, g = (357.528 + .9856003 * n) * RAD, l = (L + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * RAD, e = 23.439 * RAD, dec = Math.asin(Math.sin(e) * Math.sin(l)), ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l));
    const st = (18.697374558 + 24.06570982441908 * n) * 15 + ORT.lon, h = st * RAD - ra, f = ORT.lat * RAD, hoehe = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(h)); return [hoehe, Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(f) - Math.tan(dec) * Math.cos(f))];
  }
  const SP = ['temperature_2m', 'direct_radiation', 'diffuse_radiation', 'rain', 'snowfall', 'precipitation', 'visibility', 'cloud_cover', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high', 'wind_speed_10m', 'relative_humidity_2m'];
  const W = { t: [], cols: {}, quelle: '', stand: 0 };
  async function holeWetter() {
    const sig = ms => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
    try {
      const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=' + ORT.lat + '&longitude=' + ORT.lon + '&hourly=' + SP.join(',') + '&past_days=14&forecast_days=7&timeformat=unixtime', { signal: sig(6000) }), j = await r.json();
      if (!j.hourly || !j.hourly.time.length) throw new Error(j.reason || 'leer');
      W.t = j.hourly.time.map(x => x * 1000); SP.forEach(k => { W.cols[k] = j.hourly[k]; }); W.quelle = 'Open-Meteo'; W.stand = Date.now(); return;
    } catch (e) { /* Ersatzquelle */ }
    try {
      const d = n => new Date(Date.now() + n * TAG).toISOString().slice(0, 10), r = await fetch('https://api.brightsky.dev/weather?lat=' + ORT.lat + '&lon=' + ORT.lon + '&date=' + d(-14) + '&last_date=' + d(7), { signal: sig(8000) }), j = await r.json(), a = j.weather; if (!a.length) throw 0;
      W.t = a.map(x => Date.parse(x.timestamp)); const c = W.cols; SP.forEach(k => { c[k] = []; });
      a.forEach((x, i) => { const cc = x.cloud_cover == null ? 60 : x.cloud_cover, h = Math.max(0, Math.sin(sonne(W.t[i])[0])), g = x.solar != null ? x.solar * 1000 : 900 * h * (1 - .75 * Math.pow(cc / 100, 3)), dir = g * (1 - cc / 100) * .8, s = x.condition === 'snow';
        c.temperature_2m.push(x.temperature); c.direct_radiation.push(dir); c.diffuse_radiation.push(g - dir); c.rain.push(s ? 0 : x.precipitation || 0); c.snowfall.push(s ? x.precipitation || 0 : 0); c.precipitation.push(x.precipitation || 0); c.visibility.push(x.visibility == null ? null : x.visibility); c.cloud_cover.push(cc); c.wind_speed_10m.push(x.wind_speed); c.relative_humidity_2m.push(x.relative_humidity); });
      ['low', 'mid', 'high'].forEach(k => { delete c['cloud_cover_' + k]; }); W.quelle = 'Deutscher Wetterdienst (Bright Sky)'; W.stand = Date.now(); return;
    } catch (e) { /* erfundenes Wetter */ }
    const t0 = Math.floor(Date.now() / H) * H - 14 * TAG; W.t = Array.from({ length: 21 * 24 }, (_, i) => t0 + i * H); SP.forEach(k => { W.cols[k] = []; });
    W.t.forEach(t => { const cc = 100 * klemm(rausch(t, 9 * H, 5) * 1.3 - .1, 0, 1), h = Math.max(0, Math.sin(sonne(t)[0])), g = 950 * h * (1 - .72 * Math.pow(cc / 100, 2)), dir = g * (1 - cc / 100), r = cc > 80 && rausch(t, 3 * H, 9) > .6 ? 1.2 : 0; const x = { temperature_2m: 9 - 10 * Math.cos((jahrTag(t) - 15) / 58.1) + 3 * Math.sin((t / H % 24 - 9) / 3.82), direct_radiation: dir, diffuse_radiation: g - dir, rain: r, snowfall: 0, precipitation: r, visibility: 24000 - 150 * cc, wind_speed_10m: 6 + 14 * rausch(t, 7 * H, 3), relative_humidity_2m: 60 + .3 * cc }; SP.forEach(k => W.cols[k].push(x[k] === undefined ? cc : x[k])); }); W.quelle = 'erfunden (keine Verbindung)'; W.stand = Date.now();
  }
  function wert(k, t) { const a = W.cols[k]; if (!a || !W.t.length) return 0; const x = (t - W.t[0]) / H, i = Math.floor(x); if (i < 0 || i >= a.length - 1) return a[klemm(i, 0, a.length - 1)] || 0; return (a[i] || 0) + ((a[i + 1] || 0) - (a[i] || 0)) * (x - i); }
  const bereich = t => W.t.length && t >= W.t[0] && t <= W.t[W.t.length - 1];
  let sonnig = false;
  /** PV-Leistung in W aus der echten Strahlung, Dach 32 Grad nach Süden */
  function pv(t, prognose) {
    if (sonnig && !prognose && Math.abs(t - Date.now()) < 6e5) return 6900 + 700 * rausch(t, 2e4, 77);
    const [h, az] = sonne(t); if (h < .01) return 0;
    const sh = Math.sin(h), dir = wert('direct_radiation', t + H / 2), dif = wert('diffuse_radiation', t + H / 2), nei = 32 * RAD, ein = Math.max(0, sh * Math.cos(nei) + Math.cos(h) * Math.sin(nei) * Math.cos(az)), poa = Math.min(dir / Math.max(sh, .12), 950) * ein + dif * (1 + Math.cos(nei)) / 2 + (dir + dif) * .02;
    return Math.max(0, Math.min(9600, KWP * poa * .86 * (prognose ? 1 : (.82 + .3 * zufall(tagNr(t) + 77)) * (.94 + .12 * rausch(t, 9e5, 21)))));
  }
  function haus(t) {
    const d = new Date(t), h = d.getHours() + d.getMinutes() / 60, g = (m, s, a) => a * Math.exp(-Math.pow((h - m) / s, 2)), n = tagNr(t); let w = 210 + 90 * rausch(t, 7e5, 31) + g(7, 1, 420) + g(12.3, .9, 700) + g(19, 2, 620);
    if ((h * 60 | 0) % 47 < 16) w += 85; if (zufall(n * 3 + 1) > .45 && h > 9.5 + 4 * zufall(n) && h < 11.2 + 4 * zufall(n)) w += 900 * rausch(t, 4e5, 41); return w + 40 * rausch(t, 7000, 51);
  }
  const phasen = w => w < 1380 ? 0 : w < 4140 ? 1 : 3;

  // ---------- Lauf: 14 Tage in 5-Minuten-Schritten, danach jede Sekunde weiter
  const V = { ts: [], pv: [], ho: [], ne: [], bw: [], bp: [], car: [], soc: [], ziel: [], soll: [], ueber: [], an: [] }, L = { soc: 46, akku: 45, latch: {}, sitz: null }, sitzungen = [], ereignisse = [];
  function fort(t, an, dt, s, opt) {
    const p = opt && opt.ohneEmulator ? 0 : pv(t), ho = haus(t), ue = Math.max(0, p - ho), d = P.entscheide(new Date(t), L.soc, ue, s, L.latch); let car = 0;
    if (an && !(opt && opt.laden === false)) { const w = Math.min(s.max_power_w, d.power_w); if (d.source === 'solar') car = w >= 1500 ? Math.floor(w / 230 / (w > 4400 ? 3 : 1)) * 230 * (w > 4400 ? 3 : 1) : 0; else if (w > 0) car = L.soc < d.target_soc ? w * (.985 + .012 * rausch(t, 9e3, 61)) : 0; if (L.soc >= d.target_soc) car = 0; }
    const rest = p - ho - car; let bw = 0; if (rest > 40 && L.akku < 100) bw = Math.min(rest, 4800, L.akku > 95 ? 1200 : 4800); else if (rest < -40 && L.akku > 8 && d.source !== 'netz' && d.source !== 'manuell') bw = -Math.min(-rest, 4600);
    L.akku = klemm(L.akku + bw * (bw > 0 ? .96 : 1.04) * dt / H / AKKU * 100, 6, 100); L.soc = Math.min(100, L.soc + car * dt / H * s.efficiency / s.capacity_wh * 100);
    const reg = 28 * (rausch(t, 3e3, 71) - .5); return { t, pv: p, ho, ne: ho + car + bw - p + reg, bw, bp: L.akku, car, soc: L.soc, d, ue, an };
  }
  const merke = x => { V.ts.push(x.t); V.pv.push(x.pv); V.ho.push(x.ho); V.ne.push(x.ne); V.bw.push(x.bw); V.bp.push(x.bp); V.car.push(x.car); V.soc.push(x.soc); V.ziel.push(x.d.target_soc); V.soll.push(x.d.power_w); V.ueber.push(x.ue); V.an.push(x.an ? 1 : 0); };
  const ere = (t, art, text) => ereignisse.push([t / 1000, G.ZAEHLER.fz(t) + ':' + P.p2(new Date(t).getSeconds()), art, text]);
  const h0 = t => { const d = new Date(t); return d.getHours() + d.getMinutes() / 60; };
  function unterwegs(t) { const d = new Date(t), k = P.STANDARD.days[P.KEYS[P.wt(d)]], h = d.getHours() + d.getMinutes() / 60; const vor = tagNr(Date.now()) - tagNr(t); if (vor === 0) return false; if (vor === 1) return h0(t) >= 7.5 && h0(t) < 17.4; if (!k.charge) return zufall(tagNr(t)) > .5 && h >= 14 && h < 17.5; return !k.homeoffice && h >= 7.5 && h < 16.6 + zufall(tagNr(t) + 3) * 1.6; }
  function neueSitzung(t) { L.sitz = { plug: t, start: L.soc, solar: 0, netz: 0, hand: 0, ende: null }; }
  function schliesse(t) { const z = L.sitz; if (!z) return; z.ab = t; z.ende = L.soc; if (z.solar + z.netz + z.hand > 100) sitzungen.push(z); L.sitz = null; }
  const buche = (x, dt) => { const z = L.sitz; if (z) z[x.d.source === 'netz' ? 'netz' : x.d.source === 'manuell' ? 'hand' : 'solar'] += x.car * dt / H; };
  function vergangenheit(gemerkt) {
    Object.keys(V).forEach(k => { V[k].length = 0; }); sitzungen.length = ereignisse.length = 0; L.soc = 46; L.akku = 45; L.sitz = null; L.latch = {}; const jetzt = Date.now(), t0 = Math.floor(jetzt / 3e5) * 3e5 - 14 * TAG;
    for (let n = 170; n >= 0; n--) {                                  // ältere Ladesitzungen (nur Summen)
      const t = t0 - (n * 2 + 1) * TAG + 17 * H, sai = klemm(.5 - .5 * Math.cos((jahrTag(t) - 10) / 58.1), .05, 1), s0 = 34 + 20 * zufall(n + 900), s1 = Math.min(80, s0 + 14 + 24 * zufall(n + 400)), wh = (s1 - s0) / 100 * 27500 / .88, a = klemm(sai * (.55 + .7 * zufall(n + 700)), 0, 1); sitzungen.push({ plug: t, ab: t + 14 * H, start: s0, ende: s1, solar: wh * a, netz: wh * (1 - a), hand: 0 });
    }
    let weg = false, quelle = null; neueSitzung(t0); const heim = P.um(new Date(jetzt - TAG), '17:20'), ohneNetz = Object.assign({}, P.STANDARD, { grid_allowed: false });
    for (let t = t0; t <= jetzt; t += 3e5) {
      const u = unterwegs(t);
      if (u && !weg) { schliesse(t); ere(t, 'abgesteckt', 'Auto abgesteckt, Akku ' + Math.round(L.soc) + ' %'); weg = true; }
      if (!u && weg) { L.soc = t >= heim - 6e5 ? 47 + 6 * zufall(tagNr(t)) : Math.max(14, L.soc - 17 - 13 * zufall(tagNr(t) + 11)); weg = false; neueSitzung(t); ere(t, 'angesteckt', 'Auto angesteckt, Akku laut Fahrzeug ' + Math.round(L.soc) + ' %'); }
      const x = fort(t, !weg, 3e5, t >= heim ? ohneNetz : P.STANDARD); buche(x, 3e5); merke(x); if (!weg && x.d.source !== quelle) { ere(t, 'planer', x.d.reason); quelle = x.d.source; }
    }
    if (weg) neueSitzung(jetzt);
    if (gemerkt && jetzt - gemerkt.t < 12 * H && jetzt >= gemerkt.t) {        // nach dem Neuladen dort weitermachen, wo der Besucher war
      const ds = gemerkt.soc - L.soc, da = gemerkt.akku - L.akku; L.soc = gemerkt.soc; L.akku = gemerkt.akku; for (let i = V.ts.length - 1, k = 0; i >= 0 && k < 72; i--, k++) { V.soc[i] = klemm(V.soc[i] + ds * (1 - k / 72), 0, 100); V.bp[i] = klemm(V.bp[i] + da * (1 - k / 72), 0, 100); }
    }
  }
  // ---------- Tageserträge über Jahre (Vorberechnung): typischer Jahresverlauf mit Zufallswetter, die letzten Tage aus der Simulation
  function ertraege() {
    const m = new Map(), heute = tagNr(Date.now()); for (let n = heute - 1290; n <= heute; n++) { const t = n * TAG + TAG / 2, s = .5 - .5 * Math.cos((jahrTag(t) + 9) / 58.09), z = zufall(n * 5 + 2); m.set(n, KWP * (.45 + 4.6 * Math.pow(s, 1.15)) * (.18 + 1.35 * Math.pow(z, .8))); }
    const e = {}; V.ts.forEach((t, i) => { const n = tagNr(t); e[n] = (e[n] || 0) + V.pv[i] / 12000; }); Object.keys(e).forEach((n, i) => { if (i) m.set(+n, e[n]); }); return m;
  }
  // ---------- Heizung: Betriebsstunden aus der Temperatur (echt, soweit vorhanden, sonst Jahresgang), Füllstand des Tanks
  function gasModell() {
    const T0 = +new Date(new Date().getFullYear() - 3, 8, 14, 10), n = Math.ceil((Date.now() - T0) / TAG), out = [], tank = []; let stand = 85, betr = 18240;
    for (let i = 0; i <= n + 430; i++) {
      const t = T0 + i * TAG, klima = 9.4 - 9.6 * Math.cos((jahrTag(t) - 17) / 58.09), verg = t <= Date.now(); let temp = klima; if (bereich(t)) { temp = 0; for (let h = 0; h < 24; h++) temp += wert('temperature_2m', t + (h - 12) * H) / 24; } else if (verg) temp += 7 * (rausch(t, 5 * TAG, 91) - .5) + 3 * (zufall(i) - .5);
      const soll = .7 + .53 * Math.max(0, 16.5 - temp), std = .7 + .53 * Math.max(0, 16.5 - klima); betr += soll; stand -= soll * .0212;
      if (verg && stand < 27) { tank.push([t, stand, 84 + (tank.length % 2)]); stand = 84 + ((tank.length - 1) % 2); }
      out.push({ t, temp, klima, soll, std, betr, stand, verg, echt: bereich(t) });
    }
    return { tage: out, tank };
  }
  G.WELT = { ORT, W, V, L, holeWetter, wert, pv, haus, fort, merke, buche, ere, vergangenheit, ertraege, gasModell, sitzungen, ereignisse, phasen, rausch, zufall, tagNr, neueSitzung, bereich, get sonnig() { return sonnig; }, set sonnig(v) { sonnig = v; } };
})(window);
