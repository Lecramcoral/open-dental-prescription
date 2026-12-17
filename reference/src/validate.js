/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

// Validation in two layers:
//   1. structure — the JSON Schema in /schema (the normative, machine-readable format);
//   2. clinical sense — rules a schema cannot express (dates, implant positions,
//      bridge continuity, what a surgical guide needs…), reported as errors
//      (block issuing) or warnings.
// Every finding has a stable `code` so any UI can translate it.
// Documents declare their version in meta.version; v0.1 and v0.2 are both understood.

import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import schema01 from '../../schema/open-dental-prescription-0.1.schema.json' with { type: 'json' };
import schema02 from '../../schema/open-dental-prescription-0.2.schema.json' with { type: 'json' };
import { isContiguous, isFdiTooth } from './fdi.js';

export const schema = schema02;
export const SCHEMA_ID = schema02.$id;
export const CURRENT_VERSION = '0.2.0-draft';

export const FIXED_WORK_TYPES = ['crown', 'bridge', 'implantRestoration', 'inlayOnlay', 'veneer', 'postAndCore', 'provisional'];
export const ARCH_WORK_TYPES = ['denture', 'partialDenture', 'aligner', 'orthodonticAppliance', 'retainer', 'splint', 'sportsGuard', 'sleepApneaDevice', 'bleachingTray', 'customTray', 'studyModel'];

let compiled = null;
function validators() {
  if (!compiled) {
    const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, allowMatchingProperties: true });
    addFormats(ajv, ['date', 'uri']);
    compiled = { '0.1': ajv.compile(schema01), '0.2': ajv.compile(schema02) };
  }
  return compiled;
}

/** Which schema a document asks for (defaults to the current one). */
export function schemaVersionOf(doc) {
  const v = String(doc?.meta?.version ?? '');
  return v.startsWith('0.1.') ? '0.1' : '0.2';
}

