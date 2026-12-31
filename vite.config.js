// Monta o site em dist/: copia app/ como está e compila as telas em React de telas/.
// Tela passada para React sai de app/ e entra em telas/ com o mesmo nome: o endereço não muda.
import { readdirSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const paginas = readdirSync(new URL('./telas', import.meta.url)).filter((f) => f.endsWith('.html'));

export default defineConfig({
  root: 'telas',
  base: './',
  publicDir: '../app',
  plugins: [react()],
  server: { port: 5500 },
  build: { outDir: '../dist', emptyOutDir: true, rollupOptions: { input: paginas.map((f) => `telas/${f}`) } },
});
