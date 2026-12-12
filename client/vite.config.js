import { fileURLToPath, URL } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Where the Express + Socket.io server runs during development
  const apiTarget = env.VITE_DEV_API_PROXY || 'http://localhost:5000';

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      // "@/components/ui/button" instead of "../../components/ui/button"
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      port: 5173,
      // In development the browser talks to Vite only; Vite forwards API calls and the WebSocket
      proxy: {
        '/api': { target: apiTarget, changeOrigin: true },
        '/uploads': { target: apiTarget, changeOrigin: true },
        '/socket.io': { target: apiTarget, changeOrigin: true, ws: true },
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/@mui') || id.includes('node_modules/@emotion')) return 'mui';
            if (id.includes('node_modules/react-dom') || id.includes('node_modules/react-router')) return 'react';
            if (id.includes('node_modules/socket.io') || id.includes('node_modules/engine.io')) return 'socket';
            return undefined;
          },
        },
      },
    },
  };
});
