import { defineConfig } from 'vite';
import pkg from './package.json';

export default defineConfig({
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0,
  },
  plugins: [
    {
      // /version.json: the released version, read by the Android APK updater and the menu's update badge
      // (served from Vercel with CORS, so the apps never hit GitHub's rate-limited REST API).
      name: 'emit-version-json',
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'version.json',
          source: JSON.stringify({ version: pkg.version }),
        });
      },
    },
  ],
});
