import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

// HTTPS is required for WebXR on a headset. Open the "Network" URL Vite prints
// from Quest Browser or Android XR Chrome on the same Wi-Fi.
export default defineConfig({
  plugins: [basicSsl()],
  server: { host: true },
});
