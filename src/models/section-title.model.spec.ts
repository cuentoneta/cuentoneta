import { createSectionTitle } from './section-title.model';

describe('createSectionTitle', () => {
	it('exposes the original value untouched', () => {
		const title = createSectionTitle('Capítulo Uno');
		expect(title.value).toBe('Capítulo Uno');
	});

	it('throws on an empty or whitespace-only title', () => {
		expect(() => createSectionTitle('')).toThrow('SectionTitle inválido: título vacío');
		expect(() => createSectionTitle('   ')).toThrow('SectionTitle inválido: título vacío');
	});

	it('returns a frozen object', () => {
		expect(Object.isFrozen(createSectionTitle('Capítulo Uno'))).toBe(true);
	});
});
