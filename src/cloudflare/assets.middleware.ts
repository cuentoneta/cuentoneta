import { createMiddleware } from 'hono/factory';
import { staticAssetCacheControl } from '../api/_helpers/cache-control';

// Binding de Workers Static Assets declarado en `wrangler.jsonc`; se tipa a mano para no sumar
// `@cloudflare/workers-types` por una sola firma.
export interface CloudflareBindings {
	ASSETS: { fetch(request: Request): Promise<Response> };
}

/**
 * Sirve los archivos del build del browser a través del binding `ASSETS`, con el mismo `Cache-Control`
 * que el entry de Node. Si la ruta no es un archivo —o la request no trae bindings, como las que
 * despacha `installInProcessApiFetch`— sigue de largo.
 */
export const cloudflareAssets = createMiddleware<{ Bindings: Partial<CloudflareBindings> }>(async (c, next) => {
	if (!c.env?.ASSETS) {
		return next();
	}

	const asset = await c.env.ASSETS.fetch(c.req.raw);
	if (asset.status === 404) {
		return next();
	}

	const response = new Response(asset.body, asset);
	response.headers.set('Cache-Control', staticAssetCacheControl(new URL(c.req.url).pathname));
	return response;
});
