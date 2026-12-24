export async function forecastPeak(api){
  try {
    const f = await api.get('/api/forecast?hours=48');
    if (!f.v.length) return 'keine Prognose';
    const i = f.v.indexOf(Math.max(...f.v));
    return 'Prognose-Spitze ' + Math.round(f.v[i]) + ' W um ' + new Date(f.ts[i] * 1000).toLocaleString('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  } catch (e) { return 'Prognose nicht verfügbar'; }
}
