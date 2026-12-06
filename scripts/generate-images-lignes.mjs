#!/usr/bin/env node
// Génère une illustration par réplique (chapitre, jour, ouverture/clôture + scènes de décision)
// via l'API OpenAI (gpt-image-2.6, endpoint /v1/images/edits), pour un affichage captivant pendant
// la lecture : une image à chaque écran, synchronisée avec le texte lu.
//
// Cohérence des personnages (demande de Hasina) : chaque appel reçoit systématiquement, en plus
// du texte de la réplique, (1) la fiche-critères du personnage qui parle (texte fixe ci-dessous,
// répété identique à chaque fois) et (2) l'illustration déjà existante du chapitre comme ancrage
// de palette/style — voir public/images/chapitres/ch<NN>.webp (déjà précachée, cf. CLAUDE.md
// hors-ligne-d'abord). Si une fiche-portrait de référence a été générée pour ce personnage
// (voir generateReferencePortraits ci-dessous), elle est aussi fournie en entrée.
//
// Usage : node scripts/generate-images-lignes.mjs --chapitre 1 [--force]
//      ou node scripts/generate-images-lignes.mjs --fin F1 [--force]   (une seule fin)
//      ou node scripts/generate-images-lignes.mjs --fin all [--force] (les 5 fins)
//      ou node scripts/generate-images-lignes.mjs --prologue [--force] (récit d'« avant »)
// (Pilote volontairement limité à un chapitre — une fin, ou le prologue — à la fois tant que le
// rendu n'est pas validé.)

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const CHAPTERS_DIR = join(ROOT, 'content', 'chapters');
const CHAPTER_IMG_DIR = join(ROOT, 'public', 'images', 'chapitres');
const LINE_IMG_DIR = join(ROOT, 'public', 'images', 'lignes');
const REF_IMG_DIR = join(ROOT, 'public', 'images', 'personnages');
const MANIFEST_PATH = join(ROOT, 'src', 'content', 'imageManifest.json');
const API_KEY_PATH = join(ROOT, '.secrets', 'openai-api-key.txt');
const MODEL = 'gpt-image-2.6-sunburst'; // cohérence d'édition > vitesse (voir Flare pour des brouillons)
const FORCE = process.argv.includes('--force');
const DRY_RUN = process.argv.includes('--dry-run'); // affiche les prompts générés, sans appel API (aucun coût)
const FROM_ARG = (() => {
  const i = process.argv.indexOf('--from');
  return i >= 0 ? Number(process.argv[i + 1]) : 0;
})(); // reprend à partir de l'index N (0-based) sans retoucher aux lignes déjà refaites avant une coupure
const CHAPITRE_ARG = (() => {
  const i = process.argv.indexOf('--chapitre');
  return i >= 0 ? Number(process.argv[i + 1]) : undefined;
})();
const FIN_ARG = (() => {
  const i = process.argv.indexOf('--fin');
  return i >= 0 ? process.argv[i + 1] : undefined;
})(); // 'F1'..'F5', ou 'all' pour les 5 d'affilée
const PROLOGUE_ARG = process.argv.includes('--prologue');
const EPILOGUE_ARG = process.argv.includes('--epilogue');
/** Régénération ciblée (06/12, demande de Hasina, budget API limité) : uniquement les répliques
 * narrateur dont le texte désigne sans ambiguïté un des personnages listés (voir
 * personnageCentralDeNarration), sur TOUS les chapitres + fins d'un coup — contrairement à
 * --chapitre qui traite un chapitre entier (donc aussi des répliques déjà correctes, coût inutile).
 * Écrase systématiquement l'image existante pour ces répliques précises uniquement (on sait
 * qu'elle est fausse, voir scripts/audit-personnages-lignes.mjs) ; ne touche à rien d'autre, même
 * avec --force absent. */
const NARRATEUR_SUR_ARG = (() => {
  const i = process.argv.indexOf('--narrateur-sur');
  return i >= 0 ? new Set(process.argv[i + 1].split(',').map((s) => s.trim())) : undefined;
})();
/** Reprise après coupure (06/12, l'environnement a tué le process entre deux tours) : saute les
 * chapitres déjà entièrement traités par --narrateur-sur pour ne pas repayer des régénérations
 * déjà bonnes. Le chapitre de reprise lui-même est refait en entier (perte négligeable de 1-2
 * images déjà bonnes, mais simple et sûr). */
const DEPUIS_CHAPITRE_ARG = (() => {
  const i = process.argv.indexOf('--depuis-chapitre');
  return i >= 0 ? Number(process.argv[i + 1]) : 1;
})();

// Style global, répété à chaque appel pour ancrer le rendu sur celui des 31 illustrations de
// chapitre déjà produites par Hasina (voir public/images/chapitres/*.webp) : dessin numérique
// semi-réaliste façon livre jeunesse, couleurs chaudes et lumineuses, scènes magiques.
const STYLE_GLOBAL =
  "Style : illustration numérique façon livre jeunesse, semi-réaliste, couleurs chaudes et " +
  "lumineuses, ambiance magique et chaleureuse, dans la continuité visuelle exacte de l'image " +
  "de référence du chapitre fournie en entrée pour l'ambiance, les matières et la lumière " +
  "uniquement — pas pour son contenu : cette image de référence montre un moment plus avancé de " +
  "l'histoire (personnages déjà réunis, équipés, accompagnés) et ne doit JAMAIS être copiée telle " +
  "quelle. Ne représente que les personnages, vêtements, objets (cape, lanterne, compagnon animal) " +
  "et éléments explicitement mentionnés ou impliqués par le texte de CETTE réplique précise : si " +
  "un personnage, une cape, une lanterne ou un compagnon n'existe pas encore à ce moment du récit, " +
  "ne le fais pas apparaître, même si l'image de référence le montre. Tous les personnages présents " +
  "dans la scène sont actifs et en mouvement (gestes, posture dynamique, regard engagé, interaction " +
  "avec le décor) : jamais de pose statique, bras ballants, debout immobile. Ne place jamais " +
  "systématiquement le même personnage, animal ou objet au centre géométrique de l'image d'une " +
  "illustration à l'autre : varie à chaque fois la position, l'échelle et l'angle de vue, en " +
  "cohérence avec le texte de la réplique, pour que chaque image soit unique. Aucun texte, lettre, " +
  "mot ou légende dans l'image : uniquement l'illustration, le texte de la réplique est déjà " +
  "affiché séparément par l'application.";

