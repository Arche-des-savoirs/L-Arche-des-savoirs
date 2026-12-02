#!/usr/bin/env node
// Génère les illustrations "bonus" demandées par Hasina le 02/12 avec le crédit API restant :
// (1) portraits de référence par personnage (ancrage de cohérence visuelle, déjà lu par
//     scripts/generate-images-lignes.mjs via REF_IMG_DIR mais jamais produits jusqu'ici),
// (2) un médaillon par fin (5 fins, chapitre 30), (3) une carte illustrée du voyage (3 Actes).
// Même modèle et même ancrage de style que generate-images-lignes.mjs (image du chapitre 1
// comme référence de palette/matière), qualité « low » pour rester cohérent avec le reste du
// jeu (décision de Hasina du 21/11).
//
// Usage : node scripts/generate-extras.mjs --portraits   (10 images)
//         node scripts/generate-extras.mjs --fins        (5 images)
//         node scripts/generate-extras.mjs --carte        (1 image)
//         node scripts/generate-extras.mjs --tout         (les 16 images)
//         + --dry-run pour afficher les prompts sans appeler l'API (aucun coût)

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const CHAPTER_IMG_DIR = join(ROOT, 'public', 'images', 'chapitres');
const REF_IMG_DIR = join(ROOT, 'public', 'images', 'personnages');
const FINS_IMG_DIR = join(ROOT, 'public', 'images', 'fins');
const PUBLIC_IMG_DIR = join(ROOT, 'public', 'images');
const API_KEY_PATH = join(ROOT, '.secrets', 'openai-api-key.txt');
const MODEL = 'gpt-image-2.6-sunburst';
const DRY_RUN = process.argv.includes('--dry-run');

const STYLE_GLOBAL =
  "Style : illustration numérique façon livre jeunesse, semi-réaliste, couleurs chaudes et " +
  "lumineuses, ambiance magique et chaleureuse, dans la continuité visuelle exacte de l'image " +
  "de référence du chapitre 1 fournie en entrée pour l'ambiance, les matières et la lumière " +
  "uniquement. Aucun texte, lettre, mot ou légende dans l'image.";

const DETAIL_PRECISION =
  "Précision maximale du rendu malgré la qualité basse-résolution demandée : formes nettes, " +
  "silhouettes bien lisibles, contrastes marqués, source de lumière unique et clairement " +
  "identifiable, premier plan net et arrière-plan simple.";

// Fiches identiques à scripts/generate-images-lignes.mjs (ne pas diverger : même personnage,
// même apparence partout).
const PERSONNAGES = {
  axelle: "Axelle : 7 ans, la benjamine des trois sœurs, la plus petite par la taille et la carrure, cheveux noirs longs jusqu'aux épaules et lisses, cape dorée chatoyante, lanterne dorée, accompagnée d'un lionceau.",
  maelle: "Maelle : 9 ans, la cadette des trois sœurs, taille et carrure intermédiaires entre ses deux sœurs, cheveux noirs longs jusqu'aux épaules et bouclés, cape blanche brodée d'étoiles dorées, lanterne blanche, accompagnée d'un louveteau.",
  rafaelle: "Rafaelle : 11 ans, l'aînée des trois sœurs, la plus grande par la taille et la silhouette la plus longiligne, cheveux noirs longs jusqu'au bas du dos et lisses, cape rose brodée d'étoiles dorées, lanterne rose, accompagnée d'un fauconneau.",
  plume: "Plume (le compagnon magique) sous ses trois formes réunies : un lionceau, un louveteau et un fauconneau, jouant ensemble.",
  thessaly: "Thessaly : femme âgée, cheveux argentés relevés en chignon, robe et cape mauve brodées de motifs dorés, bijoux dorés, sourire chaleureux, posture de Grande Archiviste de l'Arche.",
  cartea: "Dame Cartéa : femme grande et droite, longue robe grise semée de petites étoiles cousues, tenant une plume fine et un compas doré.",
  chrono: "Chrono, l'Horloger : vieil homme, mains couvertes d'huile et de rouille, au milieu d'une mer d'horloges de pierre.",
  alambic: "Dame Alambic : femme élégante, mains tachées de pigments colorés, tablier de travail, devant un alambic de cuivre poli.",
  architecte: "L'Architecte : femme en tablier de travail, un plan de construction roulé sous le bras, sourire fatigué mais sincère.",
  solen: "Solen, le Barde : homme au manteau usé par les voyages, un instrument à cordes en bois sur les genoux, sourire chaleureux."
};

