import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  optimizeDeps: { exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'] },   // ffmpeg.wasm starts its own worker
  server: { proxy: { '/api': { target: 'http://localhost:5000', configure: p => p.on('error', () => {}) } } },   // no noisy errors when the API is not running
  build: { chunkSizeWarningLimit: 1500, rollupOptions: { output: { manualChunks: { react: ['react', 'react-dom', 'react-router-dom'], pdf: ['pdf-lib'] } } } },
});
