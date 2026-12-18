import { defineConfig } from '@playwright/test'
export default defineConfig({
 testDir: './tests/browser',
 workers: 1, timeout: 100000,
 use: { baseURL: 'http://127.0.0.1:4173', viewport: { width: 640, height: 400 }, launchOptions: {
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--disable-background-timer-throttling','--disable-renderer-backgrounding','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
 }},
 webServer: [{command:'npm run server',env:{DEADZONE_LEGACY_QA:'1'},url:'http://127.0.0.1:4100/health',reuseExistingServer:false}, { command: 'npm run dev -- --host 127.0.0.1 --port 4173 --strictPort',env:{VITE_DEADZONE_LEGACY_QA:'1'}, url: 'http://127.0.0.1:4173', reuseExistingServer: false }],
})
