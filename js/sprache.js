// Deutsch/Englisch-Umschaltung für alle Seiten.
// Die Seiten sind auf Deutsch geschrieben. js/englisch.js enthält zu jedem deutschen Text die englische Fassung
// (Schlüssel = Inhalt des Elements, Leerraum zusammengefasst). Fehlt ein Text dort, bleibt er deutsch stehen.
// Wahl: ?lang=en in der Adresse > gemerkte Wahl > Browsersprache. In Skripten: T('deutsch', 'english') und das Ereignis "sprache".
(function () {
    var KEY = 'restoffel.sprache';
    var BLOCK = 'h1,h2,h3,h4,p,li,a,button,label,option,summary,figcaption,td,th,span,strong,b,small,div,text';
    var ATTR = ['title', 'placeholder', 'aria-label', 'alt'];
    function norm(s) { return s.replace(/\s+/g, ' ').trim(); }
    function start() {
        var q = /[?&]lang=(de|en)\b/.exec(location.search);
        if (q) { merke(q[1]); return q[1]; }
        try { var g = localStorage.getItem(KEY); if (g === 'de' || g === 'en') return g; } catch (e) { /* ohne Speicher */ }
        return /^de\b/i.test(navigator.language || 'de') ? 'de' : 'en';
    }
    function merke(s) { try { localStorage.setItem(KEY, s); } catch (e) { /* ohne Speicher */ } }
    var jetzt = start();
    window.Sprache = { get aktuell() { return jetzt; }, setze: setze, norm: norm, BLOCK: BLOCK, ATTR: ATTR, uebersetze: uebersetze };
    window.T = function (de, en) { return jetzt === 'en' && en !== undefined ? en : de; };
    document.documentElement.lang = jetzt;

    function uebersetze(wurzel) {
        var EN = window.EN || {}, en = jetzt === 'en';
        (wurzel || document.body).querySelectorAll(BLOCK).forEach(function (el) {
            if (!el.isConnected || el.closest('[data-fest]')) return;
            if (el._de !== undefined) { if (!en && el._en) { el.innerHTML = el._de; el._en = false; } else if (en && !el._en) { el.innerHTML = EN[norm(el._de)]; el._en = true; } return; }
            if (!en) return;
            var k = norm(el.innerHTML);
            if (k && Object.prototype.hasOwnProperty.call(EN, k)) { el._de = el.innerHTML; el.innerHTML = EN[k]; el._en = true; }
        });
        ATTR.forEach(function (a) {
            (wurzel || document.body).querySelectorAll('[' + a + ']').forEach(function (el) {
                var m = el._attr || (el._attr = {});
                if (m[a] === undefined) m[a] = el.getAttribute(a);
                var k = norm(m[a]); if (Object.prototype.hasOwnProperty.call(EN, k)) el.setAttribute(a, en ? EN[k] : m[a]);
            });
        });
        if (window._titelDe === undefined) window._titelDe = document.title;
        document.title = en ? (EN[norm(window._titelDe)] || window._titelDe) : window._titelDe;
    }
    function knopf() {
        var b = document.querySelector('.sprachknopf'); if (!b) return;
        b.querySelectorAll('button').forEach(function (x) { var an = x.lang === jetzt; x.classList.toggle('an', an); x.setAttribute('aria-pressed', an); });
    }
    function setze(s) {
        if (s === jetzt) return;
        jetzt = s; merke(s); document.documentElement.lang = s; uebersetze(); knopf();
        document.querySelectorAll('iframe[src*="solar-demo/"]').forEach(function (f) { f.src = f.src.split('?')[0] + '?lang=' + s; });
        window.dispatchEvent(new CustomEvent('sprache', { detail: s }));
    }
    function los() {
        if (!document.querySelector('.sprachknopf')) {
            var d = document.createElement('div'); d.className = 'sprachknopf'; d.setAttribute('role', 'group'); d.setAttribute('aria-label', 'Sprache / Language'); d.setAttribute('data-fest', '');
            d.innerHTML = '<button type="button" lang="de" title="Deutsch">DE</button><button type="button" lang="en" title="English">EN</button>';
            d.addEventListener('click', function (e) { if (e.target.lang) setze(e.target.lang); });
            (document.querySelector('.main-content') || document.body).appendChild(d);
        }
        uebersetze(); knopf();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(los); }); else los();       // nach der Navigation
})();
