#!/usr/bin/env node
// Audit : repère les répliques dont l'image générée (src/content/imageManifest.json) ne
// correspond plus au texte ACTUEL du chapitre. La clé du manifeste est positionnelle
// (chapitre/jour/partie/index), mais le hash du fichier image est dérivé du TEXTE au moment de
// la génération (voir scripts/generate-images-lignes.mjs : hash = sha1(clé + texte)). Si le texte
// d'une réplique est modifié après coup sans relancer la génération pour ce chapitre, le manifeste
// continue de pointer vers l'image de l'ANCIEN texte à cette position : l'image affichée ne
// correspond plus à qui parle ou à ce qui se passe. C'est la cause probable du signalement de
// Hasina du 06/12 (images d'un personnage affichées pour le texte d'un autre).
//
// Usage : node scripts/audit-images-lignes.mjs

import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const CHAPTERS_DIR = join(ROOT, 'content', 'chapters');
const MANIFEST_PATH = join(ROOT, 'src', 'content', 'imageManifest.json');
const FINS_PATH = join(ROOT, 'content', 'fins.yaml');
const PROLOGUE_PATH = join(ROOT, 'content', 'prologue.yaml');

const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));

function hashOf(key, text) {
  return createHash('sha1').update(`${key}\u0000${text}`).digest('hex').slice(0, 16);
}

function manifestKey(chapter, dayN, part, index) {
  return `ch${chapter}\u0000j${dayN}\u0000${part}\u0000${index}`;
}
function manifestKeyFin(finId, part, index) {
  return `fin${finId}\u0000${part}\u0000${index}`;
}
function manifestKeyPrologue(index) {
  return `prologue\u0000${index}`;
}

const stale = [];
const ok = { present: 0, absent: 0 };

function check(key, text, context) {
  const recorded = manifest[key];
  if (!recorded) {
    ok.absent++;
    return;
  }
  ok.present++;
  const expected = hashOf(key, text);
  if (expected !== recorded) {
    stale.push({ key, context, text, recorded, expected });
  }
}

// Chapitres
const files = Array.from({ length: 30 }, (_, i) => `ch${String(i + 1).padStart(2, '0')}.yaml`);
for (const file of files) {
  const path = join(CHAPTERS_DIR, file);
  if (!existsSync(path)) continue;
  const chapter = parse(readFileSync(path, 'utf8'));
  const n = chapter.n ?? Number(file.match(/\d+/)[0]);
  for (const day of chapter.days ?? []) {
    for (const part of ['opening', 'closing']) {
      (day[part] ?? []).forEach((l, i) => {
        check(manifestKey(n, day.n, part, i), l.text, `ch${n} j${day.n} ${part}#${i} (${l.who})`);
      });
    }
  }
  if (chapter.decision) {
    for (const k of ['A', 'B', 'C']) {
      const opt = chapter.decision.options?.[k];
      if (!opt) continue;
      check(manifestKey(n, 'decision', `decision-${k}`, 0), opt.scene, `ch${n} decision-${k}#0 (narrateur)`);
      check(manifestKey(n, 'decision', `decision-${k}`, 1), opt.line.text, `ch${n} decision-${k}#1 (${opt.line.who})`);
    }
  }
}

// Fins
if (existsSync(FINS_PATH)) {
  const fins = parse(readFileSync(FINS_PATH, 'utf8'));
  for (const fin of fins.fins ?? fins) {
    const id = fin.id;
    (fin.opening ?? []).forEach((l, i) => check(manifestKeyFin(id, 'opening', i), l.text, `fin${id} opening#${i} (${l.who})`));
    (fin.closing ?? []).forEach((l, i) => check(manifestKeyFin(id, 'closing', i), l.text, `fin${id} closing#${i} (${l.who})`));
  }
}

// Prologue
if (existsSync(PROLOGUE_PATH)) {
  const prologue = parse(readFileSync(PROLOGUE_PATH, 'utf8'));
  (prologue.lines ?? []).forEach((l, i) => check(manifestKeyPrologue(i), l.text, `prologue#${i} (${l.who})`));
}

console.log(`Entrées manifeste vérifiées : ${ok.present} présentes, ${ok.absent} absentes (repli illustration de chapitre, normal).`);
console.log(`Entrées PÉRIMÉES (texte actuel ≠ texte ayant servi à générer l'image affichée) : ${stale.length}\n`);
for (const s of stale) {
  console.log(`  ✗ ${s.context}`);
  console.log(`      texte actuel : « ${s.text.slice(0, 90)}${s.text.length > 90 ? '…' : ''} »`);
  console.log(`      image affichée générée pour un AUTRE texte (hash ${s.recorded} ≠ attendu ${s.expected})\n`);
}
if (stale.length) process.exitCode = 1;
