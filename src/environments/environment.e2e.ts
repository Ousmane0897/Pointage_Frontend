// Essais de bout en bout (Playwright, npm run e2e) : backend du profil Spring « e2e » sur le port
// dédié 8089, base cleanic_e2e. Le front e2e est servi sur http://127.0.0.1:4300, origine déjà
// autorisée par le CORS du backend (motif http://127.0.0.1:*). Voir docs/tests/e2e.md.
export const environment = {
  production: false,
  apiUrl: 'http://localhost:8089/api',
  wsUrl: 'http://localhost:8089/ws',
  googleMapsApiKey: ''
};