/** Contre-balance le rendu en qualité « low » de l'API (demande de Hasina du 01/12) : à cette
 * qualité, un excès de petits détails se brouille en basse résolution, donc la consigne ne
 * demande pas « plus de détails » en vrac mais une précision ciblée sur ce qui reste lisible à
 * petite taille — formes nettes, contraste fort, un éclairage directionnel identifiable, et
 * quelques détails bien choisis (visage, matière principale) plutôt qu'une surcharge uniforme. */
const DETAIL_PRECISION =
  "Précision maximale du rendu malgré la qualité basse-résolution demandée (image affichée en " +
  "petit format, ~340×255px) : choisis des formes nettes et des silhouettes bien lisibles plutôt " +
  "qu'une accumulation de petits détails qui se brouilleraient à cette taille. Concentre le détail " +
  "sur ce qui compte le plus visuellement : l'expression du visage (regard, sourcils, bouche) des " +
  "personnages au premier plan, la matière principale en jeu dans la scène (tissu brodé d'une cape, " +
  "éclat métallique ou doré d'une lanterne, reflet sur l'eau, grain du bois ou de la pierre), et une " +
  "source de lumière unique et clairement identifiable (lanterne, fenêtre, ciel, feu) projetant des " +
  "ombres nettes et cohérentes qui donnent du volume à la scène. Contrastes marqués entre les zones " +
  "de lumière et d'ombre, couleurs franches et bien séparées plutôt que des dégradés subtils qui " +
  "disparaîtraient en basse résolution. Premier plan net ; arrière-plan plus simple et moins " +
  "détaillé pour ne pas distraire du sujet principal.";

/** Pool de consignes de cadrage, choisies de façon déterministe (hash de la réplique) pour que
 * deux répliques différentes ne tombent jamais sur la même composition par défaut (le modèle
 * recentre sinon systématiquement le sujet) — demande de Hasina du 22/11 : trop de redondance,
 * animaux/personnages toujours au même endroit. */
const COMPOSITIONS = [
  "Cadrage : plan large, personnage décentré sur le tiers gauche de l'image, en plein mouvement (il court, se penche ou tend le bras).",
  "Cadrage : plan rapproché sur le haut du corps, légère contre-plongée, posture dynamique et expressive.",
  "Cadrage : vue de trois-quarts, personnage décentré à droite, en train de se déplacer ou de gesticuler.",
  "Cadrage : plan d'ensemble, personnage en hauteur ou en profondeur de champ, jamais au centre géométrique de l'image.",
  "Cadrage : légère plongée, personnage décentré, en action (saut, course, geste large).",
  "Cadrage : plan serré sur les mains ou l'objet manipulé, personnage visible en partie, dans un geste précis.",
  "Cadrage : vue latérale, personnage en mouvement vers un point d'intérêt de la scène, décentré d'un tiers.",
  "Cadrage : plan d'ensemble asymétrique, le personnage principal n'occupe qu'un tiers de l'image, le reste rempli par le décor et l'action.",
  "Cadrage : gros plan expressif sur le visage, décentré, en train de parler ou de réagir activement.",
  "Cadrage : composition en diagonale, personnage décentré, posture en élan ou en léger déséquilibre.",
  "Cadrage : vue plongeante depuis un point haut du décor, personnages décentrés, échelle réduite par rapport au décor.",
  "Cadrage : très gros plan sur un détail de l'action (regard, geste, objet), le reste de la scène suggéré en arrière-plan flou."
];

function compositionFor(hash) {
  const n = parseInt(hash.slice(0, 8), 16);
  return COMPOSITIONS[n % COMPOSITIONS.length];
}

/** Fiches-critères des personnages : texte fixe injecté identique à chaque génération, pour que
 * le même personnage garde la même apparence d'une image à l'autre (en plus de la fiche-portrait
 * de référence, quand elle existe — voir REF_IMG_DIR). Validé par Hasina le 19/11/2026, dérivé du
 * texte déjà écrit dans les chapitres (voir content/chapters/*.yaml) pour ne rien inventer qui
 * contredise ce qui existe déjà. */
