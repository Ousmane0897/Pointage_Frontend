// Réglages des essais de bout en bout, partagés par le lanceur (e2e/lancer.mjs) et
// playwright.config.ts. Valeurs lues dans l'environnement, puis dans e2e/.env.e2e (non suivi
// par git, modèle e2e/.env.e2e.example). Aucun mot de passe en dur.
const fs = require('node:fs');
const path = require('node:path');

const RACINE = path.resolve(__dirname, '..', '..');

/** Charge e2e/.env.e2e sans écraser une variable déjà définie dans l'environnement. */
function chargerEnvironnement() {
  const fichier = path.join(RACINE, 'e2e', '.env.e2e');
  if (fs.existsSync(fichier)) {
    for (const ligne of fs.readFileSync(fichier, 'utf8').split(/\r?\n/)) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(ligne);
      if (m && !ligne.trimStart().startsWith('#') && process.env[m[1]] === undefined) {
        process.env[m[1]] = m[2];
      }
    }
  }
  return {
    racine: RACINE,
    backendDir: path.resolve(RACINE, process.env.E2E_BACKEND_DIR || '../Pointage-Cleanic-Backend'),
    mongoUri: process.env.E2E_MONGO_URI || 'mongodb://localhost:27017/?directConnection=true',
    base: 'cleanic_e2e',
    portBackend: 8089,
    urlFront: 'http://127.0.0.1:4300',
    urlBackend: 'http://localhost:8089',
  };
}

/** Refuse toute base qui n'est pas une base d'essai (même règle que le backend). */
function verifierBaseEssai(nom) {
  if (!nom || !nom.toLowerCase().includes('e2e')) {
    throw new Error(`Base « ${nom} » refusée : seule une base d'essai (nom contenant « e2e ») peut être remise à zéro.`);
  }
}

module.exports = { chargerEnvironnement, verifierBaseEssai };
