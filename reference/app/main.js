/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

// Reference MVP: one page, three roles, no server.
//   Clinic  → open intake + structured prescription + signature (issuer)
//             + the patient's copy, always: in their wallet or printed
//   Patient → wallet that holds the prescription and chooses the lab (holder)
//   Lab     → verification + work order + status (verifier)
// Medication prescriptions are only the patient's copy, linked to the
// official prescription; they never go to a lab.

import { t, setLang, getLang, LANGS, findingText } from './i18n.js';
import { parseIntake } from '../src/intake.js';
import { validatePrescription, CURRENT_VERSION, FIXED_WORK_TYPES, ARCH_WORK_TYPES } from '../src/validate.js';
import { UPPER, LOWER, formatTeeth, toothName, sortTeethNumeric, isFdiTooth } from '../src/fdi.js';
import { generateIdentity, sha256Hex, decodeJws, verifyJws, jwkFromDid } from '../src/crypto.js';
import { issuePrescription, presentToLab, verifyShared } from '../src/credentials.js';
import example from '../../docs/example-prescription.json' with { type: 'json' };
import guideExample from '../../docs/example-surgical-guide.json' with { type: 'json' };
import medicationExample from '../../docs/example-medication.json' with { type: 'json' };

const EXAMPLES = { bridge: example, guide: guideExample, medication: medicationExample };

// ───────────────────────────── storage (this device only) ─────────────────────────────
const memory = {};
let storageOk = true;
const store = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : (memory[key] ?? fallback);
    } catch {
      storageOk = false;
      return memory[key] ?? fallback;
    }
  },
  set(key, value) {
    memory[key] = value;
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { storageOk = false; }
  },
  clear() {
    for (const k of Object.keys(memory)) delete memory[k];
    try { Object.keys(localStorage).filter((k) => k.startsWith('odp.')).forEach((k) => localStorage.removeItem(k)); } catch { /* ignore */ }
  },
};

// ───────────────────────────── helpers ─────────────────────────────
const pad = (n) => String(n).padStart(2, '0');
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const newCaseId = () => `ODP-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`;
const shortDid = (did) => (did ? `${did.slice(0, 14)}…${did.slice(-6)}` : '—');

function fmtDate(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  try {
    return new Intl.DateTimeFormat(getLang(), { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(y, m - 1, d));
  } catch { return iso; }
}

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  let value;
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'value') value = v;
    else if (k === 'checked') el.checked = Boolean(v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  if (value !== undefined) el.value = value;
  return el;
}

function svg(tag, attrs = {}, ...kids) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  for (const kid of kids.flat()) if (kid) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return el;
}

function download(filename, text, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyText(text, button) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = h('textarea', { style: 'position:fixed;opacity:0' }, text);
    document.body.append(ta);
    ta.select();
    try { document.execCommand('copy'); } catch { /* ignore */ }
    ta.remove();
  }
  if (button) {
    const old = button.textContent;
    button.textContent = t('copied');
    setTimeout(() => { button.textContent = old; }, 1200);
  }
}

function readFileText(input) {
  return new Promise((resolve) => {
    const file = input.files?.[0];
    if (!file) return resolve('');
    file.text().then(resolve, () => resolve(''));
  });
}

const card = (title, body, { actions, id, tone } = {}) => h('section', { class: `card ${tone ?? ''}`, id },
  (title || actions) && h('header', { class: 'card-head' }, title && h('h2', null, title), actions && h('div', { class: 'card-actions' }, actions)),
  body);

const field = (label, control, help) => h('label', { class: 'field' }, h('span', { class: 'label' }, label), control, help && h('span', { class: 'help' }, help));

const button = (label, onclick, kind = 'secondary', extra = {}) => h('button', { type: 'button', class: `btn ${kind}`, onclick, ...extra }, label);

function select(options, value, onchange, extra = {}) {
  return h('select', { onchange: (e) => onchange(e.target.value), value, ...extra },
    options.map(([v, label]) => h('option', { value: v }, label)));
}

// ───────────────────────────── state ─────────────────────────────
const emptyMedication = () => ({ system: 'privateElectronic', reference: '', issuedAt: todayIso(), indication: '', items: [], notes: '' });
const emptyMedItem = () => ({ name: '', strength: '', form: '', dose: '', frequency: '', duration: '', asNeeded: false, instructions: '' });

function emptyDraft(prescriptionType = 'customDevice') {
  return {
    prescriptionType,
    patient: { displayName: '', localReference: '', verifiedBy: '' },
    case: {
      caseId: newCaseId(), receivedAt: todayIso(), dueDate: '', priority: 'routine', workType: '', teeth: [], arches: [],
      shade: { guide: 'vitaClassical', zones: { cervical: '', middle: '', incisal: '' } },
      material: { substructure: '', veneering: '' }, implants: [], antagonist: '', notes: '',
      delivery: { to: 'prescribingClinic', address: '' },
    },
    medication: emptyMedication(),
    attachments: [],
    copyChannel: 'wallet',
  };
}

/** Drafts saved by an earlier version of this page. */
function migrateDraft(d) {
  if (!d.prescriptionType) d.prescriptionType = 'customDevice';
  if (!d.case.delivery) d.case.delivery = { to: 'prescribingClinic', address: '' };
  if (!d.case.arches) d.case.arches = [];
  if (!d.medication) d.medication = emptyMedication();
  if (!d.copyChannel) d.copyChannel = 'wallet';
  delete d.consent;
  return d;
}

/** Which parts of the form apply to a work type ('' = not chosen yet: show everything). */
function sectionsFor(workType) {
  const w = workType || '';
  const fixed = FIXED_WORK_TYPES.includes(w);
  const removable = ['denture', 'partialDenture'].includes(w);
  return {
    arches: ARCH_WORK_TYPES.includes(w),
    shade: !w || fixed || removable || ['diagnosticWaxUp', 'maxillofacialProsthesis', 'other'].includes(w),
    implants: !w || fixed || removable || ['surgicalGuide', 'other'].includes(w),
  };
}

const WORK_TYPE_GROUPS = [
  ['fixed', ['crown', 'bridge', 'implantRestoration', 'inlayOnlay', 'veneer', 'postAndCore', 'provisional']],
  ['removable', ['denture', 'partialDenture']],
  ['ortho', ['aligner', 'orthodonticAppliance', 'retainer']],
  ['appliances', ['splint', 'sportsGuard', 'sleepApneaDevice', 'bleachingTray', 'customTray']],
  ['planning', ['surgicalGuide', 'diagnosticWaxUp', 'studyModel']],
  ['other', ['maxillofacialProsthesis', 'other']],
];

const state = {
  tab: store.get('odp.tab', 'clinic'),
  clinic: store.get('odp.clinic', { name: '', dentist: '', license: '', address: '' }),
  wallet: store.get('odp.wallet', null),
  lab: store.get('odp.lab', { name: '', cases: {} }),
  lastShare: store.get('odp.lastShare', null),
  draft: migrateDraft(store.get('odp.draft', null) ?? emptyDraft()),
  intake: null,
  intakeText: '',
  issued: null,
  delivered: false,
  labInput: '',
  labResult: null,
  fileChecks: {},
  exampleIndex: 0,
};

const saveDraft = () => store.set('odp.draft', state.draft);
const saveClinic = () => store.set('odp.clinic', state.clinic);
const saveWallet = () => store.set('odp.wallet', state.wallet);
const saveLab = () => store.set('odp.lab', state.lab);

async function ensureWallet() {
  if (!state.wallet) {
    const id = await generateIdentity();
    state.wallet = { ...id, items: [] };
    saveWallet();
  }
  return state.wallet;
}

// ───────────────────────────── draft ⇄ prescription ─────────────────────────────
const nonEmpty = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v != null && !(Array.isArray(v) && !v.length)));

function buildCase(c) {
  const show = sectionsFor(c.workType);
  const zones = show.shade ? nonEmpty(c.shade.zones) : {};
  const material = nonEmpty(c.material);
  const implants = show.implants ? c.implants.map((i) => nonEmpty({ ...i, tooth: Number(i.tooth) || '' })).filter((i) => Object.keys(i).length) : [];
  return nonEmpty({
    caseId: c.caseId.trim(),
    receivedAt: c.receivedAt,
    dueDate: c.dueDate,
    priority: c.priority,
    workType: c.workType,
    teeth: sortTeethNumeric(c.teeth),
    arches: show.arches ? ['upper', 'lower'].filter((a) => c.arches.includes(a)) : [],
    shade: Object.keys(zones).length ? { guide: c.shade.guide, zones } : '',
    material: Object.keys(material).length ? material : '',
    implants,
    occlusion: c.antagonist ? { antagonist: c.antagonist } : '',
    delivery: c.delivery?.to ? nonEmpty({ to: c.delivery.to, address: c.delivery.to === 'otherClinic' ? c.delivery.address.trim() : '' }) : '',
    notes: c.notes.trim(),
  });
}

