import { defineConfig } from 'astro/config';
import { yaml } from './yaml-plugin.mjs';

export default defineConfig({
  output: 'static',
  vite: { plugins: [yaml()] },
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  i18n: {
    defaultLocale: 'bg',
    locales: ['bg', 'en'],
    routing: { prefixDefaultLocale: false },
  },
});
