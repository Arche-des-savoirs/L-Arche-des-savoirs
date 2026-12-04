#!/usr/bin/env node
// Génère les fichiers audio pré-calculés (narrateur + personnages principaux) via Google Cloud
// Text-to-Speech (voix Chirp3-HD), pour une lecture 100 % hors ligne en jeu.
//
// Portée exacte (voir src/ui/parts/Common.tsx, src/ui/screens/Session.tsx, src/ui/screens/Fin.tsx
// et src/ui/screens/Prologue.tsx) : seules les répliques jouées via le composant <Dialogue> sont
// concernées, c'est-à-dire :
//   - day.opening (ouverture de chaque jour)
//   - day.closing (clôture de chaque jour)
//   - decision.options.{A,B,C}.scene (jouée comme le narrateur) + .line (le personnage choisi)
//   - content/fins.yaml : opening et closing de chacune des 5 fins (jour 6, chapitre 30)
//   - content/prologue.yaml : lines (récit d'« avant », montré avant les avatars)
//   - content/epilogue.yaml : lines (dernière intervention de Pataplouf, fin de l'aventure)
//   - les questions d'exercice rédigées à la main (manche.tours[joueuse][].prompt), lues par la
//     voix dédiée EXERCICE_WHO ('exercice')
// Les répliques absurdes (Maelle), le prompt du vote, les phrases espagnoles de Rafaelle, et les
// questions générées procéduralement (gen) ou de révision (review) — texte non fixe, tiré à
// chaque partie — ne sont pas lues à voix haute pré-générée : elles restent hors périmètre.
//
// Idempotent : un fichier déjà présent sur disque n'est jamais régénéré (coûte un appel API) ;
// seule une réplique dont le texte a changé (donc un nouveau hash) relance une synthèse. Le nom de
// fichier (hash, dans voiceManifest.json — le seul fichier lu par le jeu, via src/content/audio.ts)
// ne dépend que de (who, text) et reste donc stable même si on change la voix assignée à un
// personnage. Un second fichier, purement interne au script (SIG_CACHE_PATH, non lu par le jeu),
// garde en plus une « signature » de la config de voix (voix/modèle/prompt) utilisée à la
// génération de chaque réplique : si elle ne correspond plus à la config actuelle, le fichier est
// régénéré même s'il existe déjà sur disque sous le même nom. C'est ce qui évite qu'une
// interruption (coupure d'environnement en plein milieu) oblige à relancer avec --force : sans ce
// garde-fou, un changement de voix/modèle laissait un ancien fichier (même nom, contenu obsolète)
// silencieusement non régénéré tant que --force n'était pas repassé (bug constaté le 03/12).
// --force reste disponible pour forcer une régénération complète même sans changement détecté.
//
// extractLines() ci-dessous doit rester synchronisé avec extractVoicedLines() de
// src/content/audio.ts (même logique, dupliquée car ce script tourne en Node brut hors Vite/TS).
//
// Les voix des 3 filles (Gemini-TTS, pour un timbre d'enfant piloté par prompt) passent par
// Vertex AI ("Agent Platform" dans l'IAM GCP), qui exige une authentification OAuth2 de compte de
// service (la simple clé API ne suffit pas pour ces endpoints) — cf. .secrets/gcp-vertex-sa.json.
//
// Usage : node scripts/generate-voices.mjs [--force]

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleAuth } from 'google-auth-library';
import { parse } from 'yaml';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const CHAPTERS_DIR = join(ROOT, 'content', 'chapters');
const FINS_PATH = join(ROOT, 'content', 'fins.yaml');
const PROLOGUE_PATH = join(ROOT, 'content', 'prologue.yaml');
const EPILOGUE_PATH = join(ROOT, 'content', 'epilogue.yaml');
const AUDIO_DIR = join(ROOT, 'public', 'audio', 'voix');
const MANIFEST_PATH = join(ROOT, 'src', 'content', 'voiceManifest.json');
// Cache interne (non lu par le jeu, non committé) : signature de la config de voix utilisée pour
// générer chaque réplique, pour une reprise fiable après interruption — voir le commentaire en tête
// de fichier. Ne doit jamais influencer voiceManifest.json (dont le format reste { clé: hash }).
const SIG_CACHE_PATH = join(ROOT, '.cache', 'voice-sig.json');
const API_KEY_PATH = join(ROOT, '.secrets', 'gcp-tts-api-key.txt');
const VERTEX_SA_KEY_PATH = join(ROOT, '.secrets', 'gcp-vertex-sa.json');
const GCP_PROJECT_ID = 'arche-des-savoirs';
const FORCE = process.argv.includes('--force');

