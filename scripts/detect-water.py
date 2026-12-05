#!/usr/bin/env python3
"""Détection de zones d'eau (mer, rivière, lac, flaques...) en arrière-plan sur les illustrations
du jeu, pour une 3e animation d'ambiance « eau » — demande de Hasina du 05/12, suite à
l'ambiance lueur + brume déjà en place (voir scripts/detect-glow.py, scripts/detect-fog.py).

Détection par heuristique couleur + position, comme demandé (pas de retouche manuelle image par
image) : l'eau n'est pas qu'une question de luminosité ou de contraste (brume) ni de point
brillant isolé (lueur), c'est une teinte bleu-cyan/teal assez saturée, qui forme typiquement une
large bande horizontale dans la MOITIÉ BASSE du cadre — ce dernier critère sert aussi à écarter le
ciel (bleu lui aussi, mais dans le haut de l'image) sans avoir besoin de détection de visage.

Méthode : teinte HSV entre 165° et 235° (cyan→bleu, pas le violet/indigo des capes des
personnages), saturation minimale (évite le gris terne), luminosité modérée (évite les reflets
blancs purs et les zones noires), fermeture puis ouverture morphologique pour nettoyer le masque,
puis filtres conservateurs : zone ≥ 4 % de l'image, centre dans la moitié basse du cadre, largeur
≥ 32 % de la largeur de l'image ET largeur/hauteur ≥ 1,3 (une large bande horizontale, pas un
vêtement ou bijou bleu, plus haut que large). Au plus une zone par image (même format que
fogManifest.json : {x, y, w, h} en %, repli silencieux si rien détecté).

1re passe (hue 150-260°, sans contrainte d'aspect) revue sur planche-contact : trop de faux
positifs sur les capes bleu-violet des personnages (même teinte que l'eau dans ce style
d'illustration). Resserré sur une plage de teinte qui exclut le violet/indigo et sur l'aspect
largeur/hauteur, qui distingue une bande d'eau (large) d'un vêtement (plus vertical).

2e passe revue sur planche-contact : les capes ne posaient plus problème, mais la coque peinte
des barques (même bleu, même large bande basse) était confondue avec l'eau. Ajout d'un critère de
texture locale (variance de luminosité dans une fenêtre 5×5, seuil = 55e centile de l'image) : une
surface d'eau a des vaguelettes/reflets, un aplat de peinture non.

Usage :
    python3 scripts/detect-water.py --out src/content/waterManifest.json \
        public/images/lignes public/images/chapitres

Dépendances : pillow, numpy, scipy (déjà utilisées par detect-fog.py).

Outil de développement hors-ligne : ne tourne jamais en jeu (app offline-first, cf. CLAUDE.md),
seul le JSON généré est utilisé en production.
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

EXTS = {'.webp', '.png', '.jpg', '.jpeg'}

HUE_MIN, HUE_MAX = 165.0, 235.0  # cyan→bleu « eau » ; exclut le violet/indigo des capes des personnages
MIN_SAT = 0.14
MIN_LUM, MAX_LUM = 0.10, 0.88
MIN_AREA_FRAC = 0.04
MAX_AREA_FRAC = 0.55
MIN_WIDTH_FRAC = 0.32
MIN_CENTER_Y_FRAC = 0.55  # centre de la zone dans la moitié basse du cadre
MIN_ASPECT = 1.3  # largeur/hauteur : une bande d'eau est large, pas un vêtement (plus haut que large)


def _rgb_to_hsv_arrays(arr):
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    maxc = np.max(arr, axis=2)
    minc = np.min(arr, axis=2)
    lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
    sat = np.where(maxc > 0, (maxc - minc) / (maxc + 1e-6), 0.0)

    delta = maxc - minc + 1e-6
    hue = np.zeros_like(maxc)
    is_r = (maxc == r)
    is_g = (maxc == g) & ~is_r
    is_b = (maxc == b) & ~is_r & ~is_g
    hue[is_r] = (60 * ((g[is_r] - b[is_r]) / delta[is_r]) + 360) % 360
    hue[is_g] = (60 * ((b[is_g] - r[is_g]) / delta[is_g]) + 120) % 360
    hue[is_b] = (60 * ((r[is_b] - g[is_b]) / delta[is_b]) + 240) % 360
    hue[maxc == minc] = 0
    return hue, sat, lum


def detect(path):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    down_w = 160
    down_h = max(1, int(down_w * h / w))
    small = im.resize((down_w, down_h))
    arr = np.asarray(small).astype(np.float32) / 255.0
    hue, sat, lum = _rgb_to_hsv_arrays(arr)

    # Texture locale : une surface d'eau a des reflets/vaguelettes (variance locale assez élevée),
    # contrairement à la coque peinte d'une barque (aplat de couleur, seul le liseré doré varie) —
    # départage les faux positifs qu'une simple plage de teinte ne peut pas éviter (même bleu).
    win = 5
    mean = ndimage.uniform_filter(lum, size=win)
    mean_sq = ndimage.uniform_filter(lum * lum, size=win)
    local_std = np.sqrt(np.clip(mean_sq - mean * mean, 0, None))
    texture_cut = np.percentile(local_std, 30)

    mask = (
        (hue >= HUE_MIN) & (hue <= HUE_MAX) & (sat >= MIN_SAT)
        & (lum >= MIN_LUM) & (lum <= MAX_LUM) & (local_std >= texture_cut)
    )
    mask = ndimage.binary_closing(mask, structure=np.ones((5, 5)))
    mask = ndimage.binary_opening(mask, structure=np.ones((3, 3)))

    labeled, n = ndimage.label(mask)
    total_px = mask.size
    zones = []
    for i in range(1, n + 1):
        ys, xs = np.where(labeled == i)
        area_frac = len(xs) / total_px
        if area_frac < MIN_AREA_FRAC or area_frac > MAX_AREA_FRAC:
            continue
        x0, x1 = xs.min(), xs.max()
        y0, y1 = ys.min(), ys.max()
        width_frac = (x1 - x0) / down_w
        if width_frac < MIN_WIDTH_FRAC:
            continue
        center_y_frac = ys.mean() / down_h
        if center_y_frac < MIN_CENTER_Y_FRAC:
            continue
        height_px = max(1, y1 - y0)
        if (x1 - x0) / height_px < MIN_ASPECT:
            continue
        zones.append({
            'x': round(100 * x0 / down_w, 1), 'y': round(100 * y0 / down_h, 1),
            'w': round(100 * (x1 - x0) / down_w, 1), 'h': round(100 * (y1 - y0) / down_h, 1),
            '_area_frac': area_frac,
        })
    zones.sort(key=lambda z: -z['_area_frac'])
    return [{'x': z['x'], 'y': z['y'], 'w': z['w'], 'h': z['h']} for z in zones[:1]]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('dirs', nargs='+', help="Dossiers d'images à analyser")
    ap.add_argument('--out', required=True, help='Chemin du manifeste JSON à écrire')
    args = ap.parse_args()

    manifest = {}
    hits = 0
    files = []
    for d in args.dirs:
        files.extend(sorted(p for p in Path(d).rglob('*') if p.suffix.lower() in EXTS))

    for i, path in enumerate(files):
        zones = detect(path)
        if zones:
            manifest[path.stem] = zones[0]
            hits += 1
        if (i + 1) % 200 == 0:
            print(f'{i + 1}/{len(files)}…', file=sys.stderr)

    Path(args.out).write_text(json.dumps(manifest, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'{hits}/{len(files)} images avec une zone d\'eau → {args.out}')


if __name__ == '__main__':
    main()