const PERSONNAGES = {
  axelle: "Axelle : 7 ans, la benjamine des trois sœurs, la plus petite par la taille et la carrure, cheveux noirs longs jusqu'aux épaules et lisses, cape dorée chatoyante, lanterne dorée, accompagnée d'un lionceau.",
  maelle: "Maelle : 9 ans, la cadette des trois sœurs, taille et carrure intermédiaires entre ses deux sœurs, cheveux noirs longs jusqu'aux épaules et bouclés, cape blanche brodée d'étoiles dorées, lanterne blanche, accompagnée d'un louveteau.",
  rafaelle: "Rafaelle : 11 ans, l'aînée des trois sœurs, la plus grande par la taille et la silhouette la plus longiligne, cheveux noirs longs jusqu'au bas du dos et lisses, cape rose brodée d'étoiles dorées, lanterne rose, accompagnée d'un fauconneau.",
  // Répliques génériques de « Plume » (hors scène centrée sur une sœur précise) : les trois
  // compagnons ensemble, tels qu'établis dans l'illustration du chapitre 1.
  plume: "Plume (le compagnon magique) sous ses trois formes réunies : un lionceau, un louveteau et un fauconneau, jouant ensemble.",
  thessaly: "Thessaly : femme âgée, cheveux argentés relevés en chignon, robe et cape mauve brodées de motifs dorés, bijoux dorés, sourire chaleureux, posture de Grande Archiviste de l'Arche.",
  // Pataplouf : le conteur qui s'adresse directement aux filles qui jouent, avant même l'entrée
  // dans le récit (voir content/prologue.yaml). Apparence volontairement mystérieuse — on ne doit
  // jamais voir nettement qui il est (demande de Hasina du 03/12).
  pataplouf: "Pataplouf : conteur énigmatique, silhouette mi-visible faite d'encre tourbillonnante et de lumière dorée, contour changeant qui scintille comme une page en train de s'écrire, jamais de visage net ni de traits précis, un sourire à peine esquissé qu'on devine plus qu'on ne le voit.",

  mouf: "Mouf : petite créature ronde de brouillard gris (un « Oublion »), un épi de blé dans la bouche, grands yeux étonnés.",
  nilo: "Nilo : jeune garçon conteur de légendes, une carte vivante roulée sous le bras, un renard-lanterne à ses côtés.",
  epouvantail: "L'Épouvantail-Qui-Oublie : épouvantail grisâtre, posture penchée et hésitante, garde un moulin.",
  veilleur: "Le Veilleur : vieil homme en manteau rapiécé, trousseau de clés rouillées à la main.",
  passeur: "Le Passeur Sans Rives : vieil homme assis dans une barque peinte en bleu, une lanterne éteinte à la proue, le regard perdu dans la brume.",
  pigeon: "Pigeon : pigeon gris et blanc, plumes ébouriffées, œil orange très vif.",
  fil: "Le Fil Sans Fin : pas de forme humaine — silhouette de câbles noirs emmêlés (ou, une fois apaisé, une simple corde de harpe dorée).",
  habitant: "Un habitant du Royaume des Ombres : citadin anonyme, silhouette pâle et grisée, vêtements simples et intemporels.",
  reine: "La Reine Sans Ombre : femme grande et pâle, robe de nuit étoilée, couronne d'argent, cheveux blancs, aucune ombre à ses pieds.",
  scribe: "Le Scribe : silhouette anguleuse, longue robe de papier froissé, tenant une plume immense faisant office de rame.",
  trame: "Trame : figure incomplète et fragmentaire, comme tissée de bribes et de morceaux retrouvés, inachevée.",
  cartea: "Dame Cartéa : femme grande et droite, longue robe grise semée de petites étoiles cousues, tenant une plume fine et un compas doré.",
  albin: "Albin, l'Écho du Jardin : pas de corps fixe — une brume dorée prenant peu à peu la forme d'une silhouette patiente.",
  marchand: "Le Marchand : homme chaleureux, turban haut, sourire large, étal chargé de colliers et de petites boîtes dorées.",
  peseur: "Le Peseur de Brume : petit nuage de brume argentée, une minuscule balance dorée en son centre.",
  rouage: "Rouage : automate de bronze, assis bien droit, yeux de verre à la lueur bleue.",
  chrono: "Chrono, l'Horloger : vieil homme, mains couvertes d'huile et de rouille, au milieu d'une mer d'horloges de pierre.",
  capitaine: "Le Capitaine de la Nacelle : homme robuste, visage buriné, sourire franc, conduit une nacelle d'osier au-dessus d'un gouffre.",
  vera: "Véra : femme âgée aux cheveux argentés, une lunette de cuivre patiné à la main, au sommet d'une tour ouverte sur le ciel.",
  alambic: "Dame Alambic : femme élégante, mains tachées de pigments colorés, tablier de travail, devant un alambic de cuivre poli.",
  architecte: "L'Architecte : femme en tablier de travail, un plan de construction roulé sous le bras, sourire fatigué mais sincère.",
  solen: "Solen, le Barde : homme au manteau usé par les voyages, un instrument à cordes en bois sur les genoux, sourire chaleureux."
};

/** Personnages sans forme incarnée à l'écran : décor/atmosphère pur, jamais de silhouette
 * dessinée (cohérent avec le texte — un pont qui parle, une présence dans le noir). */
const SANS_PERSONNAGE = new Set(['narrateur', 'gardien', 'devoreuse']);

/** Bug constaté le 06/12 (signalement de Hasina, confirmé par audit visuel — voir
 * scripts/audit-images-lignes.mjs) : une réplique `who: narrateur` ne recevait JAMAIS de fiche-
 * personnage, même quand le texte nomme et décrit explicitement un personnage précis (ex. « Thessaly
 * ne dit rien. Mais elle regarde la carte de Nilo un long moment, et son visage devient soucieux »).
 * Sans ancrage visuel, le modèle improvise et retombe souvent sur une des trois sœurs (vérifié : 5
 * cas sur 12 répliques narrateur centrées sur Thessaly affichaient une des sœurs à sa place). Cette
 * table associe à chaque personnage incarné le nom exact tel qu'il apparaît dans le texte des
 * chapitres (accents inclus), pour détecter qui une réplique narrateur désigne. */
const NOM_AFFICHE = {
  axelle: 'Axelle', maelle: 'Maelle', rafaelle: 'Rafaelle', thessaly: 'Thessaly', pataplouf: 'Pataplouf',
  mouf: 'Mouf', nilo: 'Nilo', epouvantail: 'Épouvantail', veilleur: 'Veilleur', passeur: 'Passeur',
  pigeon: 'Pigeon', fil: 'Fil', habitant: 'habitant', reine: 'Reine', scribe: 'Scribe', trame: 'Trame',
  cartea: 'Cartéa', albin: 'Albin', marchand: 'Marchand', peseur: 'Peseur', rouage: 'Rouage',
  chrono: 'Chrono', capitaine: 'Capitaine', vera: 'Véra', alambic: 'Alambic', architecte: 'Architecte',
  solen: 'Solen'
};

/** Repère, dans le texte d'une réplique narrateur, le ou les personnages dont le nom apparaît
 * comme sujet de la scène (il agit, on le voit), et PAS comme simple possessif d'un objet qu'un
 * autre personnage porte ou utilise (« la canne de Thessaly », « la voix de Nilo » — Thessaly ou
 * Nilo n'est alors pas forcément à l'image). Une occurrence précédée de « de » est donc exclue. Si
 * un seul personnage ressort sans ambiguïté, sa fiche peut être injectée en toute confiance ; en
 * cas de doublon ou d'absence, mieux vaut l'ancienne consigne neutre (pas de faux ancrage) que de
 * deviner et risquer d'imposer le mauvais personnage. */
function personnageCentralDeNarration(text) {
  const trouves = Object.entries(NOM_AFFICHE).filter(([key, nom]) => {
    const re = new RegExp(`(?<!\\bde )\\b${nom}\\b`, 'iu');
    return re.test(text);
  });
  return trouves.length === 1 ? trouves[0][0] : null;
}

function readApiKey() {
  if (!existsSync(API_KEY_PATH)) {
    console.error(`Clé API introuvable : ${API_KEY_PATH} (voir étapes de création avec Claude).`);
    process.exit(1);
  }
  return readFileSync(API_KEY_PATH, 'utf8').trim();
}

function manifestKey(chapter, dayN, part, index) {
  return `ch${chapter}\u0000j${dayN}\u0000${part}\u0000${index}`;
}

