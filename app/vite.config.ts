import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

const p = (caminho: string) => fileURLToPath(new URL(caminho, import.meta.url));

export default defineConfig({
  plugins: [react()],
  // caminho relativo: o build serve tanto de subpasta (GitHub Pages) quanto de
  // file:// dentro da casca Android, sem reconfigurar nada.
  base: './',
  resolve: {
    alias: {
      '@nucleo': p('./src/nucleo'),
      '@dados': p('./src/dados'),
      '@ui': p('./src/ui'),
      '@telas': p('./src/telas'),
      '@estado': p('./src/estado'),
      '@servicos': p('./src/servicos'),
    },
  },
  server: {
    // a porta 8099 é disputada nesta máquina; 5183 é livre.
    port: 5183,
    strictPort: false,
  },
  build: {
    target: 'es2022',
    sourcemap: true,
  },
  test: {
    globals: true,
    environment: 'node', // o núcleo é puro: não precisa de DOM pra ser testado
    include: ['src/testes/**/*.test.ts'],
  },
});
