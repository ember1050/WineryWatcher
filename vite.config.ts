import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { basename } from 'node:path'
import { defineConfig, loadEnv, type Plugin } from 'vite'

const serviceWorkerSource = new URL('./src/service-worker.js', import.meta.url)

// A fingerprint of the sample winery's source: a demo a browser has kept is
// replaced once the sample changes, so new sample tanks and records show (#5).
const sampleVersion = createHash('sha256')
  .update(readFileSync(new URL('./src/storage/sampleData.ts', import.meta.url)))
  .digest('hex')
  .slice(0, 12)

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
        // Host config files such as _headers are read by the host, not served.
        .filter((file) => !file.fileName.startsWith('_'))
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

// The page may load code only from its own site and talk only to itself and
// the shared-winery backend, which limits what injected code could do with a
// signed-in member's session.
function contentSecurityPolicy(supabaseUrl: string | undefined) {
  const backend = supabaseUrl ? new URL(supabaseUrl).host : null
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${backend ? ` https://${backend} wss://${backend}` : ''}`,
    "manifest-src 'self'",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
}

// Adds the policy to the built page, so it also applies under `vite preview`,
// and writes _headers, which Cloudflare sends with every file. Only headers
// can stop other sites from framing the app.
function securityHeaders(supabaseUrl: string | undefined): Plugin {
  const policy = contentSecurityPolicy(supabaseUrl)
  return {
    name: 'winerywatcher-security-headers',
    apply: 'build',
    transformIndexHtml() {
      return [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
          injectTo: 'head-prepend',
        },
      ]
    },
    generateBundle() {
      const source = [
        '/*',
        `  Content-Security-Policy: ${policy}; frame-ancestors 'none'`,
        '  X-Content-Type-Options: nosniff',
        '  Referrer-Policy: no-referrer',
        '  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()',
        '  Strict-Transport-Security: max-age=31536000',
        '/index.html',
        '  Cache-Control: no-cache',
        '/sw.js',
        '  Cache-Control: no-cache',
        '/assets/*',
        '  Cache-Control: public, max-age=31536000, immutable',
        '',
      ].join('\n')
      this.emitFile({ type: 'asset', fileName: '_headers', source })
    },
  }
}

// https://vite.dev/config/
// A relative base lets the same build run at a domain root or in a subfolder.
// The app has no URL routes, so every page is served from the site root.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    base: './',
    define: { __SAMPLE_VERSION__: JSON.stringify(sampleVersion) },
    plugins: [react(), serviceWorker(), securityHeaders(env.VITE_SUPABASE_URL)],
    css: {
      // Readable class names such as Button_primary; module file names are unique.
      modules: {
        generateScopedName: (name: string, filename: string) =>
          `${basename(filename).replace(/\.module\.css(\?.*)?$/, '')}_${name}`,
      },
    },
  }
})
