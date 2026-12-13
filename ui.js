// Gemeinsame Bausteine der Oberfläche. Die Umsetzung liegt in src/ui (über bundle/core.js); hier wird sie an die Ablage angeschlossen.
import { useSettings } from './bundle/core.js?v=110';
import { settings } from './store.js?v=110';

useSettings(settings);
// $ liefert wie bisher null, wenn ein Element fehlt (die noch nicht umgestellten Ansichten prüfen das selbst)
export { $opt as $, $$, ACCENTS, I, INST, S, applyTheme, clamp, download, esc, fmtTime, hue, isIOS, keepAwake, leave, main, nav, onLeave, own, pick, reloadSettings, route, save, setRoute, setTop, sheet, toast } from './bundle/core.js?v=110';