function hashOf(key, text) {
  return createHash('sha1').update(`${key}\u0000${text}`).digest('hex').slice(0, 16);
}

/** Construit le prompt d'une ligne : critères du/des personnage(s) (si applicable) + consigne de
 * scène tirée du texte de la réplique + consigne de cadrage (varie par réplique) + style global.
 * Quand la réplique a un destinataire (`to` dans le YAML, ou déduit du voisinage immédiat dans le
 * même échange), les deux personnages sont décrits et mis en avant ensemble — demande de Hasina du
 * 22/11 : quand un personnage parle à un autre, l'accent doit être mis sur les deux. */
function buildPrompt(l, chapterTitle, hash, finNote, contextOverride) {
  const { who, text, dayTitle, interlocutor } = l;
  const fiche = PERSONNAGES[who];
  const contexte = contextOverride
    ? contextOverride
    : finNote
    ? `Épilogue « ${dayTitle} », scène finale de toute l'aventure (chapitre 30 déjà terminé). ${finNote}`
    : `Chapitre « ${chapterTitle} », scène : « ${dayTitle} ».`;
  const cadrage = compositionFor(hash);
  const avant = noteDeScene(l);
  if (SANS_PERSONNAGE.has(who) || !fiche) {
    // Réplique narrateur (ou personnage sans fiche) : si le texte désigne sans ambiguïté un seul
    // personnage incarné comme sujet de la scène, on ancre quand même sur sa fiche (voir
    // personnageCentralDeNarration ci-dessus) plutôt que de laisser le modèle deviner qui dessiner.
    const central = who === 'narrateur' ? personnageCentralDeNarration(text) : null;
    const ficheCentrale = central ? PERSONNAGES[central] : null;
    // 06/12 (demande de Hasina, « tous les détails donnés pour éviter toute erreur ») : une scène
    // narrateur centrée sur un personnage peut quand même montrer un second personnage identifié
    // (interlocuteur déduit, voir withInterlocutors) — avant ce correctif, sa fiche n'était JAMAIS
    // injectée dans ce cas (seule la branche dialogue direct ci-dessous le faisait), laissant le
    // modèle deviner son apparence (risque exact qu'on corrige par ailleurs : mauvaise couleur de
    // cape/cheveux). On applique donc la même logique duo que pour le dialogue direct.
    const ficheInterlocuteurNarr = central && interlocutor && interlocutor !== central ? PERSONNAGES[interlocutor] : null;
    if (ficheCentrale) {
      const duoNarr = ficheInterlocuteurNarr
        ? `\nAutre personnage identifié présent dans la scène : ${ficheInterlocuteurNarr}\nSi ce second personnage est bien présent selon le texte, montre-le avec une apparence rigoureusement conforme à SA fiche ci-dessus (ne pas confondre ses couleurs/attributs avec ceux du personnage central).`
        : '';
      return `${contexte} ${ficheCentrale}${duoNarr}\nLe narrateur décrit une scène centrée sur ce personnage précis, qui doit être clairement reconnaissable à l'image (apparence rigoureusement conforme à sa fiche ci-dessus, sans rien emprunter à l'apparence d'un autre personnage) : ${text}${avant}\n${cadrage}\n${STYLE_GLOBAL}\n${DETAIL_PRECISION}`;
    }
    return `${contexte} Illustre cette scène (sans personnage nommé si narrateur) : ${text}${avant}\n${cadrage}\n${STYLE_GLOBAL}\n${DETAIL_PRECISION}`;
  }
  const ficheInterlocuteur = interlocutor && interlocutor !== who ? PERSONNAGES[interlocutor] : null;
  const duo = ficheInterlocuteur
    ? `\n${ficheInterlocuteur}\nScène de dialogue entre ${who} et ${interlocutor} : montre les deux personnages ensemble, tous deux visibles et actifs dans l'échange (regards, gestes, postures vivantes) — ne cadre pas uniquement celui qui parle, aucun des deux relégué à l'arrière-plan.`
    : '';
  return `${contexte} ${fiche}${duo}\nIllustre cette scène avec ce(s) personnage(s), dans la situation suivante : ${text}${avant}\n${cadrage}\n${STYLE_GLOBAL}\n${DETAIL_PRECISION}`;
}

/** Notes de scène par réplique précise du chapitre 1, jour 1, ouverture : corrige la chronologie
 * visuelle de l'entrée dans l'aventure (demande de Hasina du 22/11, affinée le 22/11 après
 * constat sur les images générées) —
 *   - index 0-3 : les trois sœurs n'ont pas encore de cape, de lanterne ni de compagnon, et
 *     portent leurs vêtements modernes du monde réel (2026), y compris une fois à bord de l'Arche ;
 *   - index 1 (texte : « trois maisons, trois livres... ») : scène spécifique voulue — d'abord les
 *     trois sœurs qui jouent dans une chambre d'enfant du monde moderne, puis happées par le
 *     tourbillon de pages lumineuses vers l'Arche ;
 *   - index 4, 5, 6 : Thessaly transforme les sœurs une par une (Axelle, puis Maelle, puis
 *     Rafaelle) — chacune ne reçoit sa cape et sa lanterne qu'à l'instant précis de sa propre
 *     réplique, pas de compagnon animal à ce stade (il arrive plus tard, à l'index 9).
 * L'image de référence du chapitre (scène finale, déjà équipée) biaise sinon systématiquement le
 * rendu vers un état trop avancé de l'histoire. */
const ECART_AGES =
  "Écart d'âge et de taille entre les sœurs, toujours visible : Axelle (7 ans) est la benjamine " +
  "et la plus petite des trois, Maelle (9 ans) a une taille intermédiaire, Rafaelle (11 ans) est " +
  "l'aînée et la plus grande.";

