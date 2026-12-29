// The beta's build: the public one, plus Spanish and Vietnamese. The public site is built without this file.
import { defineConfig, mergeConfig } from 'vite'
import site from '../vite.config.ts'

export default mergeConfig(site, defineConfig({
  plugins: [{
    name: 'languages',
    // Starts the site from lang.ts, which puts the words in place before the site reads them.
    transformIndexHtml: { order: 'pre', handler: (html) => html.replace('/src/main.ts', '/beta/lang.ts') },
  }],
}))
