/**
 * Tests unitaires du front sous Jest (jest-preset-angular), depuis la sous-branche 1g.
 * `npm test` joue toutes les suites ; `npm run test:ci` utilise jest.ci.config.js.
 */
module.exports = {
  preset: 'jest-preset-angular',
  setupFilesAfterEnv: ['<rootDir>/setup-jest.ts'],
  testEnvironment: 'jsdom',
  roots: ['<rootDir>/src'],
  testMatch: ['**/*.spec.ts'],
  moduleFileExtensions: ['ts', 'html', 'js', 'json', 'mjs'],
  transform: {
    '^.+\.(ts|js|mjs|html|svg)$': [
      'jest-preset-angular',
      { tsconfig: '<rootDir>/tsconfig.spec.json', stringifyContentPathRegex: '\.(html|svg)$' },
    ],
  },
  transformIgnorePatterns: ['node_modules/(?!.*\.mjs$)'],
};