const SCENE_NOTES = {
  1: {
    day: 1,
    part: 'opening',
    parDefaut: (i) =>
      i < 4
        ? "Précision importante sur l'état du récit à cet instant précis : les trois sœurs n'ont " +
          "pas encore de cape, de lanterne ni de compagnon animal — montre-les en vêtements " +
          "modernes et ordinaires du monde réel de 2026 (pas de tenue fantastique, pas d'objet " +
          "magique), même une fois à bord de l'Arche, même si l'image de référence du chapitre les " +
          `montre déjà transformées. ${ECART_AGES}`
        : null,
    parIndex: {
      1:
        "Consigne de mise en scène précise pour cette image : montre d'abord les trois sœurs en " +
        "train de jouer ensemble dans une chambre d'enfant du monde moderne (2026 : vêtements, " +
        "jouets, lit, décor contemporains, aucun élément fantastique), au moment où elles sont " +
        "happées par un tourbillon de pages lumineuses dorées, blanches et roses qui les emporte " +
        "vers l'Arche des Savoirs — une seule image réunissant la chambre moderne et ce tourbillon " +
        "qui les arrache à leur monde. Pas de cape, de lanterne ni de compagnon animal : elles sont " +
        `encore en vêtements modernes du monde réel. ${ECART_AGES}`,
      4:
        "Consigne de mise en scène précise pour cette image : c'est l'instant exact où Thessaly " +
        "remet à Axelle sa cape dorée et sa lanterne dorée — montre cette transformation en train " +
        "de se produire (cape qui apparaît ou scintille sur ses épaules, lanterne qu'on lui tend). " +
        "Axelle porte encore ses vêtements modernes en dessous ; pas de compagnon animal à ce " +
        "stade (il arrive plus tard dans l'histoire).",
      5:
        "Consigne de mise en scène précise pour cette image : c'est l'instant exact où Thessaly " +
        "remet à Maelle sa cape blanche et sa lanterne blanche — montre cette transformation en " +
        "train de se produire. Axelle, déjà transformée à l'instant précédent, peut apparaître avec " +
        "sa cape et sa lanterne dorées. Pas de compagnon animal à ce stade (il arrive plus tard " +
        "dans l'histoire).",
      6:
        "Consigne de mise en scène précise pour cette image : c'est l'instant exact où Thessaly " +
        "remet à Rafaelle sa cape rose et sa lanterne rose — montre cette transformation en train " +
        "de se produire. Axelle et Maelle, déjà transformées, peuvent apparaître avec leur cape et " +
        "leur lanterne. Pas de compagnon animal à ce stade (il arrive plus tard dans l'histoire)."
    }
  }
};

/** Degré et nature de la lumière d'Orvane à décrire pour chaque fin (voir content/fins.yaml) :
 * Orvane n'a pas de fiche dans PERSONNAGES (il ne parle jamais, who: n'est jamais 'orvane') —
 * c'est une créature de lumière pure, jamais un simple animal réaliste, dont l'intensité EXACTE
 * change avec chaque fin ; la décrire précisément ici évite 5 rendus visuellement interchangeables
 * pour 5 scènes narrativement très différentes (demande de Hasina du 03/12 : plus de « poigne »
 * pour l'apogée du récit). */
const FIN_LUMIERE_ORVANE = {
  F1: "Orvane est une créature de lumière argentée pure (jamais un animal réaliste), dont l'éclat " +
    "s'embrase ici au maximum : intense, chaud, presque aveuglant, comme un second soleil au sommet " +
    "de la montagne — l'apogée triomphale de tout le récit.",
  F2: "Orvane est une créature de lumière argentée pure (jamais un animal réaliste), dont l'éclat " +
    "est ici ferme et posé, une force tranquille et digne, sans embrasement de fête.",
  F3: "Orvane est une créature de lumière argentée pure (jamais un animal réaliste), dont l'éclat " +
    "est ici stable et constant, comme une flamme de veilleuse qui ne vacillera plus jamais.",
  F4: "Orvane est une créature de lumière argentée pure (jamais un animal réaliste), dont l'éclat " +
    "est ici tremblant et fragile, ni éteint ni pleinement rayonnant — une lueur de sursis, " +
    "incertaine.",
  F5: "Orvane est une créature de lumière argentée pure (jamais un animal réaliste), réduite ici à " +
    "un filet de lumière au bord de l'extinction, à peine perceptible."
};

/** Les trois sœurs ont ici leur tenue complète de fin d'aventure (jamais les vêtements modernes du
 * tout début) : cape et lanterne (dorée/Axelle, blanche/Maelle, rose/Rafaelle), accompagnées de
 * leur compagnon (lionceau/louveteau/fauconneau) quand il est présent dans la scène. */
const TENUE_COMPLETE_FIN =
  "Les trois sœurs portent ici leur tenue complète de fin d'aventure : cape et lanterne (dorée " +
  "pour Axelle, blanche pour Maelle, rose pour Rafaelle), accompagnées de leur compagnon animal " +
  "(lionceau, louveteau, fauconneau) quand il est présent dans la scène — jamais les vêtements " +
  "modernes du tout début de l'histoire.";

function finNoteFor(finId) {
  return `${FIN_LUMIERE_ORVANE[finId]} ${TENUE_COMPLETE_FIN}`;
}

function manifestKeyFin(finId, part, index) {
  return `fin${finId}\u0000${part}\u0000${index}`;
}

/** Contexte fixe pour le prologue (récit d'« avant », avant même la création des avatars — voir
 * content/prologue.yaml et src/ui/screens/Prologue.tsx) : l'Arche intacte, avant l'arrivée du
 * Brouillard d'Oubli et avant l'arrivée des trois sœurs elles-mêmes. Volontairement sans Orvane ni
 * le Veilleur (révélés bien plus tard, voir content/chapters/ch17.yaml et au-delà) : ne jamais les
 * ajouter ici même si l'image de référence du chapitre 1 les laissait deviner. Pataplouf, le
 * conteur qui ouvre le prologue en s'adressant aux filles qui jouent (quatrième mur assumé), est
 * la seule exception : voir sa fiche dans PERSONNAGES. */
const PROLOGUE_NOTE =
  "Prologue : récit d'« avant », qui se déroule avant même l'arrivée des trois sœurs sur l'Arche " +
  "des Savoirs et avant le chapitre 1. L'Arche est encore intacte et lumineuse, ses étagères " +
  "pleines, sans trace de sable gris ni de Brouillard d'Oubli (sauf pour les répliques qui " +
  "décrivent explicitement l'arrivée de ce Brouillard). Aucune des trois sœurs n'apparaît dans ces " +
  "images : ni Axelle, ni Maelle, ni Rafaelle, ni leur compagnon animal, ni Orvane, ni le Veilleur " +
  "— seule Thessaly (voir sa fiche ci-dessous quand la réplique le mentionne) peut y figurer. " +
  "Les répliques de Pataplouf, lui, s'adressent directement aux vraies filles qui jouent, hors de " +
  "l'histoire elle-même : pas de décor de l'Arche pour ces répliques-là, seulement sa silhouette " +
  "mystérieuse (voir sa fiche) sur un fond neutre et chaleureux, comme les pages d'un grimoire " +
  "qui s'ouvre.";

