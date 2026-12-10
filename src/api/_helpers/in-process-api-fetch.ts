import { getAllowedHosts } from './environment';

interface FetchHandler {
	fetch(request: Request): Response | Promise<Response>;
}

let dispatchTarget: FetchHandler | undefined;
let inProcessFetch: typeof globalThis.fetch | undefined;

/**
 * Hace que los `fetch` a `/api/*` de un host propio (los de `getAllowedHosts()`) los atienda `app` en
 * el mismo proceso, sin salir a la red; cualquier otra URL sigue por el `fetch` original.
 *
 * El SSR pide los datos a la URL pública del sitio, y en Cloudflare Workers un Worker no puede hacerse
 * una subrequest a su propio dominio. Despachar en proceso resuelve eso y, en cualquier otro runtime,
 * ahorra la vuelta HTTP. Reinstalar cambia el destino sin volver a envolver `fetch`.
 */
export function installInProcessApiFetch(app: FetchHandler): void {
	dispatchTarget = app;
	if (inProcessFetch && globalThis.fetch === inProcessFetch) {
		return;
	}

	const originalFetch = globalThis.fetch;
	// `async` para fallar como el `fetch` nativo: con una promesa rechazada, nunca con un throw síncrono.
	inProcessFetch = async (input, init) => {
		if (dispatchTarget && isOwnApiUrl(requestUrl(input))) {
			return dispatchTarget.fetch(new Request(input, init));
		}
		return originalFetch(input, init);
	};
	globalThis.fetch = inProcessFetch;
}

function requestUrl(input: RequestInfo | URL): string {
	if (input instanceof Request) {
		return input.url;
	}
	return input instanceof URL ? input.href : input;
}

function isOwnApiUrl(rawUrl: string): boolean {
	let url: URL;
	try {
		url = new URL(rawUrl);
	} catch {
		return false;
	}
	return url.pathname.startsWith('/api/') && getAllowedHosts().some((host) => matchesHost(url.hostname, host));
}

// Un comodín `*.dominio` cubre cualquier subdominio, no el dominio pelado: igual que Angular al validar
// los `allowedHosts`.
function matchesHost(hostname: string, allowedHost: string): boolean {
	if (allowedHost.startsWith('*.')) {
		return hostname.endsWith(allowedHost.slice(1));
	}
	return hostname === allowedHost;
}
