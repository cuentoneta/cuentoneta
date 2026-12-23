import { join } from 'node:path';
import { createRequestHandler } from '@angular/ssr';
import { isMainModule } from '@angular/ssr/node';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { staticAssetCacheControl } from './api/_helpers/cache-control';
import { createHttpApp } from './create-http-app';

/**
 * Entry de Node: sirve los estáticos desde el directorio /browser del build.
 */
export const app = createHttpApp({
	assets: serveStatic({
		root: join(import.meta.dirname, '../browser'),
		onFound: (path, c) => {
			c.header('Cache-Control', staticAssetCacheControl(path));
		},
	}),
});

/**
 * Inicia el server si este módulo es el punto principal de entrada.
 * El servidor escucha en el puerto definido por el valor `PORT` definido
 * en las variables de entorno, usando 4000 como default.
 */
if (isMainModule(import.meta.url)) {
	const port = Number(process.env['PORT'] || 4000);
	serve(
		{
			fetch: app.fetch,
			port,
		},
		(info) => {
			console.log(`Aplicación corriendo en http://localhost:${info.port}`);
		},
	);
}

/**
 * Request handler utilizado por Angular CLI para modos dev-server y durante build
 * o en Firebase Cloud Functions.
 */
export const reqHandler = createRequestHandler(app.fetch);
