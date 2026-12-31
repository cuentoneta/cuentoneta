import { createAttributedText } from './attributed-text.model';
import { createLiteraryWorkSection, resolveSectionAnchors } from './literary-work-section.model';
import { createSectionTitle } from './section-title.model';
import { createReadingTime } from './reading-time.model';
import { createSanitizedHtml } from './sanitized-html.model';

describe('createLiteraryWorkSection', () => {
	const bodyHtml = createSanitizedHtml('<p>Cuerpo de la sección.</p>');
	const readingTime = createReadingTime(3);

	it('builds a minimal section without title nor epigraphs', () => {
		const section = createLiteraryWorkSection({ position: 0, bodyHtml, readingTime });

		expect(section.position).toBe(0);
		expect(section.bodyHtml).toBe(bodyHtml);
		expect(section.readingTime).toBe(3);
		expect(section.title).toBeUndefined();
		expect(section.epigraphs).toBeUndefined();
	});

	it('builds a full section with title and epigraphs', () => {
		const section = createLiteraryWorkSection({
			position: 1,
			title: createSectionTitle('Capítulo Uno'),
			epigraphs: [
				createAttributedText({
					text: createSanitizedHtml('<p>Epígrafe</p>'),
					reference: createSanitizedHtml('<p>Anónimo</p>'),
				}),
			],
			bodyHtml,
			readingTime,
		});

		expect(section.position).toBe(1);
		expect(section.title?.value).toBe('Capítulo Uno');
		expect(section.epigraphs).toHaveLength(1);
	});

	it('throws on a negative position', () => {
		expect(() => createLiteraryWorkSection({ position: -1, bodyHtml, readingTime })).toThrow(
			'LiteraryWorkSection inválida: position -1 (debe ser un entero >= 0)',
		);
	});

	it('throws on a non-integer position', () => {
		expect(() => createLiteraryWorkSection({ position: 1.5, bodyHtml, readingTime })).toThrow(
			'LiteraryWorkSection inválida: position 1.5 (debe ser un entero >= 0)',
		);
	});

	it('returns a frozen object', () => {
		expect(Object.isFrozen(createLiteraryWorkSection({ position: 0, bodyHtml, readingTime }))).toBe(true);
	});
});

describe('resolveSectionAnchors', () => {
	const bodyHtml = createSanitizedHtml('<p>Cuerpo de la sección.</p>');
	const readingTime = createReadingTime(3);

	// `undefined` es una sección sin título.
	const sectionsTitled = (titles: readonly (string | undefined)[]) =>
		titles.map((title, position) =>
			createLiteraryWorkSection({
				position,
				...(title === undefined ? {} : { title: createSectionTitle(title) }),
				bodyHtml,
				readingTime,
			}),
		);

	it('returns one entry per section, in order', () => {
		expect(resolveSectionAnchors(sectionsTitled(['Primera parte', undefined, 'Segunda parte']))).toEqual([
			'primera-parte',
			undefined,
			'segunda-parte',
		]);
	});

	it('gives no anchor to a section without title', () => {
		expect(resolveSectionAnchors(sectionsTitled([undefined]))).toEqual([undefined]);
	});

	it('suffixes repeated titles with the first free number', () => {
		expect(resolveSectionAnchors(sectionsTitled(['Interludio', 'Interludio', 'Interludio']))).toEqual([
			'interludio',
			'interludio-2',
			'interludio-3',
		]);
	});

	it('keeps looking for a free suffix when a title already took the generated one', () => {
		expect(resolveSectionAnchors(sectionsTitled(['A', 'A', 'A-2']))).toEqual(['a', 'a-2', 'a-2-2']);
	});

	it('falls back to the 1-based position for a title with nothing to slugify', () => {
		expect(resolveSectionAnchors(sectionsTitled(['Primera parte', undefined, '* * *']))).toEqual([
			'primera-parte',
			undefined,
			'seccion-3',
		]);
	});

	it('keeps the positional anchor unique against a title that slugifies the same', () => {
		expect(resolveSectionAnchors(sectionsTitled(['Sección 2', '* * *']))).toEqual(['seccion-2', 'seccion-2-2']);
	});

	it('leaves the anchor of a single titled section as its slug', () => {
		expect(resolveSectionAnchors(sectionsTitled(['Capítulo Uno']))).toEqual(['capitulo-uno']);
	});
});
