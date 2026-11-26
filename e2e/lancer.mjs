// Lanceur des essais de bout en bout : `npm run e2e [-- options de playwright test]`.
//  1. lit les réglages (environnement, puis e2e/.env.e2e) ;
//  2. refuse si le port du backend d'essai (8089) est déjà pris : le backend est toujours
//     démarré neuf, pour que son jeu de départ corresponde à la base remise à zéro ;
//  3. supprime la base cleanic_e2e (jamais une autre : garde-fou sur le nom) ;
//  4. construit le jar du backend (gradlew bootJar --no-daemon : Gradle se termine ensuite,
//     ce qui laisse la mémoire au front et au backend — poste de 8 Go) ;
//  5. construit le front (ng build --configuration e2e → dist/e2e), seulement si src/ a changé
//     depuis le dernier build et si aucun front ne tourne déjà sur le port 4300 ;
//  6. lance `playwright test`, qui démarre le front (serveur statique, ou réutilise celui du port
//     4300, par ex. `npm run e2e:serve`) et le backend (java -jar, profil e2e), puis joue les parcours.
// Voir docs/tests/e2e.md.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { MongoClient } from 'mongodb';
import env from './outils/environnement.cjs';

const reglages = env.chargerEnvironnement();

for (const nom of ['E2E_SUPERADMIN_PASSWORD', 'E2E_STOCK_PASSWORD']) {
  if (!process.env[nom]) {
    console.error(`✖ ${nom} manquant : renseignez-le dans e2e/.env.e2e (modèle e2e/.env.e2e.example) ou dans l'environnement.`);
    process.exit(2);
  }
}

const ecoute = port => new Promise(resolve => {
  const socket = net.connect(port, '127.0.0.1');
  socket.once('connect', () => { socket.destroy(); resolve(true); });
  socket.once('error', () => resolve(false));
});
if (await ecoute(reglages.portBackend)) {
  console.error(`✖ Le port ${reglages.portBackend} est déjà pris (un backend e2e tourne encore ?). Arrêtez-le : la suite démarre toujours un backend neuf sur une base remise à zéro.`);
  process.exit(2);
}

env.verifierBaseEssai(reglages.base);
const client = new MongoClient(reglages.mongoUri, { serverSelectionTimeoutMS: 5000 });
try {
  await client.connect();
  await client.db(reglages.base).dropDatabase();
  console.log(`✔ Base ${reglages.base} remise à zéro.`);
} catch (e) {
  console.error(`✖ MongoDB injoignable (${reglages.mongoUri}) : ${e.message}. Le replica set de dev doit tourner (voir docs/tests/e2e.md).`);
  process.exit(2);
} finally {
  await client.close();
}

const debut = Date.now();
const gradlew = path.join(reglages.backendDir, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew');
console.log('… Construction du jar du backend (gradlew bootJar).');
const build = spawnSync(`"${gradlew}" bootJar --no-daemon -q`, { cwd: reglages.backendDir, stdio: 'inherit', shell: true });
if (build.status !== 0) {
  console.error('✖ Échec de la construction du backend (gradlew bootJar).');
  process.exit(2);
}
const libs = path.join(reglages.backendDir, 'build', 'libs');
const jar = fs.readdirSync(libs).find(f => f.endsWith('.jar') && !f.endsWith('-plain.jar'));
if (!jar) {
  console.error(`✖ Aucun jar exécutable dans ${libs}.`);
  process.exit(2);
}
process.env.E2E_BACKEND_JAR = path.join(libs, jar);
console.log(`✔ Backend construit (${jar}, ${Math.round((Date.now() - debut) / 1000)} s).`);
if (await ecoute(4300)) {
  console.log('✔ Front déjà servi sur le port 4300 : réutilisé.');
} else {
  const plusRecent = dossier => fs.readdirSync(dossier, { withFileTypes: true }).reduce((max, e) => {
    const p = path.join(dossier, e.name);
    return Math.max(max, e.isDirectory() ? plusRecent(p) : fs.statSync(p).mtimeMs);
  }, 0);
  const index = path.join(reglages.racine, 'dist', 'e2e', 'browser', 'index.html');
  const sources = Math.max(plusRecent(path.join(reglages.racine, 'src')),
    ...['angular.json', 'package-lock.json'].map(f => fs.statSync(path.join(reglages.racine, f)).mtimeMs));
  if (fs.existsSync(index) && fs.statSync(index).mtimeMs > sources) {
    console.log("✔ Front d'essai à jour (dist/e2e).");
  } else {
    const t = Date.now();
    console.log('… Construction du front (ng build --configuration e2e).');
    const front = spawnSync('npx ng build --configuration e2e', { cwd: reglages.racine, stdio: 'inherit', shell: true });
    if (front.status !== 0) {
      console.error('✖ Échec de la construction du front.');
      process.exit(2);
    }
    console.log(`✔ Front construit (${Math.round((Date.now() - t) / 1000)} s).`);
  }
}

// Une seule chaîne de commande (et non commande + arguments) : exigé par Node avec shell: true.
const options = process.argv.slice(2).map(a => (/^[\w@./:=,-]+$/.test(a) ? a : JSON.stringify(a))).join(' ');
const playwright = spawn(`npx playwright test ${options}`.trim(), {
  cwd: reglages.racine,
  stdio: 'inherit',
  shell: true,
  env: process.env,
});
playwright.on('exit', code => {
  console.log(`Durée totale (démarrage des serveurs compris) : ${Math.round((Date.now() - debut) / 1000)} s`);
  process.exit(code ?? 1);
});
