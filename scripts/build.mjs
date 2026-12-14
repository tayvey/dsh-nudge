import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'

const { name, version } = JSON.parse(await readFile('package.json', 'utf8'))

await build({
  entryPoints: ['src/index.ts', 'src/monitor.ts', 'src/settings.ts', 'src/feed.ts'],
  outdir: 'lib',
  platform: 'node',
  format: 'esm',
  target: 'node22',
})

// dsh executes the factory on demand and supplies its own shared React instance.
await build({
  entryPoints: ['src/client.tsx'],
  outfile: 'lib/client.js',
  bundle: true,
  platform: 'browser',
  target: 'es2022',
  format: 'cjs',
  external: ['react'],
  define: { __PLUGIN_VERSION__: JSON.stringify(version) },
  banner: { js: 'window.__ModuleLoader__.load({ id: ' + JSON.stringify(name) +
    ', factory: (require) => { var module = { exports: {} }; var exports = module.exports;' },
  footer: { js: 'return module.exports; } });' },
})
