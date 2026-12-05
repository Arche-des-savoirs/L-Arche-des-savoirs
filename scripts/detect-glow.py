#!/usr/bin/env python3
"""Détection de points lumineux (lanternes, bougies, orbes...) sur les illustrations
du jeu, pour l'animation d'ambiance « embrasement ciblé » (demande de Hasina : animer
les éléments brillants déjà présents dans l'image plutôt qu'un flash plein écran).

Méthode : sous-échantillonnage de l'image, luminance perceptuelle, seuil au
97e centile (plancher 200/255 pour ne pas traiter la zone la plus claire d'une
image sombre comme « lumineuse »), puis composantes connexes filtrées par aire
(0,15 % à 6 % de l'image) et triées par luminosité × aire (3 points max).

Usage :
    python3 scripts/detect-glow.py --out src/content/glowManifest.json \
        public/images/lignes public/images/chapitres

Dépendances : pillow, numpy, scipy (pip install pillow numpy scipy).
Ce script est un outil de développement hors-ligne : il ne tourne jamais en jeu
(l'app est strictement offline-first, cf. CLAUDE.md), seul le JSON généré est utilisé.
"""
import argparse
import json
import sys
from pathlib import Path

from PIL import Image
import numpy as np
from scipy import ndimage

EXTS = {'.webp', '.png', '.jpg', '.jpeg'}


def detect(path, max_points=3, bright_percentile=97, min_area_frac=0.0015, max_area_frac=0.06):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    # sous-échantillon pour la vitesse ; les coordonnées sont normalisées (%)
    small = im.resize((160, max(1, int(160 * h / w))))
    arr = np.asarray(small).astype(np.float32)
    lum = 0.2126 * arr[:, :, 0] + 0.7152 * arr[:, :, 1] + 0.0722 * arr[:, :, 2]
    thresh = max(np.percentile(lum, bright_percentile), 200)
    mask = lum >= thresh
    labeled, n = ndimage.label(mask)
    total_px = mask.size
    candidates = []
    for i in range(1, n + 1):
        ys, xs = np.where(labeled == i)
        area_frac = len(xs) / total_px
        if area_frac < min_area_frac or area_frac > max_area_frac:
            continue
        cy, cx = ys.mean(), xs.mean()
        brightness = lum[ys, xs].mean()
        radius_frac = (area_frac / np.pi) ** 0.5
        candidates.append({
            'x': round(100 * cx / small.width, 1),
            'y': round(100 * cy / small.height, 1),
            'r': round(100 * radius_frac, 2),
            '_brightness': float(brightness),
            '_area_frac': area_frac,
        })
    candidates.sort(key=lambda c: -c['_brightness'] * c['_area_frac'])
    return [{'x': c['x'], 'y': c['y'], 'r': c['r']} for c in candidates[:max_points]]


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('dirs', nargs='+', help='Dossiers d\'images à analyser')
    ap.add_argument('--out', required=True, help='Chemin du manifeste JSON à écrire')
    args = ap.parse_args()

    manifest = {}
    hits = 0
    files = []
    for d in args.dirs:
        files.extend(sorted(p for p in Path(d).rglob('*') if p.suffix.lower() in EXTS))

    for i, path in enumerate(files):
        pts = detect(str(path))
        if pts:
            manifest[path.stem] = pts
            hits += 1
        if (i + 1) % 200 == 0:
            print(f'{i + 1}/{len(files)}…', file=sys.stderr)

    Path(args.out).write_text(json.dumps(manifest, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'{hits}/{len(files)} images avec au moins un point → {args.out}')


if __name__ == '__main__':
    main()
