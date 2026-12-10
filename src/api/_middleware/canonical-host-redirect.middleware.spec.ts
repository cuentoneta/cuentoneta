import { Hono } from 'hono';
import { environment } from '../_helpers/environment';
import { canonicalHostRedirect } from './canonical-host-redirect.middleware';

describe('canonicalHostRedirect', () => {
	const originalProduction = environment.production;

	afterEach(() => {
		environment.production = originalProduction;
	});

	function appUnderTest(): Hono {
		return new Hono().use(canonicalHostRedirect).get('*', (c) => c.text('page'));
	}

	describe('in production', () => {
		beforeEach(() => {
			environment.production = true;
		});

		it('should send the bare domain to the www host, keeping path and query', async () => {
			const response = await appUnderTest().request('https://cuentoneta.ar/literary-work/el-fin?ref=x');

			expect(response.status).toBe(308);
			expect(response.headers.get('Location')).toBe('https://www.cuentoneta.ar/literary-work/el-fin?ref=x');
		});

		it('should send plain http to https', async () => {
			const response = await appUnderTest().request('http://www.cuentoneta.ar/about');

			expect(response.status).toBe(308);
			expect(response.headers.get('Location')).toBe('https://www.cuentoneta.ar/about');
		});

		it('should trust the protocol declared by a TLS-terminating proxy', async () => {
			const response = await appUnderTest().request('http://www.cuentoneta.ar/about', {
				headers: { 'x-forwarded-proto': 'https' },
			});

			expect(response.status).toBe(200);
		});

		it('should let the canonical origin through', async () => {
			const response = await appUnderTest().request('https://www.cuentoneta.ar/about');

			expect(response.status).toBe(200);
		});

		it('should let other hosts through', async () => {
			const response = await appUnderTest().request('https://staging.cuentoneta.ar/about');

			expect(response.status).toBe(200);
		});

		it('should let a workers.dev host through', async () => {
			const response = await appUnderTest().request('https://cuentoneta.example.workers.dev/about');

			expect(response.status).toBe(200);
		});
	});

	it('should not redirect outside production', async () => {
		environment.production = false;

		const response = await appUnderTest().request('http://cuentoneta.ar/about');

		expect(response.status).toBe(200);
	});
});
