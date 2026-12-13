// Kleine reine Hilfen (ohne Browser-Zugriff): Zahlen, Zeit, Text.
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// 65 s -> "1:05"
export const fmtTime = s => !isFinite(s) ? '0:00' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
// Text für HTML maskieren
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
