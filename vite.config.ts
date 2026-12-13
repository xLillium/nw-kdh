import { defineConfig } from 'vite';

export default defineConfig(({mode}) => ({
  base: './',
  resolve: {
    alias: [{ find: /^three$/, replacement: 'three/webgpu' }],
  },
  server: {
    host: '127.0.0.1',
    port: 5188,
    strictPort: true,
    watch: {
      ignored: ['**/artifacts/**', '**/test-results/**', '**/playwright-report/**'],
    },
  },
  preview: {
    host: '127.0.0.1',
    port: 4188,
    strictPort: true,
  },
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 1400,
    ...(mode==='portable'?{
      outDir:'artifacts/portable-build',
      modulePreload:false,
      rolldownOptions:{output:{codeSplitting:false}}
    }:{}),
    // The deterministic lab is opt-in. Nothing in tests/ ships in the game.
    ...(mode==='profile'?{
      outDir:'artifacts/profile-build',
      rolldownOptions:{input:{game:'index.html',lab:'tests/lab.html'}}
    }:{}),
  },
}));
