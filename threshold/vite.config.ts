import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';

// Relative base path works for GitHub Pages project sites (/<repo>/) and any static host.
// Routing uses HashRouter, so /#/interface never returns a server 404 on refresh.
//
// `vite build --mode single-font` swaps Pretendard's ~90 dynamic-subset files for its
// single variable file — used only for previews that limit the number of files.
export default defineConfig(({ mode }) => ({
  // Absolute on GitHub Pages (BASE_PATH=/sensor/threshold/) so both pages resolve /assets the same way.
  base: process.env.BASE_PATH || './',
  plugins: [react()],
  resolve: {
    alias:
      mode === 'single-font'
        ? [{ find: 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css', replacement: 'pretendard/dist/web/variable/pretendardvariable.css' }]
        : [],
  },
  build: {
    ...(mode === 'single-font' ? { outDir: 'dist-preview', assetsInlineLimit: 0 } : {}),
    // Two entries: the Overview (/) and the standalone mobile Interface (/interface/)
    rollupOptions: { input: { main: resolve(__dirname, 'index.html'), interface: resolve(__dirname, 'interface/index.html') } },
  },
}));