function buildMedication(m) {
  const items = m.items
    .map((it) => nonEmpty({ ...Object.fromEntries(Object.entries(it).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v])), asNeeded: it.asNeeded ? true : '' }))
    .filter((it) => Object.keys(it).length);
  return nonEmpty({
    officialPrescription: nonEmpty({ system: m.system, reference: m.reference.trim(), issuedAt: m.issuedAt }),
    indication: m.indication.trim(),
    items,
    notes: m.notes.trim(),
  });
}

function buildPrescription() {
  const d = state.draft;
  const patient = nonEmpty(d.patient);
  const medication = d.prescriptionType === 'medication';
  return {
    meta: { schema: 'open-dental-prescription', version: CURRENT_VERSION, language: getLang() },
    prescriptionType: d.prescriptionType,
    dentist: nonEmpty({
      name: state.clinic.dentist.trim(),
      licenseNumber: state.clinic.license.trim(),
      clinic: nonEmpty({ name: state.clinic.name.trim(), address: state.clinic.address.trim() }),
    }),
    ...(Object.keys(patient).length ? { patient } : {}),
    ...(medication ? { medication: buildMedication(d.medication) } : { case: buildCase(d.case) }),
    ...(!medication && d.attachments.length ? { attachments: d.attachments } : {}),
    consent: { patientCopyIssued: true, patientCopyChannel: d.copyChannel },
  };
}

function draftFromPrescription(p) {
  const d = emptyDraft(p.prescriptionType ?? 'customDevice');
  const c = p.case ?? {};
  const m = p.medication;
  Object.assign(d.patient, p.patient ?? {});
  if (m) {
    d.medication = {
      system: m.officialPrescription?.system ?? 'privateElectronic',
      reference: m.officialPrescription?.reference ?? '',
      issuedAt: m.officialPrescription?.issuedAt ?? '',
      indication: m.indication ?? '',
      items: (m.items ?? []).map((it) => ({ ...emptyMedItem(), ...it })),
      notes: m.notes ?? '',
    };
  }
  Object.assign(d.case, {
    caseId: c.caseId ?? d.case.caseId,
    receivedAt: c.receivedAt ?? d.case.receivedAt,
    dueDate: c.dueDate ?? '',
    priority: c.priority ?? 'routine',
    workType: c.workType ?? '',
    teeth: c.teeth ?? [],
    arches: c.arches ?? [],
    shade: { guide: c.shade?.guide ?? 'vitaClassical', zones: { cervical: '', middle: '', incisal: '', ...(c.shade?.zones ?? {}) } },
    material: { substructure: '', veneering: '', ...(c.material ?? {}) },
    implants: (c.implants ?? []).map((i) => ({ tooth: i.tooth, system: i.system ?? '', model: i.model ?? '', platform: i.platform ?? '', diameter: i.diameter ?? '', length: i.length ?? '', retention: i.retention ?? '' })),
    antagonist: c.occlusion?.antagonist ?? '',
    delivery: { to: c.delivery?.to ?? 'prescribingClinic', address: c.delivery?.address ?? '' },
    notes: c.notes ?? '',
  });
  d.attachments = p.attachments ?? [];
  d.copyChannel = p.consent?.patientCopyChannel ?? (p.patient?.verifiedBy ? 'wallet' : 'printed');
  return d;
}

function applyIntake(result) {
  const d = state.draft;
  if (result.kind === 'medication') {
    d.prescriptionType = 'medication';
    d.medication.items = result.prescription.medication.items.map((it) => ({ ...emptyMedItem(), ...it }));
    d.medication.notes = result.prescription.medication.notes ?? '';
    if (result.prescription.dentist?.licenseNumber && !state.clinic.license) { state.clinic.license = result.prescription.dentist.licenseNumber; saveClinic(); }
    saveDraft();
    return;
  }
  d.prescriptionType = 'customDevice';
  const c = result.prescription.case;
  if (c.workType) d.case.workType = c.workType;
  if (c.teeth) d.case.teeth = c.teeth;
  if (c.arches) d.case.arches = c.arches;
  if (c.dueDate) d.case.dueDate = c.dueDate;
  if (c.priority) d.case.priority = c.priority;
  if (c.shade) d.case.shade = { guide: 'vitaClassical', zones: { cervical: '', middle: '', incisal: '', ...Object.fromEntries(Object.entries(c.shade.zones).filter(([, v]) => v)) } };
  if (c.material) d.case.material = { substructure: c.material.substructure ?? '', veneering: c.material.veneering ?? '' };
  if (c.implants?.length) d.case.implants = c.implants.map((i) => ({ tooth: i.tooth, system: i.system ?? '', model: i.model ?? '', platform: '', diameter: i.diameter ?? '', length: i.length ?? '', retention: i.retention ?? '' }));
  if (c.notes) d.case.notes = c.notes;
  if (result.prescription.dentist?.licenseNumber && !state.clinic.license) { state.clinic.license = result.prescription.dentist.licenseNumber; saveClinic(); }
  saveDraft();
}

// ───────────────────────────── shared visual components ─────────────────────────────
function odontogram({ selected = [], implants = [], onToggle, readOnly = false }) {
  const row = (teeth) => h('div', { class: 'arch' }, teeth.map((n, i) => [
    i === 8 ? h('span', { class: 'midline', 'aria-hidden': 'true' }) : null,
    h(readOnly ? 'span' : 'button', {
      type: readOnly ? null : 'button',
      class: `tooth${selected.includes(n) ? ' on' : ''}${implants.includes(n) ? ' imp' : ''}`,
      title: `${n} · ${toothName(n, getLang())}`,
      'aria-pressed': readOnly ? null : String(selected.includes(n)),
      'aria-label': `${n} ${toothName(n, getLang())}`,
      onclick: readOnly ? null : () => onToggle(n),
    }, h('span', { class: 'num' }, n), implants.includes(n) && h('span', { class: 'imp-mark', 'aria-hidden': 'true' }, '◆')),
  ]));
  return h('div', { class: `odontogram${readOnly ? ' ro' : ''}` },
    h('div', { class: 'arch-label' }, h('span', null, `${t('upperArch')} · ${t('right')}`), h('span', null, t('left'))),
    row(UPPER),
    row(LOWER),
    h('div', { class: 'arch-label' }, h('span', null, `${t('lowerArch')} · ${t('right')}`), h('span', null, t('left'))));
}

const GUIDE_NAMES = { vitaClassical: 'VITA classical', vitaMaster: 'VITA 3D-Master', chromascop: 'Chromascop', other: '' };
const VITA = ['A1', 'A2', 'A3', 'A3.5', 'A4', 'B1', 'B2', 'B3', 'B4', 'C1', 'C2', 'C3', 'C4', 'D2', 'D3', 'D4'];
const VITA_RGB = { A1: '#F2E6CC', A2: '#EBD9B4', A3: '#E3CA9E', 'A3.5': '#DABB8A', A4: '#CFAB77', B1: '#F4EBD6', B2: '#ECDFBD', B3: '#E2CD9C', B4: '#D8BF87', C1: '#E6DDC6', C2: '#D9CDAB', C3: '#CDBE97', C4: '#C0AC81', D2: '#E7DCC5', D3: '#DDCFB1', D4: '#D3C29E' };

/** Three-zone tooth, the way the paper form draws it. */
function shadeTooth(zones = {}) {
  const fill = (code) => VITA_RGB[code] ?? '#ffffff';
  const outline = 'M30 6 C46 6 54 14 54 30 L52 78 C51 92 44 104 30 104 C16 104 9 92 8 78 L6 30 C6 14 14 6 30 6 Z';
  const id = `clip${Math.random().toString(36).slice(2, 8)}`;
  const label = (y, code) => svg('text', { x: 30, y, 'text-anchor': 'middle', class: 'shade-label' }, code || '·');
  return svg('svg', { viewBox: '0 0 60 110', class: 'shade-tooth', role: 'img', 'aria-label': `${t('zone_cervical')} ${zones.cervical ?? '—'}, ${t('zone_middle')} ${zones.middle ?? '—'}, ${t('zone_incisal')} ${zones.incisal ?? '—'}` },
    svg('defs', {}, svg('clipPath', { id }, svg('path', { d: outline }))),
    svg('g', { 'clip-path': `url(#${id})` },
      svg('rect', { x: 0, y: 0, width: 60, height: 37, fill: fill(zones.cervical) }),
      svg('rect', { x: 0, y: 37, width: 60, height: 36, fill: fill(zones.middle) }),
      svg('rect', { x: 0, y: 73, width: 60, height: 40, fill: fill(zones.incisal) })),
    svg('path', { d: outline, fill: 'none', class: 'shade-outline' }),
    svg('line', { x1: 6, y1: 37, x2: 54, y2: 37, class: 'shade-sep' }),
    svg('line', { x1: 8, y1: 73, x2: 52, y2: 73, class: 'shade-sep' }),
    label(25, zones.cervical), label(59, zones.middle), label(93, zones.incisal));
}

