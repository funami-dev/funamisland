import { bindings, defineConfig, exports } from 'cf/config';
import * as entrypoint from './server/index.js' with { type: 'cf-worker' };

export default defineConfig({
  worker: {
    name: 'funamisland',
    entrypoint,
    compatibilityDate: '2026-12-17',
    assets: { runWorkerFirst: ['/api/*'] },
    env: {
      ISLANDS: bindings.durableObject({ worker: 'funamisland', exportName: 'Island' }),
      LIMIT: bindings.rateLimit({ namespace: '7301', simple: { limit: 30, period: 60 } }),
    },
    exports: { Island: exports.durableObject({ storage: 'sqlite' }) },
  },
});
