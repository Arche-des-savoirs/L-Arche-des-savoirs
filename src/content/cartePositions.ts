// Position (en % de la largeur/hauteur de public/images/carte.webp) de chaque chapitre, posée sur
// le décor réel de ce chapitre (champ `decor` de content/chapters/*.yaml), pas une simple
// progression régulière le long d'un chemin générique. Révisé le 03/12 (4e version) : l'image a été
// entièrement repensée pour représenter les vrais décors de l'histoire (navire-bibliothèque, ruines
// du port, porte de basalte, puits en spirale, tour des cartes, marché aux mille lanternes, halls
// creusés dans la roche, village suspendu, bibliothèque sans fin, mer intérieure, carrousel, serre,
// arche de pierre finale...), suite à la demande de Hasina : « chaque nouvel environnement des
// chapitres doit être représenté, et les pastilles rattachées au bon environnement ».
//
// Le chemin doré dessiné dans l'image relie bien tous ces décors en un tracé continu, mais PAS dans
// l'ordre narratif des chapitres (ex. le marché/la tour apparaissent après la porte de basalte sur le
// tracé, alors qu'ils sont plus tôt dans l'histoire). Après analyse d'image poussée (seuillage
// couleur + squelettisation + plus court chemin, cf. historique), on a confirmé que forcer un tracé
// strictement croissant obligerait soit à casser l'ordre des chapitres, soit à rattacher des
// chapitres au mauvais décor. Hasina a tranché : garder cette image et placer chaque pastille à la
// main sur son vrai décor (plutôt que relancer une 3e génération d'image sans garantie), quitte à ce
// que le tracé visuel fasse quelques allers-retours d'un chapitre au suivant. Positions repérées à
// l'œil sur l'image (grille de repérage), par groupes de décor :
//   1        : le navire-bibliothèque (pont de l'Arche)
//   2-5      : le village-port en ruine et ses abords brumeux
//   6-7      : la porte de basalte (col de montagne noir)
//   8-9      : le puits de pierre en spirale
//   10-11    : la tour ronde aux parchemins et ses jardins en terrasses
//   12-13    : le marché nocturne aux mille lanternes
//   14-17    : les halls et ateliers creusés dans la roche
//   18-19    : le plateau rocheux et le village suspendu
//   20       : la bibliothèque sans fin
//   21-22    : la mer intérieure et son horloge-mère
//   23-25    : le sentier de montagne menant au carrousel (pas de décor dédié dans l'image)
//   26       : le carrousel de bronze
//   27-29    : la serre de verre et l'approche finale de la montagne
//   30       : l'arche de pierre ancienne, au sommet
export const CARTE_POSITIONS: Record<number, { x: number; y: number }> = {
  1: { x: 12.4, y: 77.1 },
  2: { x: 39.1, y: 85.9 },
  3: { x: 45.6, y: 82.5 },
  4: { x: 53.4, y: 79.1 },
  5: { x: 60.5, y: 74.2 },
  6: { x: 84.0, y: 58.6 },
  7: { x: 86.6, y: 52.7 },
  8: { x: 92.4, y: 74.2 },
  9: { x: 93.8, y: 85.0 },
  10: { x: 9.8, y: 33.2 },
  11: { x: 18.2, y: 42.0 },
  12: { x: 18.2, y: 54.7 },
  13: { x: 35.8, y: 58.6 },
  14: { x: 52.1, y: 45.9 },
  15: { x: 61.8, y: 44.9 },
  16: { x: 70.3, y: 43.0 },
  17: { x: 76.8, y: 39.1 },
  18: { x: 56.6, y: 32.2 },
  19: { x: 60.5, y: 29.3 },
  20: { x: 18.2, y: 9.8 },
  21: { x: 46.9, y: 16.6 },
  22: { x: 56.6, y: 18.6 },
  23: { x: 64.5, y: 37.1 },
  24: { x: 67.1, y: 34.2 },
  25: { x: 69.3, y: 31.2 },
  26: { x: 71.6, y: 28.8 },
  27: { x: 89.2, y: 28.3 },
  28: { x: 93.1, y: 32.2 },
  29: { x: 95.1, y: 19.5 },
  30: { x: 89.2, y: 6.8 }
};
