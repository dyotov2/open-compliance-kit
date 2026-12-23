import { defineConfig } from 'astro/config';
import site from './astro.config.mjs';

// The start page of an installed Probo. It is built on its own and served by the
// Probo service under /start/, so it never becomes part of the public website.
export default defineConfig({
  ...site,
  srcDir: './start',
  base: '/start',
  outDir: './dist-start',
  cacheDir: './node_modules/.astro-start',
});
