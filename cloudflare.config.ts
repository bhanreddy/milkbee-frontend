import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'milkbee-frontend',
    entrypoint: './src/worker.js',
    compatibilityDate: '2026-11-28',
    workersDev: true,
    assets: {
      htmlHandling: 'none',
      runWorkerFirst: ['/', '/api', '/api/*'],
    },
    env: {
      ASSETS: bindings.assets(),
      CATALYST_ORIGIN: bindings.text('https://milkbee-api-50048226963.development.catalystappsail.in'),
    },
    observability: {
      enabled: true,
      redactQueryString: true,
      logs: { invocationLogs: false },
      traces: { enabled: true, headSamplingRate: 0.1 },
    },
  },
});
