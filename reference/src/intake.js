/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

// Open intake layer — baseline, rule-based, no network, no model.
//
// Clinics keep sending what they send today (a WhatsApp line, an email, a
// voice-note transcript, a handwritten note typed up). This turns that text,
// in Catalan, Spanish or English, into a draft Open Dental Prescription and —
// just as important — lists what is MISSING before a lab can start.
//
// It is deliberately transparent and deterministic so anyone can audit it.
// A language-model intake can implement the same contract:
//   parseIntake(text, { today }) → { prescription, found[], missing[], guesses[] }

import { expandRange, isFdiTooth, sortTeeth, sortTeethNumeric, UPPER, LOWER } from './fdi.js';

const VITA = ['A1', 'A2', 'A3', 'A3.5', 'A4', 'B1', 'B2', 'B3', 'B4', 'C1', 'C2', 'C3', 'C4', 'D2', 'D3', 'D4'];

/** Lowercase and remove accents, keeping string length stable for index reuse. */
function fold(s) {
  let out = '';
  for (const ch of s) {
    if (ch.length > 1) { out += ch; continue; } // emoji etc.: keep as-is (same UTF-16 length)
    const b = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    out += b.length === 1 ? b : ch;
  }
  return out;
}

/** Replace [start, end) with spaces so later passes ignore it but indices stay valid. */
function blank(work, start, end) {
  return work.slice(0, start) + ' '.repeat(end - start) + work.slice(end);
}

const WORK_TYPES = [
  ['bridge', /\b(pont|ponts|puente|puentes|bridge|bridges)\b/g],
  ['crown', /\b(corona|corones|coronas|crown|crowns|funda|fundes|fundas)\b/g],
  ['denture', /\b(protesis?\s+(completa|removible|parcial|total|mucosoportada)|dentadura|esqueletic|esqueletico|denture|overdenture|sobredentadura)\b/g],
  ['aligner', /\b(alineador|alineadors|alineadores|aligner|aligners)\b/g],
  ['splint', /\b(ferula|ferules|ferulas|splint|night ?guard|placa de descarrega|placa de descarga|protector nocturn)\b/g],
  ['customTray', /\b(cubetes?\s+ind\w*|cubetas?\s+individual\w*|custom trays?)\b/g],
  ['implantRestoration', /\b(pilar|pilars|pilares|abutment|abutments)\b/g],
];

const IMPLANT_RE = /\b(implant|implants|implante|implantes|implantosoportad\w*|implant-supported)\b/;

const BRANDS = [
  ['Straumann', /\bstraumann\b/i],
  ['Nobel Biocare', /\bnobel\b/i],
  ['MIS', /\bmis\s+(?=c1|seven|v3|lance|implant)|\bimplante?s?\s+mis\b/i],
  ['Zimmer Biomet', /\b(zimmer|biomet|3i)\b/i],
  ['BioHorizons', /\bbiohorizons\b/i],
  ['Osstem', /\bosstem\b/i],
  ['Neodent', /\bneodent\b/i],
  ['Klockner', /\bkl[oö]ckner\b/i],
  ['Ticare (Mozo-Grau)', /\b(ticare|mozo.?grau)\b/i],
  ['Galimplant', /\bgalimplant\b/i],
  ['Phibo', /\bphibo\b/i],
  ['Avinent', /\bavinent\b/i],
  ['Microdent', /\bmicrodent\b/i],
  ['Ziacom', /\bziacom\b/i],
  ['BTI', /\bbti\b/i],
  ['Dentsply Sirona (Astra Tech)', /\b(astra|dentsply)\b/i],
  ['Megagen', /\bmegagen\b/i],
  ['Dentium', /\bdentium\b/i],
  ['Bredent', /\bbredent\b/i],
  ['Sweden & Martina', /\bsweden\s*(&|and|y|i)?\s*martina\b/i],
  ['Alpha-Bio', /\balpha.?bio\b/i],
];

const MODEL_STOP = new Set(['de', 'del', 'sobre', 'a', 'al', 'i', 'y', 'and', 'on', 'with', 'amb', 'con', 'color', 'colour', 'shade', 'per', 'para', 'for', 'implant', 'implants', 'implante', 'implantes', 'cargolat', 'cargolada', 'atornillado', 'atornillada', 'cimentat', 'cimentado', 'zirconi', 'zirconio', 'zirconia', 'urgent', 'urgente']);

