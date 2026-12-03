#!/usr/bin/env node
// Génère les illustrations "bonus" demandées par Hasina le 02/12 avec le crédit API restant :
// (1) portraits de référence par personnage (ancrage de cohérence visuelle, déjà lu par
//     scripts/generate-images-lignes.mjs via REF_IMG_DIR mais jamais produits jusqu'ici),
// (2) un médaillon par fin (5 fins, chapitre 30), (3) une carte illustrée du voyage (3 Actes),
// (4) une icône d'application, (5) trois bannières d'Acte (dont la révélation des compagnons
// adultes à l'Acte III, demandées le 02/12 après-midi).
// Même modèle et même ancrage de style que generate-images-lignes.mjs (image du chapitre 1
// comme référence de palette/matière), qualité « low » pour rester cohérent avec le reste du
// jeu (décision de Hasina du 21/11).
//
// Usage : node scripts/generate-extras.mjs --portraits   (10 images)
//         node scripts/generate-extras.mjs --fins        (5 images)
//         node scripts/generate-extras.mjs --carte       (1 image)
//         node scripts/generate-extras.mjs --icone       (1 image)
//         node scripts/generate-extras.mjs --actes       (3 images)
//         node scripts/generate-extras.mjs --tout        (les 23 images)
//         + --dry-run pour afficher les prompts sans appeler l'API (aucun coût)
//         + --force pour régénérer même si le fichier existe déjà (écrase)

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
const FORCE = process.argv.includes('--force');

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

