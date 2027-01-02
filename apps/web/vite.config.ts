import fs from 'node:fs'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { loadEnv, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/**
 * Builds the Content-Security-Policy for the production page. Scripts may only come from the
 * site itself (no inline scripts, no eval). The few relaxations are explained:
 *  - style-src allows inline styles: React, Radix, Recharts and the code editor set style
 *    attributes and inject style elements, and these cannot carry a nonce.
 *  - fonts come from Google Fonts, the only third-party origin.
 *  - worker-src allows blob: for the code editor's worker.
 *  - script-src allows 'wasm-unsafe-eval' so the browser may compile the WebAssembly of the camera check
 *    (MediaPipe). It allows WebAssembly only, not eval() or new Function().
 *  - connect-src allows the API origin when it is not the same site (VITE_API_URL).
 * frame-ancestors cannot be set from a meta tag, so the host must send it as a response header.
 */
function contentSecurityPolicy(apiOrigin: string): string {
  return [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data:",
    `connect-src 'self' ${apiOrigin}`.trim(),
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
}

/** Adds the policy to the built index.html only. The dev server needs inline scripts for HMR. */
function cspPlugin(apiOrigin: string): Plugin {
  return {
    name: 'placewise-csp',
    apply: 'build',
    transformIndexHtml(html) {
      const tag = `<meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy(apiOrigin)}" />`
      return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    ${tag}`)
    },
  }
}

/**
 * The camera check of strict tests runs MediaPipe's face detector in the browser. Its WebAssembly files are
 * served from this site, not a CDN: by the dev server while developing and copied into the build. The
 * model itself is in public/mediapipe.
 */
function mediapipePlugin(): Plugin {
  const dir = path.resolve(import.meta.dirname, 'node_modules/@mediapipe/tasks-vision/wasm')
  const files = [
    'vision_wasm_internal.js',
    'vision_wasm_internal.wasm',
    'vision_wasm_module_internal.js',
    'vision_wasm_module_internal.wasm',
  ]
  return {
    name: 'placewise-mediapipe',
    configureServer(server) {
      server.middlewares.use('/mediapipe/wasm', (req, res, next) => {
        const name = path.basename((req.url ?? '').split('?')[0] ?? '')
        if (!files.includes(name)) return next()
        res.setHeader(
          'Content-Type',
          name.endsWith('.wasm') ? 'application/wasm' : 'text/javascript',
        )
        fs.createReadStream(path.join(dir, name)).pipe(res)
      })
    },
    generateBundle() {
      for (const name of files) {
        this.emitFile({
          type: 'asset',
          fileName: `mediapipe/wasm/${name}`,
          source: fs.readFileSync(path.join(dir, name)),
        })
      }
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    plugins: [react(), tailwindcss(), mediapipePlugin(), cspPlugin(env.VITE_API_URL ?? '')],
    resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
    server: {
      port: 5173,
      // Same-origin API access in dev: the refresh cookie and CORS need no special handling.
      // The end-to-end tests point this at their own API with API_PROXY.
      proxy: { '/api': process.env.API_PROXY ?? 'http://localhost:8080' },
    },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./src/test/setup.ts'],
      css: false,
      testTimeout: 20_000,
      exclude: ['e2e/**', 'e2e-csp/**', 'node_modules/**'],
    },
  }
})