let vertexAuth; // GoogleAuth, créé à la demande (seulement si une voix Gemini-TTS est utilisée)
function getVertexAuth() {
  if (!vertexAuth) {
    if (!existsSync(VERTEX_SA_KEY_PATH)) {
      console.error(`Clé de compte de service Vertex AI introuvable : ${VERTEX_SA_KEY_PATH}`);
      process.exit(1);
    }
    vertexAuth = new GoogleAuth({ keyFile: VERTEX_SA_KEY_PATH, scopes: ['https://www.googleapis.com/auth/cloud-platform'] });
  }
  return vertexAuth;
}

// Mapping personnage -> voix Chirp3-HD fr-FR (validé par Hasina : narrateur/Charon,
// Thessaly/Despina, Nilo/Fenrir, Scribe/Rasalgethi, Dévoreuse/Gacrux ; le reste suit la même
// logique de casting, un timbre par personnage).
//
// Une entrée peut être soit une simple chaîne (nom de voix Chirp3-HD, comme avant), soit un objet
// { voice, model, prompt } pour router vers un autre modèle TTS (ex. Gemini-TTS) avec un pilotage
// de style par prompt texte — utilisé ici pour les 3 filles (voix d'enfants, cf. voiceConfigFor).
const VOICES = {
  narrateur: 'Charon',
  // Pataplouf (conteur du prologue, voir content/prologue.yaml) : personnage à part dans le récit
  // (nom affiché, apparence), mais même voix que le narrateur (demande de Hasina du 03/12).
  pataplouf: 'Charon',
  thessaly: 'Despina',
  nilo: 'Fenrir',
  scribe: 'Rasalgethi',
  devoreuse: 'Gacrux',
  plume: 'Puck',
  gardien: 'Orus',
  mouf: 'Algieba',
  epouvantail: 'Sadachbia',
  veilleur: 'Iapetus',
  trame: 'Alnilam',
  reine: 'Callirrhoe',
  habitant: 'Enceladus',
  passeur: 'Achird',
  pigeon: 'Sadaltager',
  fil: 'Algenib',
  cartea: 'Autonoe',
  albin: 'Umbriel',
  // Axelle (7 ans, CE1), Maelle (9 ans, CM1), Rafaelle (11 ans, 6e) : voix Gemini-TTS pilotées par
  // prompt pour sonner comme des voix d'enfants/préado, chacune distincte (noms de voix conservés
  // du casting Chirp3-HD d'origine pour garder 3 timbres différents). Modèle gemini-2.5-pro-tts
  // (plus de contrôle que flash) et prompts en anglais (suivis plus fidèlement par le modèle) :
  // choix validé à l'oreille par Hasina le 03/12 contre flash-tts + tag [extremely fast], sur les 3
  // voix (flash-tts donnait un rendu pas assez naturel/enfant et trop lent).
  axelle: {
    voice: 'Aoede',
    model: 'gemini-2.5-pro-tts',
    prompt: 'Voice of a cheerful, curious 7-year-old French girl, a little impatient, speaking French. Natural, fluid, expressive delivery — not robotic, not slow, not monotone.'
  },
  maelle: {
    voice: 'Leda',
    model: 'gemini-2.5-pro-tts',
    prompt: 'Voice of a calm, thoughtful 9-year-old French girl, speaking French. Natural, fluid, expressive delivery — not robotic, not slow, not monotone.'
  },
  rafaelle: {
    voice: 'Erinome',
    model: 'gemini-2.5-pro-tts',
    prompt: 'Voice of a confident, lively 11-year-old French girl, speaking French. Natural, fluid, expressive delivery — not robotic, not slow, not monotone.'
  },
  marchand: 'Schedar',
  peseur: 'Sulafat',
  rouage: 'Zephyr',
  chrono: 'Kore',
  capitaine: 'Schedar',
  vera: 'Pulcherrima',
  alambic: 'Zubenelgenubi',
  architecte: 'Rasalgethi',
  solen: 'Achernar',
  // Voix dédiée aux questions d'exercice (QuestionView.tsx) : volontairement distincte de
  // toutes les voix de personnages ci-dessus, pour bien séparer « récit » et « exercice » à l'oreille.
  exercice: 'Vindemiatrix'
};

