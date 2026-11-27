// Aucune valeur de seuil dans src/app/constants/stock*.ts (lot 1 / 1c, décision D7).
//
// Les seuils métier du Stock sont des paramètres datés, lus sur le serveur (ParametresService).
// Ce script, joué en CI (npm run verif:seuils), échoue si un fichier constants/stock*.ts contient :
//   - dans un objet `export const PARAMETRES_* = { ... }`, une clé à valeur numérique absente de
//     la liste blanche des valeurs d'affichage ci-dessous ;
//   - une constante exportée de premier niveau dont la valeur est un nombre ;
//   - une clé dont le nom évoque un seuil (seuil*, *Pct, *Defaut).
// Pour ajouter une valeur d'affichage, ajoutez-la à LISTE_BLANCHE avec sa raison ; pour un seuil,
// ajoutez une clé au catalogue serveur (DefinitionsParametres) et lisez-la par ParametresService.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DOSSIER = 'src/app/constants';

/** Valeurs d'affichage autorisées (pagination, fichiers, rafraîchissement, classements, profondeur des courbes). */
const LISTE_BLANCHE = new Set([
  'pageSize',
  'tailleMaxPhotoMo',
  'tailleMaxFicheMo',
  'intervalRefreshMs',
  'topConsommations',
  'topProduits',
  'topElements',
  'nbMoisDefaut',
  'nbMoisEvolution',
  'nbMoisEvolutionDefaut',
  'moisHistoriqueSorties',
]);

const NOM_DE_SEUIL = /^(seuil)|Pct$|Defaut$/i;

const fautes = [];
const fichiers = readdirSync(DOSSIER).filter(f => /^stock.*\.ts$/.test(f) && !f.endsWith('.spec.ts'));

for (const fichier of fichiers) {
  const chemin = join(DOSSIER, fichier);
  const lignes = readFileSync(chemin, 'utf8').split(/\r?\n/);
  let dansParametres = false;
  let profondeur = 0;

  lignes.forEach((ligne, i) => {
    const code = ligne.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '');
    const ou = `${chemin}:${i + 1}`;

    if (/^export const PARAMETRES_\w+\s*=\s*\{/.test(code)) {
      dansParametres = true;
      profondeur = 0;
    }
    if (dansParametres) {
      const cle = /^\s*(\w+)\s*:\s*(.+?),?\s*$/.exec(code);
      if (cle && profondeur === 1) {
        const [, nom, valeur] = cle;
        if (/^-?\d[\d_]*(\.\d+)?$/.test(valeur.trim()) && !LISTE_BLANCHE.has(nom)) {
          fautes.push(`${ou} : « ${nom} » est une valeur numérique hors liste blanche (seuil ? → paramètre daté)`);
        }
        if (NOM_DE_SEUIL.test(nom) && !LISTE_BLANCHE.has(nom)) {
          fautes.push(`${ou} : « ${nom} » ressemble à un seuil (→ paramètre daté côté serveur)`);
        }
      }
      for (const c of code) {
        if (c === '{') profondeur++;
        if (c === '}') profondeur--;
      }
      if (profondeur <= 0 && code.includes('}')) dansParametres = false;
      return;
    }

    const constante = /^export const (\w+)(?:\s*:\s*[\w<>[\], ]+)?\s*=\s*(-?\d[\d_]*(?:\.\d+)?)\s*;/.exec(code);
    if (constante) {
      fautes.push(`${ou} : constante numérique « ${constante[1]} » (seuil ? → paramètre daté)`);
    }
  });
}

if (fautes.length > 0) {
  console.error(`Valeurs de seuil trouvées dans ${DOSSIER}/stock*.ts (lot 1 / 1c : aucune n'y est permise) :`);
  fautes.forEach(f => console.error(`  - ${f}`));
  process.exit(1);
}
console.log(`Aucune valeur de seuil dans ${DOSSIER}/stock*.ts (${fichiers.length} fichier(s) vérifié(s)).`);