function toPath(instancePath) {
  return instancePath.replace(/^\//, '').replace(/\//g, '.');
}

function mapSchemaError(e) {
  const base = toPath(e.instancePath);
  switch (e.keyword) {
    case 'required':
      return { code: 'required', path: base ? `${base}.${e.params.missingProperty}` : e.params.missingProperty };
    case 'additionalProperties':
      return { code: 'unknownField', path: base ? `${base}.${e.params.additionalProperty}` : e.params.additionalProperty };
    case 'enum':
    case 'const':
      return { code: 'notAllowed', path: base, params: { allowed: e.params.allowedValues ?? [e.params.allowedValue] } };
    case 'format':
      return { code: 'format', path: base, params: { format: e.params.format } };
    case 'minItems':
      return { code: 'empty', path: base };
    case 'minLength':
    case 'pattern':
      return { code: base.endsWith('hash') ? 'hashFormat' : 'empty', path: base };
    case 'type':
      return { code: 'type', path: base, params: { type: e.params.type } };
    case 'not':
      return { code: 'wrongBlock', path: base };
    default:
      return { code: 'schema', path: base, params: { message: e.message } };
  }
}

function dedupe(list) {
  const seen = new Set();
  return list.filter((f) => {
    const k = `${f.code}|${f.path}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const IMPLANT_WORDS = /implant/i; // implant / implants / implante / implantes

function caseChecks(doc, errors, warnings) {
  const c = doc?.case ?? {};
  const teeth = Array.isArray(c.teeth) ? c.teeth.filter(isFdiTooth) : [];
  const implants = Array.isArray(c.implants) ? c.implants : [];

  if (c.receivedAt && c.dueDate && c.dueDate < c.receivedAt) {
    errors.push({ code: 'dueBeforeReceived', path: 'case.dueDate' });
  }

  const seen = new Set();
  implants.forEach((imp, i) => {
    if (isFdiTooth(imp?.tooth) && !teeth.includes(imp.tooth)) {
      errors.push({ code: 'implantToothNotInCase', path: `case.implants.${i}.tooth`, params: { tooth: imp.tooth } });
    }
    if (seen.has(imp?.tooth)) errors.push({ code: 'duplicateImplant', path: `case.implants.${i}.tooth`, params: { tooth: imp.tooth } });
    seen.add(imp?.tooth);
  });

  if (implants.length === 0 && IMPLANT_WORDS.test(c.notes ?? '')) {
    warnings.push({ code: 'implantsMentionedNoReferences', path: 'case.implants' });
  }

  if (c.workType === 'bridge') {
    if (teeth.length < 2) warnings.push({ code: 'bridgeTooShort', path: 'case.teeth' });
    else if (!isContiguous(teeth)) warnings.push({ code: 'bridgeNotContiguous', path: 'case.teeth' });
  }

  if (FIXED_WORK_TYPES.includes(c.workType) && c.workType !== 'postAndCore') {
    const z = c.shade?.zones ?? {};
    if (!z.cervical && !z.middle && !z.incisal) warnings.push({ code: 'shadeMissing', path: 'case.shade' });
  }

  if (c.workType === 'surgicalGuide') {
    const kinds = (doc.attachments ?? []).map((a) => a.kind);
    if (!kinds.includes('cbct') && !kinds.includes('radiograph')) warnings.push({ code: 'surgicalGuideNeedsCbct', path: 'attachments' });
    if (!kinds.includes('intraoralScan')) warnings.push({ code: 'surgicalGuideNeedsScan', path: 'attachments' });
  }

  const stages = c.stages ?? {};
  const stageDates = Object.entries(stages).flatMap(([k, v]) => (Array.isArray(v) ? v.map((d) => [k, d]) : [[k, v]]));
  for (const [k, d] of stageDates) {
    if (typeof d === 'string' && ((c.receivedAt && d < c.receivedAt) || (c.dueDate && d > c.dueDate))) {
      warnings.push({ code: 'stageOutsideWindow', path: `case.stages.${k}`, params: { date: d } });
    }
  }
}

function medicationChecks(doc, errors, warnings) {
  const items = doc?.medication?.items ?? [];
  const names = new Set();
  items.forEach((it, i) => {
    const key = String(it?.name ?? '').trim().toLowerCase();
    if (key && names.has(key)) warnings.push({ code: 'medicationDuplicate', path: `medication.items.${i}.name`, params: { name: it.name } });
    names.add(key);
    const missing = ['dose', 'frequency', 'duration'].filter((k) => !String(it?.[k] ?? '').trim() && !(k === 'frequency' && it?.asNeeded));
    if (missing.length) warnings.push({ code: 'medicationIncomplete', path: `medication.items.${i}`, params: { name: it?.name ?? '', missing: missing.join(', ') } });
  });
}

/** Clinical-sense checks on a (structurally plausible) prescription. */
export function semanticChecks(doc) {
  const errors = [];
  const warnings = [];
  const type = doc?.prescriptionType ?? (doc?.case ? 'customDevice' : undefined);
  if (type === 'customDevice') caseChecks(doc, errors, warnings);
  if (type === 'medication') medicationChecks(doc, errors, warnings);
  if (doc?.consent && doc.consent.patientCopyIssued === false && schemaVersionOf(doc) === '0.1') {
    warnings.push({ code: 'patientCopyNotIssued', path: 'consent.patientCopyIssued' });
  }
  return { errors, warnings };
}

/**
 * Validate a prescription document (v0.1 or v0.2, by its meta.version).
 * @returns {{valid: boolean, version: string, errors: object[], warnings: object[]}}
 */
export function validatePrescription(doc) {
  const version = schemaVersionOf(doc);
  const validate = validators()[version];
  const ok = validate(doc);
  const raw = ok ? [] : (validate.errors ?? []);
  const schemaErrors = dedupe(raw.filter((e) => e.keyword !== 'if' && e.keyword !== 'anyOf').map(mapSchemaError))
    // the teeth-or-arches rule reports as two 'required' errors; replace them with one clear finding
    .filter((e) => !(raw.some((r) => r.keyword === 'anyOf' && /case$/.test(r.instancePath)) && e.code === 'required' && /^case\.(teeth|arches)$/.test(e.path)));
  if (raw.some((e) => e.keyword === 'anyOf' && /case$/.test(e.instancePath))) {
    schemaErrors.push({ code: 'teethOrArches', path: 'case.teeth' });
  }
  const sem = semanticChecks(doc);
  const errors = dedupe([...schemaErrors, ...sem.errors]);
  return { valid: errors.length === 0, version, errors, warnings: sem.warnings };
}
