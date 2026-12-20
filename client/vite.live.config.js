// Builds the live Claude link: one self-contained page, with the server
// replaced by src/live/liveApi.js.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  plugins: [react(), viteSingleFile()],
  define: { 'import.meta.env.VITE_LIVE': JSON.stringify('1') },
  resolve: { alias: [{ find: /^(\.\.?\/)+api$/, replacement: fileURLToPath(new URL('./src/live/liveApi.js', import.meta.url)) }] },
  publicDir: false,
  build: { outDir: 'live-dist', emptyOutDir: true, rollupOptions: { input: 'live.html' } },
});
