import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
export default defineConfig({
  base: './',
  build: { rollupOptions: { input: {
    viewer: fileURLToPath(new URL('./index.html', import.meta.url)),
    room: fileURLToPath(new URL('./vfnr-room.html', import.meta.url)),
  } } },
});
