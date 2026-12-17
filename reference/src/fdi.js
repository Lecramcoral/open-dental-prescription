/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

// FDI two-digit tooth notation (ISO 3950), permanent dentition.
// Arches are listed the way a dental chart shows them: from the patient's
// right (quadrants 1 and 4) to the patient's left (quadrants 2 and 3).

export const UPPER = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
export const LOWER = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];
export const ALL_TEETH = [...UPPER, ...LOWER];

export function isFdiTooth(n) {
  return Number.isInteger(n) && ALL_TEETH.includes(n);
}

export function archOf(n) {
  if (UPPER.includes(n)) return 'upper';
  if (LOWER.includes(n)) return 'lower';
  return null;
}

/** Teeth between a and b (inclusive) along the arch, e.g. 13→15 or 12→22. */
export function expandRange(a, b) {
  const arch = archOf(a);
  if (!arch || arch !== archOf(b)) return null;
  const row = arch === 'upper' ? UPPER : LOWER;
  const i = row.indexOf(a);
  const j = row.indexOf(b);
  return row.slice(Math.min(i, j), Math.max(i, j) + 1);
}

/** Sort teeth in chart order (upper arch first, right to left). */
export function sortTeeth(teeth) {
  return [...new Set(teeth)].filter(isFdiTooth).sort((x, y) => ALL_TEETH.indexOf(x) - ALL_TEETH.indexOf(y));
}

/** Sort the way people write them: by quadrant, then tooth (13, 14, 15, 21…). */
export function sortTeethNumeric(teeth) {
  return [...new Set(teeth)].filter(isFdiTooth).sort((x, y) => x - y);
}

/** True when all teeth sit in one arch with no gap (what a bridge needs). */
export function isContiguous(teeth) {
  const sorted = sortTeeth(teeth);
  if (sorted.length === 0) return false;
  const arch = archOf(sorted[0]);
  if (!sorted.every((t) => archOf(t) === arch)) return false;
  const row = arch === 'upper' ? UPPER : LOWER;
  const idx = sorted.map((t) => row.indexOf(t));
  return idx.every((v, k) => k === 0 || v === idx[k - 1] + 1);
}

/** Compact display: [13,14,15,21] → "13–15, 21". */
export function formatTeeth(teeth) {
  const sorted = sortTeeth(teeth);
  const runs = [];
  for (const t of sorted) {
    const last = runs[runs.length - 1];
    if (last && archOf(t) === archOf(last.end)) {
      const row = archOf(t) === 'upper' ? UPPER : LOWER;
      if (row.indexOf(t) === row.indexOf(last.end) + 1) { last.end = t; continue; }
    }
    runs.push({ start: t, end: t });
  }
  const label = (r) => {
    if (r.start === r.end) return String(r.start);
    const sameQuadrant = Math.floor(r.start / 10) === Math.floor(r.end / 10);
    const [a, b] = sameQuadrant ? [Math.min(r.start, r.end), Math.max(r.start, r.end)] : [r.start, r.end];
    return `${a}–${b}`;
  };
  const min = (r) => Math.min(r.start, r.end);
  return runs.sort((a, b) => min(a) - min(b)).map(label).join(', ');
}

const TOOTH_NAMES = {
  en: {
    type: ['', 'central incisor', 'lateral incisor', 'canine', 'first premolar', 'second premolar', 'first molar', 'second molar', 'third molar'],
    quadrant: ['', 'upper right', 'upper left', 'lower left', 'lower right'],
    pattern: (q, t) => `${q} ${t}`,
  },
  ca: {
    type: ['', 'incisiu central', 'incisiu lateral', 'caní', 'primer premolar', 'segon premolar', 'primer molar', 'segon molar', 'tercer molar'],
    quadrant: ['', 'superior dret', 'superior esquerre', 'inferior esquerre', 'inferior dret'],
    pattern: (q, t) => `${t} ${q}`,
  },
  es: {
    type: ['', 'incisivo central', 'incisivo lateral', 'canino', 'primer premolar', 'segundo premolar', 'primer molar', 'segundo molar', 'tercer molar'],
    quadrant: ['', 'superior derecho', 'superior izquierdo', 'inferior izquierdo', 'inferior derecho'],
    pattern: (q, t) => `${t} ${q}`,
  },
};

/** Plain-language tooth name for patients, e.g. 13 → "upper right canine". */
export function toothName(n, lang = 'en') {
  if (!isFdiTooth(n)) return String(n);
  const d = TOOTH_NAMES[lang] || TOOTH_NAMES.en;
  return d.pattern(d.quadrant[Math.floor(n / 10)], d.type[n % 10]);
}