function manifestKeyPrologue(index) {
  return `prologue\u0000${index}`;
}

/** Même forme que extractLinesForFin(), pour le prologue (pas de notion de jour ni d'ouverture/
 * clôture : un seul récit plat, voir content/prologue.yaml). */
function extractLinesForPrologue(prologueEntry) {
  const lines = withInterlocutors(prologueEntry.lines ?? []);
  return lines.map((l, i) => ({ who: l.who, text: l.text, interlocutor: l.interlocutor, dayTitle: 'Avant', part: 'prologue', index: i }));
}

/** Contexte fixe pour l'épilogue de Pataplouf (dernière intervention du conteur, voir
 * content/epilogue.yaml et src/ui/screens/Fin.tsx) : même traitement que ses répliques du
 * prologue (silhouette mystérieuse sur fond neutre, hors décor de l'Arche). */
const EPILOGUE_NOTE =
  "Épilogue : dernière intervention de Pataplouf, qui s'adresse directement aux vraies filles qui " +
  "jouent, hors de l'histoire elle-même, juste après la fin de l'aventure. Pas de décor de l'Arche " +
  "ni des personnages du récit : seulement la silhouette mystérieuse de Pataplouf (voir sa fiche) " +
  "sur un fond neutre et chaleureux, comme les pages d'un grimoire qui se referme.";

function manifestKeyEpilogue(index) {
  return `epilogue-pataplouf\u0000${index}`;
}

/** Même forme que extractLinesForPrologue(), pour l'épilogue de Pataplouf (un seul récit plat,
 * voir content/epilogue.yaml). */
function extractLinesForEpilogue(epilogueEntry) {
  const lines = withInterlocutors(epilogueEntry.lines ?? []);
  return lines.map((l, i) => ({ who: l.who, text: l.text, interlocutor: l.interlocutor, dayTitle: 'Épilogue', part: 'epilogue-pataplouf', index: i }));
}

/** Même forme que extractLines(), pour une seule fin de content/fins.yaml (pas de notion de
 * jour : une fin n'a qu'une ouverture et une clôture). */
function extractLinesForFin(finEntry) {
  const opening = withInterlocutors(finEntry.opening ?? []);
  const closing = withInterlocutors(finEntry.closing ?? []);
  const lines = [];
  opening.forEach((l, i) => lines.push({ who: l.who, text: l.text, interlocutor: l.interlocutor, dayTitle: finEntry.title, part: 'opening', index: i }));
  closing.forEach((l, i) => lines.push({ who: l.who, text: l.text, interlocutor: l.interlocutor, dayTitle: finEntry.title, part: 'closing', index: i }));
  return lines;
}

function noteDeScene(l) {
  const conf = SCENE_NOTES[CHAPITRE_ARG];
  if (!conf || l.dayN !== conf.day || l.part !== conf.part) return '';
  const note = conf.parIndex[l.index] ?? conf.parDefaut(l.index);
  return note ? `\n${note}` : '';
}

/** Associe à chaque réplique son interlocuteur : le champ `to` du YAML quand il est renseigné,
 * sinon le personnage nommé le plus proche (réplique suivante, puis précédente) dans le même
 * échange (opening/closing), pour couvrir aussi les dialogues sans `to` explicite. */
function withInterlocutors(entries) {
  return entries.map((l, i) => {
    if (l.to) return { ...l, interlocutor: l.to };
    const candidats = [entries[i + 1]?.who, entries[i - 1]?.who];
    const interlocutor = candidats.find((w) => w && w !== l.who && PERSONNAGES[w] && !SANS_PERSONNAGE.has(w));
    return { ...l, interlocutor };
  });
}

function extractLines(chapter) {
  const lines = [];
  for (const day of chapter.days ?? []) {
    const opening = withInterlocutors(day.opening ?? []);
    const closing = withInterlocutors(day.closing ?? []);
    opening.forEach((l, i) => lines.push({ who: l.who, text: l.text, interlocutor: l.interlocutor, dayN: day.n, dayTitle: day.title, part: 'opening', index: i }));
    closing.forEach((l, i) => lines.push({ who: l.who, text: l.text, interlocutor: l.interlocutor, dayN: day.n, dayTitle: day.title, part: 'closing', index: i }));
  }
  if (chapter.decision) {
    for (const k of ['A', 'B', 'C']) {
      const opt = chapter.decision.options?.[k];
      if (!opt) continue;
      lines.push({ who: 'narrateur', text: opt.scene, dayN: 'decision', dayTitle: opt.label, part: `decision-${k}`, index: 0 });
      lines.push({ who: opt.line.who, text: opt.line.text, interlocutor: opt.line.to, dayN: 'decision', dayTitle: opt.label, part: `decision-${k}`, index: 1 });
    }
  }
  return lines;
}

/** Référence au chapitre (ancrage style/palette) : l'illustration déjà existante. */
function chapterImageBuffer(chapterNumber) {
  const path = join(CHAPTER_IMG_DIR, `ch${String(chapterNumber).padStart(2, '0')}.webp`);
  return existsSync(path) ? readFileSync(path) : null;
}

/** Référence à l'illustration unique de l'épilogue (ancrage style/palette), même logique que
 * chapterImageBuffer(). */
function epilogueImageBuffer() {
  const path = join(CHAPTER_IMG_DIR, 'epilogue.webp');
  return existsSync(path) ? readFileSync(path) : null;
}

/** Portrait de référence d'un personnage (généré une fois, réutilisé pour chaque réplique). */
function referencePortraitPath(who) {
  return join(REF_IMG_DIR, `${who}.webp`);
}

