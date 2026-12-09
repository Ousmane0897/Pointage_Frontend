/**
 * Configuration de `npm run test:ci` : toutes les suites sauf celles qui sont
 * cassées depuis avant la refonte (liste reprise de l'ancienne configuration
 * Karma « ci », dette suivie dans docs/refonte/outillage.md §6 du backend).
 */
const base = require('./jest.config');

module.exports = {
  ...base,
  testPathIgnorePatterns: [
    '/node_modules/',
    '<rootDir>/src/app/adminPage/admin/admin.component.spec.ts',
    '<rootDir>/src/app/shared/confirm-dialog/confirm-dialog.component.spec.ts',
    '<rootDir>/src/app/adminPage/header/header.component.spec.ts',
    '<rootDir>/src/app/services/websocket.service.spec.ts',
  ],
};
