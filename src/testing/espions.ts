/**
 * Espions de test sous Jest : équivalent typé de `jasmine.createSpyObj`,
 * introduit au passage de Karma à Jest (sous-branche 1g).
 *
 * `creerEspion<MonService>('MonService', ['charger', 'enregistrer'])` renvoie un
 * objet dont chaque méthode citée est un `jest.fn()` ; les propriétés
 * facultatives sont recopiées telles quelles, comme le troisième argument de
 * `jasmine.createSpyObj`.
 */
export function creerEspion<T>(
  _nom: string,
  methodes: readonly (keyof T & string)[] | readonly string[],
  proprietes?: Partial<Record<keyof T & string, unknown>> | Record<string, unknown>,
): jest.Mocked<T> {
  const espion: Record<string, unknown> = {};
  for (const methode of methodes) {
    espion[methode] = jest.fn();
  }
  if (proprietes) {
    Object.assign(espion, proprietes);
  }
  return espion as unknown as jest.Mocked<T>;
}
