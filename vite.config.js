// Monta o site em dist/: copia app/ como está e compila as telas em React de telas/.
// Tela passada para React sai de app/ e entra em telas/ com o mesmo nome: o endereço não muda.
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const telas = fileURLToPath(new URL('./telas/', import.meta.url));
const paginas = readdirSync(telas).filter((f) => f.endsWith('.html')).map((f) => telas + f);

export default defineConfig({
  root: telas,
  base: './',
  publicDir: '../app',
  plugins: [react()],
  server: { port: 5500 },
  build: { outDir: '../dist', emptyOutDir: true, cssMinify: false, rollupOptions: { input: paginas } },
});
