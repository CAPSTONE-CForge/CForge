import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { fileURLToPath } from 'node:url'

// SINGLE=1 builds one self-contained HTML file (used for the shareable demo link).
const single = process.env.SINGLE === '1'

export default defineConfig({
  plugins: single ? [react(), viteSingleFile()] : [react()],
  build: {
    rollupOptions: {
      input: single
        ? fileURLToPath(new URL('./index.html', import.meta.url))
        : {
            student: fileURLToPath(new URL('./index.html', import.meta.url)),
            admin: fileURLToPath(new URL('./admin.html', import.meta.url)),
          },
    },
  },
})