/** Normalise une entrée VOICES (chaîne ou objet) vers { voiceName, model, prompt }. */
function voiceConfigFor(who) {
  const entry = VOICES[who];
  if (!entry) return null;
  if (typeof entry === 'string') return { voiceName: entry, model: null, prompt: null };
  return { voiceName: entry.voice, model: entry.model ?? null, prompt: entry.prompt ?? null };
}

function readApiKey() {
  if (!existsSync(API_KEY_PATH)) {
    console.error(`Clé API introuvable : ${API_KEY_PATH}`);
    process.exit(1);
  }
  return readFileSync(API_KEY_PATH, 'utf8').trim();
}

function manifestKey(who, text) {
  return `${who}\u0000${text}`;
}

function hashOf(who, text) {
  return createHash('sha1').update(manifestKey(who, text)).digest('hex').slice(0, 16);
}

/** Signature de la config de voix actuelle d'un personnage (voix + modèle + prompt), plus la
 * version de forSpeech() si (et seulement si) le texte contient une élision — un changement de
 * FORSPEECH_VERSION ne force donc la resynthèse que des répliques réellement concernées. Change
 * dès qu'on modifie le casting, le pilotage de style d'un personnage, ou forSpeech() pour une
 * réplique élidée, même si (who, text) — et donc le hash/nom de fichier — n'a pas bougé. */
function voiceSig(who, text) {
  const cfg = voiceConfigFor(who);
  if (!cfg) return null;
  // Le champ fs n'est ajouté que si le texte contient une élision, pour que la signature des
  // répliques sans apostrophe reste strictement identique à avant (pas de resynthèse inutile).
  const base = { voiceName: cfg.voiceName, model: cfg.model, prompt: cfg.prompt };
  const payload = ELISION_RE.test(text) ? { ...base, fs: FORSPEECH_VERSION } : base;
  return createHash('sha1')
    .update(JSON.stringify(payload))
    .digest('hex')
    .slice(0, 12);
}

/** Extrait toutes les répliques (who, text) effectivement voisées dans le jeu, pour un chapitre. */
function extractLines(chapter) {
  const lines = [];
  for (const day of chapter.days ?? []) {
    for (const l of day.opening ?? []) lines.push({ who: l.who, text: l.text });
    for (const l of day.closing ?? []) lines.push({ who: l.who, text: l.text });
  }
  if (chapter.decision) {
    for (const key of ['A', 'B', 'C']) {
      const opt = chapter.decision.options?.[key];
      if (!opt) continue;
      lines.push({ who: 'narrateur', text: opt.scene });
      lines.push({ who: opt.line.who, text: opt.line.text });
    }
  }
  return lines;
}

/** Extrait les prompts des questions d'exercice rédigées à la main (hors `gen` et `review`). */
function extractQuestionLines(chapter) {
  const lines = [];
  for (const day of chapter.days ?? []) {
    for (const manche of day.manches ?? []) {
      for (const items of Object.values(manche.tours ?? {})) {
        for (const item of items) {
          if ('kind' in item) lines.push({ who: 'exercice', text: item.prompt });
        }
      }
    }
  }
  return lines;
}

function loadChapters() {
  const files = readdirSync(CHAPTERS_DIR).filter((f) => f.endsWith('.yaml')).sort();
  const chapters = [];
  for (const f of files) {
    chapters.push(parse(readFileSync(join(CHAPTERS_DIR, f), 'utf8')));
  }
  return chapters;
}

/** Extrait les répliques des 5 fins (jour 6, chapitre 30) : même logique que pour un chapitre. */
function extractFinLines(fin) {
  const lines = [];
  for (const l of fin.opening ?? []) lines.push({ who: l.who, text: l.text });
  for (const l of fin.closing ?? []) lines.push({ who: l.who, text: l.text });
  return lines;
}

function loadFins() {
  return existsSync(FINS_PATH) ? parse(readFileSync(FINS_PATH, 'utf8')) : [];
}

/** Extrait les répliques du prologue (récit d'« avant », avant même la création des avatars —
 * voir content/prologue.yaml) : un seul récit plat, pas d'ouverture/clôture. */
function extractPrologueLines(prologue) {
  return (prologue?.lines ?? []).map((l) => ({ who: l.who, text: l.text }));
}

function loadPrologue() {
  return existsSync(PROLOGUE_PATH) ? parse(readFileSync(PROLOGUE_PATH, 'utf8')) : null;
}

/** Extrait les répliques de l'épilogue de Pataplouf (dernière intervention, fin de l'aventure —
 * voir content/epilogue.yaml) : un seul récit plat. */
