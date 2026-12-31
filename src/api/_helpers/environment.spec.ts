import {
	CONSERVATIVE_READ_CACHE_TTL,
	environment,
	getAllowedHosts,
	isProductionAppEnv,
	parseReadCacheTtl,
	sanityConfigFrom,
} from './environment';

describe('parseReadCacheTtl', () => {
	it('should return the value when it is a valid positive integer', () => {
		expect(parseReadCacheTtl('600')).toBe(600);
	});

	it('should fall back to the conservative default when the variable is absent', () => {
		expect(parseReadCacheTtl(undefined)).toBe(CONSERVATIVE_READ_CACHE_TTL);
	});

	it('should fall back to the conservative default for a non-numeric value', () => {
		expect(parseReadCacheTtl('un-año')).toBe(CONSERVATIVE_READ_CACHE_TTL);
	});

	it('should fall back to the conservative default for a non-positive value', () => {
		expect(parseReadCacheTtl('-5')).toBe(CONSERVATIVE_READ_CACHE_TTL);
		expect(parseReadCacheTtl('0')).toBe(CONSERVATIVE_READ_CACHE_TTL);
	});

	// `max-age` es delta-seconds entero por RFC 9111: un fraccionario invalida la directiva y el
	// borde deja de cachear sin avisar.
	it('should fall back to the conservative default for a fractional value', () => {
		expect(parseReadCacheTtl('300.7')).toBe(CONSERVATIVE_READ_CACHE_TTL);
	});
});

describe('isProductionAppEnv', () => {
	it('should be true only when APP_ENV is production', () => {
		expect(isProductionAppEnv({ APP_ENV: 'production' })).toBe(true);
		expect(isProductionAppEnv({ APP_ENV: 'staging' })).toBe(false);
		expect(isProductionAppEnv({ APP_ENV: 'preview' })).toBe(false);
		expect(isProductionAppEnv({})).toBe(false);
	});
});

describe('sanityConfigFrom', () => {
	it('should read each token from the variable named after its role', () => {
		const config = sanityConfigFrom({ SANITY_READ_TOKEN: 'read', SANITY_WRITE_TOKEN: 'write' });

		expect(config.readToken).toBe('read');
		expect(config.writeToken).toBe('write');
	});

	it('should not fall back to the read token when the write token is missing', () => {
		expect(sanityConfigFrom({ SANITY_READ_TOKEN: 'read' }).writeToken).toBeUndefined();
	});

	it('should not take a token from any other Sanity variable', () => {
		const config = sanityConfigFrom({ SANITY_AUTH_TOKEN: 'admin', SANITY_STUDIO_API_TOKEN: 'studio' });

		expect(config.readToken).toBeUndefined();
		expect(config.writeToken).toBeUndefined();
	});
});

describe('getAllowedHosts', () => {
	const originalProduction = environment.production;

	afterEach(() => {
		environment.production = originalProduction;
	});

	it('should allow the preview hosts outside production', () => {
		environment.production = false;
		expect(getAllowedHosts()).toContain('*.workers.dev');
	});

	it('should keep the preview hosts out of production', () => {
		environment.production = true;
		expect(getAllowedHosts()).toEqual(['localhost', 'cuentoneta.ar', '*.cuentoneta.ar']);
	});
});
