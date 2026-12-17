/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

// Minimal, dependency-free JOSE for the reference implementation:
//  - keys: ECDSA P-256 generated with WebCrypto (browsers and Node ≥ 20);
//  - identifiers: did:jwk (the DID *is* the public key, so it resolves offline);
//  - signatures: compact JWS with alg ES256.

const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder();
const dec = new TextDecoder();

export function b64urlEncode(bytes) {
  let bin = '';
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i += 0x8000) bin += String.fromCharCode(...arr.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function b64urlDecode(str) {
  const s = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

const b64urlJson = (obj) => b64urlEncode(enc.encode(JSON.stringify(obj)));
const parseB64urlJson = (part) => JSON.parse(dec.decode(b64urlDecode(part)));

const ALG = { name: 'ECDSA', namedCurve: 'P-256' };
const SIGN = { name: 'ECDSA', hash: 'SHA-256' };

/** Public members only, in lexicographic order (as did:jwk recommends). */
export function publicJwk(jwk) {
  return { crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y };
}

export function didFromJwk(jwk) {
  return `did:jwk:${b64urlJson(publicJwk(jwk))}`;
}

export function jwkFromDid(did) {
  const m = /^did:jwk:([A-Za-z0-9_-]+)(#.*)?$/.exec(did ?? '');
  if (!m) throw new Error(`Unsupported or malformed DID: ${did}`);
  const jwk = parseB64urlJson(m[1]);
  if (jwk.kty !== 'EC' || jwk.crv !== 'P-256' || !jwk.x || !jwk.y) throw new Error('did:jwk must hold a P-256 public key');
  return publicJwk(jwk);
}

/** New identity: { did, privateJwk }. The private key never leaves the device in this MVP. */
export async function generateIdentity() {
  const pair = await subtle.generateKey(ALG, true, ['sign', 'verify']);
  const privateJwk = await subtle.exportKey('jwk', pair.privateKey);
  return { did: didFromJwk(privateJwk), privateJwk };
}

export async function signJws(header, payload, privateJwk) {
  const key = await subtle.importKey('jwk', { ...privateJwk, key_ops: ['sign'] }, ALG, false, ['sign']);
  const input = `${b64urlJson(header)}.${b64urlJson(payload)}`;
  const sig = await subtle.sign(SIGN, key, enc.encode(input)); // IEEE P1363 r||s, as JWS ES256 expects
  return `${input}.${b64urlEncode(sig)}`;
}

/** Split a compact JWS without checking it. */
export function decodeJws(jws) {
  const parts = String(jws).trim().split('.');
  if (parts.length !== 3) throw new Error('Not a compact JWS (expected three dot-separated parts)');
  return { header: parseB64urlJson(parts[0]), payload: parseB64urlJson(parts[1]), parts };
}

/** Returns true when the ES256 signature matches the public key. */
export async function verifyJws(jws, publicKeyJwk) {
  const { header, parts } = decodeJws(jws);
  if (header.alg !== 'ES256') return false;
  const key = await subtle.importKey('jwk', { ...publicJwk(publicKeyJwk), ext: true }, ALG, false, ['verify']);
  return subtle.verify(SIGN, key, b64urlDecode(parts[2]), enc.encode(`${parts[0]}.${parts[1]}`));
}

export async function sha256Hex(bytes) {
  const digest = await subtle.digest('SHA-256', bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function randomId() {
  return globalThis.crypto.randomUUID();
}