function extractEpilogueLines(epilogue) {
  return (epilogue?.lines ?? []).map((l) => ({ who: l.who, text: l.text }));
}

function loadEpilogue() {
  return existsSync(EPILOGUE_PATH) ? parse(readFileSync(EPILOGUE_PATH, 'utf8')) : null;
}

/** Historique : on avait cru les voix Chirp3-HD incapables de lier correctement les contractions
 * françaises (n'est, j'ai, l'Arche, d'étagères, qu'est-ce, t'échappe…), et on soudait le préfixe
 * élidé au mot suivant, sans apostrophe. Vérification poussée le 03/12 (transcription Whisper en
 * aveugle, plusieurs échantillons, voix Chirp3-HD/Despina) : c'est cette soudure qui casse la
 * prononciation dès que le résultat forme une syllabe identique au nom d'une lettre de l'alphabet
 * (« t'échappe » → « téchappe » lu lettre par lettre : « T, E accent, chappe », « té » étant aussi
 * le nom de la lettre T) — alors que le texte original, apostrophe comprise, est lu correctement.
 * On se contente donc d'une apostrophe typographique (’), sans retirer de lettres. Voir
 * FORSPEECH_VERSION ci-dessous : toute future évolution de cette fonction doit l'incrémenter pour
 * forcer la resynthèse des répliques concernées (celles qui contiennent une élision) — c'est
 * l'absence d'un tel garde-fou qui a permis à ce bug de passer inaperçu après sa première
 * introduction, malgré le mécanisme de reprise par signature. */
