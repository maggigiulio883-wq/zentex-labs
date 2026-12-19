import { defineConfig } from 'vite'

export default defineConfig({
  logLevel: 'warn',
  base: './',
  build: { chunkSizeWarningLimit: 1600, rolldownOptions: {
    onLog(level, log, handler) {
      if (log.code === 'MODULE_LEVEL_DIRECTIVE' && log.message.includes('lucide-react')) return
      handler(level, log)
    }
  }}
})
