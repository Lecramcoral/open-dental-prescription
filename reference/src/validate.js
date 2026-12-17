/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

// Validation in two layers:
//   1. structure — the JSON Schema in /schema (the normative, machine-readable format);
//   2. clinical sense — rules a schema cannot express (dates, implant positions,
//      bridge continuity…), reported as errors (block issuing) or warnings.
// Every finding has a stable `code` so any UI can translate it.

import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import schema from '../../schema/open-dental-prescription-0.1.schema.json' with { type: 'json' };
import { isContiguous, isFdiTooth } from './fdi.js';

export { schema };
export const SCHEMA_ID = schema.$id;

let compiled = null;
function validator() {
  if (!compiled) {
    const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, allowMatchingProperties: true });
    addFormats(ajv, ['date', 'uri']);
    compiled = ajv.compile(schema);
  }
  return compiled;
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

/** Clinical-sense checks on a (structurally plausible) prescription. */
export function semanticChecks(doc) {
  const errors = [];
  const warnings = [];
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

  if (['bridge', 'crown', 'implantRestoration'].includes(c.workType)) {
    const z = c.shade?.zones ?? {};
    if (!z.cervical && !z.middle && !z.incisal) warnings.push({ code: 'shadeMissing', path: 'case.shade' });
  }

  const stages = c.stages ?? {};
  const stageDates = Object.entries(stages).flatMap(([k, v]) => (Array.isArray(v) ? v.map((d) => [k, d]) : [[k, v]]));
  for (const [k, d] of stageDates) {
    if (typeof d === 'string' && ((c.receivedAt && d < c.receivedAt) || (c.dueDate && d > c.dueDate))) {
      warnings.push({ code: 'stageOutsideWindow', path: `case.stages.${k}`, params: { date: d } });
    }
  }

  if (doc?.consent && doc.consent.patientCopyIssued === false) {
    warnings.push({ code: 'patientCopyNotIssued', path: 'consent.patientCopyIssued' });
  }

  return { errors, warnings };
}

/**
 * Validate a prescription document.
 * @returns {{valid: boolean, errors: object[], warnings: object[]}}
 */
export function validatePrescription(doc) {
  const validate = validator();
  const ok = validate(doc);
  const schemaErrors = ok
    ? []
    : dedupe((validate.errors ?? []).filter((e) => e.keyword !== 'if').map(mapSchemaError));
  const sem = semanticChecks(doc);
  const errors = [...schemaErrors, ...sem.errors];
  return { valid: errors.length === 0, errors, warnings: sem.warnings };
}
