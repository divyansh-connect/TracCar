import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const traccarTarget = env.VITE_TRACCAR_BASE_URL || 'http://localhost:8082';

  return {
    plugins: [react()],
    server: {
      proxy: {
        '/api': {
          target: traccarTarget,
          changeOrigin: true,
          secure: false,
          ws: true
        }
      }
    }
  };
});

