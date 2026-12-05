#!/usr/bin/env python3
"""Détection de zones de brume/fumée en arrière-plan sur les illustrations du jeu,
pour l'animation d'ambiance « brume ». Demande explicite de Hasina : détection
poussée sur l'ensemble des images mais avec un seuil très conservateur (zone
large + haut de l'image + éloignée de tout visage détecté), avec revue par
planche-contact avant application — ce script implémente exactement ce seuil.

Méthode : seuils relatifs par image (35e centile de saturation ET de contraste
local, car un seuil absolu ne convenait pas à ce style d'illustration), fermeture
puis ouverture morphologique pour nettoyer le masque, exclusion de toute zone
proche d'un visage (détection Haar OpenCV + enveloppe corporelle généreuse :
largeur ×3,2, hauteur ×9 autour du visage), puis filtres conservateurs
supplémentaires : zone ≥ 5 % de l'image, dans le tiers supérieur du cadre, à une
marge réelle (≥ 8 % de la largeur) de tout visage détecté. Au plus une zone par
image.

Usage :
    python3 scripts/detect-fog.py --out src/content/fogManifest.json \
        public/images/lignes

Dépendances : pillow, numpy, scipy, opencv-python (pip install pillow numpy scipy opencv-python).
Le classifieur Haar est cherché via cv2.data.haarcascades ; si absent (install
allégée d'opencv-python), le télécharger une fois avec :
    curl -o /tmp/haarcascade_frontalface_default.xml \
        https://raw.githubusercontent.com/opencv/opencv/4.x/data/haarcascades/haarcascade_frontalface_default.xml
et passer --cascade /tmp/haarcascade_frontalface_default.xml.

Outil de développement hors-ligne : ne tourne jamais en jeu (app offline-first,
cf. CLAUDE.md), seul le JSON généré est utilisé en production.
"""
import argparse
import json
import sys
from pathlib import Path

from PIL import Image
import numpy as np
import cv2
from scipy import ndimage

EXTS = {'.webp', '.png', '.jpg', '.jpeg'}


def _faces_down(path, down_w, cascade):
    """Boîtes de visages en coordonnées de la grille sous-échantillonnée, plus un
    masque d'enveloppe corporelle généreux (style illustration ici : personnages
    en pied, donc un visage détecté est étendu largement en dessous/autour :
    torse, cape, jambes)."""
    bgr = cv2.imread(str(path))
    h0, w0 = bgr.shape[:2]
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    faces = cascade.detectMultiScale(gray, scaleFactor=1.08, minNeighbors=5,
                                      minSize=(int(w0 * 0.03), int(w0 * 0.03)))
    down_h = int(down_w * h0 / w0)
    fg = np.zeros((down_h, down_w), dtype=bool)
    boxes = []
    for (x, y, w, h) in faces:
        cx, cy = x + w / 2, y + h / 2
        bw, bh = w * 3.2, h * 9.0
        bx0, by0 = (cx - bw / 2) / w0 * down_w, (cy - h * 0.8) / h0 * down_h
        bx1, by1 = (cx + bw / 2) / w0 * down_w, (cy + bh - h * 0.8) / h0 * down_h
        x0, x1 = max(0, int(bx0)), min(down_w, int(bx1))
        y0, y1 = max(0, int(by0)), min(down_h, int(by1))
        fg[y0:y1, x0:x1] = True
        boxes.append((x / w0 * down_w, y / h0 * down_h, (x + w) / w0 * down_w, (y + h) / h0 * down_h))
    return fg, boxes, down_h


def _box_distance(ax0, ay0, ax1, ay1, bx0, by0, bx1, by1):
    dx = max(bx0 - ax1, ax0 - bx1, 0)
    dy = max(by0 - ay1, ay0 - by1, 0)
    return (dx * dx + dy * dy) ** 0.5


def detect(path, cascade, min_area_frac=0.05, max_area_frac=0.4,
           face_margin_frac=0.08, max_zone_top_frac=0.35):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    down_w = 160
    small = im.resize((down_w, max(1, int(down_w * h / w))))
    arr = np.asarray(small).astype(np.float32) / 255.0
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    maxc, minc = np.max(arr, axis=2), np.min(arr, axis=2)
    sat = np.where(maxc > 0, (maxc - minc) / (maxc + 1e-6), 0)
    lum = 0.2126 * r + 0.7152 * g + 0.0722 * b

    win = 5
    mean = ndimage.uniform_filter(lum, size=win)
    mean_sq = ndimage.uniform_filter(lum * lum, size=win)
    local_std = np.sqrt(np.clip(mean_sq - mean * mean, 0, None))

    sat_cut = np.percentile(sat, 35)
    std_cut = np.percentile(local_std, 35)
    mask = (sat <= sat_cut) & (local_std <= std_cut) & (lum > 0.3) & (lum < 0.9)

    fg, face_boxes, down_h = _faces_down(path, down_w=small.width, cascade=cascade)
    mask = mask & ~fg
    mask = ndimage.binary_closing(mask, structure=np.ones((5, 5)))
    mask = ndimage.binary_opening(mask, structure=np.ones((3, 3)))

    labeled, n = ndimage.label(mask)
    total_px = mask.size
    margin_px = face_margin_frac * small.width
    zones = []
    for i in range(1, n + 1):
        ys, xs = np.where(labeled == i)
        area_frac = len(xs) / total_px
        if area_frac < min_area_frac or area_frac > max_area_frac:
            continue
        x0, x1 = xs.min(), xs.max()
        y0, y1 = ys.min(), ys.max()
        if y0 > max_zone_top_frac * down_h:
            continue
        if any(_box_distance(x0, y0, x1, y1, *fb) < margin_px for fb in face_boxes):
            continue
        zones.append({
            'x': round(100 * x0 / small.width, 1), 'y': round(100 * y0 / small.height, 1),
            'w': round(100 * (x1 - x0) / small.width, 1), 'h': round(100 * (y1 - y0) / small.height, 1),
            '_area_frac': area_frac,
        })
    zones.sort(key=lambda z: -z['_area_frac'])
    return [{'x': z['x'], 'y': z['y'], 'w': z['w'], 'h': z['h']} for z in zones[:1]]


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('dirs', nargs='+', help='Dossiers d\'images à analyser')
    ap.add_argument('--out', required=True, help='Chemin du manifeste JSON à écrire')
    ap.add_argument('--cascade', default=None, help='Chemin du XML Haar (défaut : cv2.data.haarcascades)')
    args = ap.parse_args()

    cascade_path = args.cascade or (cv2.data.haarcascades + 'haarcascade_frontalface_default.xml')
    if not Path(cascade_path).exists():
        sys.exit(f"Classifieur Haar introuvable à {cascade_path} — voir --cascade dans l'aide du script")
    cascade = cv2.CascadeClassifier(cascade_path)

    manifest = {}
    hits = 0
    files = []
    for d in args.dirs:
        files.extend(sorted(p for p in Path(d).rglob('*') if p.suffix.lower() in EXTS))

    for i, path in enumerate(files):
        zones = detect(path, cascade)
        if zones:
            manifest[path.stem] = zones[0]
            hits += 1
        if (i + 1) % 200 == 0:
            print(f'{i + 1}/{len(files)}…', file=sys.stderr)

    Path(args.out).write_text(json.dumps(manifest, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'{hits}/{len(files)} images avec une zone de brume → {args.out}')


if __name__ == '__main__':
    main()
