import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';

/**
 * Generates an immutable precache manifest inside dist/sw.js at build time so
 * hashed JS/CSS chunks and optimized WebP table images work offline with zero external deps.
 */
function tcnServiceWorkerPrecachePlugin(): Plugin {
  let outDir = 'dist';
  return {
    name: 'tcn-sw-precache',
    apply: 'build',
    configResolved(resolved) {
      outDir = resolved.build.outDir || 'dist';
    },
    closeBundle() {
      const distDir = path.resolve(__dirname, outDir);
      const swPath = path.join(distDir, 'sw.js');
      if (!fs.existsSync(swPath)) return;

      const collected: string[] = [];
      const walk = (dir: string, prefix = '') => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
          if (entry.isDirectory()) {
            walk(path.join(dir, entry.name), rel);
          } else if (/\.(js|css|webp|png|svg|webmanifest)$/i.test(entry.name) && rel !== 'sw.js') {
            collected.push(`/${rel}`);
          }
        }
      };

      walk(distDir);
      const uniqueAssets = Array.from(new Set(['/', '/index.html', ...collected])).sort();
      const digest = crypto
        .createHash('sha256')
        .update(uniqueAssets.join('|'))
        .digest('hex')
        .slice(0, 8);

      let swSource = fs.readFileSync(swPath, 'utf8');
      swSource = swSource.replace(
        /const CACHE_NAME = ['"][^'"]+['"];/,
        `const CACHE_NAME = 'tcn-suite-v2.5.0-${digest}';`
      );
      swSource = swSource.replace(
        /const PRECACHE_ASSETS = \[[\s\S]*?\];/,
        `const PRECACHE_ASSETS = ${JSON.stringify(uniqueAssets, null, 2)};`
      );
      fs.writeFileSync(swPath, swSource, 'utf8');
    },
  };
}

// Clean Industrial configuration for TCN Operations Suite
export default defineConfig({
  plugins: [react(), tcnServiceWorkerPrecachePlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
    dedupe: ['react', 'react-dom'],
  },
  optimizeDeps: {
    include: ['react', 'react-dom', 'recharts', 'lucide-react', 'clsx', 'tailwind-merge'],
  },
  server: {
    port: 5173,
    host: true,
  },
  build: {
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-supabase': ['@supabase/supabase-js'],
          'vendor-recharts': ['recharts'],
          'vendor-lucide': ['lucide-react'],
        },
      },
    },
  },
});