const MATERIALS = [
  ['PFM (porcelain fused to metal)', /\b(metall?.?ceram\w*|ceramo.?metal\w*|pfm)\b/],
  ['zirconia', /\b(zirconi\w*|circoni\w*|zirkon\w*)\b/],
  ['lithium disilicate', /\b(disilicat\w*|e\.?max)\b/],
  ['PMMA', /\bpmma\b/],
  ['metal (CoCr)', /\b(cromo.?cobalt\w*|crco|cocr)\b/],
  ['metal', /\b(metall|metal)\b/],
];

const MONTHS = {
  gener: 1, enero: 1, january: 1, jan: 1, febrer: 2, febrero: 2, february: 2, feb: 2, marc: 3, marzo: 3, march: 3, mar: 3,
  abril: 4, april: 4, apr: 4, maig: 5, mayo: 5, may: 5, juny: 6, junio: 6, june: 6, jun: 6, juliol: 7, julio: 7, july: 7, jul: 7,
  agost: 8, agosto: 8, august: 8, aug: 8, setembre: 9, septiembre: 9, setiembre: 9, september: 9, sep: 9, sept: 9,
  octubre: 10, october: 10, oct: 10, novembre: 11, noviembre: 11, november: 11, nov: 11, desembre: 12, diciembre: 12, december: 12, dec: 12,
};
const MONTH_ALT = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|');

const pad = (n) => String(n).padStart(2, '0');
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function makeDate(day, month, year, today) {
  const d = Number(day);
  const m = Number(month);
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
  let y = year ? Number(year) : today.getFullYear();
  if (y < 100) y += 2000;
  let date = new Date(y, m - 1, d);
  if (date.getMonth() !== m - 1) return null;
  if (!year && date < new Date(today.getFullYear(), today.getMonth(), today.getDate())) date = new Date(y + 1, m - 1, d);
  return date;
}

