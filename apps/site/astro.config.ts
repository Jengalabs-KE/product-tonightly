import { defineConfig } from 'astro/config';
import { devFormStore } from './src/lib/forms/dev-json-store.ts';

// Static site: every page is plain HTML and CSS. A little JavaScript only sends the forms.
export default defineConfig({
  site: process.env.SITE_URL || 'https://tonightly.example',
  output: 'static',
  trailingSlash: 'always',
  build: { inlineStylesheets: 'always' },
  server: { port: 5184, host: true },
  devToolbar: { enabled: false },
  vite: { plugins: [devFormStore()] },
});
