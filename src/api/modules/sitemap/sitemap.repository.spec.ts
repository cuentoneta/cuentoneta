import { evaluate, parse } from 'groq-js';
import { clearAllMocks, type Mock } from '@test-utils';
import {
	onoffAuthorDocumentsMock,
	onoffCollectionDocumentsMock,
	onoffLiteraryWorkDocumentsMock,
} from '@mocks/onoff-documents.mock';
import { isSlug } from '@models/slug.model';
import { sitemapSlugsQuery } from '@queries/sitemap.query';
import { readClient } from '../../_helpers/sanity-connector';
import { fetchSitemapSlugs } from './sitemap.repository';

/* eslint-disable no-restricted-syntax -- vi.mock/vi.fn: mock de módulo del cliente de Sanity; se migra a inyección de dependencias en #1503 */
vi.mock('../../_helpers/sanity-connector', () => ({ readClient: { fetch: vi.fn() } }));
/* eslint-enable no-restricted-syntax */

interface SitemapSlugsQueryResult {
	literaryWorks: { slug: string | null }[];
	authors: { slug: string | null }[];
	collections: { slug: string | null }[];
}

const [canonLiteraryWork] = onoffLiteraryWorkDocumentsMock;
const [canonAuthor] = onoffAuthorDocumentsMock;
const [canonCollection] = onoffCollectionDocumentsMock;

function withSlug<T extends { _id: string }>(document: T, slug: string): T {
	return { ...document, _id: `${document._id}-${slug}`, slug: { _type: 'slug', current: slug } };
}

// El cliente responde lo mismo que respondería Sanity: el resultado de evaluar la query real sobre los
// documentos, así el spec no inventa la forma cruda.
async function answerWith(dataset: unknown[]): Promise<SitemapSlugsQueryResult> {
	const result = (await (await evaluate(parse(sitemapSlugsQuery), { dataset })).get()) as SitemapSlugsQueryResult;
	(readClient.fetch as Mock).mockResolvedValue(result);
	return result;
}

const slugsOf = (result: SitemapSlugsQueryResult) =>
	[...result.literaryWorks, ...result.authors, ...result.collections].map(({ slug }) => slug);

describe('fetchSitemapSlugs', () => {
	const documents = [canonLiteraryWork, canonAuthor, canonCollection];

	beforeEach(() => {
		clearAllMocks();
	});

	it('keeps the slugs the domain can build', async () => {
		await answerWith(documents);

		const { literaryWorks, authors, collections } = await fetchSitemapSlugs();

		expect(literaryWorks.map(({ slug }) => slug)).toEqual([canonLiteraryWork.slug.current]);
		expect(authors.map(({ slug }) => slug)).toEqual([canonAuthor.slug.current]);
		expect(collections.map(({ slug }) => slug)).toEqual([canonCollection.slug.current]);
	});

	it('drops the slugs that pass the query but not the domain rule', async () => {
		const outsideTheAlphabet = ['foo_bar', 'café'];
		const queryResult = await answerWith([
			...documents,
			...outsideTheAlphabet.flatMap((slug) => [
				withSlug(canonLiteraryWork, slug),
				withSlug(canonAuthor, slug),
				withSlug(canonCollection, slug),
			]),
		]);
		// Sin esta precondición el caso pasaría aunque la query ya los podara, sin ejercitar el repository.
		expect(slugsOf(queryResult)).toEqual(expect.arrayContaining(outsideTheAlphabet));

		const published = slugsOf(await fetchSitemapSlugs());

		expect(published).toHaveLength(documents.length);
		published.forEach((slug) => expect(isSlug(slug)).toBe(true));
	});

	describe('the latest literary work date of the pages that list them', () => {
		const reference = (_id: string) => ({ _key: _id, _type: 'reference', _ref: _id });

		// Una obra del autor del canon, listada por la colección del canon: las dos páginas la ven.
		const listedLiteraryWork = (publishedAt: string) => {
			const literaryWork = {
				...withSlug(canonLiteraryWork, 'obra-posterior'),
				publishedAt,
				authors: [reference(canonAuthor._id)],
			};
			return [canonAuthor, { ...canonCollection, literaryWorks: [reference(literaryWork._id)] }, literaryWork];
		};

		// La fecha con hora y la desnuda son el mismo día: la política las compara contra una fecha sin
		// hora, así que tienen que llegarle con la misma forma.
		it.each(['2026-09-01T10:00:00Z', '2026-09-01'])('trims %s to the day', async (publishedAt) => {
			await answerWith(listedLiteraryWork(publishedAt));

			const { authors, collections } = await fetchSitemapSlugs();

			expect(authors[0]?.latestLiteraryWorkDate).toBe('2026-09-01');
			expect(collections[0]?.latestLiteraryWorkDate).toBe('2026-09-01');
		});

		it('leaves it undefined for a page that lists no literary work', async () => {
			await answerWith([canonAuthor, { ...canonCollection, literaryWorks: [] }]);

			const { authors, collections } = await fetchSitemapSlugs();

			expect(authors).toEqual([{ slug: canonAuthor.slug.current, latestLiteraryWorkDate: undefined }]);
			expect(collections).toEqual([{ slug: canonCollection.slug?.current, latestLiteraryWorkDate: undefined }]);
		});
	});
});
