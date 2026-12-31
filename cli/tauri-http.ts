// Stands in for Tauri's HTTP plugin outside the app.
// Identify as ourselves: Scribd answers a browser User-Agent from Node with a bot challenge.
export const fetch = (url: string, init: RequestInit = {}) =>
  globalThis.fetch(url, { ...init, headers: { "User-Agent": "binder-cli", ...(init.headers as Record<string, string>) } });
