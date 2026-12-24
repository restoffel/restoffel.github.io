// Zählerauswertung der Demo (Strom, Gas, Wasser): dieselben Formeln wie in der App, hier in JavaScript. Alle Ablesungen sind erfunden.
(function (G) {
  'use strict';
  const p2 = n => ('0' + n).slice(-2), TAG = 864e5, tage = (a, b) => (b - a) / TAG, fz = t => { const d = new Date(t); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); };
  const COLS = { strom: ['zeit', 'typ', 'zaehler', 'bezug_kwh', 'einspeisung_kwh', 'arbeitspreis_ct', 'grundpreis_eur_jahr', 'einspeise_ct', 'name', 'wert', 'notiz'], gas: ['zeit', 'typ', 'betriebsstunden', 'stand_prozent', 'stand_vor_prozent', 'name', 'wert', 'notiz'], wasser: ['zeit', 'typ', 'zaehler', 'stand_m3', 'abwasser_eur_m3', 'wasser_eur_m3', 'grund_abwasser_eur_jahr', 'grund_wasser_eur_jahr', 'name', 'wert', 'notiz'] };
  const TYPES = { strom: ['stand', 'zaehlerwechsel', 'preis', 'hinweis'], gas: ['stand', 'tanken', 'parameter', 'hinweis'], wasser: ['stand', 'zaehlerwechsel', 'preis', 'hinweis'] };
  const DATEI = { strom: 'Stromzaehler.csv', gas: 'Verbrauchsliste.csv', wasser: 'Wasserstand.csv' }, GP = { verbrauch_2010_pro_betrstd: .022, liter_pro_prozent: 46.5, kwh_pro_liter: 6.57, nutzflaeche_m2: 175 };
  class Fehler extends Error { constructor(m, status) { super(m); this.status = status || 400; } }
  const da = v => v !== null && v !== undefined, zelle = v => !da(v) || v === '' ? '' : typeof v === 'number' ? String(+v.toFixed(6)) : String(v).replace(/;/g, ',').replace(/[\r\n]/g, ' ');
  function zahl(s) { if (!da(s)) return null; if (typeof s === 'number') return s; s = String(s).replace(/[\s\u00a0]/g, ''); if (!s) return null; if (s.includes(',')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, ''); if (!isFinite(+s)) throw new Fehler("keine Zahl: '" + s + "'"); return +s; }
  function zeit(s) { s = String(s || '').trim().replace('T', ' '); let m = /^(\d{4})-(\d\d)-(\d\d)(?: (\d\d):(\d\d)(?::(\d\d))?)?$/.exec(s); if (m) return +new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)); m = /^(\d\d)\.(\d\d)\.(\d{4})(?: (\d\d):(\d\d))?$/.exec(s); if (m) return +new Date(+m[3], m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0)); throw new Fehler("Datum/Zeit nicht lesbar: '" + s + "'"); }

  function baue(kind, typ, v, rows, now) {
    if (!TYPES[kind].includes(typ)) throw new Fehler("Typ '" + typ + "' gibt es bei " + kind + ' nicht');
    const zs = String(v.zeit || '').trim(), t = zs ? zeit(zs) : Math.floor(now / 1000) * 1000, out = { zeit: fz(t), t, typ, notiz: String(v.notiz || '').trim().slice(0, 300) }, letzt = rows.length ? rows[rows.length - 1].t : null;
    const muss = (k, l) => { const x = zahl(v[k]); if (x === null) throw new Fehler(l + ' fehlt'); return out[k] = x; }, kann = k => { const x = zahl(v[k]); if (x !== null) out[k] = x; return x; };
    if (['stand', 'tanken', 'zaehlerwechsel'].includes(typ) && letzt && t < letzt) throw new Fehler('Der Zeitpunkt liegt vor dem letzten Eintrag (' + fz(letzt) + ')');
    const prev = rows.filter(r => ['stand', 'zaehlerwechsel', 'tanken'].includes(r.typ)), p = prev[prev.length - 1];
    if (typ === 'hinweis') { if (!out.notiz) throw new Fehler('Notiz fehlt'); return out; }
    if (typ === 'parameter') { const n = String(v.name || '').trim(), w = String(da(v.wert) ? v.wert : '').trim(); if (!n || !w) throw new Fehler('Name und Wert fehlen'); out.name = n; out.wert = w; return out; }
    const neu = () => { const z = String(v.zaehler || '').trim(); if (!z) throw new Fehler('Bezeichnung/ID des neuen Zählers fehlt'); out.zaehler = z.slice(0, 60); };
    if (kind === 'strom') {
      if (typ === 'preis') { if (['arbeitspreis_ct', 'grundpreis_eur_jahr', 'einspeise_ct'].map(kann).every(x => x === null)) throw new Fehler('Mindestens einen Preis angeben'); return out; }
      const b = muss('bezug_kwh', 'Zählerstand Bezug'), e = kann('einspeisung_kwh');
      if (typ === 'stand' && p && da(p.einspeisung_kwh) && e === null) throw new Fehler('Einspeisestand fehlt (der Zähler hat einen)');
      if (typ === 'stand' && p && da(p.bezug_kwh) && b < p.bezug_kwh && !v.force) throw new Fehler('Der Bezugstand ist kleiner als beim letzten Eintrag (' + zelle(p.bezug_kwh) + ' kWh). Normal nur bei Rückspeisung am alten Zähler mit Solaranlage oder nach einem Zählerwechsel - sonst vermutlich ein Tippfehler. Trotzdem eintragen?', 409);
      if (typ === 'zaehlerwechsel') neu(); else out.zaehler = p ? p.zaehler || '' : String(v.zaehler || '');
    } else if (kind === 'wasser') {
      if (typ === 'preis') { if (['abwasser_eur_m3', 'wasser_eur_m3', 'grund_abwasser_eur_jahr', 'grund_wasser_eur_jahr'].map(kann).every(x => x === null)) throw new Fehler('Mindestens einen Preis angeben'); return out; }
      const s = muss('stand_m3', 'Zählerstand m³'); if (typ === 'stand' && p && da(p.stand_m3) && s < p.stand_m3) throw new Fehler('Stand ist kleiner als beim letzten Eintrag (' + zelle(p.stand_m3) + ") - Zählerwechsel? Dann den Knopf 'Zählerwechsel' nehmen");
      if (typ === 'zaehlerwechsel') neu(); else out.zaehler = p ? p.zaehler || '' : '';
    } else {
      const b = muss('betriebsstunden', 'Betriebsstunden'); if (typ === 'stand') kann('stand_prozent'); else { muss('stand_prozent', 'Füllstand nach dem Tanken'); kann('stand_vor_prozent'); if (out.stand_prozent <= (out.stand_vor_prozent || 0)) throw new Fehler('Nach dem Tanken muss der Füllstand höher sein als vorher'); }
      const pb = rows.filter(r => (r.typ === 'stand' || r.typ === 'tanken') && da(r.betriebsstunden)); if (pb.length && b < pb[pb.length - 1].betriebsstunden) throw new Fehler('Betriebsstunden sind kleiner als beim letzten Eintrag (' + zelle(pb[pb.length - 1].betriebsstunden) + ')');
      ['stand_prozent', 'stand_vor_prozent'].forEach(k => { if (da(out[k]) && !(out[k] >= 0 && out[k] <= 100)) throw new Fehler('Füllstand muss zwischen 0 und 100 % liegen'); });
    }
    return out;
  }

  const rate0 = (p, min) => { let j = p.length - 2; while (j > 0 && tage(p[j][0], p[p.length - 1][0]) < min) j--; return j; };
  function prognoseRate(p, now, min) {
    if (p.length >= 3) {
      const tl = p[p.length - 1][0], nah = t0 => { const c = p.slice(0, -1).reduce((a, q) => Math.abs(q[0] - t0) < Math.abs(a[0] - t0) ? q : a); return Math.abs(tage(c[0], t0)) <= 20 ? c : null; }, a = nah(tl - 365 * TAG), b = nah(now - 365 * TAG);
      if (a && b && b[0] > a[0] && tage(a[0], b[0]) >= 7) return [(b[1] - a[1]) / tage(a[0], b[0]), 'wie im gleichen Zeitraum des Vorjahres (' + Math.round(tage(a[0], b[0])) + ' Tage)'];
    }
    if (p.length < 2) return null; const j = rate0(p, min), l = p[p.length - 1], d = tage(p[j][0], l[0]); return d > 0 ? [(l[1] - p[j][1]) / d, 'Mittel der letzten ' + Math.round(d) + ' Tage (grobe Schätzung)'] : null;
  }
  const reihe = (id, name, unit, group, def) => ({ id, name, unit, group, style: 'line', default: !!def, pts: [], fc: [] }), dazu = (s, t, v, f) => { if (da(v)) s[f ? 'fc' : 'pts'].push([Math.round(t), +v.toFixed(4)]); }, C = (k, label, unit, dec) => ({ k, label, unit: unit || '', dec: dec === undefined ? 2 : dec });
  const sauber = r => { if (!r) return null; const o = {}; Object.keys(r).forEach(k => { if (k[0] !== '_' && r[k] !== undefined) o[k] = typeof r[k] === 'number' ? +r[k].toFixed(5) : r[k]; }); return o; };
  const ART = { stand: 'Stand', zaehlerwechsel: 'Zählerwechsel', preis: 'Preis', hinweis: 'Hinweis' };

  const STROM = [C('zeit', 'Datum'), C('art', 'Art'), C('zaehler', 'Zähler'), C('bezug', 'Bezug kWh', 'kWh', 1), C('einspeisung', 'Einspeisung kWh', 'kWh', 1), C('verbrauch', 'Verbrauch', 'kWh', 1), C('einsp_diff', 'Einspeisung seit zuletzt', 'kWh', 1), C('tage', 'Tage', '', 1), C('pro_tag', 'Pro Tag', 'kWh', 2), C('hochrechnung', 'Hochrechnung Jahr', 'kWh', 0), C('jahr_letzte', 'Letzte Ablesung aufs Jahr', 'kWh', 0), C('preis_jahr', 'Preis Jahr', '€', 0), C('preis_monat', 'Preis Monat', '€', 1), C('eur_kwh', '€ / kWh', '€', 3), C('einsp_jahr', 'Einspeisung Jahr', 'kWh', 0), C('einnahme_jahr', 'Einnahme Jahr', '€', 0), C('einnahme_monat', 'Einnahme Monat', '€', 1), C('arbeitspreis', 'Arbeitspreis ct/kWh', 'ct', 2), C('grundpreis', 'Grundpreis €/Jahr', '€', 2), C('notiz', 'Notiz')];
  function stromLauf(rows) {
    const out = [], pr = { ap: null, gp: null, ev: null }; let pend = [], m = null;
    rows.forEach(r => {
      const t = r.t, b0 = { zeit: fz(t), art: ART[r.typ], notiz: r.notiz || '', _t: t };
      if (r.typ === 'preis') { pend.push(r); b0.arbeitspreis = r.arbeitspreis_ct; b0.grundpreis = r.grundpreis_eur_jahr; if (da(r.einspeise_ct)) b0.notiz = ('Einspeisevergütung ' + zelle(r.einspeise_ct) + ' ct/kWh. ' + b0.notiz).trim(); return out.push(b0); }
      if (r.typ === 'hinweis') return out.push(b0);
      pend = pend.filter(x => { if (x.t >= t) return true; [['ap', 'arbeitspreis_ct'], ['gp', 'grundpreis_eur_jahr'], ['ev', 'einspeise_ct']].forEach(k => { if (da(x[k[1]])) pr[k[0]] = x[k[1]]; }); return false; });
      const b = r.bezug_kwh, e = da(r.einspeisung_kwh) ? r.einspeisung_kwh : null; Object.assign(b0, { zaehler: r.zaehler || '', bezug: b, einspeisung: e, arbeitspreis: pr.ap, grundpreis: pr.gp });
      if (r.typ === 'zaehlerwechsel' || !m) { m = { id: r.zaehler || '', t0: t, b0: b, e0: e, tp: t, bp: b, ep: e }; return out.push(b0); }
      if (!r.zaehler) b0.zaehler = m.id; const dd = tage(m.tp, t), v = b - m.bp; b0.verbrauch = v; b0.tage = dd; if (m.ep !== null && e !== null) b0.einsp_diff = e - m.ep;
      if (dd > 0) { b0.pro_tag = v / dd; b0.jahr_letzte = v / dd * 365; const d0 = tage(m.t0, t); if (d0 > 0) { const h = (b - m.b0) / d0 * 365; b0.hochrechnung = h; if (h > 0 && pr.ap !== null) { b0.preis_jahr = h * pr.ap / 100 + (pr.gp || 0); b0.preis_monat = b0.preis_jahr / 12; b0.eur_kwh = b0.preis_jahr / h; } if (e !== null && m.e0 !== null) { b0.einsp_jahr = (e - m.e0) / d0 * 365; if (pr.ev !== null) { b0.einnahme_jahr = b0.einsp_jahr * pr.ev / 100; b0.einnahme_monat = b0.einnahme_jahr / 12; } } } }
      m.tp = t; m.bp = b; if (e !== null) m.ep = e; out.push(b0);
    });
    return out;
  }
  function strom(rows, now) {
    const tab = stromLauf(rows), st = rows.filter(r => r.typ === 'stand' || r.typ === 'zaehlerwechsel'); let fc = null;
    if (st.length) {
      const cur = st[st.length - 1]; let pb = [], pe = []; st.forEach(r => { if (r.typ === 'zaehlerwechsel') { pb = []; pe = []; } pb.push([r.t, r.bezug_kwh]); if (da(r.einspeisung_kwh)) pe.push([r.t, r.einspeisung_kwh]); });
      const f = prognoseRate(pb, now, 60), dd = tage(cur.t, now); if (f && dd > 1 / 24) { const x = { t: now, typ: 'stand', zaehler: cur.zaehler, bezug_kwh: cur.bezug_kwh + f[0] * dd, notiz: '' }, fe = prognoseRate(pe, now, 60); if (da(cur.einspeisung_kwh) && fe) x.einspeisung_kwh = cur.einspeisung_kwh + Math.max(fe[0], 0) * dd; fc = stromLauf(rows.concat([x])).pop(); fc.art = 'Prognose'; fc.notiz = 'Schätzung: ' + f[1]; }
    }
    const ser = [reihe('bezug', 'Zählerstand Bezug', 'kWh', 'Stand'), reihe('einsp', 'Zählerstand Einspeisung', 'kWh', 'Stand'), reihe('pro_tag', 'Verbrauch pro Tag', 'kWh/Tag', 'Rate', 1), reihe('einsp_tag', 'Einspeisung pro Tag', 'kWh/Tag', 'Rate'), reihe('hochrechnung', 'Hochrechnung Jahr', 'kWh/Jahr', 'Hochrechnung'), reihe('jahr_letzte', 'Letzte Ablesung aufs Jahr', 'kWh/Jahr', 'Hochrechnung'), reihe('preis_monat', 'Strompreis pro Monat', '€/Monat', 'Kosten'), reihe('eur_kwh', 'Preis je kWh (gesamt)', '€/kWh', 'Kosten'), reihe('einnahme_monat', 'Einnahme Einspeisung pro Monat', '€/Monat', 'Kosten')], S = {}; ser.forEach(s => { S[s.id] = s; }); let zl;
    tab.concat(fc ? [fc] : []).forEach(r => {
      const f = r === fc, t = r._t; if (r.art === 'Preis' || r.art === 'Hinweis') return; if (!f && r.zaehler !== zl) { ['bezug', 'einsp'].forEach(k => { const p = S[k].pts; if (p.length && p[p.length - 1][1] !== null) p.push([p[p.length - 1][0], null]); }); zl = r.zaehler; }
      dazu(S.bezug, t, r.bezug, f); dazu(S.einsp, t, r.einspeisung, f); const mt = f ? t : t - (r.tage || 0) / 2 * TAG; dazu(S.pro_tag, mt, r.pro_tag, f); if (da(r.einsp_diff) && r.tage) dazu(S.einsp_tag, mt, r.einsp_diff / r.tage, f);
      ['hochrechnung', 'jahr_letzte', 'preis_monat', 'eur_kwh', 'einnahme_monat'].forEach(k => { if (!da(r[k]) || r[k] > 0 || k === 'einnahme_monat') dazu(S[k], t, r[k], f); });
    });
    return { kind: 'strom', columns: STROM, rows: tab.map(sauber), forecast: sauber(fc), series: ser };
  }

  const WASSER = [C('zeit', 'Datum'), C('art', 'Art'), C('zaehler', 'Zähler'), C('stand', 'Stand m³', 'm³', 3), C('verbrauch', 'Verbrauch', 'm³', 3), C('tage', 'Tage', '', 1), C('liter_tag', 'Liter pro Tag', 'l', 0), C('m3_jahr', 'm³ / Jahr (letzte Ablesung)', 'm³', 1), C('m3_jahr_ganz', 'm³ / Jahr (seit Zählerbeginn)', 'm³', 1), C('eur_jahr', '€ / Jahr (letzte Ablesung)', '€', 0), C('eur_jahr_ganz', '€ / Jahr (seit Zählerbeginn)', '€', 0), C('eur_m3', '€ / m³ gesamt', '€', 2), C('grund', 'Grundgebühr € / Jahr', '€', 2), C('notiz', 'Notiz')];
  function wasserLauf(rows) {
    const out = [], pr = { abwasser_eur_m3: 0, wasser_eur_m3: 0, grund_abwasser_eur_jahr: 0, grund_wasser_eur_jahr: 0 }, PK = Object.keys(pr); let pend = [], m = null;
    rows.forEach(r => {
      const t = r.t, b = { zeit: fz(t), art: ART[r.typ], notiz: r.notiz || '', _t: t };
      if (r.typ === 'preis') { pend.push(r); const c = PK.map(k => zelle(r[k]) || '–'); b.notiz = ('Abwasser ' + c[0] + ' €/m³, Wasser ' + c[1] + ' €/m³, Grund ' + c[2] + ' + ' + c[3] + ' €/Jahr. ' + b.notiz).trim(); return out.push(b); }
      if (r.typ === 'hinweis') return out.push(b); pend = pend.filter(x => { if (x.t >= t) return true; PK.forEach(k => { if (da(x[k])) pr[k] = x[k]; }); return false; });
      const s = r.stand_m3; b.zaehler = r.zaehler || ''; b.stand = s; if (r.typ === 'zaehlerwechsel' || !m) { m = { id: r.zaehler || '', t0: t, s0: s, tp: t, sp: s }; return out.push(b); }
      if (!r.zaehler) b.zaehler = m.id; const dd = tage(m.tp, t), v = s - m.sp, e = pr.abwasser_eur_m3 + pr.wasser_eur_m3, g = pr.grund_abwasser_eur_jahr + pr.grund_wasser_eur_jahr; Object.assign(b, { verbrauch: v, tage: dd, eur_m3: e || null, grund: g || null });
      if (dd > 0) { b.liter_tag = v / dd * 1000; b.m3_jahr = v / dd * 365; b.eur_jahr = b.m3_jahr * e + g; const d0 = tage(m.t0, t); if (d0 > 0) { b.m3_jahr_ganz = (s - m.s0) / d0 * 365; b.eur_jahr_ganz = b.m3_jahr_ganz * e + g; } } m.tp = t; m.sp = s; out.push(b);
    });
    return out;
  }
  function wasser(rows, now) {
    const tab = wasserLauf(rows), st = rows.filter(r => r.typ === 'stand' || r.typ === 'zaehlerwechsel'); let fc = null;
    if (st.length) { const cur = st[st.length - 1]; let p = []; st.forEach(r => { if (r.typ === 'zaehlerwechsel') p = []; p.push([r.t, r.stand_m3]); }); const f = prognoseRate(p, now, 90), dd = tage(cur.t, now); if (f && dd > 1 / 24) { fc = wasserLauf(rows.concat([{ t: now, typ: 'stand', zaehler: cur.zaehler, stand_m3: cur.stand_m3 + f[0] * dd, notiz: '' }])).pop(); fc.art = 'Prognose'; fc.notiz = 'Schätzung: ' + f[1]; } }
    const ser = [reihe('stand', 'Zählerstand', 'm³', 'Stand'), reihe('liter_tag', 'Verbrauch pro Tag', 'Liter/Tag', 'Rate', 1), reihe('m3_jahr', 'Hochrechnung Jahr (letzte Ablesung)', 'm³/Jahr', 'Hochrechnung'), reihe('m3_jahr_ganz', 'Hochrechnung Jahr (seit Zählerbeginn)', 'm³/Jahr', 'Hochrechnung'), reihe('eur_jahr', 'Kosten pro Jahr', '€/Jahr', 'Kosten')]; let zl;
    tab.concat(fc ? [fc] : []).forEach(r => { const f = r === fc, t = r._t; if (r.art === 'Preis' || r.art === 'Hinweis') return; if (!f && r.zaehler !== zl) { const p = ser[0].pts; if (p.length) p.push([p[p.length - 1][0], null]); zl = r.zaehler; } dazu(ser[0], t, r.stand, f); dazu(ser[1], f ? t : t - (r.tage || 0) / 2 * TAG, r.liter_tag, f); dazu(ser[2], t, r.m3_jahr, f); dazu(ser[3], t, r.m3_jahr_ganz, f); dazu(ser[4], t, r.eur_jahr, f); });
    return { kind: 'wasser', columns: WASSER, rows: tab.map(sauber), forecast: sauber(fc), series: ser };
  }

  const GAS = [C('zeit', 'Datum'), C('art', 'Art'), C('betr', 'Betriebsstunden', 'h', 0), C('betr_tag', 'Betr. / Tag', 'h', 2), C('stand', 'Gasstand %', '%', 1), C('stand_vor', 'vor Tanken %', '%', 1), C('e', 'Verbrauch / Betriebsstunde %', '%', 5), C('kwh_tag', 'Verbrauch pro Tag', 'kWh', 1), C('extr', 'Extrapolierter Gasstand %', '%', 2), C('stand2010', 'Gasstand laut 2010er Wert %', '%', 2), C('kwh_m2_a', 'kWh/m²/Jahr', 'kWh', 0), C('notiz', 'Notiz')];
  function gasLauf(rows, p) {
    const rd = []; rows.forEach(r => { if (r.typ === 'stand' && da(r.betriebsstunden)) rd.push({ t: r.t, betr: r.betriebsstunden, level: da(r.stand_prozent) ? r.stand_prozent : null, notiz: r.notiz || '' }); else if (r.typ === 'tanken') { if (da(r.stand_vor_prozent)) rd.push({ t: r.t - 6e4, betr: r.betriebsstunden, level: r.stand_vor_prozent, syn: true, notiz: '' }); rd.push({ t: r.t, betr: r.betriebsstunden, level: r.stand_prozent, tank: true, notiz: r.notiz || '' }); } });
    const E0 = p.verbrauch_2010_pro_betrstd, mod = { E: rd.map(() => null), L0: null, E_last: null, anker: [] }, k = rd.findIndex(x => x.level !== null);
    if (k >= 0) { const b0 = rd[0].betr; mod.L0 = rd[k].level + (rd[k].betr - b0) * E0; let weg = 0, seg = mod.L0, lv = null, ep = E0; mod.anker.push({ i: 0, betr: b0, level: mod.L0 });
      rd.forEach((x, i) => { if (x.level === null) return; const h = x.betr - b0; if (x.tank) { const pre = lv !== null ? lv : seg - (x.betr - mod.anker[mod.anker.length - 1].betr) * ep; weg += seg - pre; seg = x.level; mod.anker.push({ i, betr: x.betr, level: seg }); if (h > 0) mod.E[i] = weg / h; } else { if (h > 0) mod.E[i] = (weg + seg - x.level) / h; lv = x.level; } if (mod.E[i] !== null) ep = mod.E[i]; });
      mod.E_last = mod.E.filter(e => e !== null).pop() || E0; }
    const E = mod.E_last === null ? E0 : mod.E_last, lk = p.liter_pro_prozent * p.kwh_pro_liter, out = []; let prev = null;
    rd.map((x, i) => [x.t, x, i]).filter(q => !q[1].syn).concat(rows.filter(r => r.typ === 'hinweis').map(r => [r.t, r, -1])).sort((a, b) => a[0] - b[0]).forEach(q => {
      const [t, x, i] = q; if (i < 0) return out.push({ zeit: fz(t), art: 'Hinweis', notiz: x.notiz || '', _t: t });
      const syn = i > 0 && rd[i - 1].syn && x.tank ? rd[i - 1] : null, r = { zeit: fz(t), art: x.tank ? 'Tanken' : 'Stand', betr: x.betr, stand: x.level, stand_vor: syn ? syn.level : null, e: mod.E[i], notiz: x.notiz, _t: t };
      if (prev) { const dd = tage(prev.t, t); if (dd > 0) { r.betr_tag = (x.betr - prev.betr) / dd; r.kwh_tag = r.betr_tag * E * lk; } }
      const a = mod.anker.filter(z => z.i <= i).pop(); if (a && mod.L0 !== null) { r.extr = a.level - (x.betr - a.betr) * E; r.stand2010 = a.level - (x.betr - a.betr) * E0; }
      const ty = t - 365 * TAG, vor = rd.filter(y => y.t <= ty), nach = rd.find(y => y.t > ty); if (vor.length && nach) { const c = vor[vor.length - 1]; if (nach.t > c.t) r.kwh_m2_a = (x.betr - (c.betr + (nach.betr - c.betr) * tage(c.t, ty) / tage(c.t, nach.t))) * E * lk / p.nutzflaeche_m2; }
      out.push(r); prev = x;
    });
    return [out, mod, rd];
  }
  function gas(rows, now) {
    const p = Object.assign({}, GP); rows.forEach(r => { if (r.typ === 'parameter' && r.name in p) p[r.name] = zahl(r.wert); }); const [tab, mod, rd] = gasLauf(rows, p), real = rd.filter(x => !x.syn); let fc = null;
    if (real.length > 1) { const cur = real[real.length - 1], f = prognoseRate(real.map(x => [x.t, x.betr]), now, 14); if (f && tage(cur.t, now) > 1 / 24) { fc = gasLauf(rows.concat([{ t: now, typ: 'stand', betriebsstunden: cur.betr + Math.max(f[0], 0) * tage(cur.t, now), notiz: '' }]), p)[0].filter(r => r._t === now).pop() || null; if (fc) { fc.art = 'Prognose'; fc.stand = fc.extr; fc.notiz = 'Schätzung: ' + f[1]; } } }
    const ser = [reihe('stand', 'Gasstand gemessen', '%', 'Stand', 1), reihe('extr', 'Gasstand extrapoliert', '%', 'Stand', 1), reihe('stand2010', 'Gasstand laut 2010er Wert', '%', 'Stand'), reihe('betr', 'Betriebsstunden (Zähler)', 'h', 'Stand'), reihe('betr_tag', 'Betriebsstunden pro Tag', 'h/Tag', 'Rate'), reihe('kwh_tag', 'Verbrauch pro Tag', 'kWh/Tag', 'Rate', 1), reihe('e', 'Verbrauch pro Betriebsstunde', '%/h', 'Modell'), reihe('kwh_m2_a', 'kWh/m²/Jahr (letzte 365 Tage)', 'kWh/m²/Jahr', 'Modell')];
    tab.concat(fc ? [fc] : []).forEach(r => { if (r.art === 'Hinweis') return; const f = r === fc; ser.forEach(s => { if (s.id === 'stand' && f) return; dazu(s, r._t, r[s.id], f); }); });
    return { kind: 'gas', columns: GAS, rows: tab.map(sauber), forecast: sauber(fc), series: ser, info: { E: mod.E_last, L0: mod.L0, params: p, n_tanken: rd.filter(x => x.tank).length } };
  }
  const csv = (kind, rows) => COLS[kind].join(';') + '\r\n' + rows.map(r => COLS[kind].map(c => zelle(c === 'zeit' ? r.zeit : r[c])).join(';')).join('\r\n') + '\r\n';
  G.ZAEHLER = { rechne: { strom, gas, wasser }, baue, csv, zeit, fz, zelle, Fehler, COLS, TYPES, DATEI, KINDS: ['strom', 'gas', 'wasser'] };
})(typeof window !== 'undefined' ? window : globalThis);
