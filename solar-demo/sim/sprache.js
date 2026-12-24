// Sprache der Demo. Die Oberfläche ist das deutsche Original; auf Englisch übersetzt dieses Skript alle sichtbaren Texte beim Anzeigen
// (auch die Beschriftungen der Diagramme). Wörterliste: englisch.js
(function () {
  'use strict';
  let s = null; const q = /[?&]lang=(de|en)\b/.exec(location.search);
  try { if (q) localStorage.setItem('restoffel.sprache', q[1]); s = q ? q[1] : localStorage.getItem('restoffel.sprache'); } catch (e) { s = q && q[1]; }
  const en = (s || (/^de\b/i.test(navigator.language || 'de') ? 'de' : 'en')) === 'en';
  window.T = (d, e) => en && e !== undefined ? e : d; window.demoEnglisch = en; if (!en) return;
  document.documentElement.lang = 'en';
  const D = window.EN_DEMO, cache = new Map(), fehlt = window.__fehlt = new Set();
  // Zahlen und Datumsangaben englisch
  const nf = Intl.NumberFormat; const NF = function (l, o) { return new nf(l === 'de-DE' ? 'en-GB' : l, o); }; NF.prototype = nf.prototype; NF.supportedLocalesOf = nf.supportedLocalesOf; Intl.NumberFormat = NF;
  [[Date, 'toLocaleString'], [Date, 'toLocaleDateString'], [Date, 'toLocaleTimeString'], [Number, 'toLocaleString']].forEach(([K, m]) => { const o = K.prototype[m]; K.prototype[m] = function (l, x) { return o.call(this, l === 'de-DE' ? 'en-GB' : l, x); }; });
  const teil = k => { let r = D.texte[k]; if (r !== undefined) return r; r = k; D.muster.forEach(m => { r = r.replace(m[0], m[1]); }); return r === k ? null : r; };
  function u(t) {
    if (t.includes('\n') && t.trim().includes('\n') && /[=\[]|\d\d:\d\d:\d\d/.test(t)) return t.split('\n').map(z => { D.muster.forEach(m => { z = z.replace(m[0], m[1]); }); return z; }).join('\n');
    const k = t.replace(/\s+/g, ' ').trim(); if (!k || !/[A-Za-zÄÖÜäöü]{2}|^\d+ T$/.test(k)) return t; let r = cache.get(k);
    if (r === undefined) {
      r = teil(k); const x = r === null ? k : r; if (D.texte[k] === undefined && x.includes(' · ')) { const y = x.split(' · ').map(q => teil(q) || q).join(' · '); r = y === k ? null : y; }
      if (r === null && !/^[\w.\\:-]+$/.test(k)) fehlt.add(k); cache.set(k, r); if (cache.size > 6000) cache.clear();
    }
    return r === null ? t : t.replace(/^(\s*)[\s\S]*?(\s*)$/, (_, a, b) => a + r + b);
  }
  window.demoText = u;
  const ATTR = ['title', 'placeholder', 'aria-label', 'alt'];
  function knoten(n) {
    if (n.nodeType === 3) { const p = n.parentNode; if (!p || /^(SCRIPT|STYLE|TEXTAREA)$/.test(p.nodeName)) return; const x = u(n.nodeValue); if (x !== n.nodeValue) n.nodeValue = x; return; }
    if (n.nodeType !== 1 || /^(SCRIPT|STYLE)$/.test(n.nodeName)) return; ATTR.forEach(a => { if (n.hasAttribute(a)) { const v = n.getAttribute(a), x = u(v); if (x !== v) n.setAttribute(a, x); } }); for (let c = n.firstChild; c; c = c.nextSibling) knoten(c);
  }
  const mo = new MutationObserver(l => { l.forEach(m => { if (m.type === 'characterData') knoten(m.target); else if (m.type === 'attributes') { const v = m.target.getAttribute(m.attributeName), x = v && u(v); if (x && x !== v) m.target.setAttribute(m.attributeName, x); } else m.addedNodes.forEach(knoten); }); mo.takeRecords(); });
  mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR });
  document.addEventListener('DOMContentLoaded', () => { knoten(document.body); document.title = u(document.title); });
  ['alert', 'confirm', 'prompt'].forEach(f => { const o = window[f].bind(window); window[f] = (t, d) => o(String(t).split('\n').map(u).join('\n'), d); });
})();