async function callImagesEdit(apiKey, prompt, refs) {
  const form = new FormData();
  form.append('model', MODEL);
  form.append('prompt', prompt);
  form.append('size', '1024x1024');
  form.append('quality', 'low'); // rendu tablette, image affichée à ~340×255px : low et medium quasi indiscernables à ce test (validé par Hasina le 21/11), low retenu pour le coût
  form.append('output_format', 'webp'); // cohérent avec les .webp déjà écrits sur disque (outPath en .webp)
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

const TAILLE_MAX_OCTETS = 480_000; // voir tests/unit/images.test.ts (limite à 500 Ko)

/** Filet de sécurité taille (constaté le 03/12 sur les fins : des scènes très lumineuses/texturées
 * — halo d'Orvane, reflets — compressent beaucoup moins bien en webp « low » que les scènes de
 * chapitre habituelles, malgré un réglage API identique : jusqu'à 1,8 Mo au lieu des ~125 Ko
 * moyens). On ne retouche l'image que si elle dépasse la limite ; en-dessous, elle part telle
 * quelle (pleine résolution 1024×1024, comme aujourd'hui pour les chapitres). */
async function finaliseTaille(buffer) {
  if (buffer.length <= TAILLE_MAX_OCTETS) return buffer;
  const { default: sharp } = await import('sharp');
  let quality = 70;
  let out = buffer;
  while (out.length > TAILLE_MAX_OCTETS && quality >= 25) {
    out = await sharp(buffer).resize(820, 820, { fit: 'inside', withoutEnlargement: true }).webp({ quality }).toBuffer();
    quality -= 15;
  }
  return out;
}

/** Personnage à utiliser pour le portrait-référence d'une réplique : le locuteur lui-même en
 * dialogue, ou — depuis le correctif du 06/12 — le personnage que désigne sans ambiguïté une
 * réplique narrateur (voir personnageCentralDeNarration), plutôt que `l.who` ('narrateur') qui ne
 * correspond à aucun fichier et ne fournissait donc jamais de portrait pour ces répliques, même
 * pour celles déjà correctement ancrées textuellement dans le prompt. */
function personnagePourPortrait(l) {
  if (l.who !== 'narrateur') return l.who;
  return personnageCentralDeNarration(l.text);
}

/** Boucle de génération partagée entre un chapitre et une fin : pour chaque ligne, calcule la clé
 * (via keyFn), reprend le fichier déjà sur le disque si un run précédent l'a produit, sinon appelle
 * l'API avec le prompt construit par promptFn. La clé n'est écrite dans le manifeste qu'une fois le
 * fichier réellement sur le disque (généré à l'instant, ou déjà présent) — jamais en cas d'échec,
 * pour ne jamais pointer vers une image qui n'existe pas.
 * `forceAll` (06/12) : ignore le filet « déjà présent » pour CES lignes précises, utilisé par le
 * mode --narrateur-sur pour écraser uniquement des images déjà identifiées comme fausses, sans
 * toucher au reste du chapitre (contrairement à --force qui vaudrait pour tout le chapitre). */
async function processLines(lines, keyFn, promptFn, refImg, apiKey, manifest, forceAll = false) {
  let done = 0, skipped = 0, failed = 0;
  for (let idx = 0; idx < lines.length; idx++) {
    if (idx < FROM_ARG) continue;
    const l = lines[idx];
    const key = keyFn(l);
    const hash = hashOf(key, l.text);
    const outPath = join(LINE_IMG_DIR, `${hash}.webp`);
    if (!DRY_RUN && !FORCE && !forceAll && existsSync(outPath)) {
      manifest[key] = hash;
      writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 0));
      skipped++;
      continue;
    }
    const prompt = promptFn(l, hash);
    if (DRY_RUN) {
      console.log(`\n--- [${l.who}${l.interlocutor ? ' → ' + l.interlocutor : ''}] ${l.dayTitle} / ${l.part}#${l.index} ---`);
      console.log(prompt);
      continue;
    }
    try {
      const portraitPerso = personnagePourPortrait(l);
      const refPortrait = portraitPerso && existsSync(referencePortraitPath(portraitPerso)) ? readFileSync(referencePortraitPath(portraitPerso)) : null;
      const brut = await callImagesEdit(apiKey, prompt, [refImg, refPortrait]);
      const image = await finaliseTaille(brut);
      writeFileSync(outPath, image);
      manifest[key] = hash;
      writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 0));
      done++;
      console.log(`  ✓ [${l.who}] ${l.text.slice(0, 50)}…`);
      await new Promise((r) => setTimeout(r, 250));
    } catch (e) {
      failed++;
      console.error(`  ✗ [${l.who}] ${e.message}`);
    }
  }
  return { done, skipped, failed };
}

