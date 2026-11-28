const fs = require('node:fs');
const path = require('node:path');

// Every release needs a "## [VERSION] - YYYY-MM-DD" section; the app shows it in "What's new".
const root = path.resolve(__dirname, '..');
const version = fs.readFileSync(path.join(root, 'VERSION'), 'utf8').trim();
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const escaped = version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

if (!new RegExp(`^## \\[${escaped}\\] - \\d{4}-\\d{2}-\\d{2}\\s*$`, 'm').test(changelog)) {
  console.error(`CHANGELOG.md has no "## [${version}] - YYYY-MM-DD" section. Move the Unreleased notes under it before releasing.`);
  process.exit(1);
}
console.log(`CHANGELOG.md has a section for ${version}.`);
