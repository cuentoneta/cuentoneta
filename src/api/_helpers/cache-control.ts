import type { Context } from 'hono';
import { environment } from './environment';

// `Cache-Control` se expresa en segundos. El repo no tiene un helper `parseDuration*`
// (ver typescript.md), así que —como en sitemap.controller— el valor va en segundos con
// la duración humana en comentario.

// El SWR largo es el mecanismo, no un complemento: vencido el TTL, el CDN sigue sirviendo
// la respuesta cacheada al instante y revalida contra el origen en background. El lector nunca
// espera al origen, y una edición se propaga en la visita siguiente al vencimiento.
const READ_CACHE_STALE_WHILE_REVALIDATE = 604800; // 7 días

// La landing rota de semana con el mismo path, así que una copia servida más allá de la rotación es
// la semana anterior pasando por la vigente: su revalidación vive muy por debajo de ese ciclo, a
// diferencia de la obra ya publicada, que es inmutable y admite la ventana larga de arriba.
const LANDING_PAGE_STALE_WHILE_REVALIDATE = 86400; // 1 día

// El browser no cachea la página: el TTL vive solo en `CDN-Cache-Control` (RFC 9213), que el
// browser ignora. Así la revalidación ocurre en un único lugar; con un TTL propio en el browser, una
// edición ya revalidada por el CDN seguiría sin verse hasta que venciera el del navegador.
const BROWSER_CACHE_CONTROL = 'public, max-age=0, must-revalidate';

// El TTL del CDN va como `max-age` y no como `s-maxage`: Cloudflare descarta el
// `stale-while-revalidate` de una directiva que lleva `s-maxage`. Dentro de `CDN-Cache-Control`
// ambas significan lo mismo, porque solo lo lee la caché compartida.
function cdnCacheControl(staleWhileRevalidate: number): string {
	return `public, max-age=${environment.readCacheSMaxAge}, stale-while-revalidate=${staleWhileRevalidate}`;
}

/**
 * `Cache-Control` de un archivo estático según su ruta: inmutable por un año si el nombre lleva hash
 * de contenido, una hora para el resto. Lo aplica cada entry al servir los assets del build.
 */
export function staticAssetCacheControl(path: string): string {
	if (/\.[a-f0-9]{8,}\.(js|css|png|jpg|webp|woff2?)$/.test(path)) {
		return 'public, immutable, max-age=31536000'; // 1 año
	}
	return 'public, max-age=3600'; // 1 hora
}

/**
 * Decide si una respuesta es cacheable en el entorno actual. Fuera de producción no lo es (coherente con
 * `noindexNonProduction`): un preview comparte el CDN y serviría contenido de un dataset que no es
 * el público. Exportada para que el middleware corte antes de bufferizar el body, sin duplicar la
 * condición: la política sigue teniendo un solo dueño.
 */
export function isReadCacheEnabled(): boolean {
	return environment.production;
}

/**
 * Aplica a una respuesta cacheable los headers de caché de borde: un TTL corto (interruptor
 * `environment.readCacheSMaxAge`) con `stale-while-revalidate` largo en `CDN-Cache-Control`,
 * efectivo solo en el CDN, más un `Cache-Control` que mantiene fresco al browser.
 *
 * El TTL es único para todas las rutas cacheadas, salvo la landing (ver
 * `applyLandingPageCacheHeaders`). La frescura la da su vencimiento, no una
 * invalidación explícita: una edición del CMS se ve en la visita siguiente al vencimiento.
 * Ver LITERARY_WORK_DESIGN.md §8.
 */
export function applyReadCacheHeaders(c: Context): void {
	if (!isReadCacheEnabled()) {
		return;
	}

	c.header('CDN-Cache-Control', cdnCacheControl(READ_CACHE_STALE_WHILE_REVALIDATE));
	c.header('Cache-Control', BROWSER_CACHE_CONTROL);

	// El `x-request-id` de quien produjo el miss queda congelado en la copia cacheada y se devuelve
	// idéntico a todos los hits durante el TTL, lo que rompe la correlación de logs en vez de
	// ayudarla. Un id ausente es más honesto que uno que miente.
	c.header('x-request-id', undefined);
}

/**
 * Declara la ventana de borde propia de la landing sobre una respuesta ya producida: el mismo
 * TTL que el resto —el interruptor sigue siendo único—, con el `stale-while-revalidate`
 * corto de arriba.
 *
 * Recibe la respuesta y no el contexto porque solo un 200 la lleva: una copia de error cacheada
 * serviría un 404 o un 500 como si fuera la semana vigente. Fuera de producción no emite nada,
 * igual que `applyReadCacheHeaders`.
 */
export function applyLandingPageCacheHeaders(response: Response): Response {
	if (!isReadCacheEnabled() || response.status !== 200) {
		return response;
	}

	response.headers.set('CDN-Cache-Control', cdnCacheControl(LANDING_PAGE_STALE_WHILE_REVALIDATE));
	response.headers.set('Cache-Control', BROWSER_CACHE_CONTROL);
	response.headers.delete('x-request-id');
	return response;
}
