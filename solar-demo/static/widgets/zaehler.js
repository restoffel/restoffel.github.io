import { api, makeChart, baseOption, deepMerge, noData, nf, esc, toast, cssv } from '../lib.js?v=ed9e9bcc';

// Zähler-Reiter: Strom, Gas, Wasser. Daten und Rechnung: /api/zaehler/<art> (Zaehler/zaehler_calc.py, CSV statt Excel).
const KINDS = [['strom', 'Strom'], ['gas', 'Gas'], ['wasser', 'Wasser']];
const MONTH = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

// Eingabefelder je Art und Ereignis: [Schlüssel, Beschriftung, Einheit]
const FORMS = {
  strom: {
    stand: { title: 'Neue Ablesung', fields: [['bezug_kwh', 'Zählerstand Bezug', 'kWh'], ['einspeisung_kwh', 'Zählerstand Einspeisung', 'kWh']], main: true },
    zaehlerwechsel: { title: 'Zählerwechsel', fields: [['zaehler', 'Bezeichnung / ID des neuen Zählers', '', 'text'], ['bezug_kwh', 'Startstand Bezug', 'kWh'], ['einspeisung_kwh', 'Startstand Einspeisung (falls vorhanden)', 'kWh']] },
    preis: { title: 'Preisänderung (gilt für Zeiträume ab dem Zeitpunkt)', fields: [['arbeitspreis_ct', 'Arbeitspreis brutto', 'ct/kWh'], ['grundpreis_eur_jahr', 'Grundpreis brutto', '€/Jahr'], ['einspeise_ct', 'Einspeisevergütung', 'ct/kWh']] },
    hinweis: { title: 'Notiz', fields: [] },
  },
  gas: {
    stand: { title: 'Betriebsstunden eintragen (Normalfall)', fields: [['betriebsstunden', 'Betriebsstunden', 'h'], ['stand_prozent', 'Füllstand – nur wenn abgelesen', '%']], main: true },
    tanken: { title: 'Auftanken', fields: [['betriebsstunden', 'Betriebsstunden', 'h'], ['stand_vor_prozent', 'Füllstand vorher', '%'], ['stand_prozent', 'Füllstand nachher', '%']] },
    hinweis: { title: 'Notiz', fields: [] },
  },
  wasser: {
    stand: { title: 'Neue Ablesung', fields: [['stand_m3', 'Zählerstand', 'm³']], main: true },
    zaehlerwechsel: { title: 'Zählerwechsel', fields: [['zaehler', 'Bezeichnung / ID des neuen Zählers', '', 'text'], ['stand_m3', 'Startstand', 'm³']] },
    preis: { title: 'Preisänderung (gilt für Zeiträume ab dem Zeitpunkt)', fields: [['abwasser_eur_m3', 'Abwasser', '€/m³'], ['wasser_eur_m3', 'Frischwasser', '€/m³'], ['grund_abwasser_eur_jahr', 'Grundgebühr Abwasser/Niederschlag', '€/Jahr'], ['grund_wasser_eur_jahr', 'Grundgebühr Wasser', '€/Jahr']] },
    hinweis: { title: 'Notiz', fields: [] },
  },
};
const BTN = { stand: 'Ablesung', zaehlerwechsel: 'Zählerwechsel', preis: 'Preisänderung', tanken: 'Auftanken', hinweis: 'Notiz' };
const fmtT = s => { const m = /^(\d{4})-(\d\d)-(\d\d)(?: (\d\d):(\d\d)(?::\d\d)?)?$/.exec(s || ''); if (!m) return esc(s); const d = m[3] + '.' + m[2] + '.' + m[1].slice(2); return (m[4] && (m[4] !== '00' || m[5] !== '00')) ? d + ' ' + m[4] + ':' + m[5] : d; };
const fmtV = (v, c) => (v === null || v === undefined || v === '') ? '' : typeof v === 'number' ? nf(c.dec).format(v) : esc(v);
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };

