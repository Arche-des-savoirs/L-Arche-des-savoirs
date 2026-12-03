// Chargement et validation du prologue (récit d'« avant », montré une seule fois avant les avatars).
import raw from '../../content/prologue.yaml';
import { prologue, type Prologue } from './schema';

const parsed = prologue.safeParse(raw);
if (!parsed.success) throw new Error(`Prologue invalide : ${parsed.error.message}`);

export const PROLOGUE: Prologue = parsed.data;
