// Offline nutzbar machen und Daten vor dem Aufräumen durch den Browser schützen.
if ('serviceWorker' in navigator) {
  // Neue Version: die App bietet das Neuladen an (kein Neuladen mitten im Start)
  const had = !!navigator.serviceWorker.controller; let told = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !told) { told = true; setTimeout(() => window.dispatchEvent(new Event('of-update')), 3000); } });
  navigator.serviceWorker.register('./sw.js').then(r => r.update()).catch(() => {});
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