export default {
  id: 'zaehler', title: 'Zähler', description: 'Strom-, Gas- und Wasserzähler: Ablesung eintragen, Tabelle wie in Excel, Plots mit Prognose (Daten in CSV-Dateien)', w: 12, h: 16,
  defaults: { kind: 'strom', refresh_s: 300, echarts: {} },
  settings: [{ key: 'kind', label: 'Start mit: strom | gas | wasser', type: 'text' }, { key: 'refresh_s', label: 'Aktualisierung (s)', type: 'number' }, { key: 'echarts', label: 'ECharts-Option (JSON)', type: 'json' }],
  render(el, ctx){
    el.style.overflow = 'auto';
    let kind = KINDS.some(k => k[0] === (store('zaehler.kind') || ctx.opts.kind)) ? (store('zaehler.kind') || ctx.opts.kind) : 'strom';
    let data = null, dead = false, timer = null, hidden = new Set(), openForm = null, mk = null;
    el.innerHTML = '<div class="zh" style="display:flex;flex-direction:column;gap:10px;min-height:100%"></div>';
    const root = el.firstChild;

    // ---------------------------------------------------------------- Aufbau
    function skeleton(){
      root.innerHTML = '<div class="btns" data-seg style="align-items:center">' + KINDS.map(([k, t]) => '<button class="btn' + (k === kind ? ' active' : '') + '" data-k="' + k + '">' + t + '</button>').join('')
        + '<span class="muted" data-file style="margin-left:auto;font-size:12px"></span>' + (/Android|iPhone/i.test(navigator.userAgent) ? '<a class="btn" href="http://localhost:8788/" title="Handy-Version (Termux-Server), funktioniert auch ohne Laptop" style="min-height:32px;padding:4px 10px;font-size:12px;text-decoration:none;display:inline-flex;align-items:center">📱 Offline-Version öffnen</a>' : '') + '<button class="btn" data-apk title="Die Android-App (immer die aktuelle Version)" style="min-height:32px;padding:4px 10px;font-size:12px">📲 App (APK)</button><button class="btn" data-code title="Zeigt den Code, den die App einmal braucht" style="min-height:32px;padding:4px 10px;font-size:12px">🔑 Einrichtungscode</button><button class="btn" data-off title="Eine Datei fürs Handy: Zähler ablesen und eintragen, auch wenn der Laptop aus ist" style="min-height:32px;padding:4px 10px;font-size:12px">📱 Offline-Seite</button></div>'
        + '<div data-entry style="border:1px solid var(--line);border-radius:10px;padding:10px"></div>'
        + '<div data-chips class="btns" style="gap:6px"></div>'
        + '<div data-chart style="height:300px;min-height:220px"></div>'
        + '<div data-tw style="overflow:auto;max-height:460px;border:1px solid var(--line);border-radius:10px"></div>';
      root.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { kind = b.dataset.k; store('zaehler.kind', kind); openForm = null; data = null; hidden = loadHidden(); skeleton(); load(); });
      const holen = async (url, name) => {
        try {
          const r = await fetch(url, { credentials: 'same-origin' });
          if (!r.ok) { let m = 'Fehler ' + r.status; try { m = (await r.json()).error || m; } catch (e) { /* egal */ } toast(m, true); return; }
          const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = name; document.body.appendChild(a); a.click();
          setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); toast('Datei geladen: ' + name);
        } catch (e) { toast('Keine Verbindung', true); }
      };
      root.querySelector('[data-apk]').onclick = () => holen('/api/zapk', 'SolarHome.apk');
      root.querySelector('[data-code]').onclick = async () => {
        try { const r = await api.get('/api/zcode'); prompt('Einrichtungscode (lange drücken, alles markieren, kopieren; nicht weitergeben):', r.code); }
        catch (e) { toast(e.message || 'Fehler', true); }
      };
      root.querySelector('[data-off]').onclick = async () => {
        try {
          const r = await fetch('/api/zseite', { credentials: 'same-origin' });
          if (!r.ok) { let m = 'Fehler ' + r.status; try { m = (await r.json()).error || m; } catch (e) { /* egal */ } toast(m, true); return; }
          const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = 'Zaehler_offline.html'; document.body.appendChild(a); a.click();
          setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); toast('Datei geladen: auf dem Handy öffnen, nicht weitergeben');
        } catch (e) { toast('Keine Verbindung', true); }
      };
      if (mk) mk.dispose();
      mk = makeChart(root.querySelector('[data-chart]'), buildChart);
      mk.set(null);
      root.querySelector('[data-entry]').innerHTML = '<span class="muted">Lade …</span>';
    }
    const loadHidden = () => { const v = store('zaehler.hide.' + kind); return v === null ? null : new Set(JSON.parse(v || '[]')); };

    // ---------------------------------------------------------------- Eingabe
    function entry(){
      const box = root.querySelector('[data-entry]');
      if (!data || data.error){ box.innerHTML = '<span class="bad">' + esc(data ? data.error : 'Keine Verbindung') + '</span>'; return; }
      const F = FORMS[kind], typ = openForm || 'stand', f = F[typ];
      const fc = data.forecast;
      let hint = '';
      if (fc){
        const parts = f.fields.filter(x => x[3] !== 'text').map(x => ({ bezug_kwh: fc.bezug, einspeisung_kwh: fc.einspeisung, betriebsstunden: fc.betr, stand_prozent: fc.stand, stand_m3: fc.stand }[x[0]])).filter(v => v !== undefined && v !== null);
        if (typ === 'stand' && parts.length) hint = '<div class="muted" style="font-size:12px;margin-top:6px">Prognose für jetzt: ' + f.fields.map(x => ({ bezug_kwh: ['Bezug', fc.bezug, 1], einspeisung_kwh: ['Einspeisung', fc.einspeisung, 1], betriebsstunden: ['Betriebsstunden', fc.betr, 0], stand_prozent: ['Füllstand', fc.stand, 1], stand_m3: ['Stand', fc.stand, 3] }[x[0]])).filter(x => x && x[1] !== undefined && x[1] !== null).map(x => x[0] + ' ≈ ' + nf(x[2]).format(x[1])).join(' · ') + (fc.notiz ? ' <span title="' + esc(fc.notiz) + '">(' + esc(fc.notiz) + ')</span>' : '') + '</div>';
      }
      const ph = k => { if (!fc || typ !== 'stand') return ''; const v = { bezug_kwh: fc.bezug, einspeisung_kwh: fc.einspeisung, betriebsstunden: fc.betr, stand_m3: fc.stand }[k]; return v == null ? '' : nf(k === 'stand_m3' ? 3 : k === 'betriebsstunden' ? 0 : 1).format(v); };
      box.innerHTML = '<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center"><b>' + esc(f.title) + '</b><span class="btns" style="gap:6px">'
        + Object.keys(F).map(t => '<button class="btn' + (t === typ ? ' active' : '') + '" data-t="' + t + '" style="min-height:32px;padding:4px 10px">' + BTN[t] + '</button>').join('')
        + '</span></div>'
        + '<div data-ff style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px;align-items:end">'
        + f.fields.map(x => '<label style="flex:1 1 150px;min-width:130px;font-size:12px" class="muted">' + esc(x[1]) + (x[2] ? ' (' + esc(x[2]) + ')' : '') + '<input data-f="' + x[0] + '" type="text" ' + (x[3] === 'text' ? '' : 'inputmode="decimal" placeholder="' + ph(x[0]) + '"') + ' autocomplete="off" style="margin-top:2px"></label>').join('')
        + (typ === 'hinweis' ? '' : '') + '<label style="flex:2 1 200px;min-width:160px;font-size:12px" class="muted">Notiz (optional)<input data-f="notiz" type="text" maxlength="300" style="margin-top:2px"></label>'
        + '<label style="flex:1 1 190px;font-size:12px" class="muted" data-zl>Zeitpunkt: <b data-zt>jetzt</b> <a href="#" data-zch>ändern</a><input data-f="zeit" type="datetime-local" hidden style="margin-top:2px"></label>'
        + '<button class="btn active" data-save style="min-height:40px">Eintragen</button></div>'
        + '<div class="err" data-err></div>' + hint
        + '<div style="text-align:right;margin-top:2px"><a href="#" data-del class="muted" style="font-size:12px">letzten Eintrag löschen</a></div>';
      box.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { openForm = b.dataset.t === 'stand' ? null : b.dataset.t; entry(); });
      const zch = box.querySelector('[data-zch]'), zin = box.querySelector('[data-f="zeit"]');
      zch.onclick = e => { e.preventDefault(); zin.hidden = false; zin.value = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16); box.querySelector('[data-zt]').textContent = ''; zch.hidden = true; };
      const errEl = box.querySelector('[data-err]');
      const save = async () => {
        const body = { typ };
        box.querySelectorAll('[data-f]').forEach(i => { if (!i.hidden && i.value.trim() !== '') body[i.dataset.f] = i.value.trim(); });
        errEl.textContent = '';
        try {
          let r;
          try { r = await api.post('/api/zaehler/' + kind + '/add', body); }
          catch (e) {
            if (e.status !== 409 || !confirm(e.message)) throw e;            // Rueckfrage (z. B. Stand kleiner als zuletzt)
            r = await api.post('/api/zaehler/' + kind + '/add', Object.assign({ force: true }, body));
          }
          toast('Eingetragen'); openForm = null; await load(); return r;
        } catch (e) { errEl.textContent = e.message || 'Fehler'; }
      };
      box.querySelector('[data-save]').onclick = save;
      box.querySelectorAll('input[data-f]').forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') save(); }));
      box.querySelector('[data-del]').onclick = async e => {
        e.preventDefault();
        if (!confirm('Den letzten Eintrag der CSV wirklich löschen? (Sicherung: .bak neben der Datei)')) return;
        try { const r = await api.post('/api/zaehler/' + kind + '/delete_last', {}); toast('Gelöscht: ' + (r.deleted || '').slice(0, 60)); await load(); } catch (er) { toast(er.message || 'Fehler', true); }
      };
    }

    // ---------------------------------------------------------------- Plot
    function chips(){
      const box = root.querySelector('[data-chips]');
      if (!data || data.error) { box.innerHTML = ''; return; }
      let h = '', g = '';
      data.series.forEach(s => {
        if (s.group !== g){ g = s.group; h += '<span class="muted" style="font-size:12px;align-self:center;margin-left:6px">' + esc(g) + ':</span>'; }
        h += '<button class="btn' + (hidden.has(s.id) ? '' : ' active') + '" data-s="' + s.id + '" style="min-height:30px;padding:3px 9px;font-size:12px">' + esc(s.name) + '</button>';
      });
      box.innerHTML = h;
      box.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { hidden.has(b.dataset.s) ? hidden.delete(b.dataset.s) : hidden.add(b.dataset.s); store('zaehler.hide.' + kind, JSON.stringify([...hidden])); chips(); mk.set(data); });
    }
    function buildChart(d){
      if (!d || d.error) return Object.assign(baseOption(), { legend: { show: false } }, noData(d ? d.error : 'Lade …'));
      const vis = d.series.filter(s => !hidden.has(s.id) && (s.pts.length || s.fc.length));
      if (!vis.length) return Object.assign(baseOption(), { legend: { show: false } }, noData('Oben Werte zum Anzeigen wählen'));
      const units = []; vis.forEach(s => { if (!units.includes(s.unit)) units.push(s.unit); });
      const o = baseOption(), cols = [cssv('--c1'), cssv('--c2'), cssv('--c3'), cssv('--c4'), cssv('--c5'), cssv('--c6')];
      o.legend = Object.assign(o.legend, { type: 'scroll' });
      o.grid.top = 52; o.grid.bottom = 26; o.grid.right = units.length > 2 ? 110 : units.length > 1 ? 56 : 14;
      o.dataZoom = [{ type: 'inside', filterMode: 'none' }, { type: 'slider', height: 14, bottom: 0, filterMode: 'none' }];
      o.yAxis = units.slice(0, 3).map((u, i) => Object.assign({}, baseOption().yAxis, { name: u, position: i === 0 ? 'left' : 'right', offset: i === 2 ? 56 : 0, splitLine: i === 0 ? baseOption().yAxis.splitLine : { show: false }, scale: true }));
      o.series = []; o.color = cols;
      vis.forEach((s, i) => {
        const ax = Math.min(units.indexOf(s.unit), 2), col = cols[i % cols.length];
        o.series.push({ name: s.name, type: 'line', data: s.pts, yAxisIndex: ax, showSymbol: s.pts.length < 80, symbolSize: 5, lineStyle: { width: 2, color: col }, itemStyle: { color: col }, connectNulls: false,
          markLine: i === 0 ? { symbol: 'none', silent: true, lineStyle: { color: '#d33', type: 'dashed' }, label: { show: false }, data: [{ xAxis: d.now }] } : undefined });
        if (s.fc.length) o.series.push({ name: s.name + ' (Prognose)', type: 'scatter', data: s.fc, yAxisIndex: ax, symbolSize: 11, itemStyle: { color: 'transparent', borderColor: col, borderWidth: 2 }, z: 5 });
      });
      o.tooltip.trigger = 'axis';
      return deepMerge(o, ctx.opts.echarts || {});
    }

    // ---------------------------------------------------------------- Tabelle
    function table(){
      const tw = root.querySelector('[data-tw]');
      if (!data || data.error){ tw.innerHTML = ''; return; }
      const rows = data.rows.concat(data.forecast ? [data.forecast] : []);
      if (!rows.length){ tw.innerHTML = '<p class="muted" style="padding:10px;word-break:break-all">' + (data.exists ? 'Die Datei ist leer: ' : 'Datei nicht gefunden: ') + esc((data.dir || '') + '\\' + data.file) + (data.dir_exists === false ? '<br><b>Der Ordner existiert nicht.</b> Ordner in local_config.py prüfen (PATH_SYNC bzw. DASH_ZAEHLER_DIR).' : '') + '<br>Die CSV dorthin kopieren (liegt nicht im Repo) oder oben die erste Ablesung eintragen, dann wird sie angelegt.</p>'; return; }
      const cols = data.columns.filter(c => c.k === 'zeit' || c.k === 'art' || c.k === 'notiz' || rows.some(r => r[c.k] !== undefined && r[c.k] !== null && r[c.k] !== ''));
      let h = '<table class="t"><thead><tr>' + cols.map(c => '<th' + (c.k === 'zeit' ? ' style="left:0;z-index:2"' : '') + '>' + esc(c.label) + '</th>').join('') + '</tr></thead><tbody>';
      rows.forEach(r => {
        const ev = r.art === 'Preis' || r.art === 'Hinweis', wex = r.art === 'Zählerwechsel', fc = r.art === 'Prognose' || r.art === 'Tanken';
        const st = r.art === 'Prognose' ? 'font-style:italic;color:var(--accent)' : ev ? 'color:var(--mute)' : wex ? 'background:rgba(255,170,0,.12)' : r.art === 'Tanken' ? 'background:rgba(60,160,255,.12)' : '';
        h += '<tr style="' + st + '">' + cols.map(c => {
          let v = r[c.k];
          if (c.k === 'zeit') return '<td style="position:sticky;left:0;background:var(--panel)">' + (r.art === 'Prognose' ? 'jetzt' : fmtT(v)) + '</td>';
          if (c.k === 'notiz') return '<td style="white-space:normal;min-width:200px;max-width:520px;font-size:12px">' + esc(v || '') + '</td>';
          return '<td' + (typeof v === 'number' ? ' style="text-align:right"' : '') + '>' + fmtV(v, c) + '</td>';
        }).join('') + '</tr>';
      });
      tw.innerHTML = h + '</tbody></table>';
      tw.scrollTop = tw.scrollHeight - tw.clientHeight - (data.forecast ? 0 : 0);      // wie Excel: unten beginnen (neueste Zeilen)
    }

    // ---------------------------------------------------------------- Laden
    async function load(){
      if (dead) return;
      clearTimeout(timer);
      try {
        const d = await api.get('/api/zaehler/' + kind);
        if (dead || !d) return;
        data = d;
        if (hidden === null) { hidden = new Set(d.series.filter(s => !s.default).map(s => s.id)); }
        root.querySelector('[data-file]').textContent = d.file + ' · ' + d.n_events + ' Einträge' + (d.exists ? '' : ' (wird beim ersten Eintrag angelegt)');
      } catch (e) { data = { error: (e && e.message) || 'Keine Verbindung' }; }
      entry(); chips(); mk.set(data); table();
      timer = setTimeout(load, Math.max(30, ctx.opts.refresh_s || 300) * 1000);
    }
    hidden = loadHidden();
    skeleton(); load();
    return { destroy(){ dead = true; clearTimeout(timer); if (mk) mk.dispose(); } };
  },
};
