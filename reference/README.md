# Reference implementation (MVP)

A working, end-to-end implementation of Open Dental Prescription v0.2. It runs entirely in the browser: no server, no account, no network calls.

```
Clinic ──signs──▶ Patient wallet ──chooses a lab and shares──▶ Laboratory verifies and produces
```

## Try it

**No install:** download the repository and open `reference/app/index.html` in a recent browser (Chrome, Edge, Firefox or Safari).

**With Node.js ≥ 20:**

```bash
cd reference
npm install
npm start          # http://localhost:8080
npm test           # unit tests: schema, intake, credentials
npm run validate -- ../docs/example-prescription.json ../docs/example-surgical-guide.json ../docs/example-medication.json
```

The interface is in Catalan, Spanish and English.

## What it demonstrates

| Step | Who | What happens |
|---|---|---|
| 1. Intake | Clinic | Paste what clinics send today (a WhatsApp line, an email, a voice-note transcript). The **open intake** recognises every custom-made device type (crowns to splints, sports guards, sleep-apnoea devices, surgical guides…) or a list of medicines, turns it into a draft prescription and lists what a lab would otherwise have to call back about: implant system and model, due date, material, shade, arch, CBCT — or, for medicines, the official prescription code and missing doses. |
| 2. Prescription | Clinic | Choose the kind (custom-made device or medication). Devices: FDI odontogram or whole arches, three-zone shade, implant table, attachments fingerprinted with SHA-256. Medication: the official prescription it points to and one row per medicine. It is checked live against the JSON Schema and against clinical-sense rules (due date before the date in, implant on a tooth outside the case, non-consecutive bridge, surgical guide without CBCT, medicine without dose…). |
| 3. Signature | Clinic | The prescription is issued as a **W3C Verifiable Credential** (VC Data Model 2.0, JOSE `vc+jwt`, ES256), signed with the clinic's key. |
| 4. Patient copy (mandatory) | Patient | Either bound to the patient's wallet, which shows it in plain language and checks the clinic's signature, or **printed**, with a verification code derived from the signed credential. Medication copies say where to get the medicines: with the official prescription. |
| 5. Choice of lab | Patient | For devices, the patient shares it with the lab they choose: a **Verifiable Presentation** signed with the patient's own key and addressed to that lab only. |
| 6. Verification | Laboratory | The lab checks the clinic's signature, that nothing was altered, that the person sharing it is the patient it was issued to, that it is addressed to this lab, and that the prescription is complete. Then it gets a work order, can check received scan files against their fingerprints, and tracks status (received → in production → try-in → delivered). A medication copy is refused as a work order. |

## How it is built

| Path | Contents |
|---|---|
| `src/validate.js` | Validation: JSON Schema 2020-12 (`/schema/open-dental-prescription-0.2.schema.json`, and 0.1 for older documents, via Ajv) plus clinical-sense checks. Every finding has a stable code. |
| `src/intake.js` | Open intake baseline: deterministic, rule-based, CA/ES/EN, no model and no network. Any intake (including one based on a language model) can implement the same contract: `parseIntake(text) → { prescription, kind, found, missing, guesses, alsoMedication }`. |
| `src/credentials.js` | Issue (clinic), present (patient), verify (lab). |
| `src/crypto.js` | ES256 JWS and `did:jwk` identifiers with WebCrypto, no dependencies. |
| `src/fdi.js` | FDI tooth notation helpers, plain-language tooth names. |
| `app/` | The single-page app. `app/odp.bundle.js` is built from `app/main.js` and `src/` with `npm run build`, so `index.html` opens straight from disk. |
| `tools/` | `validate.mjs` (CLI), `build.mjs`, `serve.mjs`. |
| `test/` | `node --test` suite. |

## Limits of this MVP (on purpose)

- **Keys live in the browser's local storage** of the device. Fine for a demo and a pilot on known devices; production needs secure key storage and the EU Digital Identity Wallet / OpenID4VC flows planned for v1.0.
- **`did:jwk` identifiers**: the identifier *is* the public key, so it resolves offline. There is no registry yet that says "this key belongs to a licensed dentist" — trust lists (e.g. professional colleges) are on the roadmap.
- **No revocation or status list yet.**
- **The printed copy's verification code** is the first 80 bits of the SHA-256 of the signed credential; there is no public lookup service for it yet.
- **The medication copy is not a prescription for dispensing.** It only points to the official one.
- **The rule-based intake is a baseline**, not a clinical decision tool: it fills a draft that the dentist reviews and signs.
- **Not a medical device.** For pilots, evaluation and discussion of the format.

## Licence

Code in this folder: [Mozilla Public License 2.0](LICENSE). The schema and documentation in the rest of the repository: CC BY 4.0. The bundled `app/odp.bundle.js` includes Ajv and ajv-formats (MIT).
