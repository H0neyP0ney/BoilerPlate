import { defineConfig } from 'vite';
import { devSave } from './dev-save';

export default defineConfig(({ mode }) => ({
  // Chemins relatifs : Poki et CrazyGames servent le build depuis un sous-dossier de leur CDN.
  base: './',
  // Dev uniquement : bouton « Save » des vues de dev (réécrit les valeurs par défaut dans le code source).
  plugins: [devSave()],
  server: { host: true, port: Number(process.env.PORT) || 5173 }, // PORT : port assigné par l'aperçu de Claude (sinon 5173)
  build: {
    // un dossier par éditeur (le mode choisit `.env.<mode>` : VITE_PUBLISHER et VITE_SDK_URL, voir docs/PUBLISHERS.md)
    outDir: mode === 'crazygames' ? 'dist-crazygames' : 'dist',
    target: 'es2020',
    assetsInlineLimit: 0,
    sourcemap: false,
    reportCompressedSize: true,
    chunkSizeWarningLimit: 2000,
  },
}));
