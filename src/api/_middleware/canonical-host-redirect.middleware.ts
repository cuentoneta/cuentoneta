import { createMiddleware } from 'hono/factory';
import { environment } from '../_helpers/environment';

/**
 * En producción, redirige con 308 al origen canónico (`environment.basePath`, `https` y con `www`)
 * toda request que llegue por el dominio sin `www` o por `http`, conservando path y query. Las demás
 * requests de producción, y todas las de otros entornos, siguen de largo.
 */
export const canonicalHostRedirect = createMiddleware(async (c, next) => {
	if (!environment.production) {
		return next();
	}

	const url = new URL(c.req.url);
	const canonical = new URL(environment.basePath);
	const isBareDomain = url.hostname === canonical.hostname.replace(/^www\./, '');
	const isOwnInsecure = url.protocol === 'http:' && url.hostname === canonical.hostname;
	if (!isBareDomain && !isOwnInsecure) {
		return next();
	}

	return c.redirect(`${canonical.origin}${url.pathname}${url.search}`, 308);
});
