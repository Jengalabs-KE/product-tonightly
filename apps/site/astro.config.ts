import { defineConfig } from 'astro/config';
import { loadEnv } from 'vite';
import { devFormStore } from './src/lib/forms/dev-json-store.ts';

// Read SITE_URL from the host's environment or from apps/site/.env.
const env = loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), '');

// Static site: every page is plain HTML and CSS. A little JavaScript only sends the forms.
export default defineConfig({
  site: env.SITE_URL || 'https://plansy.netlify.app',
  output: 'static',
  trailingSlash: 'always',
  build: { inlineStylesheets: 'always' },
  server: { port: 5184, host: true },
  devToolbar: { enabled: false },
  vite: { plugins: [devFormStore()] },
});
