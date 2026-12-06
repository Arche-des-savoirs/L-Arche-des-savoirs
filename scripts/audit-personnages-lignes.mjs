#!/usr/bin/env node
// Audit étendu (06/12, suite au signalement de Hasina + extension demandée "même les filles") :
// recense, pour CHAQUE réplique de tout le contenu (chapitres, fins, prologue, épilogue), le ou
// les personnages qui devraient être visibles à l'image (le `who` s'il a une fiche, son
// interlocuteur si duo, ou le personnage nommé par le narrateur), avec le chemin de l'image
// générée et la fiche attendue (cheveux, cape, lanterne, compagnon) — pour un passage en revue
// visuel systématique, manuel, via le tool Read.
//
// Usage : node scripts/audit-personnages-lignes.mjs [--personnage axelle] [--json]
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const CHAPTERS_DIR = join(ROOT, 'content', 'chapters');
const LINE_IMG_DIR = join(ROOT, 'public', 'images', 'lignes');
const MANIFEST_PATH = join(ROOT, 'src', 'content', 'imageManifest.json');
const FINS_PATH = join(ROOT, 'content', 'fins.yaml');
const PROLOGUE_PATH = join(ROOT, 'content', 'prologue.yaml');
const EPILOGUE_PATH = join(ROOT, 'content', 'epilogue.yaml');

const ONLY = (() => {
  const i = process.argv.indexOf('--personnage');
  return i >= 0 ? process.argv[i + 1] : undefined;
})();
const AS_JSON = process.argv.includes('--json');

const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));

// --- dupliqué volontairement depuis scripts/generate-images-lignes.mjs (mêmes clés, même
// détection) : un audit ne doit jamais importer le script de génération (effets de bord API). ---
const PERSONNAGES_FICHE = {
  axelle: "7 ans, benjamine, la plus petite ; cheveux noirs longs jusqu'aux épaules et LISSES ; cape DORÉE chatoyante ; lanterne DORÉE ; compagnon : lionceau.",
  maelle: "9 ans, cadette, taille intermédiaire ; cheveux noirs longs jusqu'aux épaules et BOUCLÉS ; cape BLANCHE brodée d'étoiles dorées ; lanterne BLANCHE ; compagnon : louveteau.",
  rafaelle: "11 ans, aînée, la plus grande/longiligne ; cheveux noirs longs jusqu'au bas du dos et LISSES ; cape ROSE brodée d'étoiles dorées ; lanterne ROSE ; compagnon : fauconneau.",
  thessaly: "femme âgée, cheveux argentés en chignon, robe/cape MAUVE brodée d'or, bijoux dorés, Grande Archiviste.",
  pataplouf: "silhouette mi-visible d'encre et de lumière dorée, JAMAIS de visage net.",
  mouf: "petite créature ronde de brouillard gris, épi de blé dans la bouche.",
  nilo: "jeune garçon conteur, carte vivante roulée sous le bras, renard-lanterne.",
  epouvantail: "épouvantail grisâtre, posture penchée et hésitante.",
  veilleur: "vieil homme, manteau rapiécé, trousseau de clés rouillées.",
  passeur: "vieil homme dans une barque bleue, lanterne éteinte à la proue.",
  pigeon: "pigeon gris et blanc, plumes ébouriffées, œil orange vif.",
  fil: "silhouette de câbles noirs emmêlés (ou corde de harpe dorée une fois apaisé).",
  habitant: "citadin anonyme, silhouette pâle et grisée.",
  reine: "femme pâle, robe de nuit étoilée, couronne d'argent, cheveux blancs, AUCUNE ombre au sol.",
  scribe: "silhouette anguleuse, robe de papier froissé, plume immense en guise de rame.",
  trame: "figure incomplète, tissée de bribes, inachevée.",
  cartea: "femme grande et droite, robe grise semée d'étoiles cousues, plume fine + compas doré.",
  albin: "pas de corps fixe, brume dorée prenant forme de silhouette.",
  marchand: "homme chaleureux, turban haut, étal de colliers et boîtes dorées.",
  peseur: "petit nuage de brume argentée, minuscule balance dorée.",
  rouage: "automate de bronze, yeux de verre bleus.",
  chrono: "vieil homme, mains couvertes d'huile/rouille, mer d'horloges de pierre.",
  capitaine: "homme robuste, visage buriné, nacelle d'osier au-dessus d'un gouffre.",
  vera: "femme âgée aux cheveux argentés, lunette de cuivre patiné, sommet d'une tour.",
  alambic: "femme élégante, mains tachées de pigments, tablier, alambic de cuivre poli.",
  architecte: "femme en tablier, plan de construction roulé sous le bras.",
  solen: "homme au manteau usé, instrument à cordes en bois sur les genoux.",
};
const NOM_AFFICHE = {
  axelle: 'Axelle', maelle: 'Maelle', rafaelle: 'Rafaelle', thessaly: 'Thessaly', pataplouf: 'Pataplouf',
  mouf: 'Mouf', nilo: 'Nilo', epouvantail: 'Épouvantail', veilleur: 'Veilleur', passeur: 'Passeur',
  pigeon: 'Pigeon', fil: 'Fil', habitant: 'habitant', reine: 'Reine', scribe: 'Scribe', trame: 'Trame',
  cartea: 'Cartéa', albin: 'Albin', marchand: 'Marchand', peseur: 'Peseur', rouage: 'Rouage',
  chrono: 'Chrono', capitaine: 'Capitaine', vera: 'Véra', alambic: 'Alambic', architecte: 'Architecte',
  solen: 'Solen',
};
const SANS_PERSONNAGE = new Set(['narrateur', 'gardien', 'devoreuse']);
function personnageCentralDeNarration(text) {
  const trouves = Object.entries(NOM_AFFICHE).filter(([, nom]) => new RegExp(`(?<!\\bde )\\b${nom}\\b`, 'iu').test(text));
  return trouves.length === 1 ? trouves[0][0] : null;
}
function hashOf(key, text) {
  return createHash('sha1').update(`${key}\u0000${text}`).digest('hex').slice(0, 16);
}
function withInterlocutors(entries) {
  return entries.map((l, i) => {
    if (l.to) return { ...l, interlocutor: l.to };
    const candidats = [entries[i + 1]?.who, entries[i - 1]?.who];
    const interlocutor = candidats.find((w) => w && w !== l.who && PERSONNAGES_FICHE[w] && !SANS_PERSONNAGE.has(w));
    return { ...l, interlocutor };
  });
}

