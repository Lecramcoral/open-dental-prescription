/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

// Interface strings in Catalan, Spanish and English. Field keys stay English
// in the data; only what people read is translated.

export const LANGS = { ca: 'Català', es: 'Español', en: 'English' };

const S = {
  appTitle: { en: 'Open Dental Prescription', ca: 'Open Dental Prescription', es: 'Open Dental Prescription' },
  appSubtitle: { en: 'Reference MVP · schema v0.1 draft', ca: 'MVP de referència · esquema v0.1 (esborrany)', es: 'MVP de referencia · esquema v0.1 (borrador)' },
  privacyNote: {
    en: 'Everything runs in this browser. Keys and prescriptions are stored on this device only; nothing is sent anywhere. Example data is fictitious.',
    ca: 'Tot funciona dins d’aquest navegador. Les claus i les prescripcions només es guarden en aquest dispositiu; no s’envia res enlloc. Les dades d’exemple són fictícies.',
    es: 'Todo funciona dentro de este navegador. Las claves y las prescripciones solo se guardan en este dispositivo; no se envía nada a ningún sitio. Los datos de ejemplo son ficticios.',
  },
  tabClinic: { en: 'Clinic', ca: 'Clínica', es: 'Clínica' },
  tabClinicSub: { en: 'writes and signs', ca: 'escriu i signa', es: 'escribe y firma' },
  tabPatient: { en: 'Patient', ca: 'Pacient', es: 'Paciente' },
  tabPatientSub: { en: 'keeps it and chooses the lab', ca: 'la guarda i tria el laboratori', es: 'la guarda y elige el laboratorio' },
  tabLab: { en: 'Laboratory', ca: 'Laboratori', es: 'Laboratorio' },
  tabLabSub: { en: 'verifies and produces', ca: 'verifica i produeix', es: 'verifica y produce' },

  // Clinic
  clinicIdentity: { en: 'Clinic identity', ca: 'Identitat de la clínica', es: 'Identidad de la clínica' },
  clinicName: { en: 'Clinic', ca: 'Clínica', es: 'Clínica' },
  dentistName: { en: 'Prescribing dentist', ca: 'Dentista prescriptor', es: 'Dentista prescriptor' },
  licenseNumber: { en: 'Licence number (Nº Col.)', ca: 'Núm. de col·legiat (Nº Col.)', es: 'Nº de colegiado (Nº Col.)' },
  clinicAddress: { en: 'Address', ca: 'Adreça', es: 'Dirección' },
  signingKey: { en: 'Signing key', ca: 'Clau de signatura', es: 'Clave de firma' },
  keyCreated: { en: 'created on this device', ca: 'creada en aquest dispositiu', es: 'creada en este dispositivo' },
  keyWillBeCreated: { en: 'A signing key will be created on this device the first time you sign.', ca: 'La primera vegada que signis es crearà una clau de signatura en aquest dispositiu.', es: 'La primera vez que firmes se creará una clave de firma en este dispositivo.' },

  intakeTitle: { en: '1 · Paste what arrives', ca: '1 · Enganxa el que arriba', es: '1 · Pega lo que llega' },
  intakeHelp: {
    en: 'A WhatsApp line, an email, a voice-note transcript or the paper order typed up — in Catalan, Spanish or English. The open intake turns it into a draft and lists what a lab would still have to call back about.',
    ca: 'Un WhatsApp, un correu, la transcripció d’una nota de veu o l’ordre en paper passada a text — en català, castellà o anglès. L’intake obert ho converteix en un esborrany i llista el que el laboratori encara hauria de trucar per preguntar.',
    es: 'Un WhatsApp, un correo, la transcripción de una nota de voz o la orden en papel pasada a texto — en catalán, castellano o inglés. El intake abierto lo convierte en un borrador y lista lo que el laboratorio aún tendría que llamar para preguntar.',
  },
  intakePlaceholder: { en: 'e.g. Pont de 13 a 15 sobre implants, color A2. Per al 10/03', ca: 'p. ex. Pont de 13 a 15 sobre implants, color A2. Per al 10/03', es: 'p. ej. Puente del 13 al 15 sobre implantes, color A2. Para el 10/03' },
  convert: { en: 'Convert to prescription', ca: 'Convertir en prescripció', es: 'Convertir en prescripción' },
  tryExample: { en: 'Try an example message', ca: 'Prova un missatge d’exemple', es: 'Prueba un mensaje de ejemplo' },
  intakeFound: { en: 'Found', ca: 'Trobat', es: 'Encontrado' },
  intakeMissing: { en: 'Missing before a lab can start', ca: 'Falta abans que el laboratori pugui començar', es: 'Falta antes de que el laboratorio pueda empezar' },
  intakeNothingMissing: { en: 'Nothing essential missing in the message.', ca: 'Al missatge no hi falta res essencial.', es: 'En el mensaje no falta nada esencial.' },
  intakeGuessBridgeEnds: { en: 'Implant positions guessed at the ends of the bridge ({value}) — confirm them.', ca: 'Posicions dels implants suposades als extrems del pont ({value}) — confirma-les.', es: 'Posiciones de los implantes supuestas en los extremos del puente ({value}) — confírmalas.' },
  intakeApplied: { en: 'Draft filled in below. Review it, complete what is missing and sign.', ca: 'Esborrany omplert a sota. Revisa’l, completa el que falta i signa.', es: 'Borrador rellenado abajo. Revísalo, completa lo que falta y firma.' },

  missing_workType: { en: 'type of work', ca: 'tipus de treball', es: 'tipo de trabajo' },
  missing_teeth: { en: 'teeth', ca: 'dents', es: 'dientes' },
  missing_dueDate: { en: 'due date', ca: 'data de lliurament', es: 'fecha de entrega' },
  missing_shade: { en: 'shade', ca: 'color', es: 'color' },
  missing_material: { en: 'material', ca: 'material', es: 'material' },
  missing_implantSystem: { en: 'implant system (brand)', ca: 'sistema d’implant (marca)', es: 'sistema de implante (marca)' },
  missing_implantModel: { en: 'implant model / reference', ca: 'model / referència de l’implant', es: 'modelo / referencia del implante' },
  missing_implantPositions: { en: 'which teeth carry implants', ca: 'quines dents porten implant', es: 'qué dientes llevan implante' },

  prescriptionTitle: { en: '2 · Prescription', ca: '2 · Prescripció', es: '2 · Prescripción' },
  loadExample: { en: 'Load the published example', ca: 'Carrega l’exemple publicat', es: 'Cargar el ejemplo publicado' },
  clearForm: { en: 'Clear', ca: 'Buidar', es: 'Vaciar' },
  sectionPatient: { en: 'Patient', ca: 'Pacient', es: 'Paciente' },
  patientDisplayName: { en: 'Initials or pseudonym', ca: 'Inicials o pseudònim', es: 'Iniciales o seudónimo' },
  patientLocalRef: { en: 'Clinic chart nº', ca: 'Núm. d’història', es: 'Nº de historia' },
  patientWallet: { en: 'Patient’s wallet ID', ca: 'ID de la cartera del pacient', es: 'ID de la cartera del paciente' },
  useLocalWallet: { en: 'Use the wallet on this device', ca: 'Fes servir la cartera d’aquest dispositiu', es: 'Usar la cartera de este dispositivo' },
  walletHelp: { en: 'The prescription is issued to this wallet: only its holder can later share it with a lab.', ca: 'La prescripció s’emet a aquesta cartera: només qui la té la podrà compartir després amb un laboratori.', es: 'La prescripción se emite a esta cartera: solo quien la tiene podrá compartirla luego con un laboratorio.' },
  sectionCase: { en: 'Case', ca: 'Cas', es: 'Caso' },
  caseId: { en: 'Case ID', ca: 'ID del cas', es: 'ID del caso' },
  receivedAt: { en: 'Date in', ca: 'Data entrada', es: 'Fecha de entrada' },
  dueDate: { en: 'Due date', ca: 'Data sortida', es: 'Fecha de salida' },
  priority: { en: 'Priority', ca: 'Prioritat', es: 'Prioridad' },
  priority_routine: { en: 'Routine', ca: 'Normal', es: 'Normal' },
  priority_urgent: { en: 'Urgent', ca: 'Urgent', es: 'Urgente' },
  workType: { en: 'Type of work', ca: 'Tipus de treball', es: 'Tipo de trabajo' },
  choose: { en: '— choose —', ca: '— tria —', es: '— elige —' },
  wt_bridge: { en: 'Bridge', ca: 'Pont', es: 'Puente' },
  wt_crown: { en: 'Crown', ca: 'Corona', es: 'Corona' },
  wt_implantRestoration: { en: 'Implant restoration', ca: 'Restauració sobre implant', es: 'Restauración sobre implante' },
  wt_denture: { en: 'Denture', ca: 'Pròtesi removible', es: 'Prótesis removible' },
  wt_aligner: { en: 'Aligners', ca: 'Alineadors', es: 'Alineadores' },
  wt_splint: { en: 'Splint', ca: 'Fèrula', es: 'Férula' },
  wt_customTray: { en: 'Custom tray', ca: 'Cubeta individual', es: 'Cubeta individual' },
  wt_other: { en: 'Other', ca: 'Altres', es: 'Otro' },
  teeth: { en: 'Teeth (FDI)', ca: 'Dents (FDI)', es: 'Dientes (FDI)' },
  teethHelp: { en: 'Click the teeth. ◆ = implant.', ca: 'Clica les dents. ◆ = implant.', es: 'Haz clic en los dientes. ◆ = implante.' },
  upperArch: { en: 'Upper', ca: 'Superior', es: 'Superior' },
  lowerArch: { en: 'Lower', ca: 'Inferior', es: 'Inferior' },
  right: { en: 'right', ca: 'dreta', es: 'derecha' },
  left: { en: 'left', ca: 'esquerra', es: 'izquierda' },
  shade: { en: 'Shade', ca: 'Color', es: 'Color' },
  shadeGuide: { en: 'Shade guide', ca: 'Guia de colors', es: 'Guía de colores' },
  zone_cervical: { en: 'Cervical', ca: 'Cervical', es: 'Cervical' },
  zone_middle: { en: 'Middle', ca: 'Mig', es: 'Medio' },
  zone_incisal: { en: 'Incisal', ca: 'Incisal', es: 'Incisal' },
  approxColour: { en: 'On-screen colours are approximate.', ca: 'Els colors en pantalla són aproximats.', es: 'Los colores en pantalla son aproximados.' },
  material: { en: 'Material', ca: 'Material', es: 'Material' },
  substructure: { en: 'Structure', ca: 'Estructura', es: 'Estructura' },
  veneering: { en: 'Veneering', ca: 'Recobriment', es: 'Recubrimiento' },
  implants: { en: 'Implants', ca: 'Implants', es: 'Implantes' },
  implantsHelp: { en: 'One row per implant. The paper form has no place for this — it is the first reason labs call back.', ca: 'Una fila per implant. El full en paper no té lloc per a això — és el primer motiu pel qual el laboratori truca.', es: 'Una fila por implante. La hoja en papel no tiene sitio para esto — es el primer motivo por el que el laboratorio llama.' },
  tooth: { en: 'Tooth', ca: 'Dent', es: 'Diente' },
  system: { en: 'System', ca: 'Sistema', es: 'Sistema' },
  model: { en: 'Model / ref.', ca: 'Model / ref.', es: 'Modelo / ref.' },
  platform: { en: 'Platform', ca: 'Plataforma', es: 'Plataforma' },
  diameter: { en: 'Ø', ca: 'Ø', es: 'Ø' },
  length: { en: 'Length', ca: 'Longitud', es: 'Longitud' },
  retention: { en: 'Retention', ca: 'Retenció', es: 'Retención' },
  ret_screwRetained: { en: 'Screw-retained', ca: 'Cargolada', es: 'Atornillada' },
  ret_cementRetained: { en: 'Cement-retained', ca: 'Cimentada', es: 'Cementada' },
  addImplant: { en: '+ Add implant', ca: '+ Afegeix implant', es: '+ Añadir implante' },
  remove: { en: 'Remove', ca: 'Treu', es: 'Quitar' },
  occlusion: { en: 'Antagonist', ca: 'Antagonista', es: 'Antagonista' },
  ant_natural: { en: 'Natural', ca: 'Natural', es: 'Natural' },
  ant_restoration: { en: 'Restoration', ca: 'Restauració', es: 'Restauración' },
  ant_unknown: { en: 'Unknown', ca: 'Desconegut', es: 'Desconocido' },
  delivery: { en: 'Delivery', ca: 'Entrega', es: 'Entrega' },
  deliveryHelp: { en: 'Only the dentist can fit the device, so the lab delivers it to the clinic. The patient still chooses the lab.', ca: 'Només el dentista pot col·locar la pròtesi, per això el laboratori l’entrega a la clínica. El pacient continua triant el laboratori.', es: 'Solo el dentista puede colocar la prótesis, por eso el laboratorio la entrega en la clínica. El paciente sigue eligiendo el laboratorio.' },
  deliverTo: { en: 'Deliver to', ca: 'Entregar a', es: 'Entregar en' },
  dt_prescribingClinic: { en: 'The prescribing clinic', ca: 'La clínica que prescriu', es: 'La clínica que prescribe' },
  dt_otherClinic: { en: 'Another clinic', ca: 'Una altra clínica', es: 'Otra clínica' },
  deliveryAddress: { en: 'Delivery address', ca: 'Adreça d’entrega', es: 'Dirección de entrega' },
  patientDelivery: { en: 'Fitted at', ca: 'Es col·loca a', es: 'Se coloca en' },
  notes: { en: 'Instructions (free text)', ca: 'Instruccions (text lliure)', es: 'Instrucciones (texto libre)' },
  attachments: { en: 'Attachments', ca: 'Adjunts', es: 'Adjuntos' },
  attachmentsHelp: { en: 'Scans, photos, X-rays. Only a fingerprint (SHA-256) goes in the prescription, so the lab can check it received the exact file.', ca: 'Escanejos, fotos, radiografies. A la prescripció només hi va una empremta (SHA-256), perquè el laboratori comprovi que ha rebut exactament el mateix fitxer.', es: 'Escaneos, fotos, radiografías. En la prescripción solo va una huella (SHA-256), para que el laboratorio compruebe que ha recibido exactamente el mismo archivo.' },
  addFile: { en: 'Add a file…', ca: 'Afegeix un fitxer…', es: 'Añadir un archivo…' },
  kind_intraoralScan: { en: 'Intraoral scan', ca: 'Escaneig intraoral', es: 'Escaneo intraoral' },
  kind_photo: { en: 'Photo', ca: 'Foto', es: 'Foto' },
  kind_radiograph: { en: 'X-ray', ca: 'Radiografia', es: 'Radiografía' },
  kind_designFile: { en: 'Design file', ca: 'Fitxer de disseny', es: 'Archivo de diseño' },
  kind_other: { en: 'Other', ca: 'Altres', es: 'Otro' },
  consent: { en: 'The patient receives their own copy of this prescription', ca: 'El pacient rep la seva pròpia còpia d’aquesta prescripció', es: 'El paciente recibe su propia copia de esta prescripción' },
  checks: { en: 'Checks', ca: 'Comprovacions', es: 'Comprobaciones' },
  allGood: { en: 'Complete and consistent — ready to sign.', ca: 'Completa i coherent — a punt per signar.', es: 'Completa y coherente — lista para firmar.' },
  signIssue: { en: 'Sign and issue to the patient', ca: 'Signa i emet al pacient', es: 'Firmar y emitir al paciente' },
  fixFirst: { en: 'Fix the errors to sign.', ca: 'Corregeix els errors per poder signar.', es: 'Corrige los errores para poder firmar.' },

  issuedTitle: { en: '3 · Issued', ca: '3 · Emesa', es: '3 · Emitida' },
  issuedOk: { en: 'Signed prescription issued as a W3C Verifiable Credential.', ca: 'Prescripció signada i emesa com a credencial verificable W3C.', es: 'Prescripción firmada y emitida como credencial verificable W3C.' },
  deliverLocal: { en: 'Deliver to the patient wallet on this device', ca: 'Lliura-la a la cartera del pacient d’aquest dispositiu', es: 'Entregarla a la cartera del paciente de este dispositivo' },
  delivered: { en: 'Delivered. Open the Patient tab.', ca: 'Lliurada. Obre la pestanya Pacient.', es: 'Entregada. Abre la pestaña Paciente.' },
  download: { en: 'Download', ca: 'Descarrega', es: 'Descargar' },
  copy: { en: 'Copy', ca: 'Copia', es: 'Copiar' },
  copied: { en: 'Copied', ca: 'Copiat', es: 'Copiado' },
  technical: { en: 'Technical details', ca: 'Detalls tècnics', es: 'Detalles técnicos' },
  noWalletBinding: { en: 'Issued without a patient wallet ID: anyone holding the file could show it. Add the wallet ID to bind it to the patient.', ca: 'Emesa sense ID de cartera del pacient: qualsevol que tingui el fitxer la podria mostrar. Afegeix l’ID de la cartera per lligar-la al pacient.', es: 'Emitida sin ID de cartera del paciente: cualquiera que tenga el archivo podría mostrarla. Añade el ID de la cartera para vincularla al paciente.' },

  // Patient
  myWallet: { en: 'My wallet', ca: 'La meva cartera', es: 'Mi cartera' },
  walletId: { en: 'Wallet ID', ca: 'ID de la cartera', es: 'ID de la cartera' },
  walletIdHelp: { en: 'Give this ID to your clinic so the prescription is issued to you.', ca: 'Dona aquest ID a la teva clínica perquè t’emeti la prescripció a tu.', es: 'Da este ID a tu clínica para que te emita la prescripción a ti.' },
  receiveTitle: { en: 'Receive a prescription', ca: 'Rebre una prescripció', es: 'Recibir una prescripción' },
  receiveHelp: { en: 'Paste or open the file your clinic gave you.', ca: 'Enganxa o obre el fitxer que t’ha donat la clínica.', es: 'Pega o abre el archivo que te ha dado la clínica.' },
  addToWallet: { en: 'Add to my wallet', ca: 'Afegeix a la meva cartera', es: 'Añadir a mi cartera' },
  openFile: { en: 'Open a file…', ca: 'Obre un fitxer…', es: 'Abrir un archivo…' },
  myPrescriptions: { en: 'My prescriptions', ca: 'Les meves prescripcions', es: 'Mis prescripciones' },
  noPrescriptions: { en: 'No prescriptions yet. Issue one from the Clinic tab, or paste one above.', ca: 'Encara no hi ha cap prescripció. Emet-ne una des de la pestanya Clínica o enganxa-la a dalt.', es: 'Todavía no hay prescripciones. Emite una desde la pestaña Clínica o pégala arriba.' },
  prescribedBy: { en: 'Prescribed by', ca: 'Prescrita per', es: 'Prescrita por' },
  whatWillBeMade: { en: 'What will be made', ca: 'Què s’ha de fer', es: 'Qué se va a hacer' },
  onTeeth: { en: 'on', ca: 'a', es: 'en' },
  onImplants: { en: 'on {n} implant(s)', ca: 'sobre {n} implant(s)', es: 'sobre {n} implante(s)' },
  readyBy: { en: 'Ready by', ca: 'Llesta per al', es: 'Lista para el' },
  signedByClinic: { en: 'Signed by your clinic', ca: 'Signada per la teva clínica', es: 'Firmada por tu clínica' },
  signatureBroken: { en: 'Signature does not verify', ca: 'La signatura no es verifica', es: 'La firma no se verifica' },
  notYours: { en: 'Issued to another wallet — you cannot share it.', ca: 'Emesa a una altra cartera — no la pots compartir.', es: 'Emitida a otra cartera — no puedes compartirla.' },
  chooseLab: { en: 'Choose the laboratory that will make it', ca: 'Tria el laboratori que la farà', es: 'Elige el laboratorio que la hará' },
  labNamePlaceholder: { en: 'Laboratory name', ca: 'Nom del laboratori', es: 'Nombre del laboratorio' },
  shareWithLab: { en: 'Share with this lab', ca: 'Comparteix amb aquest laboratori', es: 'Compartir con este laboratorio' },
  sharedWith: { en: 'Shared with', ca: 'Compartida amb', es: 'Compartida con' },
  openInLab: { en: 'Open in the Laboratory tab (this device)', ca: 'Obre-la a la pestanya Laboratori (aquest dispositiu)', es: 'Abrirla en la pestaña Laboratorio (este dispositivo)' },
  removeFromWallet: { en: 'Remove from wallet', ca: 'Treu de la cartera', es: 'Quitar de la cartera' },
  shareExplain: { en: 'The lab receives a copy signed by you and addressed to that lab only.', ca: 'El laboratori rep una còpia signada per tu i adreçada només a aquell laboratori.', es: 'El laboratorio recibe una copia firmada por ti y dirigida solo a ese laboratorio.' },

  // Lab
  labIdentity: { en: 'This laboratory', ca: 'Aquest laboratori', es: 'Este laboratorio' },
  labName: { en: 'Laboratory name', ca: 'Nom del laboratori', es: 'Nombre del laboratorio' },
  labNameHelp: { en: 'Used to check that the patient addressed the case to you.', ca: 'Serveix per comprovar que el pacient t’ha adreçat el cas a tu.', es: 'Sirve para comprobar que el paciente te ha dirigido el caso a ti.' },
  receiveCase: { en: 'Receive a case', ca: 'Rebre un cas', es: 'Recibir un caso' },
  receiveCaseHelp: { en: 'Paste or open what the patient shared with you.', ca: 'Enganxa o obre el que t’ha compartit el pacient.', es: 'Pega o abre lo que te ha compartido el paciente.' },
  loadLastShare: { en: 'Load the last share from this device', ca: 'Carrega l’últim enviament d’aquest dispositiu', es: 'Cargar el último envío de este dispositivo' },
  verify: { en: 'Verify', ca: 'Verifica', es: 'Verificar' },
  verification: { en: 'Verification', ca: 'Verificació', es: 'Verificación' },
  verifiedOk: { en: 'Authentic, shared by the patient, addressed to you, and complete.', ca: 'Autèntica, compartida pel pacient, adreçada a tu i completa.', es: 'Auténtica, compartida por el paciente, dirigida a ti y completa.' },
  verifiedNotOk: { en: 'Do not start production: see the failed checks.', ca: 'No comencis la producció: mira les comprovacions fallides.', es: 'No empieces la producción: mira las comprobaciones fallidas.' },
  chk_presentationFormat: { en: 'Readable share from a patient wallet', ca: 'Enviament llegible d’una cartera de pacient', es: 'Envío legible de una cartera de paciente' },
  chk_holderMatchesKey: { en: 'Patient key matches the sender', ca: 'La clau del pacient coincideix amb qui l’envia', es: 'La clave del paciente coincide con quien lo envía' },
  chk_holderSignature: { en: 'Signed by the patient', ca: 'Signada pel pacient', es: 'Firmada por el paciente' },
  chk_audience: { en: 'Addressed to this laboratory', ca: 'Adreçada a aquest laboratori', es: 'Dirigida a este laboratorio' },
  chk_format: { en: 'Dental prescription credential', ca: 'Credencial de prescripció dental', es: 'Credencial de prescripción dental' },
  chk_issuerMatchesKey: { en: 'Clinic key matches the issuer', ca: 'La clau de la clínica coincideix amb l’emissor', es: 'La clave de la clínica coincide con el emisor' },
  chk_issuerSignature: { en: 'Signed by the clinic and not altered since', ca: 'Signada per la clínica i sense alteracions', es: 'Firmada por la clínica y sin alteraciones' },
  chk_notBeforeValidFrom: { en: 'Date of issue is valid', ca: 'La data d’emissió és vàlida', es: 'La fecha de emisión es válida' },
  chk_prescriptionValid: { en: 'Prescription complete and valid (schema v0.1)', ca: 'Prescripció completa i vàlida (esquema v0.1)', es: 'Prescripción completa y válida (esquema v0.1)' },
  chk_holderBinding: { en: 'Shared by the patient it was issued to', ca: 'Compartida pel pacient a qui es va emetre', es: 'Compartida por el paciente al que se emitió' },
  bareCredential: { en: 'This is the clinic’s credential itself, not a share from the patient: the patient’s choice of lab cannot be confirmed.', ca: 'Això és la credencial de la clínica directament, no un enviament del pacient: no es pot confirmar que el pacient hagi triat aquest laboratori.', es: 'Esto es la credencial de la clínica directamente, no un envío del paciente: no se puede confirmar que el paciente haya elegido este laboratorio.' },
  workOrder: { en: 'Work order', ca: 'Ordre de treball', es: 'Orden de trabajo' },
  prescriber: { en: 'Prescriber', ca: 'Prescriptor', es: 'Prescriptor' },
  patientRef: { en: 'Patient', ca: 'Pacient', es: 'Paciente' },
  stages: { en: 'Try-ins', ca: 'Proves', es: 'Pruebas' },
  checkFile: { en: 'Check a received file', ca: 'Comprova un fitxer rebut', es: 'Comprobar un archivo recibido' },
  fileMatches: { en: 'matches the prescription ✓', ca: 'coincideix amb la prescripció ✓', es: 'coincide con la prescripción ✓' },
  fileNoMatch: { en: 'does NOT match any attachment ✗', ca: 'NO coincideix amb cap adjunt ✗', es: 'NO coincide con ningún adjunto ✗' },
  status: { en: 'Status', ca: 'Estat', es: 'Estado' },
  st_received: { en: 'Received', ca: 'Rebut', es: 'Recibido' },
  st_inProduction: { en: 'In production', ca: 'En producció', es: 'En producción' },
  st_inTryIn: { en: 'At try-in', ca: 'En prova', es: 'En prueba' },
  st_delivered: { en: 'Delivered', ca: 'Lliurat', es: 'Entregado' },
  acceptCase: { en: 'Accept case', ca: 'Accepta el cas', es: 'Aceptar el caso' },
  accepted: { en: 'Accepted', ca: 'Acceptat', es: 'Aceptado' },
  inbox: { en: 'Accepted cases', ca: 'Casos acceptats', es: 'Casos aceptados' },
  noCases: { en: 'No accepted cases yet.', ca: 'Encara no hi ha casos acceptats.', es: 'Todavía no hay casos aceptados.' },
  exportJson: { en: 'Export work order (JSON)', ca: 'Exporta l’ordre de treball (JSON)', es: 'Exportar la orden de trabajo (JSON)' },
  open: { en: 'Open', ca: 'Obre', es: 'Abrir' },

  // Common
  save: { en: 'Save', ca: 'Desa', es: 'Guardar' },
  saved: { en: 'Saved', ca: 'Desat', es: 'Guardado' },
  resetDemo: { en: 'Reset all demo data on this device', ca: 'Esborra totes les dades de demostració d’aquest dispositiu', es: 'Borrar todos los datos de demostración de este dispositivo' },
  resetConfirm: { en: 'Delete keys, prescriptions and cases stored by this demo in this browser?', ca: 'Vols esborrar les claus, prescripcions i casos que aquesta demo ha guardat en aquest navegador?', es: '¿Borrar las claves, prescripciones y casos que esta demo ha guardado en este navegador?' },
  footer: {
    en: 'Open Dental Prescription · schema and docs CC BY 4.0 · code MPL 2.0 · v0.1 draft. Reference implementation for pilots and evaluation — not a medical device.',
    ca: 'Open Dental Prescription · esquema i documentació CC BY 4.0 · codi MPL 2.0 · v0.1 esborrany. Implementació de referència per a pilots i avaluació — no és un producte sanitari.',
    es: 'Open Dental Prescription · esquema y documentación CC BY 4.0 · código MPL 2.0 · v0.1 borrador. Implementación de referencia para pilotos y evaluación — no es un producto sanitario.',
  },
  invalidInput: { en: 'This is not a valid prescription file.', ca: 'Això no és un fitxer de prescripció vàlid.', es: 'Esto no es un archivo de prescripción válido.' },
  storageUnavailable: { en: 'This browser does not allow local storage here: the demo works, but nothing is kept after closing the page.', ca: 'Aquest navegador no permet desar dades aquí: la demo funciona, però no es guarda res en tancar la pàgina.', es: 'Este navegador no permite guardar datos aquí: la demo funciona, pero no se guarda nada al cerrar la página.' },

  // Validation findings
  err_required: { en: '{field}: required', ca: '{field}: obligatori', es: '{field}: obligatorio' },
  err_unknownField: { en: '{field}: not part of the format', ca: '{field}: no forma part del format', es: '{field}: no forma parte del formato' },
  err_notAllowed: { en: '{field}: value not allowed', ca: '{field}: valor no permès', es: '{field}: valor no permitido' },
  err_format: { en: '{field}: wrong format', ca: '{field}: format incorrecte', es: '{field}: formato incorrecto' },
  err_empty: { en: '{field}: cannot be empty', ca: '{field}: no pot estar buit', es: '{field}: no puede estar vacío' },
  err_hashFormat: { en: '{field}: not a SHA-256 fingerprint', ca: '{field}: no és una empremta SHA-256', es: '{field}: no es una huella SHA-256' },
  err_type: { en: '{field}: wrong type', ca: '{field}: tipus incorrecte', es: '{field}: tipo incorrecto' },
  err_schema: { en: '{field}: invalid', ca: '{field}: no vàlid', es: '{field}: no válido' },
  err_dueBeforeReceived: { en: 'The due date is before the date in.', ca: 'La data de sortida és anterior a la d’entrada.', es: 'La fecha de salida es anterior a la de entrada.' },
  err_implantToothNotInCase: { en: 'Implant on tooth {tooth}, which is not part of the case.', ca: 'Implant a la dent {tooth}, que no forma part del cas.', es: 'Implante en el diente {tooth}, que no forma parte del caso.' },
  err_duplicateImplant: { en: 'Tooth {tooth} has more than one implant row.', ca: 'La dent {tooth} té més d’una fila d’implant.', es: 'El diente {tooth} tiene más de una fila de implante.' },
  warn_implantsMentionedNoReferences: { en: 'The instructions mention implants but give no implant references.', ca: 'Les instruccions parlen d’implants però no en donen les referències.', es: 'Las instrucciones hablan de implantes pero no dan sus referencias.' },
  warn_bridgeTooShort: { en: 'A bridge needs at least two teeth.', ca: 'Un pont necessita com a mínim dues dents.', es: 'Un puente necesita al menos dos dientes.' },
  warn_bridgeNotContiguous: { en: 'The teeth of the bridge are not consecutive in one arch.', ca: 'Les dents del pont no són consecutives en una mateixa arcada.', es: 'Los dientes del puente no son consecutivos en una misma arcada.' },
  warn_shadeMissing: { en: 'No shade given for a fixed restoration.', ca: 'No s’ha indicat el color d’una restauració fixa.', es: 'No se ha indicado el color de una restauración fija.' },
  warn_stageOutsideWindow: { en: 'A try-in date ({date}) falls outside the case dates.', ca: 'Una data de prova ({date}) queda fora de les dates del cas.', es: 'Una fecha de prueba ({date}) queda fuera de las fechas del caso.' },
  warn_patientCopyNotIssued: { en: 'The patient will not receive a copy — the standard requires one.', ca: 'El pacient no rebrà còpia — l’estàndard l’exigeix.', es: 'El paciente no recibirá copia — el estándar la exige.' },

  f_meta: { en: 'Format', ca: 'Format', es: 'Formato' },
  'f_dentist.name': { en: 'Prescribing dentist', ca: 'Dentista prescriptor', es: 'Dentista prescriptor' },
  'f_dentist.licenseNumber': { en: 'Licence number', ca: 'Núm. de col·legiat', es: 'Nº de colegiado' },
  'f_dentist.clinic.name': { en: 'Clinic', ca: 'Clínica', es: 'Clínica' },
  'f_case.caseId': { en: 'Case ID', ca: 'ID del cas', es: 'ID del caso' },
  'f_case.receivedAt': { en: 'Date in', ca: 'Data entrada', es: 'Fecha de entrada' },
  'f_case.dueDate': { en: 'Due date', ca: 'Data sortida', es: 'Fecha de salida' },
  'f_case.workType': { en: 'Type of work', ca: 'Tipus de treball', es: 'Tipo de trabajo' },
  'f_case.teeth': { en: 'Teeth', ca: 'Dents', es: 'Dientes' },
  'f_case.material': { en: 'Material', ca: 'Material', es: 'Material' },
  'f_case.material.substructure': { en: 'Material (structure)', ca: 'Material (estructura)', es: 'Material (estructura)' },
  'f_case.implants': { en: 'Implants', ca: 'Implants', es: 'Implantes' },
  'f_case.delivery': { en: 'Delivery', ca: 'Entrega', es: 'Entrega' },
  'f_case.delivery.address': { en: 'Delivery address', ca: 'Adreça d’entrega', es: 'Dirección de entrega' },
  'f_case.shade': { en: 'Shade', ca: 'Color', es: 'Color' },
  'f_consent.patientCopyIssued': { en: 'Patient copy', ca: 'Còpia del pacient', es: 'Copia del paciente' },
  f_attachments: { en: 'Attachments', ca: 'Adjunts', es: 'Adjuntos' },
};

