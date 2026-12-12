#!/usr/bin/env node
'use strict';
// Print the CHANGELOG.md section for one version (used by the release workflow). Usage: node scripts/release-notes.js 0.1.0
const fs = require('fs');
const version = (process.argv[2] || '').replace(/^v/, '');
const md = fs.readFileSync(require('path').join(__dirname, '..', 'CHANGELOG.md'), 'utf8');
const lines = md.split('\n'); const out = []; let on = false;
for (const l of lines) {
  const h = l.match(/^##\s+\[?v?(\d+\.\d+\.\d+)/);
  if (h) { if (on) break; on = h[1] === version; if (on) continue; }
  if (on) out.push(l);
}
process.stdout.write(out.join('\n').trim() + '\n');
