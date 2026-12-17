#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

// Bundles the app into one classic script (app/odp.bundle.js) so that
// app/index.html opens straight from disk — no server, no install.

import { build } from 'esbuild';

await build({
  entryPoints: [new URL('../app/main.js', import.meta.url).pathname],
  outfile: new URL('../app/odp.bundle.js', import.meta.url).pathname,
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2022'],
  minify: true,
  legalComments: 'eof',
  banner: { js: '/* Open Dental Prescription — reference MVP. Source: reference/src and reference/app (MPL-2.0). Bundled with Ajv (MIT). */' },
});
console.log('built app/odp.bundle.js');
