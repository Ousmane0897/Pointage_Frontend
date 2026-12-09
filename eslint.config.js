// @ts-check
const eslint = require("@eslint/js");
const tseslint = require("typescript-eslint");
const angular = require("angular-eslint");

/**
 * ESLint (angular-eslint), mis en place par la sous-branche refonte/v3-outillage.
 *
 * - `npm run lint` : tout le code, toutes les règles en AVERTISSEMENT (l'existant n'est pas
 *   bloqué) ; seule une erreur d'analyse fait échouer.
 * - `npm run lint:modifies` : fichiers modifiés depuis refonte/v3, règles à leur vraie
 *   sévérité (ESLINT_STRICT=1) et --max-warnings 0 : un fichier touché doit être propre.
 * Voir docs/tests/e2e.md et docs/refonte/outillage.md (backend).
 */
const strict = process.env.ESLINT_STRICT === '1';

/** Rabaisse toute règle « error » en « warn », hors mode strict. */
function avertissementsSeulement(configs) {
  if (strict) return configs;
  return configs.map(cfg => {
    if (!cfg.rules) return cfg;
    const rules = {};
    for (const [nom, valeur] of Object.entries(cfg.rules)) {
      const [niveau, ...options] = Array.isArray(valeur) ? valeur : [valeur];
      rules[nom] = niveau === 'error' || niveau === 2 ? ['warn', ...options] : valeur;
    }
    return { ...cfg, rules };
  });
}

module.exports = avertissementsSeulement(tseslint.config(
  {
    // Sorties de build, rapports et artefacts : jamais analysés.
    // src/app/api : client généré par ng-openapi-gen (1g), jamais modifié à la main.
    ignores: ['dist/**', '.angular/**', 'coverage/**', 'e2e-resultats/**', 'src/app/api/**'],
  },
  {
    files: ["**/*.ts"],
    extends: [
      eslint.configs.recommended,
      ...tseslint.configs.recommended,
      ...tseslint.configs.stylistic,
      ...angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
    rules: {
      "@angular-eslint/directive-selector": [
        "error",
        {
          type: "attribute",
          prefix: "app",
          style: "camelCase",
        },
      ],
      "@angular-eslint/component-selector": [
        "error",
        {
          type: "element",
          prefix: "app",
          style: "kebab-case",
        },
      ],
    },
  },
  {
    files: ["**/*.html"],
    extends: [
      ...angular.configs.templateRecommended,
      ...angular.configs.templateAccessibility,
    ],
    rules: {},
  }
));