function findDates(f, today) {
  const out = [];
  const push = (date, m) => { if (date) out.push({ date, start: m.index, end: m.index + m[0].length }); };
  for (const m of f.matchAll(/\b(20\d\d)-(\d{1,2})-(\d{1,2})\b/g)) push(makeDate(m[3], m[2], m[1], today), m);
  for (const m of f.matchAll(/\b(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?\b/g)) {
    if (m[0].includes('.') && !m[3]) continue; // "4.1" is a diameter, not a date
    push(makeDate(m[1], m[2], m[3], today), m);
  }
  for (const m of f.matchAll(new RegExp(`\\b(\\d{1,2})\\s+(?:de\\s+|d')?(${MONTH_ALT})\\b(?:\\s+(?:de\\s+)?(20\\d\\d))?`, 'g'))) push(makeDate(m[1], MONTHS[m[2]], m[3], today), m);
  for (const m of f.matchAll(new RegExp(`\\b(${MONTH_ALT})\\s+(\\d{1,2})\\b(?:,?\\s+(20\\d\\d))?`, 'g'))) push(makeDate(m[2], MONTHS[m[1]], m[3], today), m);
  for (const m of f.matchAll(/\b(?:per al|per el|pel|para el|para|entrega|due|by|fecha|data|dia)\s+(\d{1,2})-(\d{1,2})\b/g)) push(makeDate(m[1], m[2], null, today), m);
  for (const m of f.matchAll(/\b(?:en|in|d'aqui a|dins de|dentro de)\s+(\d{1,2})\s+(dies|dias|days)\b/g)) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + Number(m[1]));
    push(d, m);
  }
  return out;
}

/**
 * @param {string} text  free text as received from the clinic
 * @param {{today?: Date}} [opts]
 */
export function parseIntake(text, { today = new Date() } = {}) {
  const original = String(text ?? '');
  const f = fold(original);
  let work = f;
  const found = [];
  const guesses = [];
  const missing = [];
  const c = {};
  const dentist = {};

  // 1. Dates (due date = the latest one mentioned).
  const dates = findDates(f, today);
  for (const d of dates) work = blank(work, d.start, d.end);
  if (dates.length) {
    const due = dates.reduce((a, b) => (b.date > a.date ? b : a));
    c.dueDate = isoDate(due.date);
    found.push({ field: 'case.dueDate', value: c.dueDate });
  }

  // 2. Licence number of the prescriber ("Nº Col. 12345", "colegiado 12345").
  const lic = /\b(?:n[o°º]?\s*\.?\s*)?(?:col\.?|colegiad[oa]|col\.legiat|col·legiat|collegiat)\s*(?:n[o°º]\.?\s*)?[:#]?\s*(\d{3,8})\b/.exec(work);
  if (lic) {
    dentist.licenseNumber = lic[1];
    found.push({ field: 'dentist.licenseNumber', value: lic[1] });
    work = blank(work, lic.index, lic.index + lic[0].length);
  }

  // 3. Implant dimensions (before teeth, so "4.1 x 10" or "11,5 mm" are not read as teeth).
  const dims = {};
  const dx = /\b([3-6](?:[.,]\d{1,2})?)\s*[x×]\s*(\d{1,2}(?:[.,]\d)?)\s*(?:mm)?/.exec(f);
  if (dx) { dims.diameter = `${dx[1].replace(',', '.')} mm`; dims.length = `${dx[2].replace(',', '.')} mm`; work = blank(work, dx.index, dx.index + dx[0].length); }
  const dd = /(?:ø|diam\w*\.?|\bd)\s*([3-6](?:[.,]\d{1,2})?)\b/.exec(f);
  if (!dims.diameter && dd) { dims.diameter = `${dd[1].replace(',', '.')} mm`; work = blank(work, dd.index, dd.index + dd[0].length); }
  const dl = /\b(?:l|long\w*|length)\.?\s*(\d{1,2}(?:[.,]\d)?)\s*mm\b/.exec(f);
  if (!dims.length && dl) { dims.length = `${dl[1].replace(',', '.')} mm`; work = blank(work, dl.index, dl.index + dl[0].length); }
  for (const m of work.matchAll(/\b\d+(?:[.,]\d+)?\s*(?:mm|cm|anys|anos|years|dies|dias|days|hores|horas|hours|min|eur|€|%)/g)) work = blank(work, m.index, m.index + m[0].length);

  // 4. Shade (Vita classical): uppercase "A2" anywhere, lowercase only after a colour word.
  const zones = {};
  const loose = [];
  for (const m of original.matchAll(/\b([A-Da-d])([1-4])(?:[.,](5))?(?![.,]?\d)/g)) {
    const code = `${m[1].toUpperCase()}${m[2]}${m[3] ? '.5' : ''}`;
    if (!VITA.includes(code)) continue;
    const before = f.slice(Math.max(0, m.index - 18), m.index);
    if (m[1] === m[1].toLowerCase() && !/(color|colour|shade|tono|vita|to)\W*$/.test(before)) continue;
    work = blank(work, m.index, m.index + m[0].length);
    const around = f.slice(Math.max(0, m.index - 18), Math.min(f.length, m.index + m[0].length + 18));
    const zone = /cervical|coll\b|cuello|gingival/.test(around) ? 'cervical'
      : /incisal|vora|borde|edge/.test(around) ? 'incisal'
        : /\b(mig|mitj|medio|middle|body|cos|cuerpo|central)\b/.test(around) ? 'middle' : null;
    if (zone && !zones[zone]) zones[zone] = code; else loose.push(code);
  }
  for (const code of loose) for (const z of ['cervical', 'middle', 'incisal']) if (!zones[z]) zones[z] = code;
  if (Object.keys(zones).length) {
    c.shade = { guide: 'vitaClassical', zones: { cervical: zones.cervical, middle: zones.middle, incisal: zones.incisal } };
    found.push({ field: 'case.shade', value: [zones.cervical, zones.middle, zones.incisal].join(' / ') });
  }

  // 5. Work type (the first one mentioned wins).
  let first = null;
  for (const [type, re] of WORK_TYPES) {
    re.lastIndex = 0;
    const m = re.exec(f);
    if (m && (!first || m.index < first.index)) first = { type, index: m.index };
  }
  const implantsMentioned = IMPLANT_RE.test(f);
  if (!first && implantsMentioned) first = { type: 'implantRestoration' };
  if (first) { c.workType = first.type; found.push({ field: 'case.workType', value: first.type }); }

  // 6. Teeth: ranges ("de 13 a 15", "13-15", "from 13 to 15"), then single teeth.
  let teeth = [];
  for (const m of work.matchAll(/\b([1-4][1-8])\s*(?:-|–|—|\ba\b|\bal\b|fins\s+al?|hasta(?:\s+el)?|\bto\b|through|thru)\s*([1-4][1-8])\b/g)) {
    const r = expandRange(Number(m[1]), Number(m[2]));
    teeth.push(...(r ?? [Number(m[1]), Number(m[2])]));
    work = blank(work, m.index, m.index + m[0].length);
  }
  for (const m of work.matchAll(/\b([1-4][1-8])\b/g)) teeth.push(Number(m[1]));
  if (!teeth.length && ['denture', 'aligner', 'splint', 'customTray'].includes(c.workType)) {
    const up = /\b(superior|upper|maxil\w*|dalt|arriba)\b/.test(f);
    const low = /\b(inferior|lower|mandibul\w*|baix|abajo)\b/.test(f);
    const both = /\b(ambdues|ambas|both|bimaxil\w*)\b/.test(f);
    if (both || (up && low)) teeth = [...UPPER, ...LOWER];
    else if (up) teeth = [...UPPER];
    else if (low) teeth = [...LOWER];
  }
  teeth = sortTeeth(teeth.filter(isFdiTooth)); // chart order, used for the bridge-ends guess below
  if (teeth.length) { c.teeth = sortTeethNumeric(teeth); found.push({ field: 'case.teeth', value: c.teeth.join(', ') }); }

  // 7. Material.
  for (const [name, re] of MATERIALS) {
    if (re.test(f)) { c.material = { substructure: name }; found.push({ field: 'case.material.substructure', value: name }); break; }
  }
  if (/\b(monolitic\w*|monolitico|monolithic)\b/.test(f)) { c.material = { ...(c.material ?? {}), veneering: 'none (monolithic)' }; found.push({ field: 'case.material.veneering', value: 'none (monolithic)' }); }
  else if (/\b(feldspat\w*|estratifica\w*|layered|recobriment|recubrimiento)\b/.test(f)) { c.material = { ...(c.material ?? {}), veneering: 'feldspathic porcelain' }; found.push({ field: 'case.material.veneering', value: 'feldspathic porcelain' }); }
  if (c.material && !c.material.substructure) delete c.material; // veneering alone is not enough

  // 8. Implants.
  const retention = /\b(cargola\w*|atornilla\w*|screw.?retained)\b/.test(f) ? 'screwRetained'
    : /\b(cimenta\w*|cement.?retained)\b/.test(f) ? 'cementRetained' : undefined;
  let system;
  let model;
  for (const [name, re] of BRANDS) {
    const m = re.exec(original);
    if (!m) continue;
    system = name;
    const after = original.slice(m.index + m[0].length).match(/^\s+([A-Za-z][\w-]*)(?:\s+([A-Za-z][\w-]*))?/);
    if (after) {
      const words = [after[1], after[2]].filter((w) => w && !MODEL_STOP.has(fold(w)));
      if (words.length && (/[A-Z]{2,}|\d/.test(words.join(' ')) || /active|level|seven|replace|parallel|tissue/i.test(words.join(' ')))) model = words.join(' ');
    }
    break;
  }
  if (implantsMentioned || system) {
    let positions = [];
    if (c.workType === 'bridge' && teeth.length >= 2) {
      positions = sortTeethNumeric([teeth[0], teeth[teeth.length - 1]]);
      guesses.push({ field: 'case.implants', reason: 'bridgeEnds', value: positions.join(', ') });
    } else if (['crown', 'implantRestoration'].includes(c.workType) && teeth.length) {
      positions = sortTeethNumeric(teeth);
    }
    c.implants = positions.map((tooth) => ({
      tooth,
      ...(system ? { system } : {}),
      ...(model ? { model } : {}),
      ...(dims.diameter ? { diameter: dims.diameter } : {}),
      ...(dims.length ? { length: dims.length } : {}),
      ...(retention ? { retention } : {}),
    }));
    found.push({ field: 'case.implants', value: [system, model, dims.diameter, dims.length, retention].filter(Boolean).join(' · ') || '✓' });
    if (!system) missing.push('implantSystem');
    if (!model) missing.push('implantModel');
    if (!positions.length) missing.push('implantPositions');
  }

  // 9. Priority.
  if (/\b(urgent|urgente|asap|corre prisa|cuanto antes|com mes aviat millor|as soon as possible)\b/.test(f)) {
    c.priority = 'urgent';
    found.push({ field: 'case.priority', value: 'urgent' });
  }

  // 10. What a lab still needs.
  if (!c.workType) missing.unshift('workType');
  if (!c.teeth) missing.push('teeth');
  if (!c.dueDate) missing.push('dueDate');
  if (['bridge', 'crown', 'implantRestoration'].includes(c.workType)) {
    if (!c.shade) missing.push('shade');
    if (!c.material) missing.push('material');
  }

  c.notes = original.trim();
  return {
    prescription: { case: c, ...(Object.keys(dentist).length ? { dentist } : {}) },
    implantsMentioned: Boolean(implantsMentioned || system),
    found,
    missing,
    guesses,
  };
}
