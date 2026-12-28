import { APIRequestContext, expect, Response } from '@playwright/test';
import { URL_BACKEND } from '../outils/outils';

/**
 * Outils des parcours de fichiers (lot 1 / 1i) : contenus construits en mémoire (aucun fichier du
 * dépôt), jeton d'un compte pour les appels d'API directs.
 */

/** PDF minimal reconnu par sa signature (`%PDF-`), lisible par Chromium. */
export function pdf(texte: string): Buffer {
  const flux = `BT /F1 18 Tf 72 720 Td (${texte.replace(/[()\\]/g, '')}) Tj ET`;
  const objets = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(flux, 'latin1')} >>\nstream\n${flux}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let corps = '%PDF-1.4\n';
  const positions: number[] = [];
  objets.forEach((o, i) => {
    positions.push(Buffer.byteLength(corps, 'latin1'));
    corps += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(corps, 'latin1');
  corps += `xref\n0 ${objets.length + 1}\n0000000000 65535 f \n`;
  positions.forEach(p => { corps += `${String(p).padStart(10, '0')} 00000 n \n`; });
  corps += `trailer\n<< /Size ${objets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(corps, 'latin1');
}

/** Image PNG de 1 × 1 pixel. */
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

/** Fichier pour `setInputFiles`. */
export function fichier(name: string, mimeType: string, buffer: Buffer): { name: string; mimeType: string; buffer: Buffer } {
  return { name, mimeType, buffer };
}

/** Jeton d'accès d'un compte d'essai, pour vérifier une réponse du serveur sans passer par l'écran. */
export async function jeton(request: APIRequestContext, compte: { email: string; motDePasse: string }): Promise<string> {
  const reponse = await request.post(`${URL_BACKEND}/api/login`, { data: { email: compte.email, password: compte.motDePasse } });
  expect(reponse.status(), `connexion de ${compte.email}`).toBe(200);
  return ((await reponse.json()) as { token: string }).token;
}

/**
 * Réponse au dépôt d'une pièce (`POST /api/fichiers`). Le client généré envoie le propriétaire et la
 * catégorie en paramètres (`?proprietaireType=…&categorie=…`) : seul le chemin est comparé.
 */
export function estDepot(r: Response): boolean {
  return r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/fichiers';
}
