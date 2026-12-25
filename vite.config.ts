import { defineConfig } from 'vite';

// Addresses are relative, so the built files work inside Electron and on any static host.
export default defineConfig({ base: './', server: { port: 5200, strictPort: true }, build: { target: 'esnext', outDir: 'dist' } });
