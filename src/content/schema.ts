// Schéma du contenu (chapitres en YAML). Une erreur ici fait échouer le build et les tests, jamais une partie.
import { z } from 'zod';

export const playerId = z.enum(['axelle', 'maelle', 'rafaelle']);
export const subject = z.enum(['maths', 'francais', 'sciences', 'histoire-geo', 'espagnol', 'musique']);
export type Subject = z.infer<typeof subject>;

/** Question rédigée à la main (doc du chapitre ou banques). */
export const question = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    subject,
    /** 1 à 3 : niveau de la classe ; 4 à 5 : classe supérieure. */
    level: z.number().int().min(1).max(5),
    kind: z.enum(['nombre', 'qcm', 'court', 'ordre', 'libre']),
    prompt: z.string().min(3),
    /** Pour une QCM : exactement 5 choix (aucune saisie, voir CLAUDE.md). Pour un rangement : les étiquettes à ranger. */
    choices: z.array(z.string()).min(2).optional(),
    /** Réponse attendue : un nombre, un texte, ou une liste ordonnée. */
    answer: z.union([z.number(), z.string(), z.array(z.string())]).optional(),
    /** Autres réponses acceptées (formulations, unités). */
    accept: z.array(z.string()).optional(),
    /** Indice donné par la Gardienne de l'indice. */
    hint: z.string().optional(),
    /** Horloge visuelle affichée (ex. « 14:45 »), surtout pour Maelle. */
    clock: z.string().regex(/^\d{1,2}:\d{2}$/).optional(),
    /** Phrase à lire à voix haute par la fille (affiche le bouton Écouter). */
    read: z.string().optional(),
    /** Réponse libre ou orale : validée par les sœurs puis contrôlable en mode parent. */
    validation: z.enum(['auto', 'soeurs', 'parent']).default('auto')
  })
  .refine((q) => q.kind !== 'qcm' || (q.choices?.length ?? 0) === 5, { message: 'Une QCM doit avoir exactement 5 choix.', path: ['choices'] });
export type Question = z.infer<typeof question>;

/** Question produite par un générateur à graine fixe. */
export const generated = z.object({ gen: z.string(), count: z.number().int().min(1).max(5).default(1) });
/** Révision : pioche pondérée dans l'historique réel de la fille parmi les questions des chapitres précédents (vraie répétition espacée, pas une simple réutilisation). */
export const reviewItem = z.object({ review: z.literal(true), count: z.number().int().min(1).max(10) });
export const tourItem = z.union([question, generated, reviewItem]);
export type TourItem = z.infer<typeof tourItem>;

export const line = z.object({ who: z.string(), text: z.string().min(1), to: playerId.optional() });
export type Line = z.infer<typeof line>;

/** Fond sonore discret derrière la narration (voir src/platform/ambiance.ts, 03/12 — demande de
 * Hasina : un peu de vie sonore derrière la voix, sans fichier audio). Un seul par scène (jour de
 * chapitre, ou fin) : classé à la main d'après le décor (voir content/chapters/*.yaml et
 * content/fins.yaml). 'calme' est le filet de sécurité neutre pour un décor sans texture dominante
 * (grande salle de pierre, bibliothèque...), jamais une absence de son. */
export const ambiance = z.enum(['mer', 'vent', 'bois', 'feu', 'souterrain', 'marche', 'calme']);
export type Ambiance = z.infer<typeof ambiance>;

export const manche = z.object({
  id: z.string(),
  title: z.string(),
  intro: z.string().optional(),
  /** Échelle de placement (jour 1) : on monte d'un cran à chaque réussite, arrêt après 2 échecs. */
  placement: z.boolean().default(false),
  tours: z.record(playerId, z.array(tourItem).min(1))
});
export type Manche = z.infer<typeof manche>;

const rhythm = z.object({
  /** Durées en temps : 4 = ronde, 2 = blanche, 1 = noire, 0.5 = croche. */
  measures: z.record(playerId, z.object({ given: z.array(z.number()), missing: z.number(), prompt: z.string() }))
});