// --- recense une entrée à auditer : qui doit être visible, où est l'image ---
const entries = [];
function record(key, text, context, who, interlocutor) {
  const hash = manifest[key];
  const centrage = PERSONNAGES_FICHE[who]
    ? who
    : who === 'narrateur'
    ? personnageCentralDeNarration(text)
    : null;
  if (!centrage) return; // rien d'identifiable sans ambiguïté
  if (ONLY && centrage !== ONLY && interlocutor !== ONLY) return;
  entries.push({
    personnage: centrage,
    duoAvec: PERSONNAGES_FICHE[who] && interlocutor && interlocutor !== who ? interlocutor : null,
    context,
    text,
    hash: hash ?? null,
    image: hash ? join(LINE_IMG_DIR, `${hash}.webp`) : null,
  });
}

for (let n = 1; n <= 30; n++) {
  const path = join(CHAPTERS_DIR, `ch${String(n).padStart(2, '0')}.yaml`);
  if (!existsSync(path)) continue;
  const chapter = parse(readFileSync(path, 'utf8'));
  for (const day of chapter.days ?? []) {
    for (const part of ['opening', 'closing']) {
      const lines = withInterlocutors(day[part] ?? []);
      lines.forEach((l, i) => {
        const key = `ch${n}\u0000j${day.n}\u0000${part}\u0000${i}`;
        record(key, l.text, `ch${n} j${day.n} ${part}#${i}`, l.who, l.interlocutor);
      });
    }
  }
  if (chapter.decision) {
    for (const k of ['A', 'B', 'C']) {
      const opt = chapter.decision.options?.[k];
      if (!opt) continue;
      record(`ch${n}\u0000jdecision\u0000decision-${k}\u00000`, opt.scene, `ch${n} décision-${k} scène`, 'narrateur');
      record(`ch${n}\u0000jdecision\u0000decision-${k}\u00001`, opt.line.text, `ch${n} décision-${k} ligne`, opt.line.who, opt.line.to);
    }
  }
}

if (existsSync(FINS_PATH)) {
  const fins = parse(readFileSync(FINS_PATH, 'utf8'));
  for (const fin of fins.fins ?? fins ?? []) {
    for (const part of ['opening', 'closing']) {
      const lines = withInterlocutors(fin[part] ?? []);
      lines.forEach((l, i) => {
        const key = `fin${fin.id}\u0000${part}\u0000${i}`;
        record(key, l.text, `fin ${fin.id} ${part}#${i}`, l.who, l.interlocutor);
      });
    }
  }
}
if (existsSync(PROLOGUE_PATH)) {
  const prologue = parse(readFileSync(PROLOGUE_PATH, 'utf8'));
  const lines = withInterlocutors(prologue.lines ?? []);
  lines.forEach((l, i) => record(`prologue\u0000${i}`, l.text, `prologue #${i}`, l.who, l.interlocutor));
}
if (existsSync(EPILOGUE_PATH)) {
  const epilogue = parse(readFileSync(EPILOGUE_PATH, 'utf8'));
  const lines = withInterlocutors(epilogue.lines ?? []);
  lines.forEach((l, i) => record(`epilogue-pataplouf\u0000${i}`, l.text, `épilogue #${i}`, l.who, l.interlocutor));
}

// --- rapport ---
const parPersonnage = {};
for (const e of entries) {
  (parPersonnage[e.personnage] ??= []).push(e);
}

if (AS_JSON) {
  console.log(JSON.stringify({ total: entries.length, parPersonnage }, null, 2));
  process.exit(0);
}

console.log(`Total répliques identifiables sans ambiguïté : ${entries.length}\n`);
for (const [perso, list] of Object.entries(parPersonnage).sort((a, b) => b[1].length - a[1].length)) {
  const avecImage = list.filter((e) => e.image && existsSync(e.image));
  console.log(`${perso} (${NOM_AFFICHE[perso] ?? perso}) : ${list.length} répliques, ${avecImage.length} images générées`);
  console.log(`  fiche : ${PERSONNAGES_FICHE[perso]}`);
}
console.log(`\nTotal images générées à auditer (tous personnages confondus) : ${entries.filter((e) => e.image && existsSync(e.image)).length}`);
