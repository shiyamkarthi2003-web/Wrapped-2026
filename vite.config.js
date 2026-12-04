import { defineConfig } from 'vite';

const proxy = {
  '/api/freetouse': {
    target: 'https://api.freetouse.com',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/api\/freetouse/, ''),
  },
  '/api/audius': {
    target: 'https://api.audius.co',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/api\/audius/, ''),
  },
  '/api/deezer': {
    target: 'https://api.deezer.com',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/api\/deezer/, ''),
  },
  '/api/itunes': {
    target: 'https://itunes.apple.com',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/api\/itunes/, ''),
  },
};

export default defineConfig({
  server: { proxy },
  preview: { proxy },
});
