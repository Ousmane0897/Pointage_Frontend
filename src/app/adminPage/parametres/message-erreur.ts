import { HttpErrorResponse } from '@angular/common/http';

/**
 * Message d'un refus serveur pour les écrans Paramètres et accès (lot 1 / 1g). Le serveur est
 * seul juge : son message est affiché tel quel (403 `RESERVE_DIRECTION`, `AUTO_MODIFICATION`,
 * 409 `DERNIERE_DIRECTION`, `CONFLIT_VERSION`, 400 de validation…), à défaut un message générique.
 */
export function messageErreurServeur(e: HttpErrorResponse, defaut: string): string {
  const corps = e?.error as { message?: string; errors?: { message?: string }[] } | string | null;
  if (corps && typeof corps === 'object') {
    if (corps.message) return corps.message;
    const premier = corps.errors?.find(x => x.message)?.message;
    if (premier) return premier;
  }
  if (e?.status === 409) return 'Le compte a changé entre-temps. Rechargez la page et recommencez.';
  return defaut;
}
