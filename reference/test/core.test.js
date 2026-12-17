/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validatePrescription } from '../src/validate.js';
import { parseIntake } from '../src/intake.js';
import { expandRange, isContiguous, formatTeeth, toothName } from '../src/fdi.js';
import { generateIdentity, sha256Hex } from '../src/crypto.js';
import { issuePrescription, presentToLab, verifyPresentation, verifyShared } from '../src/credentials.js';

const example = JSON.parse(readFileSync(new URL('../../docs/example-prescription.json', import.meta.url), 'utf8'));
const clone = (x) => structuredClone(x);
const codes = (list) => list.map((f) => f.code);

test('the published example validates', () => {
  const r = validatePrescription(example);
  assert.equal(r.valid, true, JSON.stringify(r.errors));
  assert.deepEqual(r.warnings, []);
});

test('structure: missing due date, bad tooth, bad shade, unknown field', () => {
  const d = clone(example);
  delete d.case.dueDate;
  d.case.teeth.push(19);
  d.case.shade.zones.middle = 'Z9';
  d.extra = true;
  const r = validatePrescription(d);
  assert.equal(r.valid, false);
  assert.ok(r.errors.some((e) => e.code === 'required' && e.path === 'case.dueDate'));
  assert.ok(r.errors.some((e) => e.code === 'notAllowed' && e.path === 'case.teeth.3'));
  assert.ok(r.errors.some((e) => e.code === 'notAllowed' && e.path === 'case.shade.zones.middle'));
  assert.ok(r.errors.some((e) => e.code === 'unknownField' && e.path === 'extra'));
});

test('conditional fields: implant restoration needs implants, fixed work needs material', () => {
  const d = clone(example);
  d.case.workType = 'implantRestoration';
  delete d.case.implants;
  delete d.case.material;
  const r = validatePrescription(d);
  assert.ok(r.errors.some((e) => e.path === 'case.implants'));
  assert.ok(r.errors.some((e) => e.path === 'case.material'));
  const splint = clone(example);
  splint.case.workType = 'splint';
  delete splint.case.material;
  delete splint.case.implants;
  splint.case.notes = 'Night guard';
  assert.equal(validatePrescription(splint).valid, true);
});

test('clinical sense: dates, implant positions, bridge continuity, patient copy', () => {
  const d = clone(example);
  d.case.dueDate = '2027-02-01';
  d.case.implants[0].tooth = 16;
  d.case.teeth = [13, 15, 16];
  d.consent.patientCopyIssued = false;
  const r = validatePrescription(d);
  assert.ok(codes(r.errors).includes('dueBeforeReceived'));
  assert.ok(codes(r.warnings).includes('bridgeNotContiguous'));
  assert.ok(codes(r.warnings).includes('patientCopyNotIssued'));
  const notInCase = clone(example);
  notInCase.case.implants[1].tooth = 16;
  assert.ok(codes(validatePrescription(notInCase).errors).includes('implantToothNotInCase'));
  const noRefs = clone(example);
  delete noRefs.case.implants;
  assert.ok(codes(validatePrescription(noRefs).warnings).includes('implantsMentionedNoReferences'));
});

test('delivery: to the prescribing clinic by default; another clinic needs an address', () => {
  const d = clone(example);
  assert.equal(d.case.delivery.to, 'prescribingClinic');
  d.case.delivery = { to: 'otherClinic' };
  const r = validatePrescription(d);
  assert.ok(r.errors.some((e) => e.code === 'required' && e.path === 'case.delivery.address'), JSON.stringify(r.errors));
  d.case.delivery.address = 'Carrer Fictici 2, 08002 Barcelona';
  assert.equal(validatePrescription(d).valid, true);
});

test('FDI helpers', () => {
  assert.deepEqual(expandRange(13, 15), [15, 14, 13]);
  assert.deepEqual(expandRange(12, 22), [12, 11, 21, 22]);
  assert.equal(expandRange(13, 43), null);
  assert.equal(isContiguous([13, 14, 15]), true);
  assert.equal(isContiguous([11, 21]), true);
  assert.equal(isContiguous([13, 15]), false);
  assert.equal(formatTeeth([15, 14, 13, 36, 37]), '13–15, 36–37');
  assert.equal(toothName(13, 'ca'), 'caní superior dret');
});

const today = new Date(2027, 1, 20);

test('intake (CA): the paper-form case — finds what is there, flags what is missing', () => {
  const r = parseIntake('Pont de 13 a 15 sobre implants, color A2. Per al 10/03', { today });
  const c = r.prescription.case;
  assert.equal(c.workType, 'bridge');
  assert.deepEqual(c.teeth, [13, 14, 15]);
  assert.equal(c.dueDate, '2027-03-10');
  assert.deepEqual(c.shade.zones, { cervical: 'A2', middle: 'A2', incisal: 'A2' });
  assert.deepEqual(c.implants.map((i) => i.tooth), [13, 15]);
  assert.deepEqual(r.guesses.map((g) => g.reason), ['bridgeEnds']);
  assert.ok(r.missing.includes('implantSystem'));
  assert.ok(r.missing.includes('material'));
});