function findingsList(result) {
  if (!result) return null;
  const items = [
    ...result.errors.map((e) => h('li', { class: 'err' }, findingText(e, 'err'))),
    ...result.warnings.map((w) => h('li', { class: 'warn' }, findingText(w, 'warn'))),
  ];
  return items.length ? h('ul', { class: 'findings' }, items) : null;
}

function deliveryText(p) {
  const d = p?.case?.delivery;
  if (!d) return null;
  if (d.to === 'otherClinic') return `${t('dt_otherClinic')}: ${d.address ?? ''}`;
  const clinic = p.dentist?.clinic ?? {};
  return [clinic.name, clinic.address].filter(Boolean).join(' · ') || t('dt_prescribingClinic');
}

const archText = (arches = []) => arches.map((a) => t(`arch_${a}`)).join(' + ');

function workSummary(p) {
  if (p?.prescriptionType === 'medication') {
    const items = p.medication?.items ?? [];
    return { what: `${t('medTitle')}: ${items.map((i) => i.name).join(', ')}`, names: p.medication?.indication ?? null };
  }
  const c = p?.case ?? {};
  const lang = getLang();
  const teeth = c.teeth ?? [];
  const what = [
    c.workType ? t(`wt_${c.workType}`) : null,
    c.arches?.length ? `· ${archText(c.arches)}` : null,
    teeth.length ? `${t('onTeeth')} ${formatTeeth(teeth)}` : null,
    c.implants?.length ? t('onImplants', { n: c.implants.length }) : null,
  ].filter(Boolean).join(' ');
  const names = teeth.length && teeth.length <= 4 ? teeth.map((n) => toothName(n, lang)).join(', ') : null;
  return { what, names };
}

const officialRef = (p) => {
  const o = p?.medication?.officialPrescription ?? {};
  return [o.system ? t(`ops_${o.system}`) : null, o.reference].filter(Boolean).join(' · ') || '—';
};

function medicationTable(items = []) {
  const cols = ['strength', 'form', 'dose', 'frequency', 'duration'];
  return h('div', { class: 'table-wrap' }, h('table', { class: 'implants ro meds' },
    h('thead', null, h('tr', null, [t('medName'), ...cols.map((k) => t(k)), t('instructions')].map((x) => h('th', null, x)))),
    h('tbody', null, items.map((it) => h('tr', null,
      h('td', null, h('strong', null, it.name)),
      cols.map((k) => h('td', null, it[k] ?? '')),
      h('td', null, [it.asNeeded ? t('asNeeded') : null, it.instructions].filter(Boolean).join(' · ')))))));
}

/** Verification code printed on the paper copy: the first 80 bits of SHA-256(signed credential). */
async function verificationCode(jwt) {
  const hex = await sha256Hex(new TextEncoder().encode(jwt));
  return hex.slice(0, 20).toUpperCase().match(/.{4}/g).join('-');
}

