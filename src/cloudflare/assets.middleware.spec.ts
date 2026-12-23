import { clearAllMocks, fn } from '@test-utils';
import { Hono } from 'hono';
import { cloudflareAssets } from './assets.middleware';

describe('cloudflareAssets', () => {
	const assetsFetch = fn(async (): Promise<Response> => new Response('not found', { status: 404 }));
	const env = { ASSETS: { fetch: assetsFetch } };

	function appUnderTest() {
		return new Hono().use(cloudflareAssets).get('*', (c) => c.text('rendered'));
	}

	beforeEach(() => {
		clearAllMocks();
		assetsFetch.mockImplementation(async () => new Response('not found', { status: 404 }));
	});

	it('should fall through to the next handler when the path is not a file', async () => {
		const response = await appUnderTest().request('/about', {}, env);

		expect(await response.text()).toBe('rendered');
	});

	it('should serve a content-hashed file as immutable', async () => {
		assetsFetch.mockImplementation(async () => new Response('js', { headers: { 'Content-Type': 'text/javascript' } }));

		const response = await appUnderTest().request('/main.abcdef12.js', {}, env);

		expect(await response.text()).toBe('js');
		expect(response.headers.get('Content-Type')).toBe('text/javascript');
		expect(response.headers.get('Cache-Control')).toBe('public, immutable, max-age=31536000');
	});

	it('should cache any other file for an hour', async () => {
		assetsFetch.mockImplementation(async () => new Response('txt'));

		const response = await appUnderTest().request('/robots.txt', {}, env);

		expect(response.headers.get('Cache-Control')).toBe('public, max-age=3600');
	});

	it('should fall through without bindings, as an in-process request arrives', async () => {
		const response = await appUnderTest().request('/robots.txt');

		expect(await response.text()).toBe('rendered');
		expect(assetsFetch).not.toHaveBeenCalled();
	});
});
