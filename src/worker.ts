import { createRequestHandler } from '@angular/ssr';
import { cloudflareAssets } from './cloudflare/assets.middleware';
import { createHttpApp } from './create-http-app';

/**
 * Entry de Cloudflare Workers: sirve los estáticos desde el binding `ASSETS`. El runtime invoca el
 * `fetch` del export por defecto.
 */
const app = createHttpApp({ assets: cloudflareAssets });

export default app;

/**
 * Request handler que el builder de Angular espera de todo entry SSR, para el prerender del build.
 */
export const reqHandler = createRequestHandler(app.fetch);