async function printPatientCopy(issued) {
  const { jwt, credential } = issued;
  const p = credential.credentialSubject.prescription;
  const c = p.case ?? {};
  const medication = p.prescriptionType === 'medication';
  const code = await verificationCode(jwt);
  const { what, names } = workSummary(p);
  const row = (k, v) => (v ? [h('dt', null, k), h('dd', null, v)] : null);
  const sheet = h('article', { id: 'print-copy', class: 'print-copy' },
    h('header', null, h('h1', null, t('printTitle')), h('p', null, [p.dentist?.clinic?.name, p.dentist?.clinic?.address].filter(Boolean).join(' · '))),
    h('dl', { class: 'kv' },
      row(t('prescribedBy'), [p.dentist?.name, p.dentist?.licenseNumber ? `${t('licenseNumber')} ${p.dentist.licenseNumber}` : null].filter(Boolean).join(' · ')),
      row(t('patientRef'), [p.patient?.displayName, p.patient?.localReference ? `#${p.patient.localReference}` : null].filter(Boolean).join(' · ')),
      row(t('printIssued'), fmtDate(credential.validFrom?.slice(0, 10))),
      medication ? row(t('officialPrescription'), officialRef(p)) : row(t('caseId'), c.caseId)),
    h('h2', null, what),
    names && h('p', { class: 'muted' }, names),
    medication
      ? medicationTable(p.medication.items)
      : h('dl', { class: 'kv' },
        row(t('material'), [c.material?.substructure, c.material?.veneering].filter(Boolean).join(' · ')),
        row(t('shade'), c.shade?.zones ? Object.values(c.shade.zones).filter(Boolean).join(' / ') : ''),
        row(t('implants'), (c.implants ?? []).map((i) => `${i.tooth}: ${[i.system, i.model].filter(Boolean).join(' ')}`).join(' · ')),
        row(t('readyBy'), fmtDate(c.dueDate)),
        row(t('patientDelivery'), deliveryText(p))),
    (medication ? p.medication?.notes : c.notes) && h('blockquote', null, medication ? p.medication.notes : c.notes),
    h('p', { class: 'note' }, medication ? t('printMedNote', { ref: officialRef(p) }) : t('printDeviceNote')),
    h('footer', null,
      h('p', null, `${t('printVerify')}: `, h('strong', { class: 'mono' }, code)),
      h('p', { class: 'tiny' }, `${t('printSignedBy')} ${credential.issuer.name ?? ''} · `, h('code', null, credential.issuer.id.slice(0, 40)), '…'),
      h('p', { class: 'tiny' }, 'ID ', h('code', null, credential.id))));
  document.getElementById('print-copy')?.remove();
  document.body.append(sheet);
  document.body.classList.add('printing');
  const done = () => { document.body.classList.remove('printing'); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  window.print();
}

// ───────────────────────────── header & tabs ─────────────────────────────
function header() {
  return h('header', { class: 'top' },
    h('div', { class: 'brand' },
      h('span', { class: 'logo', 'aria-hidden': 'true' }, svg('svg', { viewBox: '0 0 32 32' },
        svg('path', { d: 'M16 3c6 0 10 3 10 9 0 5-2 7-2.5 11-.4 3-1.3 6-3.5 6-2.6 0-2-6-4-6s-1.4 6-4 6c-2.2 0-3.1-3-3.5-6C8 19 6 17 6 12c0-6 4-9 10-9z', class: 'logo-tooth' }),
        svg('path', { d: 'M11 13h10M11 17h7', class: 'logo-lines' }))),
      h('div', null, h('h1', null, t('appTitle')), h('p', { class: 'sub' }, t('appSubtitle')))),
    h('div', { class: 'lang', role: 'group', 'aria-label': 'Language' },
      Object.entries(LANGS).map(([code, name]) => h('button', {
        type: 'button', class: `chip${code === getLang() ? ' on' : ''}`, 'aria-pressed': String(code === getLang()), title: name,
        onclick: () => { setLang(code); store.set('odp.lang', code); render(); },
      }, code.toUpperCase()))));
}

function tabs() {
  const count = {
    patient: state.wallet?.items?.length ?? 0,
    lab: Object.keys(state.lab.cases ?? {}).length,
  };
  const tab = (id, n, title, sub) => h('button', {
    type: 'button', role: 'tab', class: `tab${state.tab === id ? ' on' : ''}`, 'aria-selected': String(state.tab === id),
    onclick: () => { state.tab = id; store.set('odp.tab', id); render(); },
  }, h('span', { class: 'step' }, n), h('span', { class: 'tab-text' }, h('strong', null, title), h('small', null, sub)), count[id] ? h('span', { class: 'badge' }, count[id]) : null);
  return h('nav', { class: 'tabs', role: 'tablist' },
    tab('clinic', '1', t('tabClinic'), t('tabClinicSub')),
    h('span', { class: 'arrow', 'aria-hidden': 'true' }, '→'),
    tab('patient', '2', t('tabPatient'), t('tabPatientSub')),
    h('span', { class: 'arrow', 'aria-hidden': 'true' }, '→'),
    tab('lab', '3', t('tabLab'), t('tabLabSub')));
}

// ───────────────────────────── clinic ─────────────────────────────
const EXAMPLE_MESSAGES = [
  'Pont de 13 a 15 sobre implants, color A2. Per al 10/03',
  'Hola! Puente del 13 al 15 sobre implantes Straumann BLT 4.1x10, atornillado, zirconio monolítico, color A3. Para el 10 de marzo. Nº Col. 12345',
  'Fèrula de descàrrega superior, resina dura, per a la setmana vinent',
  'Guía quirúrgica para implantes en 36 y 46, Straumann BLT 4.1x10. Adjunto CBCT y escaneo. Para el 20/03',
  'Amoxicil·lina 750 mg 1 comprimit cada 8 h durant 7 dies + Ibuprofè 600 si dolor cada 8h 3 dies',
  'Crown on 21 on implant Nobel Active, shade A1 incisal A2 cervical, lithium disilicate, due in 7 days, urgent',
];

function clinicIdentityCard() {
  const c = state.clinic;
  const input = (key, placeholder) => h('input', { value: c[key], placeholder, oninput: (e) => { c[key] = e.target.value; saveClinic(); refreshChecks(); } });
  return card(t('clinicIdentity'), h('div', null,
    h('div', { class: 'row4' },
      field(t('clinicName'), input('name', 'Clínica …')),
      field(t('dentistName'), input('dentist', 'Dr./Dra. …')),
      field(t('licenseNumber'), input('license', '08-12345')),
      field(t('clinicAddress'), input('address', ''))),
    h('p', { class: 'muted small' }, c.did ? [`${t('signingKey')}: `, h('code', null, shortDid(c.did)), ` · ${t('keyCreated')}`] : t('keyWillBeCreated'))));
}

const FOUND_LABEL = {
  'case.dueDate': 'dueDate', 'case.workType': 'workType', 'case.teeth': 'teeth', 'case.shade': 'shade',
  'case.material.substructure': 'substructure', 'case.material.veneering': 'veneering', 'case.implants': 'implants',
  'case.priority': 'priority', 'dentist.licenseNumber': 'licenseNumber', 'case.arches': 'arches', 'medication.items': 'medName',
};
const foundLabel = (field) => t(FOUND_LABEL[field] ?? field);
function foundValue(f) {
  if (f.field === 'case.workType') return t(`wt_${f.value}`);
  if (f.field === 'case.priority') return t(`priority_${f.value}`);
  if (f.field === 'case.dueDate') return fmtDate(f.value);
  if (f.field === 'case.teeth') return formatTeeth(f.value.split(',').map(Number));
  if (f.field === 'case.shade') return f.value.split(' / ').map((x) => x || '—').join(' / ');
  if (f.field === 'case.arches') return archText(f.value.split(', '));
  return f.value;
}

function intakeCard() {
  const ta = h('textarea', { rows: 3, placeholder: t('intakePlaceholder'), value: state.intakeText, oninput: (e) => { state.intakeText = e.target.value; } });
  const run = () => {
    if (!state.intakeText.trim()) return;
    state.intake = parseIntake(state.intakeText);
    applyIntake(state.intake);
    render();
    document.getElementById('prescription')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const r = state.intake;
  return card(t('intakeTitle'), h('div', null,
    h('p', { class: 'muted' }, t('intakeHelp')),
    ta,
    h('div', { class: 'btns' },
      button(t('convert'), run, 'primary'),
      button(t('tryExample'), () => {
        state.intakeText = EXAMPLE_MESSAGES[state.exampleIndex % EXAMPLE_MESSAGES.length];
        state.exampleIndex += 1;
        run();
      })),
    r && h('div', { class: 'intake-result' },
      h('div', null, h('h3', null, t('intakeFound')),
        h('ul', { class: 'pills' }, r.found.map((f) => h('li', { class: 'pill ok' }, foundLabel(f.field), ': ', h('strong', null, foundValue(f)))))),
      h('div', null, h('h3', null, t(r.kind === 'medication' ? 'intakeMissingSign' : 'intakeMissing')),
        r.missing.length
          ? h('ul', { class: 'pills' }, r.missing.map((m) => h('li', { class: 'pill miss' }, t(`missing_${m}`))))
          : h('p', { class: 'muted' }, t('intakeNothingMissing'))),
      r.guesses.map((g) => h('p', { class: 'note' }, t('intakeGuessBridgeEnds', { value: g.value }))),
      r.alsoMedication && h('p', { class: 'note warn' }, t('intakeAlsoMedication')),
      r.kind === 'medication' && h('p', { class: 'note' }, t('officialHelp')),
      h('p', { class: 'note ok' }, t('intakeApplied')))));
}

function implantsTable() {
  const d = state.draft.case;
  const teethOptions = (current) => [['', '—'], ...sortTeethNumeric([...d.teeth, ...(current ? [Number(current)] : [])]).map((n) => [String(n), String(n)])];
  const brands = ['Straumann', 'Nobel Biocare', 'Zimmer Biomet', 'BioHorizons', 'Osstem', 'Neodent', 'Klockner', 'Ticare (Mozo-Grau)', 'Galimplant', 'Phibo', 'Avinent', 'Microdent', 'Ziacom', 'BTI', 'Dentsply Sirona (Astra Tech)', 'MIS', 'Megagen', 'Dentium'];
  const update = () => { saveDraft(); refreshChecks(); refreshOdontogram(); };
  return h('div', { id: 'implants' },
    h('div', { class: 'table-wrap' }, h('table', { class: 'implants' },
      h('thead', null, h('tr', null, [t('tooth'), t('system'), t('model'), t('platform'), t('diameter'), t('length'), t('retention'), ''].map((x) => h('th', null, x)))),
      h('tbody', null, d.implants.map((imp, i) => h('tr', null,
        h('td', null, select(teethOptions(imp.tooth), String(imp.tooth ?? ''), (v) => { imp.tooth = v ? Number(v) : ''; update(); }, { 'aria-label': t('tooth') })),
        ['system', 'model', 'platform', 'diameter', 'length'].map((k) => h('td', null, h('input', { value: imp[k] ?? '', list: k === 'system' ? 'brands' : null, 'aria-label': t(k), oninput: (e) => { imp[k] = e.target.value; saveDraft(); refreshChecks(); } }))),
        h('td', null, select([['', '—'], ['screwRetained', t('ret_screwRetained')], ['cementRetained', t('ret_cementRetained')]], imp.retention ?? '', (v) => { imp.retention = v; update(); }, { 'aria-label': t('retention') })),
        h('td', null, button('×', () => { d.implants.splice(i, 1); update(); rerenderImplants(); }, 'ghost', { 'aria-label': t('remove') }))))))),
    h('datalist', { id: 'brands' }, brands.map((b) => h('option', { value: b }))),
    button(t('addImplant'), () => { d.implants.push({ tooth: '', system: '', model: '', platform: '', diameter: '', length: '', retention: '' }); saveDraft(); rerenderImplants(); refreshChecks(); }, 'ghost'));
}
function rerenderImplants() { document.getElementById('implants')?.replaceWith(implantsTable()); }

function refreshOdontogram() {
  const d = state.draft.case;
  const el = document.getElementById('odonto');
  if (!el) return;
  el.replaceChildren(odontogram({
    selected: d.teeth,
    implants: d.implants.map((i) => Number(i.tooth)).filter(isFdiTooth),
    onToggle: (n) => {
      d.teeth = d.teeth.includes(n) ? d.teeth.filter((x) => x !== n) : [...d.teeth, n];
      saveDraft();
      refreshOdontogram();
      rerenderImplants();
      refreshChecks();
    },
  }), h('p', { class: 'muted small' }, t('teethHelp'), d.teeth.length ? [' · ', h('strong', null, formatTeeth(d.teeth))] : null));
}

function refreshShade() {
  const el = document.getElementById('shade-preview');
  if (el) el.replaceChildren(shadeTooth(state.draft.case.shade.zones));
}

function refreshChecks() {
  const el = document.getElementById('checks');
  if (!el) return;
  const result = validatePrescription(buildPrescription());
  const signBtn = button(t('signIssue'), sign, 'primary', { disabled: !result.valid || null });
  el.replaceChildren(
    h('h3', null, t('checks')),
    findingsList(result) ?? h('p', { class: 'note ok' }, t('allGood')),
    h('div', { class: 'btns' }, signBtn, !result.valid && h('span', { class: 'muted small' }, t('fixFirst'))));
}

async function sign() {
  const c = state.clinic;
  if (!c.did) {
    Object.assign(c, await generateIdentity());
    saveClinic();
  }
  const prescription = buildPrescription();
  const subject = state.draft.patient.verifiedBy.trim();
  prescription.signature = { type: 'W3C Verifiable Credential', issuer: c.did, ...(subject ? { subject } : {}) };
  try {
    const issued = await issuePrescription({ prescription, issuer: { did: c.did, privateJwk: c.privateJwk, name: c.name }, subjectDid: subject || undefined });
    state.issued = issued;
    state.delivered = false;
    store.set('odp.lastIssued', issued.jwt);
    render();
    document.getElementById('issued')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (e) {
    alert(e.message);
  }
}

function workTypeSelect(value, onchange) {
  return h('select', { onchange: (e) => onchange(e.target.value), value, 'aria-label': t('workType') },
    h('option', { value: '' }, t('choose')),
    WORK_TYPE_GROUPS.map(([group, types]) => h('optgroup', { label: t(`wtg_${group}`) },
      types.map((w) => h('option', { value: w }, t(`wt_${w}`))))));
}

function medicationFields() {
  const m = state.draft.medication;
  const inputFor = (obj, key, attrs = {}) => h('input', { value: obj[key] ?? '', ...attrs, oninput: (e) => { obj[key] = e.target.value; saveDraft(); refreshChecks(); } });
  const cols = ['name', 'strength', 'form', 'dose', 'frequency', 'duration'];
  return [
    h('fieldset', null, h('legend', null, t('officialPrescription')),
      h('p', { class: 'note' }, t('officialHelp')),
      h('div', { class: 'row3' },
        field(t('officialSystem'), select(['privateElectronic', 'privatePaper', 'publicHealthService', 'other'].map((k) => [k, t(`ops_${k}`)]), m.system, (v) => { m.system = v; saveDraft(); refreshChecks(); })),
        field(t('officialReference'), inputFor(m, 'reference', { class: 'mono', placeholder: 'CVE …' })),
        field(t('officialIssuedAt'), inputFor(m, 'issuedAt', { type: 'date' })))),
    h('fieldset', null, h('legend', null, t('medItems')),
      field(t('indication'), inputFor(m, 'indication')),
      h('div', { class: 'table-wrap' }, h('table', { class: 'implants meds' },
        h('thead', null, h('tr', null, [...cols.map((k) => t(k === 'name' ? 'medName' : k)), t('asNeeded'), t('instructions'), ''].map((x) => h('th', null, x)))),
        h('tbody', null, m.items.map((it, i) => h('tr', null,
          cols.map((k) => h('td', null, inputFor(it, k, { 'aria-label': t(k === 'name' ? 'medName' : k), class: k === 'name' ? 'wide' : null }))),
          h('td', { class: 'center' }, h('input', { type: 'checkbox', checked: it.asNeeded, 'aria-label': t('asNeeded'), onchange: (e) => { it.asNeeded = e.target.checked; saveDraft(); refreshChecks(); } })),
          h('td', null, inputFor(it, 'instructions', { 'aria-label': t('instructions') })),
          h('td', null, button('×', () => { m.items.splice(i, 1); saveDraft(); render(); }, 'ghost', { 'aria-label': t('remove') }))))))),
      button(t('addMedication'), () => { m.items.push(emptyMedItem()); saveDraft(); render(); }, 'ghost')),
    h('fieldset', null, h('legend', null, t('notes')),
      h('textarea', { rows: 2, value: m.notes, 'aria-label': t('notes'), oninput: (e) => { m.notes = e.target.value; saveDraft(); refreshChecks(); } })),
  ];
}

function deviceFields() {
  const d = state.draft;
  const c = d.case;
  const show = sectionsFor(c.workType);
  const inputFor = (obj, key, attrs = {}) => h('input', { value: obj[key] ?? '', ...attrs, oninput: (e) => { obj[key] = e.target.value; saveDraft(); refreshChecks(); } });
  const zoneSelect = (z) => (c.shade.guide === 'vitaClassical'
    ? select([['', '—'], ...VITA.map((v) => [v, v])], c.shade.zones[z] ?? '', (v) => { c.shade.zones[z] = v; saveDraft(); refreshChecks(); refreshShade(); }, { 'aria-label': t(`zone_${z}`) })
    : inputFor(c.shade.zones, z, { 'aria-label': t(`zone_${z}`) }));
  const toggleArch = (a, on) => { c.arches = on ? [...new Set([...c.arches, a])] : c.arches.filter((x) => x !== a); saveDraft(); refreshChecks(); };

  const attachInput = h('input', {
    type: 'file', class: 'visually-hidden', id: 'attach-file',
    onchange: async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const ext = (file.name.split('.').pop() ?? '').toLowerCase();
      const format = { jpeg: 'jpg', jpg: 'jpg', png: 'png', stl: 'stl', ply: 'ply', obj: 'obj', dcm: 'dcm', pdf: 'pdf' }[ext] ?? 'other';
      const kind = ['stl', 'ply', 'obj'].includes(format) ? 'intraoralScan' : ['jpg', 'png'].includes(format) ? 'photo' : format === 'dcm' ? (c.workType === 'surgicalGuide' ? 'cbct' : 'radiograph') : 'other';
      const hash = `sha256:${await sha256Hex(new Uint8Array(await file.arrayBuffer()))}`;
      d.attachments.push({ kind, format, reference: file.name, hash });
      saveDraft();
      render();
    },
  });

  return [
    h('fieldset', null, h('legend', null, t('sectionCase')),
      h('div', { class: 'row4' },
        field(t('caseId'), inputFor(c, 'caseId', { class: 'mono' })),
        field(t('receivedAt'), inputFor(c, 'receivedAt', { type: 'date' })),
        field(t('dueDate'), inputFor(c, 'dueDate', { type: 'date' })),
        field(t('priority'), select([['routine', t('priority_routine')], ['urgent', t('priority_urgent')]], c.priority, (v) => { c.priority = v; saveDraft(); refreshChecks(); }))),
      field(t('workType'), workTypeSelect(c.workType, (v) => { c.workType = v; saveDraft(); render(); })),
      show.arches && h('div', { class: 'field' }, h('span', { class: 'label' }, t('arches')),
        h('div', { class: 'radio-row' }, ['upper', 'lower'].map((a) => h('label', { class: 'check' },
          h('input', { type: 'checkbox', checked: c.arches.includes(a), onchange: (e) => toggleArch(a, e.target.checked) }), t(`arch_${a}`)))),
        h('span', { class: 'help' }, t('archesHelp'))),
      h('div', { class: 'field' }, h('span', { class: 'label' }, t('teeth')), h('div', { id: 'odonto' }))),

    show.shade && h('fieldset', null, h('legend', null, t('shade')),
      h('div', { class: 'shade-row' },
        h('div', { class: 'shade-fields' },
          field(t('shadeGuide'), select([...Object.entries(GUIDE_NAMES).filter(([k]) => k !== 'other'), ['other', t('wt_other')]], c.shade.guide, (v) => { c.shade.guide = v; saveDraft(); render(); })),
          h('div', { class: 'row3' }, ['cervical', 'middle', 'incisal'].map((z) => field(t(`zone_${z}`), zoneSelect(z))))),
        h('div', { class: 'shade-preview-wrap' }, h('div', { id: 'shade-preview' }), h('span', { class: 'muted tiny' }, t('approxColour'))))),

    h('fieldset', null, h('legend', null, t('material')),
      h('div', { class: 'row2' },
        field(t('substructure'), inputFor(c.material, 'substructure', { list: 'materials', placeholder: 'zirconia' })),
        field(t('veneering'), inputFor(c.material, 'veneering', { list: 'veneers', placeholder: 'feldspathic porcelain' }))),
      h('datalist', { id: 'materials' }, ['zirconia', 'lithium disilicate', 'PFM (porcelain fused to metal)', 'metal (CoCr)', 'titanium', 'PMMA', 'PEEK', 'acrylic resin', 'hard acrylic', 'EVA (sports guard)', 'PETG (thermoformed)'].map((m) => h('option', { value: m }))),
      h('datalist', { id: 'veneers' }, ['feldspathic porcelain', 'none (monolithic)', 'composite'].map((m) => h('option', { value: m })))),

    show.implants && h('fieldset', null, h('legend', null, t('implants')), h('p', { class: 'muted small' }, t('implantsHelp')), implantsTable()),

    h('fieldset', null, h('legend', null, t('notes')),
      h('div', { class: 'row-notes' },
        h('textarea', { rows: 3, value: c.notes, 'aria-label': t('notes'), oninput: (e) => { c.notes = e.target.value; saveDraft(); refreshChecks(); } }),
        field(t('occlusion'), select([['', '—'], ['natural', t('ant_natural')], ['restoration', t('ant_restoration')], ['unknown', t('ant_unknown')]], c.antagonist, (v) => { c.antagonist = v; saveDraft(); refreshChecks(); })))),

    h('fieldset', null, h('legend', null, t('delivery')),
      h('p', { class: 'muted small' }, t('deliveryHelp')),
      h('div', { class: 'row2' },
        field(t('deliverTo'), select([['prescribingClinic', t('dt_prescribingClinic')], ['otherClinic', t('dt_otherClinic')]], c.delivery.to, (v) => { c.delivery.to = v; saveDraft(); render(); })),
        c.delivery.to === 'otherClinic' ? field(t('deliveryAddress'), inputFor(c.delivery, 'address')) : null)),

    h('fieldset', null, h('legend', null, t('attachments')),
      h('p', { class: 'muted small' }, t('attachmentsHelp')),
      d.attachments.length ? h('ul', { class: 'attach-list' }, d.attachments.map((a, i) => h('li', null,
        select(['intraoralScan', 'cbct', 'radiograph', 'photo', 'designFile', 'other'].map((k) => [k, t(`kind_${k}`)]), a.kind, (v) => { a.kind = v; saveDraft(); refreshChecks(); }, { class: 'compact', 'aria-label': t('attachments') }),
        ' ', h('strong', null, a.reference), ' ', h('code', { class: 'tiny' }, `${a.hash.slice(0, 19)}…`),
        button('×', () => { d.attachments.splice(i, 1); saveDraft(); render(); }, 'ghost', { 'aria-label': t('remove') })))) : null,
      attachInput, h('label', { for: 'attach-file', class: 'btn ghost' }, t('addFile'))),
  ];
}

function prescriptionCard() {
  const d = state.draft;
  const inputFor = (obj, key, attrs = {}) => h('input', { value: obj[key] ?? '', ...attrs, oninput: (e) => { obj[key] = e.target.value; saveDraft(); refreshChecks(); } });
  const loadExample = (key) => {
    if (!key) return;
    const ex = EXAMPLES[key];
    state.draft = draftFromPrescription(ex);
    if (!state.clinic.name) Object.assign(state.clinic, { name: ex.dentist.clinic.name, dentist: ex.dentist.name, license: ex.dentist.licenseNumber, address: ex.dentist.clinic.address ?? '' });
    saveClinic(); saveDraft(); state.intake = null; render();
  };
  const radio = (name, value, current, label, onpick) => h('label', { class: `choice${value === current ? ' on' : ''}` },
    h('input', { type: 'radio', name, value, checked: value === current, onchange: () => onpick(value) }), label);

  return card(t('prescriptionTitle'), h('div', { class: 'form' },
    h('fieldset', null, h('legend', null, t('prescriptionType')),
      h('div', { class: 'radio-row' },
        ['customDevice', 'medication'].map((k) => radio('ptype', k, d.prescriptionType, t(`pt_${k}`), (v) => { d.prescriptionType = v; saveDraft(); render(); })))),

    h('fieldset', null, h('legend', null, t('sectionPatient')),
      h('div', { class: 'row3' },
        field(t('patientDisplayName'), inputFor(d.patient, 'displayName', { placeholder: 'M. G.' })),
        field(t('patientLocalRef'), inputFor(d.patient, 'localReference')),
        field(t('patientWallet'), h('div', { class: 'with-btn' },
          inputFor(d.patient, 'verifiedBy', { placeholder: 'did:jwk:…', class: 'mono' }),
          button(t('useLocalWallet'), async () => { const w = await ensureWallet(); d.patient.verifiedBy = w.did; saveDraft(); render(); }, 'ghost')), t('walletHelp')))),

    d.prescriptionType === 'medication' ? medicationFields() : deviceFields(),

    h('fieldset', { class: 'copy' }, h('legend', null, t('patientCopy')),
      h('p', { class: 'muted small' }, t('channelHelp')),
      h('div', { class: 'radio-row' },
        ['wallet', 'printed'].map((k) => radio('channel', k, d.copyChannel, t(`ch_${k}`), (v) => { d.copyChannel = v; saveDraft(); render(); })))),

    h('div', { id: 'checks', class: 'checks' })),
  {
    id: 'prescription',
    actions: [
      select([['', t('loadAnExample')], ...Object.keys(EXAMPLES).map((k) => [k, t(`ex_${k}`)])], '', loadExample, { class: 'compact', 'aria-label': t('loadAnExample') }),
      button(t('clearForm'), () => { state.draft = emptyDraft(d.prescriptionType); state.intake = null; state.intakeText = ''; saveDraft(); render(); }, 'ghost'),
    ],
  });
}

function issuedCard() {
  if (!state.issued) return null;
  const { jwt, credential } = state.issued;
  const subject = credential.credentialSubject.id;
  const p = credential.credentialSubject.prescription;
  const printed = p.consent?.patientCopyChannel === 'printed';
  const name = `prescription-${p.case?.caseId ?? credential.id.split(':').pop()}.vc.jwt`;
  return card(t('issuedTitle'), h('div', null,
    h('p', { class: 'note ok big' }, '✓ ', t('issuedOk')),
    printed ? h('p', { class: 'note' }, t('printHandOver')) : !subject && h('p', { class: 'note warn' }, t('noWalletBinding')),
    p.prescriptionType === 'medication' && h('p', { class: 'note' }, t('medForPharmacy', { ref: officialRef(p) })),
    h('dl', { class: 'kv' },
      h('dt', null, 'ID'), h('dd', null, h('code', null, credential.id)),
      h('dt', null, t('prescribedBy')), h('dd', null, `${credential.issuer.name ?? ''} · `, h('code', null, shortDid(credential.issuer.id))),
      h('dt', null, t('walletId')), h('dd', null, subject ? h('code', null, shortDid(subject)) : '—')),
    h('div', { class: 'btns' },
      !printed && button(t('deliverLocal'), async () => {
        const w = await ensureWallet();
        if (!w.items.some((i) => i.id === credential.id)) w.items.unshift({ id: credential.id, jwt, receivedAt: new Date().toISOString(), shares: [] });
        saveWallet();
        state.delivered = true;
        render();
      }, 'primary'),
      button(t('printCopy'), () => printPatientCopy(state.issued), printed ? 'primary' : 'secondary'),
      button(t('download'), () => download(name, jwt)),
      button(t('copy'), (e) => copyText(jwt, e.currentTarget))),
    state.delivered && h('p', { class: 'note ok' }, t('delivered'), ' ', button(`${t('tabPatient')} →`, () => { state.tab = 'patient'; store.set('odp.tab', 'patient'); render(); }, 'link')),
    h('details', null, h('summary', null, t('technical')), h('pre', { class: 'code' }, JSON.stringify(credential, null, 2)))),
  { id: 'issued', tone: 'success' });
}

function clinicPanel() {
  const panel = h('div', { class: 'stack' }, clinicIdentityCard(), intakeCard(), prescriptionCard(), issuedCard());
  queueMicrotask(() => { refreshOdontogram(); refreshShade(); refreshChecks(); });
  return panel;
}

// ───────────────────────────── patient ─────────────────────────────
const verifyCache = new Map();
async function checkClinicSignature(jwt) {
  if (!verifyCache.has(jwt)) {
    verifyCache.set(jwt, (async () => {
      try {
        const { header } = decodeJws(jwt);
        return await verifyJws(jwt, jwkFromDid(String(header.kid).split('#')[0]));
      } catch { return false; }
    })());
  }
  return verifyCache.get(jwt);
}

function prescriptionItem(item) {
  const w = state.wallet;
  let credential;
  try { credential = decodeJws(item.jwt).payload; } catch { return null; }
  const p = credential.credentialSubject?.prescription ?? {};
  const c = p.case ?? {};
  const medication = p.prescriptionType === 'medication';
  const mine = credential.credentialSubject?.id === w.did;
  const { what, names } = workSummary(p);
  const sigEl = h('span', { class: 'pill' }, '…');
  checkClinicSignature(item.jwt).then((ok) => {
    sigEl.className = `pill ${ok ? 'ok' : 'miss'}`;
    sigEl.textContent = ok ? `✓ ${t('signedByClinic')}` : `✗ ${t('signatureBroken')}`;
  });
  const labInput = h('input', { placeholder: t('labNamePlaceholder'), value: state.lab.name || '' });
  const share = async () => {
    const lab = labInput.value.trim();
    if (!lab) { labInput.focus(); return; }
    const { jwt } = await presentToLab({ vcJwt: item.jwt, holder: w, audience: lab });
    item.shares.unshift({ lab, at: new Date().toISOString(), jwt });
    state.lastShare = jwt;
    store.set('odp.lastShare', jwt);
    saveWallet();
    render();
  };
  return h('article', { class: 'rx' },
    h('div', { class: 'rx-main' },
      h('div', { class: 'rx-head' },
        h('h3', null, what || '—'),
        sigEl),
      names && h('p', { class: 'muted' }, names),
      medication && [medicationTable(p.medication?.items), h('p', { class: 'note' }, t('medForPharmacy', { ref: officialRef(p) }))],
      h('dl', { class: 'kv' },
        h('dt', null, t('prescribedBy')), h('dd', null, `${p.dentist?.name ?? ''} · ${p.dentist?.clinic?.name ?? ''}`),
        c.implants?.length ? [h('dt', null, t('implants')), h('dd', null, c.implants.map((i) => `${i.tooth}: ${[i.system, i.model].filter(Boolean).join(' ')}`).join(' · '))] : null,
        c.material ? [h('dt', null, t('material')), h('dd', null, [c.material.substructure, c.material.veneering].filter(Boolean).join(' · '))] : null,
        !medication && [h('dt', null, t('readyBy')), h('dd', null, fmtDate(c.dueDate))],
        deliveryText(p) ? [h('dt', null, t('patientDelivery')), h('dd', null, deliveryText(p))] : null,
        !medication && [h('dt', null, t('caseId')), h('dd', null, h('code', null, c.caseId))]),
      medication ? null : mine
        ? h('div', { class: 'share' },
          h('h4', null, t('chooseLab')),
          h('div', { class: 'with-btn' }, labInput, button(t('shareWithLab'), share, 'primary')),
          h('p', { class: 'muted small' }, t('shareExplain')))
        : h('p', { class: 'note warn' }, t('notYours')),
      item.shares.length ? h('div', { class: 'shares' },
        h('h4', null, t('sharedWith')),
        h('ul', null, item.shares.map((s) => h('li', null,
          h('strong', null, s.lab), ` · ${new Date(s.at).toLocaleString(getLang())} `,
          button(t('openInLab'), () => openInLab(s.jwt, s.lab), 'link'),
          button(t('download'), () => download(`share-${c.caseId}-${s.lab.replace(/\W+/g, '_')}.vp.jwt`, s.jwt), 'link'),
          button(t('copy'), (e) => copyText(s.jwt, e.currentTarget), 'link'))))) : null,
      h('details', null, h('summary', null, t('technical')), h('pre', { class: 'code' }, JSON.stringify(credential, null, 2))),
      h('div', { class: 'btns' },
        button(t('printCopy'), () => printPatientCopy({ jwt: item.jwt, credential }), 'link'),
        button(t('removeFromWallet'), () => { w.items = w.items.filter((i) => i !== item); saveWallet(); render(); }, 'link danger'))),
    !medication && h('div', { class: 'rx-side' }, c.shade?.zones && shadeTooth(c.shade.zones),
      odontogram({ selected: c.teeth ?? [], implants: (c.implants ?? []).map((i) => i.tooth), readOnly: true })));
}

function patientPanel() {
  if (!state.wallet) {
    ensureWallet().then(render);
    return h('div', { class: 'stack' }, card(t('myWallet'), h('p', { class: 'muted' }, '…')));
  }
  const w = state.wallet;
  const ta = h('textarea', { rows: 3, placeholder: 'eyJhbGciOiJFUzI1NiIs…', class: 'mono' });
  const fileInput = h('input', { type: 'file', class: 'visually-hidden', id: 'rx-file', accept: '.jwt,.txt', onchange: async (e) => { ta.value = (await readFileText(e.target)).trim(); } });
  const msg = h('p', { class: 'note warn', hidden: true });
  const add = () => {
    const jwt = ta.value.trim();
    try {
      const { header, payload } = decodeJws(jwt);
      if (header.typ !== 'vc+jwt' || !payload.credentialSubject?.prescription) throw new Error('not a prescription');
      if (!w.items.some((i) => i.id === payload.id)) w.items.unshift({ id: payload.id, jwt, receivedAt: new Date().toISOString(), shares: [] });
      saveWallet();
      render();
    } catch {
      msg.hidden = false;
      msg.textContent = t('invalidInput');
    }
  };
  return h('div', { class: 'stack' },
    card(t('myWallet'), h('div', null,
      h('dl', { class: 'kv' }, h('dt', null, t('walletId')), h('dd', null, h('code', { class: 'wrap' }, shortDid(w.did)), ' ', button(t('copy'), (e) => copyText(w.did, e.currentTarget), 'link'))),
      h('p', { class: 'muted small' }, t('walletIdHelp')))),
    card(t('myPrescriptions'), w.items.length ? h('div', { class: 'rx-list' }, w.items.map(prescriptionItem)) : h('p', { class: 'muted' }, t('noPrescriptions'))),
    card(t('receiveTitle'), h('div', null,
      h('p', { class: 'muted small' }, t('receiveHelp')), ta, msg,
      h('div', { class: 'btns' }, button(t('addToWallet'), add, 'primary'), fileInput, h('label', { for: 'rx-file', class: 'btn ghost' }, t('openFile'))))));
}

// ───────────────────────────── lab ─────────────────────────────
async function runVerify() {
  if (!state.labInput.trim()) return;
  state.labResult = await verifyShared(state.labInput, { audience: state.lab.name.trim() || undefined });
  state.labResult.receivedText = state.labInput.trim();
  state.fileChecks = {};
  render();
}

function openInLab(jwt, labName) {
  if (!state.lab.name && labName) { state.lab.name = labName; saveLab(); }
  state.labInput = jwt;
  state.tab = 'lab';
  store.set('odp.tab', 'lab');
  runVerify();
}

function workOrder(r) {
  const p = r.prescription;
  if (!p) return null;
  if (p.prescriptionType === 'medication') {
    return card(t('workOrder'), h('div', null,
      h('p', { class: 'note warn big' }, t('medNotForLab', { ref: officialRef(p) })),
      medicationTable(p.medication?.items)), { tone: 'danger' });
  }
  const c = p.case ?? {};
  const credId = r.credential?.id;
  const saved = state.lab.cases?.[credId];
  const status = saved?.status ?? 'received';
  const fileCheck = h('input', {
    type: 'file', class: 'visually-hidden', id: 'check-file',
    onchange: async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const hash = `sha256:${await sha256Hex(new Uint8Array(await file.arrayBuffer()))}`;
      state.fileChecks[file.name] = (p.attachments ?? []).some((a) => a.hash === hash);
      render();
    },
  });
  const accept = () => {
    state.lab.cases = state.lab.cases ?? {};
    state.lab.cases[credId] = { status, acceptedAt: new Date().toISOString(), caseId: c.caseId, dueDate: c.dueDate, workType: c.workType, teeth: c.teeth, arches: c.arches, jwt: r.receivedText };
    saveLab();
    render();
  };
  const setStatus = (v) => {
    if (state.lab.cases?.[credId]) { state.lab.cases[credId].status = v; saveLab(); }
    render();
  };
  return card(`${t('workOrder')} · ${c.caseId}`, h('div', { class: 'wo' },
    h('div', { class: 'wo-head' },
      h('div', null, h('h3', null, workSummary(p).what), h('p', { class: 'muted' }, `${t('dueDate')}: `, h('strong', null, fmtDate(c.dueDate)), c.priority === 'urgent' ? h('span', { class: 'pill miss' }, t('priority_urgent')) : null)),
      h('div', { class: 'wo-status' },
        field(t('status'), select(['received', 'inProduction', 'inTryIn', 'delivered'].map((s) => [s, t(`st_${s}`)]), status, setStatus, { disabled: !saved || null })),
        saved ? h('span', { class: 'pill ok' }, `✓ ${t('accepted')}`) : button(t('acceptCase'), accept, 'primary', { disabled: !r.ok || null }))),
    h('div', { class: 'wo-grid' },
      h('div', null,
        h('h4', null, t('prescriber')),
        h('p', null, h('strong', null, p.dentist?.name), h('br'), `${t('licenseNumber')}: ${p.dentist?.licenseNumber ?? '—'}`, h('br'), p.dentist?.clinic?.name, p.dentist?.clinic?.address ? [h('br'), p.dentist.clinic.address] : null),
        h('h4', null, t('patientRef')),
        h('p', null, [p.patient?.displayName, p.patient?.localReference ? `#${p.patient.localReference}` : null].filter(Boolean).join(' · ') || '—', h('br'), h('code', { class: 'tiny' }, shortDid(r.holder ?? r.subjectDid))),
        h('h4', null, t('material')),
        h('p', null, [c.material?.substructure, c.material?.veneering].filter(Boolean).join(' · ') || '—'),
        c.occlusion?.antagonist ? [h('h4', null, t('occlusion')), h('p', null, t(`ant_${c.occlusion.antagonist}`))] : null,
        deliveryText(p) ? [h('h4', null, t('deliverTo')), h('p', null, deliveryText(p))] : null),
      h('div', null,
        h('h4', null, `${t('teeth')}: ${formatTeeth(c.teeth ?? [])}${c.arches?.length ? ` · ${t('arches')}: ${archText(c.arches)}` : ''}`),
        odontogram({ selected: c.teeth ?? [], implants: (c.implants ?? []).map((i) => i.tooth), readOnly: true })),
      c.shade?.zones ? h('div', { class: 'wo-shade' }, h('h4', null, t('shade')), shadeTooth(c.shade.zones), h('span', { class: 'muted tiny' }, GUIDE_NAMES[c.shade?.guide] ?? '')) : h('div')),
    c.implants?.length ? [h('h4', null, t('implants')), h('div', { class: 'table-wrap' }, h('table', { class: 'implants ro' },
      h('thead', null, h('tr', null, [t('tooth'), t('system'), t('model'), t('platform'), t('diameter'), t('length'), t('retention')].map((x) => h('th', null, x)))),
      h('tbody', null, c.implants.map((i) => h('tr', null, [i.tooth, i.system, i.model, i.platform, i.diameter, i.length, i.retention ? t(`ret_${i.retention}`) : ''].map((v) => h('td', null, v ?? '')))))))] : null,
    c.stages && Object.keys(c.stages).length ? [h('h4', null, t('stages')), h('ul', { class: 'pills' }, Object.entries(c.stages).map(([k, v]) => h('li', { class: 'pill' }, `${k}: ${Array.isArray(v) ? v.map(fmtDate).join(', ') : fmtDate(v)}`)))] : null,
    c.notes ? [h('h4', null, t('notes')), h('blockquote', null, c.notes)] : null,
    p.attachments?.length ? [h('h4', null, t('attachments')),
      h('ul', { class: 'attach-list' }, p.attachments.map((a) => h('li', null, h('span', { class: 'pill' }, t(`kind_${a.kind}`)), ' ', h('strong', null, a.reference), ' ', h('code', { class: 'tiny' }, `${a.hash.slice(0, 19)}…`)))),
      Object.entries(state.fileChecks).map(([name, ok]) => h('p', { class: `note ${ok ? 'ok' : 'warn'}` }, `${name} — ${ok ? t('fileMatches') : t('fileNoMatch')}`)),
      fileCheck, h('label', { for: 'check-file', class: 'btn ghost' }, t('checkFile'))] : null,
    h('div', { class: 'btns' }, button(t('exportJson'), () => download(`work-order-${c.caseId}.json`, JSON.stringify({
      prescription: p,
      verification: { ok: r.ok, checks: r.checks, issuer: r.issuer, holder: r.holder ?? null, audience: r.audience ?? null, verifiedAt: new Date().toISOString() },
      traceability: { status },
    }, null, 2), 'application/json')))));
}

function verificationCard(r) {
  const order = ['issuerSignature', 'issuerMatchesKey', 'format', 'notBeforeValidFrom', 'holderSignature', 'holderMatchesKey', 'presentationFormat', 'holderBinding', 'audience', 'prescriptionValid'];
  const checks = [...r.checks].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  return card(t('verification'), h('div', null,
    h('p', { class: `note big ${r.ok ? 'ok' : 'warn'}` }, r.ok ? `✓ ${t('verifiedOk')}` : `✗ ${t('verifiedNotOk')}`),
    r.bareCredential && h('p', { class: 'note warn' }, t('bareCredential')),
    h('ul', { class: 'checklist' }, checks.map((c) => h('li', { class: c.ok ? 'ok' : 'bad' }, h('span', { class: 'icon', 'aria-hidden': 'true' }, c.ok ? '✓' : '✗'), t(`chk_${c.id}`, { version: '', ...(c.params ?? {}) }), c.id === 'audience' && !c.ok && c.params?.got ? h('span', { class: 'muted small' }, ` (${c.params.got})`) : null))),
    !state.lab.name && h('p', { class: 'muted small' }, t('labNameHelp')),
    r.validation && findingsList(r.validation),
    r.issuer && h('dl', { class: 'kv' },
      h('dt', null, t('prescribedBy')), h('dd', null, `${r.issuer.name ?? ''} · `, h('code', null, shortDid(r.issuer.did))),
      r.holder ? [h('dt', null, t('patientRef')), h('dd', null, h('code', null, shortDid(r.holder)))] : null)),
  { tone: r.ok ? 'success' : 'danger' });
}

function labPanel() {
  const lab = state.lab;
  const ta = h('textarea', { rows: 3, placeholder: 'eyJhbGciOiJFUzI1NiIs…', class: 'mono', value: state.labInput, oninput: (e) => { state.labInput = e.target.value; } });
  const fileInput = h('input', { type: 'file', class: 'visually-hidden', id: 'lab-file', accept: '.jwt,.txt', onchange: async (e) => { state.labInput = (await readFileText(e.target)).trim(); ta.value = state.labInput; } });
  const cases = Object.entries(lab.cases ?? {});
  return h('div', { class: 'stack' },
    card(t('labIdentity'), h('div', null,
      field(t('labName'), h('input', { value: lab.name, placeholder: 'Laboratori …', oninput: (e) => { lab.name = e.target.value; saveLab(); } }), t('labNameHelp')))),
    card(t('receiveCase'), h('div', null,
      h('p', { class: 'muted small' }, t('receiveCaseHelp')), ta,
      h('div', { class: 'btns' },
        button(t('verify'), runVerify, 'primary'),
        fileInput, h('label', { for: 'lab-file', class: 'btn ghost' }, t('openFile')),
        state.lastShare && button(t('loadLastShare'), () => { state.labInput = state.lastShare; runVerify(); }, 'ghost')))),
    state.labResult && verificationCard(state.labResult),
    state.labResult && workOrder(state.labResult),
    card(t('inbox'), cases.length
      ? h('table', { class: 'inbox' },
        h('tbody', null, cases.map(([id, cs]) => h('tr', null,
          h('td', null, h('code', null, cs.caseId)),
          h('td', null, [cs.workType ? t(`wt_${cs.workType}`) : '—', cs.teeth?.length ? formatTeeth(cs.teeth) : null, cs.arches?.length ? archText(cs.arches) : null].filter(Boolean).join(' · ')),
          h('td', null, fmtDate(cs.dueDate)),
          h('td', null, h('span', { class: 'pill' }, t(`st_${cs.status}`))),
          h('td', null, button(t('open'), () => { state.labInput = cs.jwt; runVerify(); }, 'link'))))))
      : h('p', { class: 'muted' }, t('noCases'))));
}

// ───────────────────────────── page ─────────────────────────────
function footer() {
  return h('footer', { class: 'foot' },
    h('p', null, t('footer')),
    button(t('resetDemo'), () => {
      if (!confirm(t('resetConfirm'))) return;
      store.clear();
      location.reload();
    }, 'link'));
}

function render() {
  document.documentElement.lang = getLang();
  document.title = `${t('appTitle')} — ${t('appSubtitle')}`;
  const panel = state.tab === 'patient' ? patientPanel() : state.tab === 'lab' ? labPanel() : clinicPanel();
  const root = document.getElementById('app');
  const y = window.scrollY;
  root.replaceChildren(...[
    header(),
    h('p', { class: 'privacy' }, '🔒 ', t('privacyNote')),
    storageOk ? null : h('p', { class: 'note warn' }, t('storageUnavailable')),
    tabs(),
    h('main', { role: 'tabpanel' }, panel),
    footer(),
  ].filter(Boolean));
  window.scrollTo(0, y);
}

(function start() {
  const saved = store.get('odp.lang', null);
  const nav = (navigator.language || 'en').slice(0, 2);
  setLang(saved ?? (LANGS[nav] ? nav : 'en'));
  render();
}());
