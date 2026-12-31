import { createSectionTitle } from './section-title.model';
import { isSlug } from './slug.model';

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

	describe('toAnchor', () => {
		it('derives a valid Slug from a plain title', () => {
			expect(createSectionTitle('Segunda parte').toAnchor()).toBe('segunda-parte');
		});

		it('normalizes accents, punctuation and casing', () => {
			expect(createSectionTitle('¡Capítulo Uno!').toAnchor()).toBe('capitulo-uno');
		});

		it('produces an anchor that satisfies the Slug invariant for symbol-heavy titles', () => {
			expect(isSlug(createSectionTitle('El "fin"... ¿o no?').toAnchor())).toBe(true);
		});

		it.each(['* * *', '§', '¿?', '—'])('returns undefined for "%s", which has nothing to slugify', (value) => {
			expect(createSectionTitle(value).toAnchor()).toBeUndefined();
		});
	});
});
