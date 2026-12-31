import { clearAllMocks, fn } from '@test-utils';
import { environment } from './environment';
import { installInProcessApiFetch } from './in-process-api-fetch';

describe('installInProcessApiFetch', () => {
	const originalFetch = globalThis.fetch;
	const originalProduction = environment.production;
	const networkFetch = fn(async () => new Response('from the network'));

	function appAnswering(body: string) {
		return { fetch: fn(async () => new Response(body)) };
	}

	beforeEach(() => {
		clearAllMocks();
		environment.production = true;
		globalThis.fetch = networkFetch;
	});

	afterEach(() => {
		globalThis.fetch = originalFetch;
		environment.production = originalProduction;
	});

	it('should dispatch an API request to an own host to the app, in process', async () => {
		const app = appAnswering('from the app');
		installInProcessApiFetch(app);

		const response = await fetch('https://www.cuentoneta.ar/api/author/onoff');

		expect(await response.text()).toBe('from the app');
		expect(networkFetch).not.toHaveBeenCalled();
		const [request] = app.fetch.mock.calls[0] as unknown as [Request];
		expect(request.url).toBe('https://www.cuentoneta.ar/api/author/onoff');
	});

	it('should keep the method, headers and query of the original request', async () => {
		const app = appAnswering('ok');
		installInProcessApiFetch(app);

		await fetch(
			new Request('http://localhost:4000/api/literary-work?limit=3', { headers: { accept: 'application/json' } }),
		);

		const [request] = app.fetch.mock.calls[0] as unknown as [Request];
		expect(request.method).toBe('GET');
		expect(new URL(request.url).search).toBe('?limit=3');
		expect(request.headers.get('accept')).toBe('application/json');
	});

	it('should send to the network the API of a host that is not own', async () => {
		const app = appAnswering('from the app');
		installInProcessApiFetch(app);

		await fetch('https://abc123.api.sanity.io/api/query');

		expect(app.fetch).not.toHaveBeenCalled();
		expect(networkFetch).toHaveBeenCalledOnce();
	});

	it('should not take a host that only ends with an own domain name', async () => {
		const app = appAnswering('from the app');
		installInProcessApiFetch(app);

		await fetch('https://evilcuentoneta.ar/api/author');

		expect(app.fetch).not.toHaveBeenCalled();
	});

	it('should send to the network a path of an own host outside the API', async () => {
		const app = appAnswering('from the app');
		installInProcessApiFetch(app);

		await fetch('https://www.cuentoneta.ar/sitemap.xml');

		expect(app.fetch).not.toHaveBeenCalled();
		expect(networkFetch).toHaveBeenCalledOnce();
	});

	it('should take the preview hosts only outside production', async () => {
		const app = appAnswering('from the app');
		installInProcessApiFetch(app);

		await fetch('https://pr-12-cuentoneta.example.workers.dev/api/author');
		expect(app.fetch).not.toHaveBeenCalled();

		environment.production = false;
		await fetch('https://pr-12-cuentoneta.example.workers.dev/api/author');
		expect(app.fetch).toHaveBeenCalledOnce();
	});

	it('should hand the request body to the app untouched', async () => {
		const app = appAnswering('ok');
		installInProcessApiFetch(app);

		await fetch('https://www.cuentoneta.ar/api/content', { method: 'POST', body: '{"slug":"el-fin"}' });

		const [request] = app.fetch.mock.calls[0] as unknown as [Request];
		expect(request.method).toBe('POST');
		expect(await request.text()).toBe('{"slug":"el-fin"}');
	});

	it('should reject, not throw, when the app fails', async () => {
		installInProcessApiFetch({
			fetch: () => {
				throw new Error('handler roto');
			},
		});

		await expect(fetch('https://www.cuentoneta.ar/api/author')).rejects.toThrow('handler roto');
	});

	it('should wrap fetch once and dispatch to the last installed app', async () => {
		const first = appAnswering('first');
		const second = appAnswering('second');

		installInProcessApiFetch(first);
		const wrapped = globalThis.fetch;
		installInProcessApiFetch(second);

		expect(globalThis.fetch).toBe(wrapped);
		const response = await fetch('https://www.cuentoneta.ar/api/author');
		expect(await response.text()).toBe('second');
		expect(first.fetch).not.toHaveBeenCalled();
	});
});
