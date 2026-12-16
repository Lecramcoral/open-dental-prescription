# Open Dental Prescription

**An open, patient-held format for dental prescriptions — so anyone can carry their prescription, choose the lab that makes their prosthesis, and keep their treatment record for life.**

Every crown, bridge, denture or aligner starts with a prescription the dentist writes for a dental laboratory. Today it travels as a paper form, a WhatsApp message, a voice note or a file locked inside the clinic's scanner software. The patient never sees it, cannot choose who makes the device placed in their body, and cannot take the record to another clinic.

This repository defines an **open, machine-readable schema** for dental prescriptions, designed to travel with the patient:

- The **dentist** signs the prescription.
- The **patient** keeps a copy they control — with a path to the EU Digital Identity Wallet (W3C Verifiable Credentials).
- Any **laboratory** can read it and produce from it. No vendor lock-in.

## Status

**v0.1 draft — pre-pilot.** Two dental clinics and two dental laboratories in Catalonia are lined up to co-design and pilot the format, covering prosthetics, orthodontics and splints with two different intraoral-scanner vendors.

## Contents

| Path | What it is |
|---|---|
| [`schema/schema-v0.1.draft.yaml`](schema/schema-v0.1.draft.yaml) | The draft data model |
| [`docs/field-mapping-paper-form.md`](docs/field-mapping-paper-form.md) | How the schema maps to the paper work orders labs receive today |
| [`docs/example-prescription.json`](docs/example-prescription.json) | A fictitious example instance |

## Design principles

1. **Patient agency.** These are medical data: patients must have access to their own prescription.
2. **Open by default.** Schema, reference tools, documentation and anonymised test data under open licences — any clinic, lab, health system or competitor can implement it without paying anyone.
3. **No workflow change.** Clinics keep working the way they work (paper, WhatsApp, voice notes, portals); an AI intake layer converts what they send into the schema in Catalan, Spanish and English.
4. **Vendor-neutral.** FDI tooth notation; extensible shade-guide enums; scanner-agnostic attachments with integrity hashes; conditional required fields per work type.

## Roadmap

- **v0.1 (now):** draft schema, published for feedback — issues and comments welcome
- **v0.5:** pilot feedback from the two clinics and two labs; conditional required fields per work type
- **v1.0:** JSON Schema + W3C Verifiable Credential context; open-source patient wallet and lab viewer; anonymised test dataset and public pilot report

## Licensing

- Schema and documentation: **[CC BY 4.0](LICENSE)**
- Future reference code: Apache 2.0 or MPL 2.0 (to be confirmed)

## Contact

Marcel Ferrer · [Odontechs](https://odontechs.com) · hello@odontechs.com

*Idiomes / idiomas / languages: català · español · english*
