import { createRequire } from 'node:module'
import { pathToFileURL, fileURLToPath } from 'node:url'
import path from 'node:path'
import fs from 'node:fs/promises'
const here = path.dirname(fileURLToPath(import.meta.url))
const admin = path.resolve(here, '../../../admin')
const require = createRequire(path.join(admin, 'package.json'))
const { build } = await import(pathToFileURL(require.resolve('vite')))
const { default: tailwind } = await import(pathToFileURL(require.resolve('@tailwindcss/vite')))
const out = path.resolve(process.argv[2])
await build({
  configFile: false, root: admin, base: '/', publicDir: false,
  plugins: [tailwind()],
  resolve: { alias: [
    { find: '~', replacement: path.join(admin, 'inertia') },
    ...['react-dom','react','@tabler/icons-react'].map(name => ({ find: name, replacement: path.dirname(require.resolve(name + '/package.json')) })),
  ] },
  esbuild: { jsx: 'automatic' },
  build: { outDir: out, emptyOutDir: true, rollupOptions: {
    input: path.join(here, 'preview.tsx'),
    output: { entryFileNames: 'assets/preview.js', assetFileNames: 'assets/[name][extname]' }
  } }
})
const assets = await fs.readdir(path.join(out, 'assets'))
const css = assets.find(name => name.endsWith('.css'))
await fs.writeFile(path.join(out, 'index.html'),
  `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/${css}"></head><body><div id="root"></div><script type="module" src="/assets/preview.js"></script></body></html>`)

await fs.cp(path.join(admin, 'public/branding'), path.join(out, 'branding'), { recursive: true })