async function callImagesEdit(apiKey, prompt, refs, size = '1024x1024') {
  const form = new FormData();
  form.append('model', MODEL);
  form.append('prompt', prompt);
  form.append('size', size);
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

// Actes réels (champ `act` de content/chapters/*.yaml) : I = 1-9, II = 10-29 (long, 20 chapitres),
// III = 30 seul (chapitre final).
//
// Révisée le 03/12 (3e version) : la carte doit refléter les vrais décors des chapitres (champ
// `decor`, par jour, dans content/chapters/*.yaml), pas une chaîne de montagnes générique sans
// rapport avec l'histoire. Les 30 décors réels ont été regroupés en 7 zones visuellement
// distinctes (même ordre que la progression des chapitres, du départ à l'arrivée) :
//   1. (ch 1-5)  Le pont du navire-bibliothèque (l'Arche) sortant d'une mer de brume, qui se
//      prolonge vers un vieux village-port en ruine cerné de remparts, dans des champs gris brumeux.
//   2. (ch 6-9)  Un col de montagne noir avec une immense porte de basalte entre deux falaises,
//      menant à un puits/escalier de pierre qui descend sans fin.
//   3. (ch 10-13) Une tour ronde tapissée de parchemins au sommet de l'Arche, prolongée par des
//      jardins en terrasses suspendues et, plus loin, un marché nocturne sur des pontons de bois
//      couverts de centaines de lanternes de papier colorées.
//   4. (ch 14-19) Des halls creusés à même la roche de la montagne (cartes vivantes, rouages,
//      lettres), puis un plateau rocheux au-dessus d'une mer de nuages et un village suspendu à
//      flanc de falaise relié par des passerelles.
//   5. (ch 20-25) Une bibliothèque vertigineuse aux rayonnages sans fin, puis une mer intérieure
//      encaissée entre des falaises, ponctuée d'horloges de pierre à demi englouties.
//   6. (ch 26-29) Une place circulaire avec un carrousel de bronze, une serre de verre et de fer
//      forgé, et un chantier de pierre inachevé à flanc de montagne.
//   7. (ch 30)    Le sommet de la montagne, baigné d'une lumière dorée, où se dresse une arche de
//      pierre ancienne gravée de symboles oubliés (pas un château).
// Révision précédente (2e version) : la première version (virages serrés en épingle) forçait les
// repères de chapitre à se chevaucher aux coudes du chemin. Toujours valable : courbes amples.
const CARTE_PROMPT =
  "Carte illustrée façon livre jeunesse d'un long voyage fantastique, UNE SEULE peinture continue " +
  "et homogène (pas un collage ni un assemblage de vignettes séparées, aucune bordure ni ligne de " +
  "jointure visible nulle part dans l'image, une échelle cohérente du début à la fin, les décors " +
  "s'enchaînent et se fondent naturellement les uns dans les autres par la brume, les nuages ou le " +
  "relief, jamais par une coupure nette), vue en perspective aérienne légère, un unique chemin " +
  "continu serpentant de gauche à droite à travers TOUTE la hauteur et la largeur de l'image (pas " +
  "seulement une bande horizontale centrale — utilise aussi le haut et le bas du cadre pour que le " +
  "chemin ait un tracé long, ample, jamais un simple aller-retour étroit), traversant successivement " +
  "des décors reconnaissables qui s'enchaînent sans rupture, dans cet ordre de gauche (départ) à " +
  "droite (arrivée) : " +
  "(1) un navire-bibliothèque immense posé sur une mer de brume matinale, ses coques et mâts faits " +
  "d'étagères de bois, qui se prolonge vers un vieux village-port en ruine cerné de remparts dans " +
  "des champs gris embrumés ; " +
  "(2) un col de montagne noir, au crépuscule, avec une immense porte de basalte sombre entre deux " +
  "falaises, et un escalier de pierre qui s'enfonce en spirale dans un puits sans fond ; " +
  "(3) une tour ronde tapissée de parchemins au sommet d'une falaise, prolongée par des jardins en " +
  "terrasses suspendues à l'aube, puis un marché nocturne sur des pontons de bois couverts de " +
  "centaines de lanternes de papier colorées au-dessus de l'eau ; " +
  "(4) des halls et ateliers creusés à même la roche de la montagne, puis un plateau rocheux " +
  "émergeant d'une mer de nuages, et un village de bois suspendu à flanc de falaise relié par des " +
  "passerelles ; " +
  "(5) une tour-bibliothèque vertigineuse aux rayonnages s'élevant à perte de vue, puis une vaste " +
  "mer intérieure encaissée entre de hautes falaises, ponctuée d'horloges de pierre géantes à demi " +
  "englouties ; " +
  "(6) une place circulaire de pierre claire avec un carrousel de bronze orné de figures, à côté " +
  "d'une serre de verre et de fer forgé, et d'un chantier de pierre inachevé à flanc de montagne ; " +
  "(7) tout en haut, le sommet de la montagne baigné d'une lumière dorée éclatante, où se dresse " +
  "une arche de pierre ancienne et massive, gravée de symboles oubliés, PAS un château — l'arrivée. " +
  "Chaque décor reste reconnaissable par sa lumière et son ambiance propres, mais SANS rupture " +
  "visuelle ni changement brutal d'échelle entre deux décors voisins — un seul unique chemin " +
  "continu et ininterrompu qui les relie tous, sans aucun chemin secondaire ni route décorative qui " +
  "ne mène nulle part. Important pour la lisibilité : le " +
  "chemin doit dessiner de GRANDES courbes amples et espacées, façon route de montagne en lacets " +
  "larges, jamais de virage serré en épingle ni de boucle resserrée sur elle-même — chaque courbe " +
  "doit occuper beaucoup d'espace visuel, avec de la distance entre deux passages du chemin, pour " +
  "qu'on puisse ensuite poser une trentaine de repères espacés le long du tracé sans qu'ils se " +
  "touchent, environ quatre à six repères par zone. Sans personnage, sans aucun texte ni lettre ni " +
  "nom de lieu écrit, pensé pour qu'on y superpose ensuite des repères de progression par-dessus.\n" +
  `${STYLE_GLOBAL}\n${DETAIL_PRECISION}`;

async function generateCarte(apiKey, chapterImg) {
  mkdirSync(PUBLIC_IMG_DIR, { recursive: true });
  const outPath = join(PUBLIC_IMG_DIR, 'carte.webp');
  if (!DRY_RUN && !FORCE && existsSync(outPath)) { console.log('Carte déjà présente, rien à faire (--force pour régénérer).'); return; }
  if (DRY_RUN) { console.log(`\n--- carte ---\n${CARTE_PROMPT}`); return; }
  try {
    const image = await callImagesEdit(apiKey, CARTE_PROMPT, [chapterImg], '1536x1024');
    writeFileSync(outPath, image);
    console.log('  ✓ carte');
  } catch (e) {
    console.error(`  ✗ carte : ${e.message}`);
    process.exitCode = 1;
  }
}

const ICONE_PROMPT =
  "Icône d'application, emblème unique et centré sur fond simple : une lanterne magique dorée " +
  "ouvragée, flamme vive à l'intérieur, trois petits reflets de couleur discrets autour de la flamme " +
  "(or, blanc, rose) évoquant les trois sœurs, composition très lisible même en très petite taille " +
  "(icône d'onglet de navigateur et de barre des tâches), silhouette nette se détachant bien sur fond " +
  "sombre, marge généreuse autour du motif central (au moins 15% de l'image de chaque côté, rien ne " +
  "touche les bords), aucun texte ni lettre.\n" +
  `${STYLE_GLOBAL}\n${DETAIL_PRECISION}`;

async function generateIcone(apiKey, chapterImg) {
  mkdirSync(PUBLIC_IMG_DIR, { recursive: true });
  const outPath = join(PUBLIC_IMG_DIR, 'icone-source.webp');
  if (!DRY_RUN && !FORCE && existsSync(outPath)) { console.log('Icône déjà présente, rien à faire (--force pour régénérer).'); return; }
  if (DRY_RUN) { console.log(`\n--- icône ---\n${ICONE_PROMPT}`); return; }
  try {
    const image = await callImagesEdit(apiKey, ICONE_PROMPT, [chapterImg], '1024x1024');
    writeFileSync(outPath, image);
    console.log('  ✓ icône (source)');
  } catch (e) {
    console.error(`  ✗ icône : ${e.message}`);
    process.exitCode = 1;
  }
}

const ACTES_IMG_DIR = join(ROOT, 'public', 'images', 'actes');
const ACTES = {
  1: { title: 'Acte I', desc: "Les trois sœurs quittent leur village au matin, lanternes (dorée, blanche, rose) à peine allumées, avec leurs trois jeunes compagnons encore petits (un lionceau, un louveteau, un fauconneau) à leurs côtés, ambiance de départ modeste et pleine d'espoir, lumière chaude du matin." },
  2: { title: 'Acte II', desc: "Les trois sœurs avancent profondément dans une longue traversée de montagnes brumeuses et de forêts sombres, lanternes bien allumées perçant la brume, leurs compagnons devenus plus grands à mi-chemin de leur croissance, ambiance de quête longue, mystérieuse et déterminée." },
  3: { title: 'Acte III', desc: "Les trois sœurs atteignent le sommet lumineux final, leurs trois compagnons désormais adultes et imposants à leurs côtés (un lion, un loup, un faucon aux ailes déployées), lumière dorée éclatante d'Orvane tout autour, ambiance de climax et d'accomplissement." }
};

async function generateActes(apiKey, chapterImg) {
  mkdirSync(ACTES_IMG_DIR, { recursive: true });
  let done = 0, skipped = 0, failed = 0;
  for (const [n, a] of Object.entries(ACTES)) {
    const outPath = join(ACTES_IMG_DIR, `acte${n}.webp`);
    if (!DRY_RUN && !FORCE && existsSync(outPath)) { skipped++; continue; }
    const prompt =
      `Bannière plein écran d'ouverture d'Acte, « ${a.title} » : ${a.desc}\nCadrage : scène large, ` +
      `format paysage, composition qui laisse de l'espace en haut et en bas pour un titre superposé ` +
      `ensuite, aucun texte ni lettre.\n${STYLE_GLOBAL}\n${DETAIL_PRECISION}`;
    if (DRY_RUN) { console.log(`\n--- ${a.title} ---\n${prompt}`); continue; }
    try {
      const image = await callImagesEdit(apiKey, prompt, [chapterImg], '1536x1024');
      writeFileSync(outPath, image);
      done++;
      console.log(`  ✓ ${a.title}`);
      await new Promise((r) => setTimeout(r, 250));
    } catch (e) {
      failed++;
      console.error(`  ✗ ${a.title} : ${e.message}`);
    }
  }
  console.log(`Actes : ${done} généré(s), ${skipped} déjà présent(s), ${failed} échec(s).`);
}

async function main() {
  const all = process.argv.includes('--tout');
  const wantPortraits = process.argv.includes('--portraits') || all;
  const wantFins = process.argv.includes('--fins') || all;
  const wantCarte = process.argv.includes('--carte') || all;
  const wantIcone = process.argv.includes('--icone') || all;
  const wantActes = process.argv.includes('--actes') || all;
  if (!wantPortraits && !wantFins && !wantCarte && !wantIcone && !wantActes) {
    console.error('Usage : node scripts/generate-extras.mjs --portraits|--fins|--carte|--icone|--actes|--tout [--dry-run] [--force]');
    process.exit(1);
  }
  const apiKey = DRY_RUN ? null : readApiKey();
  const chapterImg = chapterImageBuffer();
  if (wantPortraits) await generatePortraits(apiKey, chapterImg);
  if (wantFins) await generateFins(apiKey, chapterImg);
  if (wantCarte) await generateCarte(apiKey, chapterImg);
  if (wantIcone) await generateIcone(apiKey, chapterImg);
  if (wantActes) await generateActes(apiKey, chapterImg);
}

main();