const FINS = {
  F1: { title: 'La Lumière Partagée', desc: "Orvane immense et rayonnant, lumière dorée éclatante, entouré de nombreuses silhouettes alliées en contrebas, ambiance de fête et de rassemblement." },
  F2: { title: 'Le Sursaut du Courage', desc: "Orvane debout, lumière ferme et tranquille (pas d'éclat de fête), une seule silhouette de montagne autour, ambiance de fierté intime et solitaire." },
  F3: { title: 'La Mémoire Gardienne', desc: "Orvane stable, à côté d'un livre vivant ouvert dont les pages s'écrivent seules, ambiance de bibliothèque et de savoir précieux." },
  F4: { title: 'Le Fil Ténu', desc: "Orvane à la lumière tremblante et fragile, ni éteinte ni rayonnante, ciel entre nuit et aube, ambiance douce-amère et suspendue." },
  F5: { title: 'Le Carrefour Regretté', desc: "Lumière d'Orvane presque éteinte, un filet argenté ténu, une clé qui scintille sur une ceinture, ambiance grave mais pas désespérée, un chemin qui bifurque." }
};

function readApiKey() {
  if (!existsSync(API_KEY_PATH)) {
    console.error(`Clé API introuvable : ${API_KEY_PATH}`);
    process.exit(1);
  }
  return readFileSync(API_KEY_PATH, 'utf8').trim();
}

function chapterImageBuffer() {
  const path = join(CHAPTER_IMG_DIR, 'ch01.webp');
  return existsSync(path) ? readFileSync(path) : null;
}

