// Ladeplanung der Demo: dieselbe Rechnung wie im Lademanager, hier in JavaScript. Zeiten = lokale Uhrzeit (Date).
(function (G) {
  'use strict';
  const KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], NAMEN = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
  const wt = d => (d.getDay() + 6) % 7, p2 = n => ('0' + n).slice(-2), hm = d => p2(d.getHours()) + ':' + p2(d.getMinutes()), tagHm = d => ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'][wt(d)] + ' ' + hm(d);
  const um = (d, s) => { const [h, m] = String(s).split(':'); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), +h, +m); }, plusTage = (d, n) => { const e = new Date(d); e.setDate(e.getDate() + n); return e; };
  const kwh = w => (w / 1000).toFixed(1).replace('.', ',') + ' kWh', k0 = v => String(Math.round(v)), k1 = v => v.toFixed(1);
  const STANDARD = { grid_allowed: true, capacity_wh: 27500, efficiency: 0.88, max_power_w: 11040, grid_margin: 1.15, solar_start: '09:00', solar_end: '16:00', preview_peak_w: 2500, manual: 'auto', box_manual_ok: false, efficiency_auto: true, renault_enabled: true,
    days: KEYS.reduce((o, k, i) => { o[k] = { charge: i < 5, departure: '07:30', target_soc: 80, mode: 'solar_grid', homeoffice: k === 'wed' || k === 'fri' }; return o; }, {}) };
  function naechsteAbfahrt(now, s) {
    for (let i = 0; i < 9; i++) { const tag = plusTage(now, i), d = s.days[KEYS[wt(tag)]]; if (!d.charge || d.homeoffice || d.mode === 'off') continue; const dep = um(tag, d.departure); if (dep > now) return [dep, d]; }
    return null;
  }
  const bedarf = (soc, ziel, s) => Math.max(0, (ziel - soc) / 100 * s.capacity_wh / s.efficiency);
  function entscheide(now, soc, ueber, s, st) {
    ueber = isFinite(ueber) ? Math.max(0, ueber) : 0;
    const heute = s.days[KEYS[wt(now)]], nd = naechsteAbfahrt(now, s), ziel = nd ? nd[1].target_soc : heute.target_soc, D = (p, src, g, need, latest) => ({ power_w: p, target_soc: ziel, source: src, reason: g, next_departure: nd ? nd[0] : null, needed_wh: need === undefined ? null : need, latest_start: latest || null });
    if (s.manual === 'stop') return D(0, 'manuell', 'Manuell gestoppt');
    if (s.manual === 'charge_now') return D(s.max_power_w, 'manuell', 'Manuell: jetzt laden bis Ziel-SoC');
    if (!heute.charge && !nd) return D(0, '-', 'Kein Ladetag');
    const dep = nd ? nd[0] : null, modus = (nd ? nd[1] : heute).mode; if (modus === 'off') return D(0, '-', 'Modus aus');
    const solar = um(now, s.solar_start) <= now && now < um(now, s.solar_end) ? ueber : 0;
    if (soc === null) return solar > 0 ? D(solar, 'solar', 'SoC unbekannt: nur Solarüberschuss') : D(0, '-', 'SoC unbekannt, kein Solarüberschuss');
    const need = bedarf(soc, ziel, s);
    if (need <= 1) { if (st) delete st.dep; return D(0, '-', 'Ziel-SoC erreicht', 0); }
    if (modus === 'solar' || !s.grid_allowed || !dep) return solar > 0 ? D(solar, 'solar', 'Solarladen', need) : D(0, '-', 'Warte auf Solarüberschuss', need);
    const latest = new Date(dep - need / s.max_power_w * s.grid_margin * 36e5);
    if ((st && st.dep === +dep) || now >= latest) { if (st) st.dep = +dep; return D(s.max_power_w, 'netz', 'Netzladen: sonst wird das Ziel bis zur Abfahrt nicht erreicht', need, latest); }
    return solar > 0 ? D(solar, 'solar', 'Solarladen, Netz erst ab ' + tagHm(latest), need, latest) : D(0, '-', 'Warte auf Solar, Netzladen ab ' + tagHm(latest), need, latest);
  }
  function kurve(s) { return t => { const a = um(t, s.solar_start), b = um(t, s.solar_end); return t < a || t >= b ? 0 : s.preview_peak_w * Math.pow(Math.sin(Math.PI * (t - a) / (b - a)), 2); }; }
  function tagesbilanz(now, soc, s, fn) {
    fn = fn || kurve(s); const heute = now < um(now, s.solar_end), tag = heute ? now : plusTage(now, 1), name = (heute ? 'heute' : 'morgen') + ' (' + NAMEN[wt(tag)] + ')', e = s.days[KEYS[wt(tag)]], z = [], gross = name[0].toUpperCase() + name.slice(1);
    const out = { tag: name, urteil: 'unbekannt', solar_wh: 0, bedarf_wh: null, rest_wh: null, zeilen: z };
    if (!e.charge || e.mode === 'off') { out.urteil = 'kein_ladetag'; z.push(gross + ': kein Ladetag bzw. Modus aus - keine Bilanz.'); return out; }
    const start = new Date(Math.max(now, um(tag, s.solar_start))), stop = um(tag, s.solar_end); out.fenster = [hm(start), hm(stop)]; out.homeoffice = !!e.homeoffice;
    let wh = 0; for (let t = +start; t < +stop; t += 9e5) wh += Math.min(s.max_power_w, Math.max(0, fn(new Date(t)))) / 4;
    out.solar_wh = wh; z.push(gross + ', Solarfenster ' + hm(start) + ' bis ' + hm(stop) + ': erwarteter Überschuss ' + kwh(wh) + ' an der Box.');
    const nd = naechsteAbfahrt(now, s), ziel = e.homeoffice || !nd ? e.target_soc : nd[1].target_soc; if (soc === null) { z.push('Ladestand unbekannt - kein Vergleich möglich.'); return out; }
    const need = bedarf(soc, ziel, s); Object.assign(out, { bedarf_wh: need, ziel, soc, kapazitaet_wh: s.capacity_wh, wirkungsgrad_pct: Math.round(s.efficiency * 100) });
    z.push('Ziel ' + ziel + ' %, jetzt ' + k0(soc) + ' %: Bedarf ' + kwh(need) + ' an der Box (Kapazität ' + kwh(s.capacity_wh) + ', Wirkungsgrad ' + Math.round(s.efficiency * 100) + ' %).');
    if (need <= 1) { out.urteil = 'genug'; out.rest_wh = 0; z.push('Ziel schon erreicht - es muss nicht geladen werden.'); return out; }
    const rest = Math.max(0, need - wh); out.rest_wh = rest;
    if (rest <= 1) { out.urteil = 'genug'; z.push('Das Solar-Angebot reicht (' + kwh(wh - need) + ' Reserve).'); } else { out.urteil = wh > 0 ? 'teilweise' : 'nicht'; z.push('Das Solar-Angebot reicht nicht: es fehlen ' + kwh(rest) + '.'); }
    if (e.homeoffice) z.push('Homeoffice: kein Zeitdruck, es wird nur mit Solar geladen.' + (rest <= 1 ? '' : ' Der Rest bleibt für die nächste Abfahrt.'));
    if (rest > 1 && nd && nd[1].mode === 'solar_grid' && s.grid_allowed) { const l = new Date(nd[0] - rest / s.max_power_w * s.grid_margin * 36e5); out.netz = { ab: tagHm(l), abfahrt: tagHm(nd[0]) }; z.push('Rest per Netz: spätestens ab ' + tagHm(l) + ' (Abfahrt ' + tagHm(nd[0]) + ').'); }
    return out;
  }
  function verbrauchProTag(sitz, nowS) {
    const paare = []; for (let i = 0; i + 1 < sitz.length; i++) { const a = sitz[i], b = sitz[i + 1]; if (a[1] === null || a[3] === null || b[2] === null || b[0] <= a[1]) continue; const d = a[3] - b[2]; if (d < 2 || d > 100) continue; paare.push([b[0], d, (b[0] - a[1]) / 86400]); }
    const mittel = f => { const q = paare.filter(p => p[0] >= nowS - f * 86400), t = new Set(q.filter(p => p[2] < 1).map(p => new Date(p[0] * 1000).toDateString())).size + q.reduce((x, p) => x + (p[2] >= 1 ? p[2] : 0), 0); return t > 0 ? q.reduce((x, p) => x + p[1], 0) / t : null; };
    const lang = mittel(28), kurz = mittel(7), w = [lang, kurz].filter(x => x !== null), out = { lang, kurz, wert: w.length ? Math.max.apply(null, w) : null, n: paare.length, zeilen: [] }, f = v => v === null ? '?' : k1(v) + ' %';
    out.zeilen.push(w.length ? 'Verbrauch aus ' + paare.length + ' Zwischenfahrten: ' + f(lang) + ' je Fahrtag (28 Tage), ' + f(kurz) + ' je Fahrtag (7 Tage); angesetzt wird das Größere: ' + k1(out.wert) + ' % je Fahrtag.' : 'Verbrauch: noch keine Ladesitzungen mit Anfangs- und End-SoC - keine Hochrechnung.'); return out;
  }
  function abendbilanz(now, soc, s, v) {
    const out = { urteil: 'unbekannt', bedarf_wh: null, zeilen: [] }, z = out.zeilen, R = 20; if (soc === null || v === null) { z.push('Abendbilanz: Ladestand oder Verbrauch unbekannt.'); return out; }
    let n = 0, sonne = null; for (let i = 1; i < 9; i++) { const t = plusTage(now, i), d = s.days[KEYS[wt(t)]]; if (d.charge && d.homeoffice && d.mode !== 'off') { sonne = t; break; } if (d.charge && d.mode !== 'off') n++; }
    n = Math.max(1, n); const ziel = s.days[KEYS[wt(plusTage(now, 1))]].target_soc, noetig = Math.min(ziel, n * v + R);
    Object.assign(out, { fahrtage: n, bis: sonne ? 'Homeoffice-Tag ' + NAMEN[wt(sonne)] : 'nächste Gelegenheit', verbrauch_pct: v, reserve_pct: R, noetig_pct: noetig, ziel_max_pct: ziel, soc });
    z.push(n + ' Fahrtag(e) bis ' + (sonne ? 'zum Homeoffice-Tag ' + NAMEN[wt(sonne)] : 'zur nächsten Gelegenheit') + ', je ' + k1(v) + ' % Verbrauch plus Reserve ' + R + ' %: nötig ' + k0(noetig) + ' % (Ziel höchstens ' + k0(ziel) + ' %).');
    if (soc >= noetig) { out.urteil = 'reicht'; out.bedarf_wh = 0; z.push('Jetzt ' + k0(soc) + ' %: reicht ohne Laden heute Abend.'); }
    else { const need = bedarf(soc, noetig, s); out.urteil = 'nachladen'; out.bedarf_wh = need; z.push('Jetzt ' + k0(soc) + ' %: heute Abend ' + kwh(need) + ' nachladen (bis ' + k0(noetig) + ' %, inkl. Wirkungsgrad).'); if (!s.grid_allowed) z.push('Netzladen ist ausgeschaltet - es wird nichts nachgeladen.'); }
    return out;
  }
  function vorschau(now, soc, s, stunden, fn) {
    fn = fn || kurve(s); let cur = soc === null ? 50 : soc; const out = { t: [], power_w: [], soc: [], source: [], departures: [] }, st = {}, ende = +now + stunden * 36e5;
    for (let t = +now; t <= ende; t += 9e5) { const d = new Date(t), e = entscheide(d, cur, fn(d), s, st), p = e.power_w; out.t.push(t / 1000); out.power_w.push(p); out.soc.push(cur); out.source.push(e.source); if (p >= 1380) cur = Math.min(100, cur + p / 4 * s.efficiency / s.capacity_wh * 100); }
    for (let d = new Date(now); +d <= ende; d = plusTage(d, 1)) { const e = s.days[KEYS[wt(d)]]; if (e.charge && !e.homeoffice && e.mode !== 'off') { const x = um(d, e.departure); if (x > now && +x <= ende) out.departures.push(+x / 1000); } }
    return out;
  }
  G.PLAN = { KEYS, STANDARD, wt, um, plusTage, hm, tagHm, p2, naechsteAbfahrt, bedarf, entscheide, kurve, tagesbilanz, verbrauchProTag, abendbilanz, vorschau };
})(typeof window !== 'undefined' ? window : globalThis);
