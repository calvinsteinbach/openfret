// Offline nutzbar machen und Daten vor dem Aufräumen durch den Browser schützen.
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