async function callImagesEdit(apiKey, prompt, refs) {
  const form = new FormData();
  form.append('model', MODEL);
  form.append('prompt', prompt);
  form.append('size', '1024x1024');
  form.append('quality', 'low');
  form.append('output_format', 'webp');
  for (const ref of refs) {
    if (!ref) continue;
    form.append('image[]', new Blob([ref], { type: 'image/webp' }), 'reference.webp');
  }
  const res = await fetch('https://api.openai.com/v1/images/edits', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Échec génération (${res.status}) : ${body.slice(0, 400)}`);
  }
  const { data } = await res.json();
  const b64 = data?.[0]?.b64_json;
  if (!b64) throw new Error('Réponse sans image (b64_json absent).');
  return Buffer.from(b64, 'base64');
}

async function generatePortraits(apiKey, chapterImg) {
  mkdirSync(REF_IMG_DIR, { recursive: true });
  let done = 0, skipped = 0, failed = 0;
  for (const [who, fiche] of Object.entries(PERSONNAGES)) {
    const outPath = join(REF_IMG_DIR, `${who}.webp`);
    if (!DRY_RUN && existsSync(outPath)) { skipped++; continue; }
    const prompt =
      `Portrait de référence (fiche-personnage) : ${fiche}\nCadrage : portrait en pied ou en buste ` +
      'centré, personnage seul, fond simple et discret (pas de décor chargé), pose neutre et calme, ' +
      'regard vers la caméra, pour servir de modèle de cohérence visuelle dans toutes les autres ' +
      `illustrations du jeu.\n${STYLE_GLOBAL}\n${DETAIL_PRECISION}`;
    if (DRY_RUN) { console.log(`\n--- portrait ${who} ---\n${prompt}`); continue; }
    try {
      const image = await callImagesEdit(apiKey, prompt, [chapterImg]);
      writeFileSync(outPath, image);
      done++;
      console.log(`  ✓ portrait ${who}`);
      await new Promise((r) => setTimeout(r, 250));
    } catch (e) {
      failed++;
      console.error(`  ✗ portrait ${who} : ${e.message}`);
    }
  }
  console.log(`Portraits : ${done} généré(s), ${skipped} déjà présent(s), ${failed} échec(s).`);
}

async function generateFins(apiKey, chapterImg) {
  mkdirSync(FINS_IMG_DIR, { recursive: true });
  let done = 0, skipped = 0, failed = 0;
  for (const [id, f] of Object.entries(FINS)) {
    const outPath = join(FINS_IMG_DIR, `${id}.webp`);
    if (!DRY_RUN && existsSync(outPath)) { skipped++; continue; }
    const prompt =
      `Médaillon symbolique de fin de jeu, fin « ${f.title} » : ${f.desc}\nCadrage : composition ` +
      `circulaire ou centrée façon emblème/médaillon, lisible en petit format, pas de personnage des ` +
      `trois sœurs (seulement Orvane et l'ambiance décrite), aucun texte ni lettre.\n${STYLE_GLOBAL}\n${DETAIL_PRECISION}`;
    if (DRY_RUN) { console.log(`\n--- fin ${id} (${f.title}) ---\n${prompt}`); continue; }
    try {
      const image = await callImagesEdit(apiKey, prompt, [chapterImg]);
      writeFileSync(outPath, image);
      done++;
      console.log(`  ✓ fin ${id}`);
      await new Promise((r) => setTimeout(r, 250));
    } catch (e) {
      failed++;
      console.error(`  ✗ fin ${id} : ${e.message}`);
    }
  }
  console.log(`Fins : ${done} généré(s), ${skipped} déjà présent(s), ${failed} échec(s).`);
}

async function generateCarte(apiKey, chapterImg) {
  mkdirSync(PUBLIC_IMG_DIR, { recursive: true });
  const outPath = join(PUBLIC_IMG_DIR, 'carte.webp');
  if (!DRY_RUN && existsSync(outPath)) { console.log('Carte déjà présente, rien à faire.'); return; }
  const prompt =
    "Carte illustrée façon livre jeunesse d'un voyage fantastique à travers une chaîne de montagnes " +
    "magiques, vue en perspective aérienne légère, un chemin serpentant continu traversant trois " +
    "grandes régions distinctes de gauche à droite (plaines et forêt basse au départ, puis cimes " +
    "nuageuses et falaises au milieu, puis un sommet lumineux à l'arrivée tout en haut à droite), " +
    "sans personnage, sans texte ni lettre ni nom de lieu écrit, juste le paysage et le chemin, " +
    "pensée pour y superposer ensuite des repères de progression numériques par-dessus.\n" +
    `${STYLE_GLOBAL}\n${DETAIL_PRECISION}`;
  if (DRY_RUN) { console.log(`\n--- carte ---\n${prompt}`); return; }
  try {
    const image = await callImagesEdit(apiKey, prompt, [chapterImg]);
    writeFileSync(outPath, image);
    console.log('  ✓ carte');
  } catch (e) {
    console.error(`  ✗ carte : ${e.message}`);
    process.exitCode = 1;
  }
}

async function main() {
  const wantPortraits = process.argv.includes('--portraits') || process.argv.includes('--tout');
  const wantFins = process.argv.includes('--fins') || process.argv.includes('--tout');
  const wantCarte = process.argv.includes('--carte') || process.argv.includes('--tout');
  if (!wantPortraits && !wantFins && !wantCarte) {
    console.error('Usage : node scripts/generate-extras.mjs --portraits|--fins|--carte|--tout [--dry-run]');
    process.exit(1);
  }
  const apiKey = DRY_RUN ? null : readApiKey();
  const chapterImg = chapterImageBuffer();
  if (wantPortraits) await generatePortraits(apiKey, chapterImg);
  if (wantFins) await generateFins(apiKey, chapterImg);
  if (wantCarte) await generateCarte(apiKey, chapterImg);
}

main();
