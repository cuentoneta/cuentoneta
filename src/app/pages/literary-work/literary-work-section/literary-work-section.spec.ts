import { render, screen, within } from '@testing-library/angular';

import { LiteraryWorkSection } from './literary-work-section';
import { multiSectionLiteraryWork } from '@mocks/onoff-literary-works.mock';
import {
	resolveSectionAnchors,
	type LiteraryWorkSection as LiteraryWorkSectionModel,
} from '@models/literary-work-section.model';
import type { Slug } from '@models/slug.model';

const anchors = resolveSectionAnchors(multiSectionLiteraryWork.content);

const findSection = (predicate: (section: LiteraryWorkSectionModel) => boolean): LiteraryWorkSectionModel => {
	const section = multiSectionLiteraryWork.content.find(predicate);
	if (section === undefined) {
		throw new Error('El escenario multi-sección del corpus no tiene la forma de sección que el caso pide');
	}
	return section;
};

const titledWithSeveralEpigraphs = findSection((section) => !!section.title && (section.epigraphs?.length ?? 0) > 1);
const untitled = findSection((section) => section.title === undefined);

const plainText = (html: string) => html.replace(/<[^>]+>/g, '').trim();

const precedes = (earlier: Node, later: Node) =>
	Boolean(earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING);

// Sin opciones, la sección lleva el ancla que la página le resolvería.
async function setup(
	section: LiteraryWorkSectionModel,
	{ anchor }: { anchor?: Slug } = { anchor: anchors[section.position] },
) {
	return render(LiteraryWorkSection, { inputs: { section, ...(anchor ? { anchor } : {}) } });
}

describe('LiteraryWorkSection', () => {
	it('pinta los epígrafes antes del título, y el título antes del cuerpo', async () => {
		await setup(titledWithSeveralEpigraphs);

		const heading = screen.getByRole('heading', { level: 2 });
		const body = screen.getByTestId('literary-work-section-body');
		const epigraphs = screen.getAllByTestId('editorial-note');

		expect(epigraphs.length).toBe(titledWithSeveralEpigraphs.epigraphs?.length);
		expect(epigraphs.every((epigraph) => precedes(epigraph, heading))).toBe(true);
		expect(precedes(heading, body)).toBe(true);
	});

	it('pinta los epígrafes en el orden de la sección', async () => {
		await setup(titledWithSeveralEpigraphs);

		const quotes = screen.getAllByTestId('editorial-note').map((epigraph) => within(epigraph).getByRole('blockquote'));

		expect(quotes.map((quote) => quote.textContent?.trim())).toEqual(
			(titledWithSeveralEpigraphs.epigraphs ?? []).map((epigraph) => plainText(epigraph.text)),
		);
	});

	it('lleva el ancla resuelta como id del título', async () => {
		await setup(titledWithSeveralEpigraphs);

		expect(screen.getByRole('heading', { level: 2, name: titledWithSeveralEpigraphs.title?.value }).id).toBe(
			anchors[titledWithSeveralEpigraphs.position],
		);
	});

	it('no pinta título en una sección que no lo tiene, pero sí su cuerpo', async () => {
		await setup(untitled);

		expect(screen.queryByRole('heading')).toBeNull();
		expect(screen.getByTestId('literary-work-section-body')).toBeTruthy();
	});

	it('no pinta el título sin un ancla que darle', async () => {
		await setup(titledWithSeveralEpigraphs, {});

		expect(screen.queryByRole('heading')).toBeNull();
	});

	it('no pinta bloques de epígrafe en una sección sin epígrafes', async () => {
		await setup(untitled);

		expect(screen.queryAllByTestId('editorial-note')).toHaveLength(0);
	});
});