let current = 'en';

export function setLang(lang) { if (LANGS[lang]) current = lang; }
export function getLang() { return current; }

export function t(key, params = {}) {
  const entry = S[key];
  const str = entry ? entry[current] ?? entry.en : key;
  return str.replace(/\{(\w+)\}/g, (_, k) => (params[k] ?? `{${k}}`));
}

/** Human label for a data path such as "case.implants.0.system". */
export function fieldLabel(path = '') {
  const parts = String(path).split('.').filter(Boolean);
  const named = parts.filter((p) => !/^\d+$/.test(p));
  const idx = parts.find((p) => /^\d+$/.test(p));
  for (let n = named.length; n > 0; n -= 1) {
    const key = `f_${named.slice(0, n).join('.')}`;
    if (S[key]) {
      const head = t(key) + (idx !== undefined ? ` #${Number(idx) + 1}` : '');
      const tail = named.slice(n).map((k) => (S[k] ? t(k) : k)).join(' · ');
      return tail ? `${head} · ${tail}` : head;
    }
  }
  return path || '—';
}

export function findingText(f, kind) {
  const key = `${kind}_${f.code}`;
  if (!S[key]) return `${fieldLabel(f.path)}: ${f.code}`;
  return t(key, { field: fieldLabel(f.path), ...(f.params ?? {}) });
}
