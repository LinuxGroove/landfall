import { defineConfig } from 'vite';
// Relative base so the built files load from file:// inside Electron and from any static host.
export default defineConfig({ base: './', build: { target: 'es2022', outDir: 'dist' } });
