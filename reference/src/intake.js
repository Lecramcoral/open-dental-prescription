/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

// Open intake layer — baseline, rule-based, no network, no model.
//
// Clinics keep sending what they send today (a WhatsApp line, an email, a
// voice-note transcript, a handwritten note typed up). This turns that text,
// in Catalan, Spanish or English, into a draft Open Dental Prescription and —
// just as important — lists what is MISSING before a lab can start.
// It recognises every custom-made device type of the format and, separately,
// medication lines (whose patient copy must then be linked to the official
// prescription).
//
// It is deliberately transparent and deterministic so anyone can audit it.
// A language-model intake can implement the same contract:
//   parseIntake(text, { today }) → { prescription, found[], missing[], guesses[] }

import { expandRange, isFdiTooth, sortTeeth, sortTeethNumeric } from './fdi.js';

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

// Order matters only for ties (same position): more specific phrases first.
const WORK_TYPES = [
  ['surgicalGuide', /\b(guia quirurgica|guies quirurgiques|guias quirurgicas|ferula quirurgica|ferules quirurgiques|surgical guides?|implant guides?)\b/g],
  ['bleachingTray', /\b(ferul\w* de blanque\w*|cubet\w* de blanque\w*|bleaching trays?|blanquejament|blanqueamiento)\b/g],
  ['sleepApneaDevice', /\b(apnea|apnees|apneas|roncopat\w*|antironc\w*|antironquid\w*|avancament mandibular|avance mandibular|mandibular advancement|dam|mad)\b/g],
  ['retainer', /\b(retenidor\w*|retenedor\w*|retainers?|ferula de contencio|ferula de contencion|essix)\b/g],
  ['sportsGuard', /\b(protector\w* (bucal|bucals|bucales|esportiu|esportius|deportivo|deportivos|dental)|mouth ?guards?|sports? guards?)\b/g],
  ['splint', /\b(ferula|ferules|ferulas|splints?|night ?guards?|placa de descarrega|placa de descarga|protector nocturn\w*)\b/g],
  ['partialDenture', /\b(esqueletic\w*|esqueletico\w*|protesis? parcial\w*|parcial removible|removible parcial|partial dentures?|cast partial)\b/g],
  ['denture', /\b(protesis? (completa|completes|completas|total|totals|totales|removible|removibles|mucosoportada)|dentadura\w*|complete dentures?|full dentures?|dentures?|overdentures?|sobredentadura\w*)\b/g],
  ['aligner', /\b(alineador|alineadors|alineadores|aligner|aligners)\b/g],
  ['orthodonticAppliance', /\b(aparell\w* d'?ortodoncia|aparato\w* de ortodoncia|aparell removible|aparato removible|expansor\w*|disjuntor\w*|hyrax|quad.?helix|orthodontic appliances?|expanders?)\b/g],
  ['customTray', /\b(cubetes?\s+ind\w*|cubetas?\s+individual\w*|custom trays?)\b/g],
  ['inlayOnlay', /\b(incrustaci\w*|inlays?|onlays?|overlays?)\b/g],
  ['veneer', /\b(carill\w*|faceta|facetes|facetas|veneers?)\b/g],
  ['postAndCore', /\b(perno|pernos|espiga|espigues|espigas|munon colado|nucli colat|post and core|post-and-core)\b/g],
  ['bridge', /\b(pont|ponts|puente|puentes|bridge|bridges)\b/g],
  ['crown', /\b(corona|corones|coronas|crown|crowns|funda|fundes|fundas)\b/g],
  ['diagnosticWaxUp', /\b(encerat\w*|encerado\w*|wax.?ups?|mock.?ups?)\b/g],
  ['studyModel', /\b(model\w* d'?estudi|modelos? de estudio|study models?)\b/g],
  ['maxillofacialProsthesis', /\b(obturador\w*|maxil.?lofacial|maxilofacial|maxillofacial|epitesi\w*|epitesis)\b/g],
  ['implantRestoration', /\b(pilar|pilars|pilares|abutment|abutments)\b/g],
];
const PROVISIONAL_RE = /\b(provisional\w*|temporal|temporals|temporales|temporary)\b/;
const ARCH_TYPES = ['denture', 'partialDenture', 'aligner', 'orthodonticAppliance', 'retainer', 'splint', 'sportsGuard', 'sleepApneaDevice', 'bleachingTray', 'customTray', 'studyModel'];
const FIXED_TYPES = ['crown', 'bridge', 'implantRestoration', 'inlayOnlay', 'veneer', 'postAndCore', 'provisional'];

// Medicines a dentist commonly prescribes (folded, accent-free spelling).
const DRUG_RE = /\b(amoxicil(?:·l|l)?ina|amoxicillin|augmentine?|clavulan\w*|clindamicin\w*|clindamycin|azitromicin\w*|azithromycin|metronidazol\w*|espiramicin\w*|doxiciclin\w*|ibuprofen\w*|ibuprofe|paracetamol|acetaminophen|metamizol\w*|nolotil|dexketoprofe\w*|enantyum|naproxe\w*|diclofenac\w*|tramadol|codein\w*|clorhexidin\w*|chlorhexidine|dexametason\w*|prednison\w*|duraphat|lidocain\w*|benzocain\w*|omeprazol\w*)\b/g;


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

function findLicence(work) {
  return /\b(?:n[o°º]?\s*\.?\s*)?(?:col\.?|colegiad[oa]|col\.legiat|col·legiat|collegiat)\s*(?:n[o°º]\.?\s*)?[:#]?\s*(\d{3,8})\b/.exec(work);
}

const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
const clean = (x) => x.replace(/\s+/g, ' ').trim();

/** Medication lines → items { name, strength, form, dose, frequency, duration, asNeeded }. */
function parseMedication(original, f) {
  const hits = [...f.matchAll(DRUG_RE)].map((m) => ({ start: m.index, end: m.index + m[0].length }));
  // "amoxicil·lina-clavulànic" is one medicine: merge names that touch without digits in between
  const names = [];
  for (const h of hits) {
    const prev = names[names.length - 1];
    if (prev && h.start - prev.end <= 4 && !/\d/.test(f.slice(prev.end, h.start))) prev.end = h.end;
    else names.push({ ...h });
  }
  return names.map((n, i) => {
    const segEnd = i + 1 < names.length ? names[i + 1].start : f.length;
    const seg = f.slice(n.end, segEnd);
    const orig = original.slice(n.end, segEnd);
    const pick = (re) => { const m = re.exec(seg); return m ? clean(orig.slice(m.index, m.index + m[0].length)) : undefined; };
    const item = { name: cap(clean(original.slice(n.start, n.end))) };
    const strength = pick(/\d+(?:[.,]\d+)?\s*(?:mg|mcg|g|%)(?![a-z])/);
    const bare = /^\s*(\d{3,4})(?!\s*(?:mg|mcg|g|%|ml|h\b|hores|horas|hours|dies|dias|days))/.exec(seg);
    if (strength) item.strength = strength; else if (bare) item.strength = `${bare[1]} mg`;
    const form = pick(/\b(comprimit\w*|comprimido\w*|tablets?|capsul\w*|sobres?|colutori\w*|colutorio\w*|mouthwash|gel|pomada|xarop\w*|jarabe|suspensi\w*)\b/);
    if (form) item.form = form;
    const dose = pick(/\b\d+(?:[.,]\d+)?\s*(?:comprimit\w*|comprimido\w*|tablets?|capsul\w*|ml|sobres?|gotes|gotas|drops)\b/);
    if (dose) item.dose = dose;
    const frequency = pick(/(?:\bcada|\bevery|\bc\/)\s*\d+\s*(?:h|hores|horas|hours|hrs?)\b|\b\d+\s*(?:vegades|veces|times)\s*(?:al|a|per)\s*(?:dia|day)\b/);
    if (frequency) item.frequency = frequency;
    const duration = pick(/\b\d+\s*(?:dies|dias|days|setmanes|semanas|weeks)\b/);
    if (duration) item.duration = duration;
    const asNeeded = pick(/\b(si (?:hi ha )?dolor|si cal|si precisa|si es necesario|if needed|as needed|a demanda|en cas de dolor|en caso de dolor)\b/);
    if (asNeeded) { item.asNeeded = true; item.instructions = asNeeded; }
    return item;
  });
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

  // 0. Which kind of prescription is this? A device mention wins; medicines alone → medication copy.
  let first = null;
  for (const [type, re] of WORK_TYPES) {
    re.lastIndex = 0;
    const m = re.exec(f);
    if (m && (!first || m.index < first.index)) first = { type, index: m.index };
  }
  DRUG_RE.lastIndex = 0;
  const drugsMentioned = DRUG_RE.test(f);
  DRUG_RE.lastIndex = 0;
  const implantsMentioned = IMPLANT_RE.test(f);
  if (drugsMentioned && !first && !implantsMentioned) {
    const lic = findLicence(work);
    if (lic) { dentist.licenseNumber = lic[1]; found.push({ field: 'dentist.licenseNumber', value: lic[1] }); }
    const items = parseMedication(original, f);
    for (const it of items) found.push({ field: 'medication.items', value: [it.name, it.strength, it.dose, it.frequency, it.duration].filter(Boolean).join(' · ') });
    missing.push('officialPrescription');
    if (items.some((it) => !it.dose || (!it.frequency && !it.asNeeded) || !it.duration)) missing.push('medicationDetails');
    return {
      prescription: { prescriptionType: 'medication', medication: { items, notes: original.trim() }, ...(Object.keys(dentist).length ? { dentist } : {}) },
      kind: 'medication',
      implantsMentioned: false,
      alsoMedication: false,
      found,
      missing,
      guesses,
    };
  }

  // 1. Dates (due date = the latest one mentioned).
  const dates = findDates(f, today);
  for (const d of dates) work = blank(work, d.start, d.end);
  if (dates.length) {
    const due = dates.reduce((a, b) => (b.date > a.date ? b : a));
    c.dueDate = isoDate(due.date);
    found.push({ field: 'case.dueDate', value: c.dueDate });
  }

  // 2. Licence number of the prescriber ("Nº Col. 12345", "colegiado 12345").
  const lic = findLicence(work);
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

  // 5. Work type (the first one mentioned wins; "provisional/temporal" turns a crown or bridge into a provisional).
  if (!first && implantsMentioned) first = { type: 'implantRestoration' };
  if (first) {
    c.workType = (['crown', 'bridge'].includes(first.type) && PROVISIONAL_RE.test(f)) ? 'provisional' : first.type;
    found.push({ field: 'case.workType', value: c.workType });
  }

  // 6. Teeth: ranges ("de 13 a 15", "13-15", "from 13 to 15"), then single teeth.
  let teeth = [];
  for (const m of work.matchAll(/\b([1-4][1-8])\s*(?:-|–|—|\ba\b|\bal\b|fins\s+al?|hasta(?:\s+el)?|\bto\b|through|thru)\s*([1-4][1-8])\b/g)) {
    const r = expandRange(Number(m[1]), Number(m[2]));
    teeth.push(...(r ?? [Number(m[1]), Number(m[2])]));
    work = blank(work, m.index, m.index + m[0].length);
  }
  for (const m of work.matchAll(/\b([1-4][1-8])\b/g)) teeth.push(Number(m[1]));
  teeth = sortTeeth(teeth.filter(isFdiTooth)); // chart order, used for the bridge-ends guess below
  if (teeth.length) { c.teeth = sortTeethNumeric(teeth); found.push({ field: 'case.teeth', value: c.teeth.join(', ') }); }
  if (ARCH_TYPES.includes(c.workType)) {
    const up = /\b(superior|superiors|superiores|upper|maxil\w*|dalt|arriba)\b/.test(f);
    const low = /\b(inferior|inferiors|inferiores|lower|mandibul\w*|baix|abajo)\b/.test(f);
    const both = /\b(ambdues|ambdos|ambas|ambos|both|bimaxil\w*|totes dues|las dos)\b/.test(f);
    const arches = both || (up && low) ? ['upper', 'lower'] : up ? ['upper'] : low ? ['lower'] : [];
    if (arches.length) { c.arches = arches; found.push({ field: 'case.arches', value: arches.join(', ') }); }
  }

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
    } else if (['crown', 'implantRestoration', 'surgicalGuide', 'provisional'].includes(c.workType) && teeth.length) {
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
  if (!c.teeth && !c.arches) missing.push(ARCH_TYPES.includes(c.workType) ? 'arches' : 'teeth');
  if (!c.dueDate) missing.push('dueDate');
  if (FIXED_TYPES.includes(c.workType)) {
    if (!c.shade && c.workType !== 'postAndCore') missing.push('shade');
    if (!c.material) missing.push('material');
  }
  if (c.workType === 'surgicalGuide') missing.push('cbctAndScan');

  c.notes = original.trim();
  return {
    prescription: { prescriptionType: 'customDevice', case: c, ...(Object.keys(dentist).length ? { dentist } : {}) },
    kind: 'customDevice',
    alsoMedication: drugsMentioned,
    implantsMentioned: Boolean(implantsMentioned || system),
    found,
    missing,
    guesses,
  };
}