async function main() {
  if (!CHAPITRE_ARG && !FIN_ARG && !PROLOGUE_ARG && !EPILOGUE_ARG && !NARRATEUR_SUR_ARG) {
    console.error('Usage : node scripts/generate-images-lignes.mjs --chapitre <numéro> | --fin <F1..F5|all> | --prologue | --epilogue | --narrateur-sur <perso1,perso2,...> [--force] [--dry-run]');
    process.exit(1);
  }
  mkdirSync(LINE_IMG_DIR, { recursive: true });
  mkdirSync(REF_IMG_DIR, { recursive: true });
  const apiKey = DRY_RUN ? null : readApiKey();
  const manifest = existsSync(MANIFEST_PATH) ? JSON.parse(readFileSync(MANIFEST_PATH, 'utf8')) : {};

  if (NARRATEUR_SUR_ARG) {
    // Balaie tous les chapitres + toutes les fins, ne retient que les répliques narrateur centrées
    // sans ambiguïté sur un des personnages ciblés (même détection que buildPrompt), et régénère
    // UNIQUEMENT celles-ci, en écrasant l'image existante (voir forceAll de processLines) — sans
    // jamais retoucher aux autres répliques du même chapitre. But : corriger un lot précis et
    // chiffré (voir scripts/audit-personnages-lignes.mjs) sans dépasser le budget API disponible.
    let totalDone = 0, totalSkipped = 0, totalFailed = 0;
    for (let n = DEPUIS_CHAPITRE_ARG; n <= 30; n++) {
      const file = join(CHAPTERS_DIR, `ch${String(n).padStart(2, '0')}.yaml`);
      if (!existsSync(file)) continue;
      const chapter = parse(readFileSync(file, 'utf8'));
      const cibles = extractLines(chapter).filter((l) => l.who === 'narrateur' && NARRATEUR_SUR_ARG.has(personnageCentralDeNarration(l.text) ?? ''));
      if (cibles.length === 0) continue;
      console.log(`Chapitre ${n} — ${cibles.length} réplique(s) narrateur ciblée(s).`);
      const chapterImg = chapterImageBuffer(n);
      const keyFn = (l) => manifestKey(n, l.dayN, l.part, l.index);
      const promptFn = (l, hash) => buildPrompt(l, chapter.title, hash);
      const { done, skipped, failed } = await processLines(cibles, keyFn, promptFn, chapterImg, apiKey, manifest, true);
      totalDone += done; totalSkipped += skipped; totalFailed += failed;
    }
    const allFins = parse(readFileSync(join(ROOT, 'content', 'fins.yaml'), 'utf8'));
    for (const finEntry of allFins) {
      const cibles = extractLinesForFin(finEntry).filter((l) => l.who === 'narrateur' && NARRATEUR_SUR_ARG.has(personnageCentralDeNarration(l.text) ?? ''));
      if (cibles.length === 0) continue;
      console.log(`Fin ${finEntry.id} — ${cibles.length} réplique(s) narrateur ciblée(s).`);
      const refImg = chapterImageBuffer(30);
      const keyFn = (l) => manifestKeyFin(finEntry.id, l.part, l.index);
      const promptFn = (l, hash) => buildPrompt(l, finEntry.title, hash, finNoteFor(finEntry.id));
      const { done, skipped, failed } = await processLines(cibles, keyFn, promptFn, refImg, apiKey, manifest, true);
      totalDone += done; totalSkipped += skipped; totalFailed += failed;
    }
    writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 0));
    console.log(`\nTerminé : ${totalDone} régénéré(s), ${totalSkipped} ignoré(s) (dry-run), ${totalFailed} échec(s).`);
    if (totalFailed > 0) process.exitCode = 1;
    return;
  }

  if (FIN_ARG) {
    const allFins = parse(readFileSync(join(ROOT, 'content', 'fins.yaml'), 'utf8'));
    const targets = FIN_ARG === 'all' ? allFins : allFins.filter((f) => f.id === FIN_ARG);
    if (targets.length === 0) {
      console.error(`Fin inconnue : ${FIN_ARG} (attendu : F1..F5 ou all)`);
      process.exit(1);
    }
    // Ancrage de style/palette : l'illustration du chapitre 30, dont la scène finale continue
    // directement (même sommet de montagne, même sanctuaire d'Orvane) — pas l'épilogue unique.
    const refImg = chapterImageBuffer(30);
    let totalDone = 0, totalSkipped = 0, totalFailed = 0;
    for (const finEntry of targets) {
      const lines = extractLinesForFin(finEntry);
      console.log(`Fin ${finEntry.id} (${finEntry.title}) — ${lines.length} image(s) à produire.`);
      const keyFn = (l) => manifestKeyFin(finEntry.id, l.part, l.index);
      const promptFn = (l, hash) => buildPrompt(l, finEntry.title, hash, finNoteFor(finEntry.id));
      const { done, skipped, failed } = await processLines(lines, keyFn, promptFn, refImg, apiKey, manifest);
      totalDone += done;
      totalSkipped += skipped;
      totalFailed += failed;
    }
    writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 0));
    console.log(`\nTerminé : ${totalDone} généré(s), ${totalSkipped} déjà présent(s), ${totalFailed} échec(s).`);
    if (totalFailed > 0) process.exitCode = 1;
    return;
  }

  if (PROLOGUE_ARG) {
    const prologueEntry = parse(readFileSync(join(ROOT, 'content', 'prologue.yaml'), 'utf8'));
    const lines = extractLinesForPrologue(prologueEntry);
    console.log(`Prologue — ${lines.length} image(s) à produire.`);
    // Ancrage de style/palette : l'illustration du chapitre 1, l'Arche encore intacte au tout
    // début de l'histoire — pas le chapitre 30 (bien trop avancé dans le récit).
    const refImg = chapterImageBuffer(1);
    const keyFn = (l) => manifestKeyPrologue(l.index);
    const promptFn = (l, hash) => buildPrompt(l, undefined, hash, undefined, PROLOGUE_NOTE);
    const { done, skipped, failed } = await processLines(lines, keyFn, promptFn, refImg, apiKey, manifest);
    writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 0));
    console.log(`\nTerminé : ${done} généré(s), ${skipped} déjà présent(s), ${failed} échec(s).`);
    if (failed > 0) process.exitCode = 1;
    return;
  }

  if (EPILOGUE_ARG) {
    const epilogueEntry = parse(readFileSync(join(ROOT, 'content', 'epilogue.yaml'), 'utf8'));
    const lines = extractLinesForEpilogue(epilogueEntry);
    console.log(`Épilogue — ${lines.length} image(s) à produire.`);
    // Ancrage de style/palette : l'illustration unique de l'épilogue, déjà utilisée en fond par
    // l'écran de fin (src/ui/screens/Fin.tsx) — pas le chapitre 1 (bien trop tôt dans le récit).
    const refImg = epilogueImageBuffer();
    const keyFn = (l) => manifestKeyEpilogue(l.index);
    const promptFn = (l, hash) => buildPrompt(l, undefined, hash, undefined, EPILOGUE_NOTE);
    const { done, skipped, failed } = await processLines(lines, keyFn, promptFn, refImg, apiKey, manifest);
    writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 0));
    console.log(`\nTerminé : ${done} généré(s), ${skipped} déjà présent(s), ${failed} échec(s).`);
    if (failed > 0) process.exitCode = 1;
    return;
  }

  const file = join(CHAPTERS_DIR, `ch${String(CHAPITRE_ARG).padStart(2, '0')}.yaml`);
  const chapter = parse(readFileSync(file, 'utf8'));
  const lines = extractLines(chapter);
  const chapterImg = chapterImageBuffer(CHAPITRE_ARG);
  console.log(`Chapitre ${CHAPITRE_ARG} — ${lines.length} image(s) à produire${FROM_ARG ? ` (reprise à partir de l'index ${FROM_ARG})` : ''}.`);
  const keyFn = (l) => manifestKey(CHAPITRE_ARG, l.dayN, l.part, l.index);
  const promptFn = (l, hash) => buildPrompt(l, chapter.title, hash);
  const { done, skipped, failed } = await processLines(lines, keyFn, promptFn, chapterImg, apiKey, manifest);
  writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 0));
  console.log(`\nTerminé : ${done} généré(s), ${skipped} déjà présent(s), ${failed} échec(s).`);
  if (failed > 0) process.exitCode = 1;
}

main();