function forSpeech(text) {
  return text.replace(/'/g, '’');
}

/** Motif d'élision française (lettre + apostrophe + lettre), utilisé uniquement pour savoir si une
 * réplique est concernée par forSpeech — jamais pour transformer le texte envoyé en synthèse. */
const ELISION_RE = /\p{L}['’]\p{L}/u;

/** Incrémenter à chaque changement de comportement de forSpeech() : force la resynthèse des seules
 * répliques dont le texte contient une élision (ELISION_RE), sans toucher au reste du corpus. */
const FORSPEECH_VERSION = 2;

async function synthesize(apiKey, who, text) {
  const cfg = voiceConfigFor(who);
  if (!cfg) {
    console.warn(`  ⚠ Aucune voix assignée pour "${who}" — ligne ignorée : ${text.slice(0, 50)}…`);
    return null;
  }
  // Gemini-TTS (cfg.model défini) : nom de voix nu + modelName, et un champ `prompt` optionnel de
  // pilotage de style — pas de préfixe "fr-FR-Chirp3-HD-" (ce n'est pas le même espace de noms).
  // Chirp3-HD (cfg.model === null) : comportement d'origine inchangé.
  const voice = cfg.model
    ? { languageCode: 'fr-FR', name: cfg.voiceName, modelName: cfg.model }
    : { languageCode: 'fr-FR', name: `fr-FR-Chirp3-HD-${cfg.voiceName}` };
  const input = cfg.prompt ? { text: forSpeech(text), prompt: cfg.prompt } : { text: forSpeech(text) };
  const body = JSON.stringify({ input, voice, audioConfig: { audioEncoding: 'OGG_OPUS' } });

  let url;
  let headers;
  if (cfg.model) {
    // Gemini-TTS passe par Vertex AI ("Agent Platform") : la clé API seule est refusée
    // (aiplatform.endpoints.predict), il faut un jeton OAuth2 du compte de service dédié.
    const client = await getVertexAuth().getClient();
    const token = await client.getAccessToken();
    url = 'https://texttospeech.googleapis.com/v1/text:synthesize';
    headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token.token}`, 'x-goog-user-project': GCP_PROJECT_ID };
  } else {
    url = `https://texttospeech.googleapis.com/v1/text:synthesize?key=${apiKey}`;
    headers = { 'Content-Type': 'application/json' };
  }

  const res = await fetch(url, { method: 'POST', headers, body });
  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Échec synthèse (${res.status}) pour ${who}/${cfg.voiceName} : ${errBody.slice(0, 300)}`);
  }
  const { audioContent } = await res.json();
  return Buffer.from(audioContent, 'base64');
}

async function main() {
  mkdirSync(AUDIO_DIR, { recursive: true });
  const apiKey = readApiKey();
  const chapters = loadChapters();
  const fins = loadFins();
  const prologue = loadPrologue();
  const epilogue = loadEpilogue();

  const manifest = existsSync(MANIFEST_PATH) ? JSON.parse(readFileSync(MANIFEST_PATH, 'utf8')) : {};
  const sigCache = existsSync(SIG_CACHE_PATH) ? JSON.parse(readFileSync(SIG_CACHE_PATH, 'utf8')) : {};

  const seen = new Set();
  let toGenerate = 0;
  let totalChars = 0;

  const allLines = [
    ...chapters.flatMap(extractLines),
    ...chapters.flatMap(extractQuestionLines),
    ...fins.flatMap(extractFinLines),
    ...extractPrologueLines(prologue),
    ...extractEpilogueLines(epilogue)
  ];
  for (const { who, text } of allLines) {
    const key = manifestKey(who, text);
    if (seen.has(key)) continue;
    seen.add(key);
    if (!VOICES[who]) continue;
    const hash = hashOf(who, text);
    const sig = voiceSig(who, text);
    const file = join(AUDIO_DIR, `${hash}.ogg`);
    // Migration : une entrée déjà présente dans voiceManifest.json avant ce correctif n'a pas de
    // signature connue dans le cache. Si le fichier existe déjà sur disque, on suppose qu'il a été
    // généré avec la config actuelle (cas normal) plutôt que de tout régénérer inutilement.
    const knownSig = sigCache[key] ?? (manifest[key] === hash && existsSync(file) ? sig : undefined);
    const upToDate = manifest[key] === hash && knownSig === sig && existsSync(file);
    manifest[key] = hash;
    // sigCache n'est PAS mis à jour ici : le second passage (plus bas) doit encore pouvoir comparer
    // sigCache[key] (l'ancienne signature) à la signature actuelle pour décider s'il régénère — une
    // écriture prématurée ici masquerait tout changement de signature (bug constaté le 03/12 : les
    // répliques à régénérer étaient correctement comptées ci-dessus mais jamais effectivement
    // resynthétisées, faute de différence détectable au second passage).
    totalChars += text.length;
    if (FORCE || !upToDate) toGenerate++;
  }

  console.log(`Répliques uniques repérées : ${seen.size} (${totalChars} caractères).`);
  console.log(`À générer : ${toGenerate} fichier(s) (le reste existe déjà sur disque, voix inchangée).`);

  let done = 0;
  let failed = 0;
  for (const key of Object.keys(manifest)) {
    if (!seen.has(key)) continue; // entrée obsolète (réplique disparue du contenu) : on la laisse de côté
    const sep = key.indexOf('\u0000');
    const who = key.slice(0, sep);
    const text = key.slice(sep + 1);
    const hash = manifest[key];
    const currentSig = voiceSig(who, text);
    const file = join(AUDIO_DIR, `${hash}.ogg`);
    // Même repli de migration qu'au premier passage ci-dessus : sans lui, un .cache/voice-sig.json
    // vide ou incomplet (ex. worktree neuf, qui ne committe jamais ce cache interne) faisait relire
    // « pas de signature connue » pour tout le corpus déjà généré, et donc TOUT resynthétiser (bug
    // constaté le 03/12 : 506 fichiers déjà corrects régénérés sans raison avant d'être repérés).
    const knownSig = sigCache[key] ?? (manifest[key] === hash && existsSync(file) ? currentSig : undefined);
    const upToDate = knownSig === currentSig && existsSync(file);
    if (!FORCE && upToDate) continue;
    try {
      const audio = await synthesize(apiKey, who, text);
      if (!audio) continue;
      writeFileSync(file, audio);
      sigCache[key] = currentSig;
      done++;
      console.log(`  ✓ [${who}] ${text.slice(0, 60)}${text.length > 60 ? '…' : ''}`);
      await new Promise((r) => setTimeout(r, 150));
    } catch (err) {
      failed++;
      console.error(`  ✗ [${who}] ${err.message}`);
    }
    // Écriture incrémentale : si le process est tué en cours de route (coupure d'environnement),
    // les deux fichiers sur disque reflètent ce qui a réellement été généré jusque-là — la reprise
    // suivante (sans --force) ne refait que ce qui manque ou a changé de voix.
    writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 0));
    mkdirSync(dirname(SIG_CACHE_PATH), { recursive: true });
    writeFileSync(SIG_CACHE_PATH, JSON.stringify(sigCache, null, 0));
  }

  console.log(`\nTerminé : ${done} généré(s), ${failed} échec(s). Manifeste : ${MANIFEST_PATH}`);
  if (failed > 0) process.exitCode = 1;
}

main();
