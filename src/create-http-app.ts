import { AngularAppEngine } from '@angular/ssr';
import { Hono, type MiddlewareHandler } from 'hono';
import { requestId } from 'hono/request-id';
import { secureHeaders } from 'hono/secure-headers';
import apiRoutes from './api/routes';
import sitemapController from './api/modules/sitemap/sitemap.controller';
import { getAllowedHosts } from './api/_helpers/environment';
import { installInProcessApiFetch } from './api/_helpers/in-process-api-fetch';
import { canonicalHostRedirect } from '@middleware/canonical-host-redirect.middleware';
import { noindexNonProduction } from '@middleware/noindex.middleware';
import { ssrCacheControl } from '@middleware/ssr-cache-control.middleware';
import {
	legacyHomeRedirect,
	legacyStoryDetailRedirect,
	legacyStoryListingRedirect,
	legacyStorylistDetailRedirect,
	legacyStorylistListingRedirect,
} from '@middleware/legacy-route-redirects.middleware';

interface HttpAppDependencies {
	// Sirve los archivos del build del browser; si la ruta no es un archivo, delega en `next()`.
	assets: MiddlewareHandler;
	angularApp?: Pick<AngularAppEngine, 'handle'>;
}

export function createAngularAppEngine(): AngularAppEngine {
	// El CDN delante del server termina TLS y agrega headers `x-forwarded-*` (incluido `x-forwarded-for`).
	// Sin declararlos confiables, el hardening SSR de Angular degrada cada request a client-side
	// rendering (sirve `index.csr.html` sin contenido ni meta), dejando las páginas Server sin SSR
	// para los crawlers. `trustProxyHeaders: true` los honra y preserva el render server-side.
	return new AngularAppEngine({ allowedHosts: getAllowedHosts(), trustProxyHeaders: true });
}

/**
 * Arma la app HTTP del sitio —API, sitemap, redirecciones, estáticos y SSR— independiente del runtime:
 * cada entry aporta solo cómo se sirven los estáticos. Instala además el despacho in-process de `/api`
 * (ver `installInProcessApiFetch`), así que el `fetch` global queda apuntando a la última app creada.
 */
export function createHttpApp({ assets, angularApp = createAngularAppEngine() }: HttpAppDependencies): Hono {
	const app = new Hono({ strict: false })
		.use(requestId())
		.use(secureHeaders())
		.use('*', canonicalHostRedirect)
		.use('*', noindexNonProduction);

	app.route('/sitemap.xml', sitemapController);
	app.route('/api', apiRoutes);
	registerPageRoutes(app);
	app.use('*', assets);
	app.use('*', async (c, next) => (await angularApp.handle(c.req.raw)) ?? next());

	app.notFound((c) => c.text('404 - Not found', 404));
	app.onError((error, c) => {
		console.error('Server Error:', error);
		// El detalle del error solo se expone cuando el entorno se declara de desarrollo: un `NODE_ENV`
		// ausente o inesperado lo oculta.
		const isDev = process.env['NODE_ENV'] === 'development';
		const message = isDev ? error.message : 'Internal Server Error';
		return c.json({ error: message }, 500);
	});

	installInProcessApiFetch(app);
	return app;
}

function registerPageRoutes(app: Hono): void {
	// Caché de borde para las páginas que se renderizan en el servidor. Registrada antes de los estáticos
	// y del catch-all SSR para envolverlos (el orden de registro define el anidamiento onion de Hono):
	// corre tras `angularApp.handle()` y decide la cacheabilidad inspeccionando la respuesta.
	// Acotada a GET: solo esas respuestas son cacheables por el borde, y un POST que devolviera 200
	// con el marcador no debe recibir headers de caché.
	//
	// La lista se corresponde con las rutas que `app.routes.server.ts` declara `RenderMode.Server`: son
	// las que arman su HTML pidiéndole el dato a Sanity en cada visita. Las `Prerender` no entran acá —su
	// HTML sale del build y no consulta a Sanity—, y lo que sí les cuesta es la consulta que el navegador
	// dispara al hidratar, que cubre la caché del API.
	app.on(
		'GET',
		['/', '/about', '/collection', '/collection/*', '/author/*', '/authors', '/literary-work', '/literary-work/*'],
		ssrCacheControl,
	);

	// Las rutas viejas de la portada, de obra y de colección se mudaron. Van antes del catch-all SSR, que
	// es un `use('*')`: si la request llegara hasta él se renderizaría una página y el 301 no se emitiría
	// nunca.
	//
	// El listado se registra antes que su detalle: con `strict: false`, `/story/` entra por la ruta sin
	// slug, y ese es el destino que le corresponde.
	app.on('GET', '/home', legacyHomeRedirect);
	app.on('GET', '/story', legacyStoryListingRedirect);
	app.on('GET', '/story/:slug', legacyStoryDetailRedirect);
	app.on('GET', '/storylist', legacyStorylistListingRedirect);
	app.on('GET', '/storylist/:slug', legacyStorylistDetailRedirect);
}
