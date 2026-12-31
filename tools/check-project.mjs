import { readFile, access } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pages = [
  'index.html', 'cv.html', 'cv-ats.html', 'labs.html', '404.html', 'confidentialite.html',
  'en/index.html', 'en/cv.html', 'en/cv-ats.html', 'en/labs.html', 'en/privacy.html', 'en/404.html',
];
const errors = [];

for (const page of pages) {
  const source = await readFile(resolve(root, page), 'utf8');
  for (const match of source.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const value = match[1];
    if (/^(?:#|https?:|mailto:|tel:|data:|javascript:)/.test(value)) continue;
    const localPath = value.split(/[?#]/)[0];
    const target = localPath.startsWith('/')
      ? resolve(root, localPath.slice(1))
      : resolve(dirname(resolve(root, page)), localPath);
    try { await access(target); }
    catch { errors.push(`${page}: ressource locale introuvable: ${value}`); }
  }
  const ids = [...source.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  for (const id of new Set(ids.filter((id, index) => ids.indexOf(id) !== index))) errors.push(`${page}: identifiant HTML dupliqué: ${id}`);
  for (const [index, match] of [...source.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].entries()) {
    try { JSON.parse(match[1]); }
    catch (error) { errors.push(`${page}: JSON-LD ${index + 1} invalide: ${error.message}`); }
  }
}

const requiredAtdiText = ['Microsoft Office', 'logiciels de gestion', 'administration et mise à jour du site web', 'mise en réseau'];
const atdiSources = await Promise.all(['index.html', 'cv.html'].map((file) => readFile(resolve(root, file), 'utf8')));
for (const text of requiredAtdiText) {
  if (!atdiSources.some((source) => source.toLowerCase().includes(text.toLowerCase()))) errors.push(`Information ATDI manquante: ${text}`);
}

const indexSource = await readFile(resolve(root, 'index.html'), 'utf8');
if (!indexSource.includes('images/atdi.png')) errors.push('Le logo ATDI n’est pas intégré à la page principale.');
if (!indexSource.includes('images/og-jonathan-musumba.jpg')) errors.push('L’image Open Graph horizontale n’est pas intégrée.');
if (!indexSource.includes('data-manage-consent')) errors.push('Le bouton de gestion du consentement est absent.');
if (!atdiSources.some((source) => source.includes('BAC +4'))) errors.push('Le niveau BAC +4 n’est pas renseigné.');

const publicSources = await Promise.all(['README.md', ...pages, 'sitemap.xml', 'sitemap-images.xml'].map((file) => readFile(resolve(root, file), 'utf8')));
if (publicSources.some((source) => /RDCDEAL/i.test(source))) errors.push('Une référence RDCDEAL subsiste dans le contenu public.');
if (publicSources.some((source) => source.includes('jomusumba.me'))) errors.push('Une ancienne URL jomusumba.me subsiste dans le contenu public.');
if ((await readFile(resolve(root, 'CNAME'), 'utf8')).trim() !== 'jomusumba.dev') errors.push('CNAME ne pointe pas vers jomusumba.dev.');

if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
else console.log(`OK — ${pages.length} pages contrôlées, liens locaux et données structurées valides.`);
