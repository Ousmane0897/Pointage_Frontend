// `npm run lint:modifies [-- <référence>]` : ESLint strict (règles à leur vraie sévérité,
// --max-warnings 0) sur les fichiers .ts / .html ajoutés ou modifiés depuis la base de la
// sous-branche (merge-base avec origin/refonte/v3, sinon refonte/v3), commités ou non.
// Règle de la refonte : un fichier touché par une sous-branche est entièrement propre.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const existe = ref => { try { git('rev-parse', '--verify', '--quiet', ref); return true; } catch { return false; } };

const reference = process.argv[2] ?? (existe('origin/refonte/v3') ? 'origin/refonte/v3' : 'refonte/v3');
const base = git('merge-base', 'HEAD', reference);
const fichiers = [...new Set([
  ...git('diff', '--name-only', '--diff-filter=ACMR', base).split('\n'),
  ...git('ls-files', '--others', '--exclude-standard').split('\n'),
])].filter(f => /\.(ts|html)$/.test(f) && fs.existsSync(f));

if (fichiers.length === 0) {
  console.log(`Aucun fichier .ts/.html modifié depuis ${reference} (${base.slice(0, 7)}).`);
  process.exit(0);
}
console.log(`ESLint strict sur ${fichiers.length} fichier(s) modifié(s) depuis ${reference} (${base.slice(0, 7)}).`);
// ESLint lancé par Node, sans shell : cmd.exe limite la ligne à 8 191 caractères, dépassés dès
// une centaine de fichiers sous Windows (CreateProcess, lui, en accepte 32 767).
const r = spawnSync(process.execPath, ['node_modules/eslint/bin/eslint.js', '--max-warnings', '0', '--no-warn-ignored', ...fichiers], {
  stdio: 'inherit',
  env: { ...process.env, ESLINT_STRICT: '1' },
});
process.exit(r.status ?? 1);
