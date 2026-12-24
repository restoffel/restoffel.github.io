try { var t = localStorage.getItem('dash.theme'); if (t && t !== 'auto') document.documentElement.dataset.theme = t; } catch (e) { /* egal */ }
