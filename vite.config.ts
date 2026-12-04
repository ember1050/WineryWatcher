import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const serviceWorkerSource = new URL('./src/service-worker.js', import.meta.url)

// Emits sw.js with a version derived from the build output, so every deploy
// that changes the app installs a new worker and clears the previous cache.
function serviceWorker(): Plugin {
  return {
    name: 'winerywatcher-service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const template = readFileSync(serviceWorkerSource, 'utf8')
      const files = Object.values(bundle)
        .filter((file) => !file.fileName.endsWith('.map'))
        .sort((a, b) => a.fileName.localeCompare(b.fileName))

      const hash = createHash('sha256').update(template)
      for (const file of files) {
        hash.update(file.fileName)
        hash.update(file.type === 'chunk' ? file.code : file.source)
      }

      const assets = files
        .map((file) => file.fileName)
        .filter((fileName) => fileName !== 'index.html')
      const source = template
        .replace("'__SW_VERSION__'", JSON.stringify(hash.digest('hex').slice(0, 12)))
        .replace("'__SW_BUILD_ASSETS__'", JSON.stringify(assets))

      if (source.includes('__SW_')) {
        this.error('Service worker placeholders were not replaced.')
      }
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

// https://vite.dev/config/
// A relative base lets the same build run at a domain root or in a subfolder
// such as GitHub Pages' /<repository>/. The app has no URL routes, so every
// page is served from the site root.
export default defineConfig({
  base: './',
  plugins: [react(), serviceWorker()],
})
