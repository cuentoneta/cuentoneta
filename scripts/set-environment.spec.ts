import { generateApiUrl } from './set-environment';

describe('generateApiUrl', () => {
	it('should point production at the canonical www host', () => {
		expect(generateApiUrl('production')).toBe('https://www.cuentoneta.ar/');
	});

	it('should point staging at its own subdomain', () => {
		expect(generateApiUrl('staging')).toBe('https://staging.cuentoneta.ar/');
	});

	it('should use the relative path for preview and development, whose host is unknown at build time', () => {
		expect(generateApiUrl('preview')).toBe('/');
		expect(generateApiUrl('development')).toBe('/');
	});
});
