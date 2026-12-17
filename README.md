# Open Dental Prescription

**An open, patient-held format for dental prescriptions — so anyone can carry their prescription, choose the lab that makes their prosthesis, and keep their treatment record for life.**

Every crown, bridge, denture or aligner starts with a prescription the dentist writes for a dental laboratory. Today it travels as a paper form, a WhatsApp message, a voice note or a file locked inside the clinic's scanner software. The patient never sees it, cannot choose who makes the device placed in their body, does not know what it is made of, and cannot take the record to another clinic.

This repository defines an **open, machine-readable format** for dental prescriptions, designed to travel with the patient:

- The **dentist** signs the prescription.
- The **patient** keeps a copy they control — with a path to the EU Digital Identity Wallet (W3C Verifiable Credentials).
- Any **laboratory** can read it and produce from it. No vendor lock-in.

## How a case flows

1. **The dentist prescribes.** After examining the patient, the dentist writes and signs the prescription. In Spain only a dentist can prescribe a dental prosthesis and fit it in the mouth.
2. **The patient chooses the laboratory.** The patient receives their own copy and decides which laboratory will make the device.
3. **The laboratory makes it and delivers it to the clinic.** The lab verifies the prescription, makes the device and delivers it to the prescribing clinic — or to another clinic the prescription names (`case.delivery`) — with the declaration every custom-made medical device must carry.
4. **The dentist fits it; the patient keeps the record.** The patient keeps the prescription and its traceability: who made the device, with which materials and when.

The format does not take the dentist out of the loop. It makes the patient's choice of laboratory, and the record of what was made, explicit and portable.

## Status

**v0.1 draft — with a working reference implementation.** Two dental clinics and two dental laboratories in Catalonia are lined up to co-design and pilot the format, covering prosthetics, orthodontics and splints with two different intraoral-scanner vendors. We are testing it with patients who would otherwise have no access to dental treatment, and giving them that access.

## Try the reference MVP

Download the repository and open [`reference/app/index.html`](reference/app/index.html) in a browser — no install, no server, no data leaves the device. It covers the whole path, in Catalan, Spanish and English:

1. **Clinic** — paste what clinics send today (a WhatsApp line, an email, a voice-note transcript); the open intake turns it into a structured draft and lists what is missing; the dentist completes it, it is checked against the schema, and it is signed as a W3C Verifiable Credential.
2. **Patient** — the prescription lands in the patient's wallet in plain language; the patient chooses the lab and shares it, signed with their own key and addressed to that lab only.
3. **Laboratory** — verifies the clinic's signature, that nothing was altered, that it comes from the patient it was issued to and is addressed to this lab, and gets a work order with status tracking.

Details, tests and limits: [`reference/README.md`](reference/README.md).

## Contents

| Path | What it is |
|---|---|
| [`schema/schema-v0.1.draft.yaml`](schema/schema-v0.1.draft.yaml) | The draft data model, human-readable |
| [`schema/open-dental-prescription-0.1.schema.json`](schema/open-dental-prescription-0.1.schema.json) | The same model as JSON Schema 2020-12, with conditional required fields per work type |
| [`docs/field-mapping-paper-form.md`](docs/field-mapping-paper-form.md) | How the schema maps to the paper work orders labs receive today |
| [`docs/example-prescription.json`](docs/example-prescription.json) | A fictitious example instance (validated in CI) |
| [`reference/`](reference/) | Reference implementation: open intake, validation, signed credential, patient wallet, lab verification |

## Design principles

1. **Patient agency.** These are medical data: patients must have access to their own prescription and decide who produces from it.
2. **Open by default.** Schema, reference tools, documentation and anonymised test data under open licences — any clinic, lab, health system or competitor can implement it without paying anyone.
3. **No workflow change.** Clinics keep working the way they work (paper, WhatsApp, voice notes, portals). An **open intake layer** converts what they send into the schema in Catalan, Spanish and English. It is open source; anyone can run it or build their own against the same contract.
4. **Vendor-neutral.** FDI tooth notation; extensible shade-guide enums; scanner-agnostic attachments with integrity hashes; conditional required fields per work type. The format does not depend on any company's product.

## Who is involved

The format is maintained as an independent open project. [Odontechs](https://odontechs.com) is its first implementer; it does not own the format, and the format and the reference tools work without any Odontechs product. Other implementers are welcome.

## Roadmap

- **v0.1 (now):** draft schema and JSON Schema; reference MVP (open intake, signed patient-held credential, lab verification); published for feedback — issues and comments welcome
- **v0.5:** pilot feedback from the two clinics, the two labs and their patients; refined per-work-type requirements; intake measured on anonymised real orders
- **v1.0:** W3C Verifiable Credential context; EU Digital Identity Wallet compatibility; revocation; hardened open-source patient wallet and lab viewer; anonymised test dataset and public pilot report

## Licensing

- Schema and documentation: **[CC BY 4.0](LICENSE)**
- Reference code (`reference/`): **[MPL 2.0](reference/LICENSE)**

## Contact

Maintainer: Marcel Ferrer · [LinkedIn](https://www.linkedin.com/in/marcel-ferrer/) · questions and proposals through [GitHub issues](https://github.com/Lecramcoral/open-dental-prescription/issues)

*Idiomes / idiomas / languages: català · español · english*