export const day = z.object({
  n: z.number().int().min(1).max(6),
  title: z.string(),
  decor: z.string(),
  ambiance: ambiance.default('calme'),
  opening: z.array(line).min(1),
  manches: z.array(manche).min(1).max(4),
  pause: z.string(),
  closing: z.array(line).min(1),
  reward: z.string().optional(),
  /** Jour 5 du chapitre 1 : le Concert de la Porte (mini-jeu de rythme). */
  concert: rhythm.optional()
});
export type Day = z.infer<typeof day>;

const variant = z.object({
  label: z.string(),
  /** Scène de Convergence jouée au jour 5 si cette option l'emporte. */
  scene: z.string(),
  line: z.object({ who: z.string(), text: z.string() }),
  /** Habillage des épreuves du jour 5 dans cette variante. */
  habillage: z.string()
});

/** Décision du chapitre : votée au début du jour 5, elle choisit la variante de Convergence. */
export const decision = z.object({
  prompt: z.string(),
  options: z.object({ A: variant, B: variant, C: variant })
});
export type Decision = z.infer<typeof decision>;

export const chapter = z.object({
  id: z.string().regex(/^ch\d{2}$/),
  number: z.number().int().min(1).max(30),
  act: z.number().int().min(1).max(3),
  title: z.string(),
  /** Image IA d'introduction (facultative : le décor SVG la remplace). */
  introImage: z.string().optional(),
  scene: z.string(),
  days: z.array(day).min(5).max(6),
  decision: decision.optional(),
  /** Phrases en espagnol de Rafaelle (une par séance) avec leur traduction. */
  espagnol: z.array(z.object({ es: z.string(), fr: z.string() })).default([]),
  /** Répliques absurdes proposées à Maelle face au Gardien. */
  repliquesAbsurdes: z.array(z.string()).default([])
});
export type Chapter = z.infer<typeof chapter>;

/**
 * L'une des 5 fins du récit, jouée au jour 6 du chapitre 30 (vote final entre les portes
 * ouvertes, voir src/engine/counters.ts openDoors()). F5 est volontairement rare et sans
 * épilogue classique : elle ouvre le retour au carrefour (src/engine/game.ts).
 */
export const fin = z.object({
  id: z.enum(['F1', 'F2', 'F3', 'F4', 'F5']),
  title: z.string(),
  ambiance: ambiance.default('calme'),
  opening: z.array(line).min(1),
  closing: z.array(line).min(1)
});
export type Fin = z.infer<typeof fin>;

/**
 * Prologue : récit d'« avant », montré une seule fois avant même la création des avatars (voir
 * src/ui/store.ts startOrResume()), pour planter le décor de l'Arche intacte avant l'arrivée du
 * Brouillard d'Oubli. Récit court, porté par le seul narrateur — aucune ligne jouée par un
 * personnage nommé (voir SANS_PERSONNAGE dans scripts/generate-images-lignes.mjs). Ne doit
 * jamais mentionner Orvane ni le Veilleur : leur révélation est volontairement tardive
 * (chapitre 17 et au-delà, voir content/chapters/ch17.yaml et suivants).
 */
export const prologue = z.object({
  ambiance: ambiance.default('calme'),
  lines: z.array(line).min(1)
});
export type Prologue = z.infer<typeof prologue>;

/**
 * Épilogue de Pataplouf : dernière intervention du conteur (4e mur), juste après le bilan de fin
 * de partie (écran Souvenir) et juste avant le mot personnel de Hasina — voir
 * src/ui/screens/Fin.tsx (MOT_DE_LA_FIN). Commune aux 4 vraies fins (F1 à F4), jamais à la Fin 5
 * (qui rouvre l'aventure plutôt que de la clore). Pas de champ ambiance : celle de la fin obtenue
 * continue de jouer (voir Fin.tsx).
 */
export const epilogue = z.object({
  lines: z.array(line).min(1)
});
export type Epilogue = z.infer<typeof epilogue>;
