// Déploiement en un clic : build web du jeu puis upload FTP de dist/ dans <REMOTE_DIR>/<version>/.
// Chaque version reste sur le serveur (historique). Identifiants dans .env.deploy (voir .env.deploy.example).
//
//   npm run deploy                 demande quoi faire (terminal interactif) : [N] telle quelle, [B] bump, [F] force ; sinon build + upload de la version actuelle
//   npm run deploy -- --bump       incrémente d'abord la version patch (0.1.0 → 0.1.1)
//   npm run deploy -- --force      écrase la version si elle existe déjà sur le serveur
//   npm run deploy -- --skip-build envoie le dist/ existant sans rebuild
//   npm run deploy -- --no-prompt  ne pose pas la question (utile en script)
//   npm run deploy -- --game=_starter   autre jeu du monorepo
//   npm run deploy -- --flat       envoie dist/ directement dans <REMOTE_DIR>/ (pas de dossier de version ; écrase ce qui y est)
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { Client } from 'basic-ftp';

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const game = (args.find((a) => a.startsWith('--game='))?.slice(7)) ?? 'xiao-swarm';
const gameDir = join('games', game);

function fail(msg) {
  console.error(`\n✖ ${msg}`);
  process.exit(1);
}

/** Lit .env.deploy (CLE=valeur, # = commentaire). Les variables d'environnement du shell restent prioritaires. */
function loadEnv() {
  const env = {};
  if (existsSync('.env.deploy')) {
    for (const line of readFileSync('.env.deploy', 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
      if (m) env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  }
  return { ...env, ...process.env };
}

const env = loadEnv();
for (const key of ['FTP_HOST', 'FTP_USER', 'FTP_PASSWORD', 'REMOTE_DIR']) {
  if (!env[key]) fail(`${key} manquant : copie .env.deploy.example en .env.deploy et remplis-le.`);
}

const run = (cmd) => {
  const r = spawnSync(cmd, { stdio: 'inherit', shell: true });
  if (r.status !== 0) fail(`Échec de : ${cmd}`);
};

// Choix de la version : sans --bump ni --force, on demande (terminal interactif seulement ; --no-prompt pour l'éviter)
let bump = flag('bump');
let force = flag('force');
if (!bump && !force && !flag('no-prompt') && process.stdin.isTTY) {
  const current = JSON.parse(readFileSync(join(gameDir, 'package.json'), 'utf8')).version;
  console.log(`\nVersion actuelle : ${current}`);
  console.log('  [N] déployer la version actuelle telle quelle (échoue si elle existe déjà sur le serveur)');
  console.log('  [B] bump : passer à la version suivante (patch) puis déployer');
  console.log('  [F] force : écraser la version actuelle sur le serveur');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question('Choix [N/B/F] (N par défaut) : ')).trim().toLowerCase();
  rl.close();
  if (answer === 'b') bump = true;
  else if (answer === 'f') force = true;
  else if (answer !== '' && answer !== 'n') fail(`Choix inconnu : "${answer}" (attendu N, B ou F).`);
}

if (bump) run(`npm version patch --no-git-tag-version -w ${JSON.parse(readFileSync(join(gameDir, 'package.json'), 'utf8')).name}`);
const { name, version } = JSON.parse(readFileSync(join(gameDir, 'package.json'), 'utf8'));
if (!/^[\w.-]+$/.test(version)) fail(`Version invalide : ${version}`);

if (!flag('skip-build')) run(`npm run build -w ${name}`);
const dist = join(gameDir, 'dist');
if (!existsSync(join(dist, 'index.html'))) fail(`${dist}/index.html introuvable : le build a échoué ?`);

const secure = { true: true, explicit: true, implicit: 'implicit' }[String(env.FTP_SECURE ?? 'false').toLowerCase()] ?? false;
const client = new Client(60000);
try {
  console.log(`\nConnexion à ${env.FTP_HOST}…`);
  await client.access({
    host: env.FTP_HOST,
    port: Number(env.FTP_PORT) || (secure === 'implicit' ? 990 : 21),
    user: env.FTP_USER,
    password: env.FTP_PASSWORD,
    secure,
    secureOptions: { rejectUnauthorized: env.FTP_ALLOW_SELF_SIGNED !== 'true' },
  });

  await client.ensureDir(env.REMOTE_DIR);
  const flat = flag('flat');
  const existing = !flat && (await client.list()).some((f) => f.name === version);
  if (existing && !force) {
    fail(`La version ${version} existe déjà sur le serveur. Utilise --bump (nouvelle version) ou --force (écraser).`);
  }

  const target = flat ? env.REMOTE_DIR : `${env.REMOTE_DIR}/${version}`;
  console.log(`Envoi de ${dist} vers ${target}/ …`);
  if (!flat) await client.ensureDir(version);
  client.trackProgress((p) => process.stdout.write(`\r  ${p.bytesOverall} octets envoyés`));
  await client.uploadFromDir(dist);
  client.trackProgress();
  console.log(`\n\n✔ ${name} ${version} déployé dans ${target}/`);
  if (env.PUBLIC_URL) console.log(`  ${env.PUBLIC_URL.replace(/\/$/, '')}/${flat ? '' : `${version}/`}`);
} catch (e) {
  fail(`Déploiement interrompu : ${e.message}`);
} finally {
  client.close();
}
