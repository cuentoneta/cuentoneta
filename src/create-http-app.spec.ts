import { clearAllMocks, fn } from '@test-utils';
import type { MiddlewareHandler } from 'hono';
import { environment } from './api/_helpers/environment';
import { createHttpApp } from './create-http-app';

describe('createHttpApp', () => {
	const originalFetch = globalThis.fetch;
	const originalProduction = environment.production;
	const originalNodeEnv = process.env['NODE_ENV'];
	const ssrHtml = '<html ng-server-context="ssr"><body>página</body></html>';

	const handle = fn(async (): Promise<Response | null> => new Response(ssrHtml));
	const assets = fn<MiddlewareHandler>(async (_c, next) => next());

	function appUnderTest() {
		return createHttpApp({ assets, angularApp: { handle } });
	}

	beforeEach(() => {
		clearAllMocks();
		environment.production = false;
		handle.mockImplementation(async () => new Response(ssrHtml, { headers: { 'Content-Type': 'text/html' } }));
		assets.mockImplementation(async (_c, next) => next());
	});

	afterEach(() => {
		globalThis.fetch = originalFetch;
		environment.production = originalProduction;
		process.env['NODE_ENV'] = originalNodeEnv;
	});

	it('should answer an API route before serving files or rendering', async () => {
		const response = await appUnderTest().request('/api/og/og?title=Hola');

		expect(response.headers.get('Content-Type')).toBe('image/svg+xml');
		expect(assets).not.toHaveBeenCalled();
		expect(handle).not.toHaveBeenCalled();
	});

	it('should render a page that is not a static file', async () => {
		const response = await appUnderTest().request('/about');

		expect(await response.text()).toBe(ssrHtml);
		expect(assets).toHaveBeenCalledOnce();
		expect(handle).toHaveBeenCalledOnce();
	});

	it('should serve a static file without rendering', async () => {
		assets.mockImplementation(async (c) => c.text('asset'));

		const response = await appUnderTest().request('/favicon.ico');

		expect(await response.text()).toBe('asset');
		expect(handle).not.toHaveBeenCalled();
	});

	it('should redirect a legacy route before serving files or rendering', async () => {
		const response = await appUnderTest().request('/story/el-fin');

		expect(response.status).toBe(301);
		expect(assets).not.toHaveBeenCalled();
		expect(handle).not.toHaveBeenCalled();
	});

	it('should answer 404 when the engine does not render the route', async () => {
		handle.mockImplementation(async () => null);

		const response = await appUnderTest().request('/no-existe');

		expect(response.status).toBe(404);
		expect(await response.text()).toBe('404 - Not found');
	});

	it('should mark non-production responses as noindex', async () => {
		const response = await appUnderTest().request('/about');

		expect(response.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
	});

	it('should cache a server-rendered page at the CDN in production', async () => {
		environment.production = true;

		const response = await appUnderTest().request('https://www.cuentoneta.ar/about');

		expect(response.headers.get('CDN-Cache-Control')).toContain('stale-while-revalidate=');
		expect(response.headers.get('X-Robots-Tag')).toBeNull();
	});

	it('should send the bare domain to the canonical host in production before rendering', async () => {
		environment.production = true;

		const response = await appUnderTest().request('https://cuentoneta.ar/about');

		expect(response.status).toBe(308);
		expect(handle).not.toHaveBeenCalled();
	});

	it.each(['production', 'test'])('should hide the error message when NODE_ENV is %s', async (nodeEnv) => {
		process.env['NODE_ENV'] = nodeEnv;
		handle.mockImplementation(async () => {
			throw new Error('detalle interno');
		});

		const response = await appUnderTest().request('/about');

		expect(response.status).toBe(500);
		expect(await response.json()).toEqual({ error: 'Internal Server Error' });
	});

	it('should expose the error message in development', async () => {
		process.env['NODE_ENV'] = 'development';
		handle.mockImplementation(async () => {
			throw new Error('detalle interno');
		});

		const response = await appUnderTest().request('/about');

		expect(await response.json()).toEqual({ error: 'detalle interno' });
	});

	it('should answer its own API requests in process', async () => {
		const networkFetch = fn(async () => new Response('from the network'));
		globalThis.fetch = networkFetch;
		handle.mockImplementation(async () => null);
		appUnderTest();

		const response = await fetch('https://www.cuentoneta.ar/api/does-not-exist');

		expect(response.status).toBe(404);
		expect(networkFetch).not.toHaveBeenCalled();
	});
});
