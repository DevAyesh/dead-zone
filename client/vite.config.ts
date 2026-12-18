import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
export default defineConfig({ root: fileURLToPath(new URL('.', import.meta.url)), server: { proxy: { '/socket.io': { target: 'http://127.0.0.1:4100', ws: true } }, fs: { allow: [fileURLToPath(new URL('..', import.meta.url))] } } })