test('intake (ES): implant system, dimensions, retention, material, licence', () => {
  const r = parseIntake('Puente del 13 al 15 sobre implantes Straumann BLT 4.1x10, atornillado, zirconio monolítico, color A3. Para el 10 de marzo. Nº Col. 12345', { today });
  const c = r.prescription.case;
  assert.equal(c.workType, 'bridge');
  assert.deepEqual(c.teeth, [13, 14, 15]);
  assert.equal(c.implants[0].system, 'Straumann');
  assert.equal(c.implants[0].model, 'BLT');
  assert.equal(c.implants[0].diameter, '4.1 mm');
  assert.equal(c.implants[0].length, '10 mm');
  assert.equal(c.implants[0].retention, 'screwRetained');
  assert.equal(c.material.substructure, 'zirconia');
  assert.equal(r.prescription.dentist.licenseNumber, '12345');
  assert.deepEqual(r.missing, []);
});

test('intake (EN): zones, urgency; numbers that are not teeth are ignored', () => {
  const r = parseIntake('Crown on 21, implant Nobel Active, shade A1 incisal A2 cervical, lithium disilicate, due 2027-03-04 urgent', { today });
  const c = r.prescription.case;
  assert.equal(c.workType, 'crown');
  assert.deepEqual(c.teeth, [21]);
  assert.deepEqual(c.shade.zones, { cervical: 'A2', middle: undefined, incisal: 'A1' });
  assert.equal(c.priority, 'urgent');
  const ages = parseIntake('Corona 36 metal-ceràmica, color a3,5, pacient de 45 anys, en 7 dies', { today });
  assert.deepEqual(ages.prescription.case.teeth, [36]);
  assert.equal(ages.prescription.case.shade.zones.cervical, 'A3.5');
  assert.equal(ages.prescription.case.dueDate, '2027-02-27');
});

test('intake: full-arch appliances', () => {
  const r = parseIntake('Fèrula de descàrrega superior', { today });
  assert.equal(r.prescription.case.workType, 'splint');
  assert.equal(r.prescription.case.teeth.length, 16);
  assert.ok(r.missing.includes('dueDate'));
});

test('credential: issue → patient shares with one lab → lab verifies', async () => {
  const clinic = await generateIdentity();
  const patient = await generateIdentity();
  const { jwt } = await issuePrescription({ prescription: example, issuer: { ...clinic, name: 'Clinic' }, subjectDid: patient.did });
  const shared = await presentToLab({ vcJwt: jwt, holder: patient, audience: 'Lab A' });
  const r = await verifyPresentation(shared.jwt, { audience: 'Lab A' });
  assert.equal(r.ok, true, JSON.stringify(r.checks));
  assert.deepEqual(r.prescription.case.teeth, [13, 14, 15]);
  assert.equal(r.issuer.did, clinic.did);
  assert.equal(r.holder, patient.did);
});

test('credential: someone else cannot present the patient\'s prescription', async () => {
  const clinic = await generateIdentity();
  const patient = await generateIdentity();
  const other = await generateIdentity();
  const { jwt } = await issuePrescription({ prescription: example, issuer: clinic, subjectDid: patient.did });
  const shared = await presentToLab({ vcJwt: jwt, holder: other, audience: 'Lab A' });
  const r = await verifyPresentation(shared.jwt);
  assert.equal(r.ok, false);
  assert.deepEqual(r.checks.filter((c) => !c.ok).map((c) => c.id), ['holderBinding']);
});

test('credential: tampering, wrong audience and invalid prescriptions are caught', async () => {
  const clinic = await generateIdentity();
  const patient = await generateIdentity();
  const { jwt } = await issuePrescription({ prescription: example, issuer: clinic, subjectDid: patient.did });
  const [h, p, s] = jwt.split('.');
  const payload = JSON.parse(Buffer.from(p, 'base64url'));
  payload.credentialSubject.prescription.case.shade.zones.incisal = 'A1';
  const tampered = `${h}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.${s}`;
  const t = await verifyShared(tampered);
  assert.ok(t.checks.some((c) => c.id === 'issuerSignature' && !c.ok));
  const shared = await presentToLab({ vcJwt: jwt, holder: patient, audience: 'Lab A' });
  const wrongLab = await verifyPresentation(shared.jwt, { audience: 'Lab B' });
  assert.deepEqual(wrongLab.checks.filter((c) => !c.ok).map((c) => c.id), ['audience']);
  const bad = clone(example);
  delete bad.case.dueDate;
  await assert.rejects(issuePrescription({ prescription: bad, issuer: clinic }), /does not validate/);
});

test('attachment integrity hash format matches the schema', async () => {
  const hex = await sha256Hex(new TextEncoder().encode('scan'));
  const d = clone(example);
  d.attachments[0].hash = `sha256:${hex}`;
  assert.equal(validatePrescription(d).valid, true);
});
