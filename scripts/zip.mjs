// Zippe le build (index.html à la racine) pour l'upload chez l'éditeur et affiche la taille totale pour vérifier ses budgets.
// Usage : node zip.mjs            → Poki (dist/ → poki-build.zip, < 5 Mo initial, < 8 Mo total)
//         node zip.mjs crazygames → CrazyGames (dist-crazygames/ → crazygames-build.zip, ≤ 20 Mo mobile, ≤ 50 Mo initial, ≤ 250 Mo, ≤ 1500 fichiers)
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { zipSync } from 'fflate';

const MB = 1024 * 1024;
const PUBLISHERS = {
  poki: {
    dist: 'dist',
    out: 'poki-build.zip',
    check: (raw) => {
      if (raw > 8 * MB) console.warn('⚠  Plus de 8 Mo au total : au-dessus de la recommandation Poki.');
      else if (raw > 5 * MB) console.warn('⚠  Plus de 5 Mo : vérifie que le téléchargement initial reste sous 5 Mo (chargement progressif).');
    },
  },
  crazygames: {
    dist: 'dist-crazygames',
    out: 'crazygames-build.zip',
    check: (raw, count) => {
      if (count > 1500) console.warn('⚠  Plus de 1 500 fichiers : au-dessus de la limite CrazyGames.');
      if (raw > 250 * MB) console.warn('⚠  Plus de 250 Mo au total : au-dessus de la limite CrazyGames.');
      else if (raw > 50 * MB) console.warn('⚠  Plus de 50 Mo : au-dessus de la limite de téléchargement initial CrazyGames.');
      else if (raw > 20 * MB) console.warn('⚠  Plus de 20 Mo : pas éligible à la page d’accueil mobile de CrazyGames (téléchargement initial ≤ 20 Mo).');
    },
  },
};

const name = process.argv[2] ?? 'poki';
const target = PUBLISHERS[name];
if (!target) {
  console.error(`Éditeur inconnu « ${name} » (attendu : ${Object.keys(PUBLISHERS).join(', ')}).`);
  process.exit(1);
}
const { dist: DIST, out: OUT } = target;

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const files = {};
let raw = 0;
for (const file of walk(DIST)) {
  const data = readFileSync(file);
  raw += data.length;
  files[relative(DIST, file).replaceAll('\\', '/')] = data;
}

const zip = zipSync(files, { level: 9 });
writeFileSync(OUT, zip);

const mb = (n) => (n / MB).toFixed(2) + ' Mo';
const count = Object.keys(files).length;
console.log(`\n${OUT} : ${count} fichiers, ${mb(raw)} brut, ${mb(zip.length)} zippé`);
target.check(raw, count);
