import { defineConfig } from 'vite';
import { platform } from './scripts/vite-platform';

export default defineConfig({
  base: './',
  plugins: [platform()], // the game's name and offline play
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        // the 3D engine changes rarely: in files of its own an update of the
        // game doesn't download it again. The core draws the title's textures;
        // the renderer comes with the game (app.ts loads main.ts later).
        manualChunks: (id) => (id.endsWith('/three.core.js') ? 'three-core' : id.endsWith('/three.module.js') ? 'three-renderer' : undefined),
      },
    },
  },
  // `npm run dev` + `npm run server:only`: the dev page talks to the local
  // multiplayer server through the same paths the built client uses
  server: {
    open: false,
    proxy: {
      '/ws': { target: 'ws://localhost:8080', ws: true },
      '^/(worlds|status|name|signin|signout|me|join|create|edit|delete|restore)(\\?|$)': 'http://localhost:8080',
    },
  },
  // Tone.js is imported lazily (AudioSamples.ts) through deep paths; pre-bundle
  // them up front so the dev server doesn't reload the page when music starts
  optimizeDeps: {
    include: [
      'tone/build/esm/core/Global.js',
      'tone/build/esm/instrument/Sampler.js',
      'tone/build/esm/core/context/ToneAudioBuffer.js',
    ],
  },
});
