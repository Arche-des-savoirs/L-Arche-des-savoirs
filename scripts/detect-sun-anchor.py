#!/usr/bin/env python3
"""Calcule l'ancre (x, y en % de l'image) du disque solaire pour les scènes de
lever/coucher de soleil retenues pour l'effet d'ambiance « soleil ».

Contrairement aux effets lueur/brume/eau (détection pixel pure sur tout le
corpus), le choix des SCÈNES concernées par l'effet soleil n'est PAS une
détection automatique : c'est une sélection narrative. Un scan mots-clés
(« pluie|neige|soleil|orage|averse|flocon ») sur les champs narratifs des
chapitres (decor/opening/closing/decision.scene — en excluant les QCM
d'espagnol, les répliques absurdes et les options de décision qui sont du
texte de menu, pas du récit) donne :
  - PLUIE et NEIGE : 0 occurrence réelle. Toutes les mentions sont des
    comparaisons figurées (« le sable glisse comme une neige qui fond »,
    « une pluie de sable gris », « comme un flocon de rien ») : aucune scène
    de précipitation n'est jamais réellement illustrée dans le corpus.
  - SOLEIL : 4 occurrences correspondent à de vraies scènes de lever/coucher
    de soleil (pas des figures de style) :
      ch02 j4 closing[3] — « le soleil couchant » (Nilo filant dans les Champs)
      ch05 j4 opening[0] — « au coucher du soleil » (montée de l'antenne)
      ch18 j2 opening[0] — « à l'aube... les premiers rayons du soleil »
      ch19 j3 closing[0] — « le soleil se coucha... un orange profond »
  (Un 5e match, ch05 j5 closing[5] « un pays où le soleil ne se levait plus
  jamais », est écarté : c'est une description légendaire du Royaume des
  Ombres, pas une scène de lever/coucher de soleil.)

Ces 4 scènes se trouvent avoir, en pratique, un disque solaire effectivement
peint dans l'image associée (vérifié visuellement) — l'ancre est donc calculée
ici par détection pixel classique (centroïde des pixels les plus lumineux
dans les 65% supérieurs de l'image, pour éviter les reflets sur l'eau/le sol),
exactement comme pour les points de lueur (glow) de la transition de fin de
chapitre.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image

# (chapitre, jour, segment, index) -> raison (pour traçabilité)
CURATED_SCENES = [
    (2, 4, "closing", 3, "soleil couchant, Nilo file dans les Champs"),
    (5, 4, "opening", 0, "coucher du soleil, montée de l'antenne"),
    (18, 2, "opening", 0, "aube, premiers rayons du soleil perçant la brume"),
    (19, 3, "closing", 0, "le soleil se coucha, ciel orange profond"),
]


def line_image_key(chapter: int, day: int, part: str, index: int) -> str:
    return f"ch{chapter}\x00j{day}\x00{part}\x00{index}"


def detect_sun_anchor(image_path: Path) -> dict:
    img = Image.open(image_path).convert("RGB")
    w, h = img.size
    arr = np.asarray(img).astype(np.float32) / 255.0
    lum = 0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]
    cut = int(h * 0.65)
    sub = lum[:cut]
    thresh = np.percentile(sub, 99.5)
    mask = sub >= thresh
    ys, xs = np.nonzero(mask)
    cx, cy = float(xs.mean()), float(ys.mean())
    return {"x": round(100 * cx / w, 1), "y": round(100 * cy / h, 1)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--manifest", default="src/content/imageManifest.json")
    ap.add_argument("--images", default="public/images/lignes")
    ap.add_argument("--out", default="src/content/sunManifest.json")
    args = ap.parse_args()

    manifest = json.loads(Path(args.manifest).read_text())
    images_dir = Path(args.images)
    out = {}
    for chapter, day, part, index, reason in CURATED_SCENES:
        key = line_image_key(chapter, day, part, index)
        image_hash = manifest.get(key)
        if not image_hash:
            print(f"! pas d'image pour ch{chapter:02d} j{day} {part}[{index}] ({reason})")
            continue
        image_path = images_dir / f"{image_hash}.webp"
        anchor = detect_sun_anchor(image_path)
        out[image_hash] = anchor
        print(f"ch{chapter:02d} j{day} {part}[{index}] -> {image_hash}  x={anchor['x']}%  y={anchor['y']}%  ({reason})")

    Path(args.out).write_text(json.dumps(out, indent=2, ensure_ascii=False, sort_keys=True) + "\n")
    print(f"\n{len(out)} ancres écrites dans {args.out}")


if __name__ == "__main__":
    main()
