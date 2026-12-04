// Chargement et validation de l'épilogue de Pataplouf (dernière intervention, fin de l'aventure).
import raw from '../../content/epilogue.yaml';
import { epilogue, type Epilogue } from './schema';

const parsed = epilogue.safeParse(raw);
if (!parsed.success) throw new Error(`Épilogue invalide : ${parsed.error.message}`);

export const EPILOGUE: Epilogue = parsed.data;
