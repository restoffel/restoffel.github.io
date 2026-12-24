// Öffentlicher Besucherzähler (GoatCounter, ohne Cookies)
// Zeigt im Fußbereich: Aufrufe dieser Seite und Aufrufe der ganzen Website.
(function () {
    var BASE = 'https://restoffel.goatcounter.com/counter/';

    function zahl(wert) {
        if (wert === undefined || wert === null) return null;
        var n = parseInt(String(wert).replace(/[^0-9]/g, ''), 10);
        return isNaN(n) ? null : n;
    }

    function holen(pfad) {
        return fetch(BASE + pfad + '.json', { cache: 'no-store' })
            .then(function (r) { return r.ok ? r.json() : { count: 0 }; })
            .then(function (d) { return zahl(d.count); })
            .catch(function () { return null; });
    }

    function schoen(n) {
        return n.toLocaleString(window.T ? T('de-DE', 'en-GB') : 'de-DE');
    }

    function start() {
        var footer = document.querySelector('footer');
        if (!footer || !window.fetch) return;

        var box = document.createElement('p');
        box.className = 'besucher';
        box.setAttribute('data-fest', '');
        box.setAttribute('aria-live', 'polite');
        box.style.cssText = 'margin-top:6px;font-size:.85em;color:#99a;';
        footer.appendChild(box);

        var pfad = location.pathname || '/';
        Promise.all([holen(pfad), holen('TOTAL')]).then(function (w) {
            var seite = w[0], gesamt = w[1];
            if (seite === null && gesamt === null) { box.remove(); return; }
            var T = window.T || function (d) { return d; };
            function zeige() {
                var teile = [];
                if (seite !== null) teile.push('👁 ' + schoen(seite) + T(' Aufrufe dieser Seite', ' views of this page'));
                if (gesamt !== null) teile.push(schoen(gesamt) + T(' insgesamt', ' in total'));
                box.textContent = teile.join(' · ');
                box.title = T('Gezählt mit GoatCounter, ohne Cookies', 'Counted with GoatCounter, no cookies');
            }
            zeige();
            window.addEventListener('sprache', zeige);
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
})();
