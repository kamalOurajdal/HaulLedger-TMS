import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { __unstable__loadDesignSystem } from 'tailwindcss';
import postcss from 'postcss';

// This diagnostic uses the canonicalizer shipped with our pinned Tailwind version.
const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const packageJson = JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8'));
const installed = require('tailwindcss/package.json').version;
const postcssVersion = JSON.parse(
  await fs.readFile(path.join(root, 'node_modules/@tailwindcss/postcss/package.json'), 'utf8'),
).version;
assert.equal(
  installed,
  packageJson.devDependencies.tailwindcss,
  'Tailwind version must match the pin',
);
assert.equal(
  postcssVersion,
  installed,
  'Tailwind and its PostCSS plugin must have matching versions',
);
const design = await __unstable__loadDesignSystem(
  await fs.readFile(require.resolve('tailwindcss/theme.css'), 'utf8'),
);
const files = await fs.readdir(path.join(root, 'src/app'), { recursive: true });
const errors = [];
const candidates = new Set();
const canonical = new Map();
const propertyGroups = new Map();
const fix = process.argv.includes('--fix');
let templates = 0;

function inspectClasses(value, file) {
  const seen = new Map();
  const result = value
    .split(/\s+/)
    .filter(Boolean)
    .map((candidate) => {
      if (!canonical.has(candidate)) {
        const css = design.candidatesToCss([candidate])[0];
        if (css) {
          candidates.add(candidate);
          canonical.set(candidate, design.canonicalizeCandidates([candidate], { rem: 16 })[0]);
          const properties = new Set();
          postcss.parse(css).walkDecls((declaration) => {
            if (!declaration.prop.startsWith('--') && declaration.parent.type === 'rule') {
              properties.add(declaration.prop);
            }
          });
          if (properties.size) {
            const parsed = [...design.parseCandidate(candidate)][0];
            const variants = parsed.variants.map((variant) => design.printVariant(variant));
            propertyGroups.set(candidate, JSON.stringify([variants, [...properties].sort()]));
          }
        } else {
          // Plain names are DOM state/selector hooks or PrimeNG classes, not utilities.
          canonical.set(candidate, candidate);
          if (/[\[\]():!]/.test(candidate)) errors.push(`${file}: invalid utility ${candidate}`);
        }
      }
      const normalized = canonical.get(candidate);
      if (candidate !== normalized && !fix) {
        errors.push(`${file}: use ${normalized} instead of ${candidate}`);
      }
      const group = propertyGroups.get(candidate);
      if (group) {
        const previous = seen.get(group);
        if (previous && previous !== candidate) {
          errors.push(`${file}: conflicting utilities ${previous} and ${candidate}`);
        }
        seen.set(group, candidate);
      }
      return fix ? normalized : candidate;
    });
  return fix ? [...new Set(result)].join(' ') : value;
}
for (const file of files.filter((file) => /\.(html|ts|css|scss|less)$/.test(file))) {
  const absolute = path.join(root, 'src/app', file);
  let source = await fs.readFile(absolute, 'utf8');
  if (/\.(css|scss|less)$/.test(file)) errors.push(`${file}: component stylesheet is not allowed`);
  if (/\b(?:styles|styleUrls?)\s*:/.test(source))
    errors.push(`${file}: use Tailwind in the template`);
  if (/\bstyle="|\[style\]="|\[style\.(?!--)/.test(source)) {
    errors.push(`${file}: use Tailwind; reserve style bindings for data-driven CSS variables`);
  }
  const before = source;
  // Static HTML classes, PrimeNG styleClass, and Angular host classes.
  source = source.replace(/(?<![\w\[.-])(?:class|styleClass)="([^"]*)"/g, (match, value) =>
    match.replace(value, inspectClasses(value, file)),
  );
  source = source.replace(/\bclass:\s*'([^']*)'/g, (match, value) =>
    match.replace(value, inspectClasses(value, file)),
  );
  // Integration colors are complete class strings so Tailwind can discover them.
  if (file.endsWith('integrations.ts'))
    source = source.replace(/\bcolor:\s*'([^']*)'/g, (match, value) =>
      match.replace(value, inspectClasses(value, file)),
    );
  if (file.endsWith('.html') || /\btemplate\s*:/.test(source)) templates++;
  if (fix && before !== source) await fs.writeFile(absolute, source);
}
assert.equal(errors.length, 0, errors.join('\n'));
console.log(
  `Tailwind ${installed}: ${templates} template files and ${candidates.size} utilities checked; no styling warnings.`,
);
