// Serveur statique du front d'essai : sert le build `ng build --configuration e2e` (dist/e2e/browser)
// sur http://127.0.0.1:4300, avec retour à index.html pour les routes Angular. Quelques dizaines de
// Mo au lieu des ~700 Mo de `ng serve` : le poste de développement (8 Go) ne tient pas ng serve,
// le backend, MongoDB et Docker ensemble. Lancé par playwright.config.ts (webServer « front »).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist', 'e2e', 'browser');
const PORT = 4300;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json',
};

if (!fs.existsSync(path.join(RACINE, 'index.html'))) {
  console.error(`Front d'essai absent (${RACINE}) : lancez npm run e2e, qui le construit.`);
  process.exit(1);
}

http.createServer((req, res) => {
  const chemin = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
  let fichier = path.normalize(path.join(RACINE, chemin));
  // Jamais hors du dossier servi ; toute route inconnue sans extension → l'application Angular.
  if (!fichier.startsWith(RACINE) || !fs.existsSync(fichier) || fs.statSync(fichier).isDirectory()) {
    if (path.extname(chemin)) {
      res.writeHead(404).end();
      return;
    }
    fichier = path.join(RACINE, 'index.html');
  }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(fichier)] ?? 'application/octet-stream' });
  fs.createReadStream(fichier).pipe(res);
}).listen(PORT, '127.0.0.1', () => console.log(`Front d'essai servi sur http://127.0.0.1:${PORT}`));
