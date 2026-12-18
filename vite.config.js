import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import Sitemap from 'vite-plugin-sitemap'
import { seoRoutes } from './seo-routes.config.js'
import { webVideos } from './video-build.config.js'
import { cloudflareBuild } from './cloudflare-build.config.js'
import { lightModeReleased } from './src/config/themeRelease.js'

// DL-THEME-01: injects the Light Mode switch into the inline anti-flash script of index.html.
// Same rule as src/config/theme.js: released, or a preview build with VITE_LIGHT_PREVIEW=true.
// Guard: the preview flag is refused (build error) in every production build — Vercel production
// (VERCEL_ENV=production, or VERCEL without VERCEL_ENV) and the Cloudflare standby artifacts — so it can
// never turn the Light Mode on there by accident. Only lightModeReleased (LOT DL-THEME-07) can.
// Allowed: local builds and Vercel Preview / development deployments.
function themeBootstrap(mode, standby) {
  const preview = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), 'VITE_').VITE_LIGHT_PREVIEW === 'true'
  const env = globalThis.process?.env ?? {}
  const production = standby || env.VERCEL_ENV === 'production' || (env.VERCEL && !env.VERCEL_ENV)
  if (preview && production && !lightModeReleased) {
    throw new Error('dl-theme-bootstrap: VITE_LIGHT_PREVIEW=true is refused in a production build (Vercel production or Cloudflare standby). Remove it; the Light Mode is released only by lightModeReleased.')
  }
  const enabled = lightModeReleased || preview
  return {
    name: 'dl-theme-bootstrap',
    // The site's index.html must hold the marker exactly once. Other HTML (e.g. the dev-server fixtures of the
    // check scripts) is returned untouched unless it holds the marker too.
    transformIndexHtml(html, ctx) {
      const count = html.split('__DL_LIGHT_ENABLED__').length - 1
      const isSiteIndex = ctx?.path === '/index.html'
      if (count > 1 || (isSiteIndex && count !== 1)) throw new Error(`dl-theme-bootstrap: expected one __DL_LIGHT_ENABLED__ marker, found ${count}`)
      return count ? html.replace('__DL_LIGHT_ENABLED__', String(enabled)) : html
    },
  }
}

const siteUrl = 'https://www.digitallab.studio'
const pages = seoRoutes

// https://vite.dev/config/
export default defineConfig(({ command, isPreview, mode }) => {
  const standby = cloudflareBuild(mode)
  return {
    ...(standby && { build: { outDir: standby.outDir } }),
    define: {
      'import.meta.env.DL_LOCAL_PORTAL_DEV_SERVER': JSON.stringify(command === 'serve' && !isPreview),
    },
    plugins: [
      react(),
      themeBootstrap(mode, standby),
      webVideos(),
      Sitemap({
        ...(standby && { outDir: standby.outDir }),
        hostname: siteUrl,
        dynamicRoutes: pages,
        // Note: vite-plugin-sitemap normalizes every dynamicRoutes entry
        // through path.parse(), which strips trailing slashes — so the sitemap
        // <loc> for "/en" comes out as ".../en" even though its canonical URL
        // is ".../en/". scripts/prerender.mjs patches just that one entry
        // after this plugin runs (see fixEnglishHomepageSitemapSlash()).
        changefreq: {
          '/': 'weekly',
          '/en': 'weekly',
          '/audit-site-web': 'weekly',
          '/projects/microassist': 'monthly',
          '/projects/socle-local': 'monthly',
          '/projects/microassist-expert': 'monthly',
          '/projects/assistant-reservation-ia': 'monthly',
          '/services/automatisation-pme': 'monthly',
          '/services/chatbot-ia': 'monthly',
          '/services/gestion-reseaux-sociaux': 'monthly',
          '/services/creation-site-web': 'monthly',
          '/services/creation-site-web-besancon': 'monthly',
          '/mentions-legales': 'yearly',
        },
        priority: {
          '/': 1,
          '/en': 0.9,
          '/audit-site-web': 0.95,
          '/projects/microassist': 0.7,
          '/projects/socle-local': 0.7,
          '/projects/microassist-expert': 0.7,
          '/projects/assistant-reservation-ia': 0.7,
          '/services/automatisation-pme': 0.7,
          '/services/chatbot-ia': 0.7,
          '/services/gestion-reseaux-sociaux': 0.8,
          '/services/creation-site-web': 0.7,
          '/services/creation-site-web-besancon': 0.65,
          '/mentions-legales': 0.3,
        },
        lastmod: new Date(),
        generateRobotsTxt: false,
        readable: true,
      }),
    ],
  }
})
