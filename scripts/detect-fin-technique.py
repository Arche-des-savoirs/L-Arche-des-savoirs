#!/usr/bin/env python3
"""Choisit la technique de transition de fin de chapitre (parmi 7) à partir de mesures par
pixels sur l'image de clôture réelle de chaque chapitre — jamais une liste de 30 choix à la main,
jamais du hasard (demande de Hasina du 05/12 : « adapté à l'image de la fin du chapitre »).

Réutilise les points lumineux déjà détectés (src/content/finChapitreGlow.json, voir
scripts/detect-glow.py sur la branche ambiance-glow-brume pour l'algorithme d'origine) et calcule
en plus, pour chaque image : la saturation/luminosité moyennes, la dispersion entre les 2 points
quand il y en a 2, et la distance du point principal au centre de l'image.

Arbre de décision (dans cet ordre) :
  - 0 point détecté                                         -> dissipation   (brume, repli générique)
  - saturation moyenne très faible (image déjà terne)       -> patine        (désaturation, renforce l'ambiance)
  - 1 point, proche du centre                               -> vignette      (médaillon centré)
  - 1 point, loin du centre et petit (source ponctuelle)    -> particules    (étincelles depuis ce point)
  - 1 point, loin du centre mais large                      -> zoom          (recadrage cinématique)
  - 2 points proches l'un de l'autre (dispersion faible)    -> embrasement   (halo ciblé, déjà existant)
  - 2 points très écartés (dispersion forte)                -> balayage      (bandeau qui relie les 2 zones)
  - 2 points, écart moyen, point principal proche du centre -> vignette
  - 2 points, écart moyen, point principal petit et excentré-> particules
  - 2 points, écart moyen, sinon                            -> zoom

Aucun chapitre des 29 actuels n'a de saturation assez faible pour « patine » ni 0 point détecté
pour « dissipation » : les deux restent des replis pour un futur chapitre, comme dans finChapitre.ts.

Résout lui-même l'image de clôture de chaque chapitre depuis content/chapters/*.yaml (dernier jour,
dernière réplique de closing) + src/content/imageManifest.json (même clé que lineImageKey dans
src/content/images.ts) : pas de fichier intermédiaire à maintenir à part.

Usage : detect-fin-technique.py --chapters content/chapters --manifest src/content/imageManifest.json
                                 --glow src/content/finChapitreGlow.json --images public/images/lignes
                                 --out src/content/finChapitreTechnique.json
"""
import argparse
import colorsys
import glob
import json
import math
import re

import yaml
from PIL import Image


def resolve_closing_images(chapters_dir, manifest_path, images_dir):
    manifest = json.load(open(manifest_path))
    result = {}
    for path in sorted(glob.glob(f'{chapters_dir}/ch*.yaml')):
        m = re.search(r'ch(\d+)\.yaml', path)
        n = int(m.group(1))
        data = yaml.safe_load(open(path))
        last_day = max(data['days'], key=lambda d: d['n'])
        closing = last_day['closing']
        idx = len(closing) - 1
        key = f"ch{n}\x00j{last_day['n']}\x00closing\x00{idx}"
        image_hash = manifest.get(key)
        if image_hash:
            result[str(n)] = f'{images_dir}/{image_hash}.webp'
    return result

SPREAD_SMALL = 0.20
SPREAD_LARGE = 0.50
CENTER_THRESH = 0.35
SMALL_RADIUS = 3.2
OFF_CENTER = 0.6
LOW_SATURATION = 0.18
SAMPLE_SIZE = (80, 60)


def image_stats(path):
    im = Image.open(path).convert('RGB').resize(SAMPLE_SIZE)
    sats, vals = [], []
    for r, g, b in im.getdata():
        _, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        sats.append(s)
        vals.append(v)
    return sum(sats) / len(sats), sum(vals) / len(vals)


def point_metrics(points, w, h):
    diag = math.hypot(w, h)
    out = []
    for p in points:
        cx, cy = w * p['x'] / 100, h * p['y'] / 100
        dist_center = math.hypot(cx - w / 2, cy - h / 2) / (diag / 2)
        out.append({'x': cx, 'y': cy, 'r': p['r'], 'dist_center': dist_center})
    spread = None
    if len(points) == 2:
        spread = math.hypot(out[0]['x'] - out[1]['x'], out[0]['y'] - out[1]['y']) / diag
    return out, spread


def classify(points, mean_sat, w, h):
    if not points:
        return 'dissipation'
    if mean_sat < LOW_SATURATION:
        return 'patine'
    pts, spread = point_metrics(points, w, h)
    if len(pts) == 1:
        p = pts[0]
        if p['dist_center'] < CENTER_THRESH + 0.10:  # seuil un peu plus large à 1 seul point
            return 'vignette'
        if p['r'] < 3.5:
            return 'particules'
        return 'zoom'
    primary = pts[0]
    if spread < SPREAD_SMALL:
        return 'embrasement'
    if spread > SPREAD_LARGE:
        return 'balayage'
    if primary['dist_center'] < CENTER_THRESH:
        return 'vignette'
    if primary['r'] < SMALL_RADIUS and primary['dist_center'] > OFF_CENTER:
        return 'particules'
    return 'zoom'


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--chapters', required=True, help="dossier content/chapters")
    ap.add_argument('--manifest', required=True, help="src/content/imageManifest.json")
    ap.add_argument('--images', required=True, help="dossier des images réelles (public/images/lignes)")
    ap.add_argument('--glow', required=True, help="finChapitreGlow.json (points lumineux par chapitre)")
    ap.add_argument('--out', required=True, help="fichier de sortie (technique par chapitre)")
    args = ap.parse_args()

    glow = json.load(open(args.glow))
    image_map = resolve_closing_images(args.chapters, args.manifest, args.images)

    result = {}
    for chapter_str, points in glow.items():
        path = image_map.get(chapter_str)
        if not path:
            continue
        with Image.open(path) as im:
            w, h = im.size
        mean_sat, _mean_val = image_stats(path)
        result[chapter_str] = classify(points, mean_sat, w, h)

    json.dump(result, open(args.out, 'w'), indent=1, ensure_ascii=False)
    counts = {}
    for t in result.values():
        counts[t] = counts.get(t, 0) + 1
    print(f"{len(result)} chapitres classés : {counts}")


if __name__ == '__main__':
    main()
