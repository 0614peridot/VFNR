import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
export default defineConfig({
  base: './',
  resolve: { alias: [
    { find: /^three$/, replacement: fileURLToPath(new URL('./node_modules/three/build/three.module.js', import.meta.url)) },
    { find: /^three\/addons\//, replacement: fileURLToPath(new URL('./node_modules/three/examples/jsm/', import.meta.url)) },
  ] },
  build: { rollupOptions: { input: {
    viewer: fileURLToPath(new URL('./index.html', import.meta.url)),
    room: fileURLToPath(new URL('./vfnr-room.html', import.meta.url)),
  } } },
});
