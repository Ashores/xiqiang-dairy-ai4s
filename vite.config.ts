import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { localAgentPlugin } from './local-agent.mjs'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig({
  base: './',
  plugins: [react(), localAgentPlugin(), viteSingleFile()],
  build: { chunkSizeWarningLimit: 4300, reportCompressedSize: true },
})
