import { bindings, defineConfig } from 'cf/config';

export default defineConfig(({ mode }) => ({
  worker: {
    name: 'milkbee-frontend',
    entrypoint: './cloudflare/worker.mjs',
    compatibilityDate: '2026-11-28',
    workersDev: true,
    assets: {
      htmlHandling: 'none',
      notFoundHandling: 'none',
      runWorkerFirst: ['/', '/api', '/api/*', '/privacy', '/delete-account', '/delete-data', '/support', '/terms'],
    },
    env: {
      ASSETS: bindings.assets(),
      CATALYST_ORIGIN: bindings.text(mode === 'development'
        ? 'http://127.0.0.1:5001'
        : 'https://milkbee-api-50048226963.development.catalystappsail.in'),
    },
    observability: {
      enabled: true,
      redactQueryString: true,
      logs: { invocationLogs: false },
      traces: { enabled: true, headSamplingRate: 0.1 },
    },
  },
}));
