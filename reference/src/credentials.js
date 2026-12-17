/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

// The prescription as a W3C Verifiable Credential (VC Data Model 2.0),
// secured with JOSE (typ "vc+jwt", ES256):
//
//   clinic ──issues──▶ patient wallet ──presents to a lab of their choice──▶ lab verifies
//
// - The clinic signs the prescription with its key (issuer = did:jwk).
// - The patient always gets a copy: bound to their wallet key (credentialSubject.id)
//   or printed by the clinic (consent.patientCopyChannel).
// - The patient shares it by wrapping it in a Verifiable Presentation signed with
//   their own key, addressed to one lab (aud) — so a copied file alone proves nothing.
// - The lab checks both signatures, the binding, and validates the prescription.

import { signJws, decodeJws, verifyJws, jwkFromDid, randomId } from './crypto.js';
import { validatePrescription, SCHEMA_ID } from './validate.js';

export const VC_CONTEXT = 'https://www.w3.org/ns/credentials/v2';
export const CREDENTIAL_TYPE = 'DentalPrescriptionCredential';
const ENVELOPE_PREFIX = 'data:application/vc+jwt,';

const isoSeconds = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z');
const didOf = (kid) => String(kid ?? '').split('#')[0];

/**
 * Clinic side. Throws (with .validation) if the prescription does not validate.
 * @param {{prescription: object, issuer: {did: string, privateJwk: object, name?: string}, subjectDid?: string, now?: Date}} args
 */
export async function issuePrescription({ prescription, issuer, subjectDid, now = new Date() }) {
  const validation = validatePrescription(prescription);
  if (!validation.valid) {
    const err = new Error('The prescription does not validate; it cannot be issued.');
    err.validation = validation;
    throw err;
  }
  // The patient always gets a copy. A digital copy is bound to the patient's wallet.
  const channel = prescription?.consent?.patientCopyChannel;
  if (channel === 'wallet' && (!subjectDid || subjectDid !== prescription?.patient?.verifiedBy)) {
    throw new Error("A digital patient copy must be issued to the wallet named in patient.verifiedBy.");
  }
  const credential = {
    '@context': [VC_CONTEXT],
    id: `urn:uuid:${randomId()}`,
    type: ['VerifiableCredential', CREDENTIAL_TYPE],
    issuer: { id: issuer.did, ...(issuer.name ? { name: issuer.name } : {}) },
    validFrom: isoSeconds(now),
    credentialSchema: { id: SCHEMA_ID, type: 'JsonSchema' },
    credentialSubject: { ...(subjectDid ? { id: subjectDid } : {}), prescription },
  };
  const jwt = await signJws({ alg: 'ES256', typ: 'vc+jwt', cty: 'vc', kid: `${issuer.did}#0` }, credential, issuer.privateJwk);
  return { jwt, credential, validation };
}

/**
 * Patient side: share one credential with one lab.
 * @param {{vcJwt: string, holder: {did: string, privateJwk: object}, audience: string, nonce?: string, now?: Date}} args
 */
export async function presentToLab({ vcJwt, holder, audience, nonce = randomId(), now = new Date() }) {
  const presentation = {
    '@context': [VC_CONTEXT],
    id: `urn:uuid:${randomId()}`,
    type: ['VerifiablePresentation'],
    holder: holder.did,
    verifiableCredential: [{ '@context': VC_CONTEXT, id: `${ENVELOPE_PREFIX}${vcJwt}`, type: 'EnvelopedVerifiableCredential' }],
    aud: audience,
    nonce,
    iat: Math.floor(now.getTime() / 1000),
  };
  const jwt = await signJws({ alg: 'ES256', typ: 'vp+jwt', cty: 'vp', kid: `${holder.did}#0` }, presentation, holder.privateJwk);
  return { jwt, presentation };
}

/** Lab side, for a bare credential (no proof that the patient is the one sharing it). */
export async function verifyCredential(vcJwt, { now = new Date() } = {}) {
  const checks = [];
  const add = (id, ok, params) => checks.push({ id, ok: Boolean(ok), ...(params ? { params } : {}) });
  let credential = null;
  let validation = null;
  let issuerDid = null;
  try {
    const { header, payload } = decodeJws(vcJwt);
    credential = payload;
    issuerDid = didOf(header.kid);
    add('format', header.typ === 'vc+jwt' && Array.isArray(payload.type) && payload.type.includes(CREDENTIAL_TYPE));
    add('issuerMatchesKey', payload.issuer?.id === issuerDid);
    add('issuerSignature', await verifyJws(vcJwt, jwkFromDid(issuerDid)));
    add('notBeforeValidFrom', !payload.validFrom || new Date(payload.validFrom) <= new Date(now.getTime() + 5 * 60 * 1000));
    validation = validatePrescription(payload.credentialSubject?.prescription);
    add('prescriptionValid', validation.valid, { errors: validation.errors.length, version: `v${validation.version}` });
  } catch (e) {
    add('format', false, { message: e.message });
  }
  return {
    ok: checks.length > 0 && checks.every((c) => c.ok),
    checks,
    credential,
    prescription: credential?.credentialSubject?.prescription ?? null,
    issuer: issuerDid ? { did: issuerDid, name: credential?.issuer?.name } : null,
    subjectDid: credential?.credentialSubject?.id ?? null,
    validation,
  };
}

/** Lab side, for what a patient shares: a presentation wrapping the credential. */
export async function verifyPresentation(vpJwt, { audience, now = new Date() } = {}) {
  const checks = [];
  const add = (id, ok, params) => checks.push({ id, ok: Boolean(ok), ...(params ? { params } : {}) });
  let presentation = null;
  let holderDid = null;
  let inner = null;
  try {
    const { header, payload } = decodeJws(vpJwt);
    presentation = payload;
    holderDid = didOf(header.kid);
    add('presentationFormat', header.typ === 'vp+jwt' && Array.isArray(payload.type) && payload.type.includes('VerifiablePresentation'));
    add('holderMatchesKey', payload.holder === holderDid);
    add('holderSignature', await verifyJws(vpJwt, jwkFromDid(holderDid)));
    if (audience) add('audience', payload.aud === audience, { expected: audience, got: payload.aud });
    const env = payload.verifiableCredential?.[0]?.id ?? '';
    if (!env.startsWith(ENVELOPE_PREFIX)) throw new Error('No enveloped credential in the presentation');
    inner = await verifyCredential(env.slice(ENVELOPE_PREFIX.length), { now });
    checks.push(...inner.checks);
    add('holderBinding', inner.subjectDid && inner.subjectDid === holderDid);
  } catch (e) {
    add('presentationFormat', false, { message: e.message });
  }
  return {
    ok: checks.length > 0 && checks.every((c) => c.ok),
    checks,
    presentation,
    holder: holderDid,
    audience: presentation?.aud ?? null,
    credential: inner?.credential ?? null,
    prescription: inner?.prescription ?? null,
    issuer: inner?.issuer ?? null,
    validation: inner?.validation ?? null,
  };
}

/** Accepts whatever a lab receives (presentation or bare credential) and routes it. */
export async function verifyShared(text, opts = {}) {
  const token = String(text ?? '').trim().replace(/^data:application\/v[cp]\+jwt,/, '');
  let typ = null;
  try { typ = decodeJws(token).header.typ; } catch { /* handled below */ }
  if (typ === 'vp+jwt') return { kind: 'presentation', ...(await verifyPresentation(token, opts)) };
  const r = await verifyCredential(token, opts);
  return { kind: 'credential', ...r, ok: false, bareCredential: true, checks: [...r.checks, { id: 'holderBinding', ok: false, params: { bare: true } }] };
}
