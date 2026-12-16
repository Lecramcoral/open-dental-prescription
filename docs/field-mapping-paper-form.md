# Field mapping: paper work order → schema

How the draft schema maps onto the paper prescription / work order that dental laboratories in Spain receive today. Based on a **real anonymised paper work order** from a Barcelona clinic: a three-unit implant bridge, handwritten in Catalan.

> All names, references and data in this document are fictitious or anonymised. No real patient or clinic data appears in this repository.

## What the paper form has

| Field on paper | In this sample | Schema entity |
|---|---|---|
| Doctor/a | a dentist's name | `dentist.name` |
| Nº Col. (license no.) | *left blank* | `dentist.licenseNumber` — required in the schema |
| Pacient | a patient name | `patient` (pseudonymised in the patient's copy) |
| Nº (chart no.) | *left blank* | `patient.localReference` |
| Data entrada | *left blank* | `case.receivedAt` |
| Data sortida | *left blank* | `case.dueDate` — the field that is always missing |
| Metall | *left blank* | `case.stages.metal` |
| Cubetes ind. | *left blank* | `case.stages.customTrays` |
| Prova metall / biscuit / esq. / dimensió v. | *left blank* | `case.stages.*TryIn` |
| Prova estètica 1–3 | *left blank* | `case.stages.aestheticTryIns[]` |
| COLOR (3-zone tooth diagram) | A2 | `case.shade.zones` (cervical / middle / incisal) |
| Odontogram (FDI 1–8 per quadrant) | teeth 13–15 marked | `case.teeth[]` |
| Handwritten instruction | "bridge from 13 to 15 on implants" | `case.workType` + `case.teeth[]` |
| Signatura ó segell | *left blank* | `signature` (W3C Verifiable Credential) |

## What the paper is missing — and the schema requires

1. **Implant reference** — brand, model, platform, diameter, length per abutment. "On implants" without a system is the number-one reason a lab has to call the clinic back.
2. **Material** — the paper only has a "metal" checkbox; the schema structures substructure and veneering.
3. **A real due date and priority.**
4. **Retention type** (screw- vs cement-retained) and occlusion / antagonist.
5. **Structured attachments** — intraoral scans (STL/PLY), photos, radiographs; today they arrive through separate channels with no integrity check.
6. **The patient's copy** — today the patient sees none of this; the standard makes them a holder.
7. **Traceability** — who manufactured, with which materials (MDR requirement for custom-made devices) and live case status.
8. **Consent** — does not exist on paper.

## Design decisions taken from the paper form

- **FDI tooth notation** — already what the sector's odontograms use.
- **Shade as a 3-zone object** (cervical / middle / incisal) with an extensible guide enum (Vita classical by default).
- **A closed vocabulary for try-in stages** — the sector's own words: metall, biscuit, esq., dimensió v., estètica 1–3.
- **Conditional required fields per work type** — an implant bridge must carry implant references; a splint does not.
- **Bilingual labels** — the sector works in Catalan and Spanish; field keys are English, human labels are CA/ES/EN.
