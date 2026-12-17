#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

// Usage: node tools/validate.mjs <prescription.json> [more.json…]
// Exit code 0 when every file validates (warnings are printed but do not fail).

import { readFileSync } from 'node:fs';
import { validatePrescription } from '../src/validate.js';

const files = process.argv.slice(2);
if (!files.length) {
  console.error('Usage: node tools/validate.mjs <prescription.json> [more.json…]');
  process.exit(2);
}
let failed = 0;
for (const file of files) {
  let doc;
  try {
    doc = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    console.log(`✗ ${file}: cannot read JSON (${e.message})`);
    failed += 1;
    continue;
  }
  const r = validatePrescription(doc);
  console.log(`${r.valid ? '✓' : '✗'} ${file}`);
  for (const e of r.errors) console.log(`    error   ${e.code}  ${e.path ?? ''}${e.params ? `  ${JSON.stringify(e.params)}` : ''}`);
  for (const w of r.warnings) console.log(`    warning ${w.code}  ${w.path ?? ''}`);
  if (!r.valid) failed += 1;
}
process.exit(failed ? 1 : 0);
