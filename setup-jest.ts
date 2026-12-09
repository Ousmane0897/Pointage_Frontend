// STOMP (sockjs-client) attend une variable `global`, comme src/polyfills.ts.
(window as unknown as { global: Window }).global = window;

// jsdom ne fournit pas crypto.randomUUID, que les navigateurs cibles exposent
// (PointageService l'utilise pour l'identifiant d'appareil).
import { randomUUID } from 'node:crypto';
if (typeof globalThis.crypto?.randomUUID !== 'function') {
  Object.defineProperty(globalThis.crypto, 'randomUUID', {
    value: randomUUID,
    configurable: true,
    writable: true,
  });
}

import { setupZoneTestEnv } from 'jest-preset-angular/setup-env/zone';

setupZoneTestEnv();
