// Nebel, Sternhaufen, Galaxien (OpenNGC)
import { vec } from './astro.js';
export const dso = [];
const T = { g: 'Galaxie', o: 'Offener Sternhaufen', k: 'Kugelsternhaufen', p: 'Planetarischer Nebel', n: 'Leuchtender Gasnebel', r: 'Reflexionsnebel', s: 'Supernova-Überrest', d: 'Dunkelwolke' };
export function initDso(rows) { dso.length = 0; for (const [id, alt, de, en, t, ra, dec, mag, a, b, pa] of rows) dso.push({ id, alt, name: de, en, t, type: T[t], ra, dec, mag, a: a || 0, b: b || a || 0, pa, v: vec(ra, dec) }); }
export const byId = id => dso.find(d => d.id === id);
export const title = d => d.name || d.id.replace(/^(NGC|IC)(\d)/, '$1 $2');
export const desig = d => [d.name ? d.id : '', d.alt.replace(/^(NGC|IC)/, '$1 ')].filter(Boolean).join(', ').replace(/\b(NGC|IC)(\d)/, '$1 $2');
/** Flächenobjekte brauchen mehr Licht, als ihre Gesamthelligkeit vermuten lässt */
export function dsoGear(d) {
  if (d.t === 'd') return 'Als dunkle Stelle in der Milchstraße, nur bei sehr dunklem Himmel';
  if (d.mag === null) return 'Nur mit Teleskop oder auf lang belichteten Fotos'; const e = d.mag + (d.t === 'o' ? 0 : d.a > 40 ? 1.2 : d.a > 10 ? .7 : .3) + (d.t === 'g' && d.a > 10 && d.mag > 4 ? .8 : 0);
  if (['M17', 'NGC253'].includes(d.id)) return 'Mit einem Fernglas bei dunklem Himmel'; // hell in der Mitte, trotz großer Fläche leicht
  if (['n', 'r', 's'].includes(d.t) && d.mag > 4.8) return 'Schwierig: Teleskop oder Foto bei dunklem Himmel';
  return e <= 3.6 ? 'Mit bloßem Auge, am schönsten im Fernglas' : e <= 5.3 ? 'Mit bloßem Auge nur bei dunklem Himmel, gut im Fernglas' : e <= 8.45 ? 'Mit einem Fernglas bei dunklem Himmel' : 'Nur mit einem Teleskop';
}
/** Schaustücke, nach Eindruck sortiert */
export const BEST = ['M45', 'M31', 'M42', 'NGC5139', 'NGC3372', 'ESO56-115', 'M44', 'NGC869', 'C41', 'M13', 'M8', 'M7', 'NGC104', 'M22', 'M11', 'M27', 'M35', 'NGC292', 'M57', 'M81', 'M3', 'M5', 'M41', 'M37', 'M51', 'M17', 'M33', 'M6'];
