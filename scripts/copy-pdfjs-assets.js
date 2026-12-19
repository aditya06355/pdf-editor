/**
 * Copy pdf.js cmaps and standard fonts into public/ so the viewer works offline.
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const srcRoot = path.join(root, 'node_modules', 'pdfjs-dist');
const destRoot = path.join(root, 'public');

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(from, to);
    else fs.copyFileSync(from, to);
  }
}

copyDir(path.join(srcRoot, 'cmaps'), path.join(destRoot, 'cmaps'));
copyDir(path.join(srcRoot, 'standard_fonts'), path.join(destRoot, 'standard_fonts'));
console.log('Copied pdf.js cmaps and standard fonts to public/');
