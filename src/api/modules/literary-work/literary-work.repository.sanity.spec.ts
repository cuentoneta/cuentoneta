import type { SanityClient } from '@sanity/client';
import { fn } from '@test-utils';
import {
	mixedMaterializationRawLiteraryWork,
	multiSectionRawLiteraryWork,
	onoffRawLiteraryWorksMock,
	onoffRawLiteraryWorksWithEpigraphs,
	onoffRawLiteraryWorksWithMultilineEpigraphs,
	onoffRawLiteraryWorksWithoutTags,
	onoffRawLiteraryWorksWithMediaSources,
	onoffRawLiteraryWorksWithTags,
	unmaterializedRawLiteraryWork,
} from '@mocks/onoff-raw-literary-works.mock';
import {
	onoffRawLiteraryWorkCatalogEntriesMock,
	onoffRawLiteraryWorksWithoutEditorialNote,
	onoffRawLiteraryWorkTeasersMock,
} from '@mocks/onoff-raw-literary-works.mock';
import { createMarkdown } from '@models/markdown.model';
import { LITERARY_WORK_EXCERPT_MAX_LENGTH } from '@models/literary-work-excerpt.model';
import { visibleText } from '@testing/corpus-prose';
import { isSpaceRecording } from '@models/media.model';
import { deriveSectionReadingTime } from '@models/reading-time-derivation.model';
import { createReadingTime, sumReadingTimes } from '@models/reading-time.model';
import type { ImageUrlResolver } from '../../_utils/functions';
import { MalformedLiteraryWorkError } from './literary-work.errors';
import { SanityLiteraryWorkRepository } from './literary-work.repository.sanity';
import { literaryWorkCatalogEntriesQuery } from '../../_queries/literary-work.query';

// El repository solo hace `fetch` (sin escritura), así que el spy del client implementa solo eso; se
// inyecta por el seam del constructor. Cada test arma su propio repository con el crudo que devuelve.
function repoReturning(raw: unknown): SanityLiteraryWorkRepository {
	const client = { fetch: fn(() => Promise.resolve(raw)) } as unknown as SanityClient;
	return new SanityLiteraryWorkRepository(client);
}

const INJECTED_URL = 'https://images.example.org/injected.png';

function repoWithImageResolver(raw: unknown): SanityLiteraryWorkRepository {
	const client = { fetch: fn(() => Promise.resolve(raw)) } as unknown as SanityClient;
	return new SanityLiteraryWorkRepository(client, fn<ImageUrlResolver>().mockReturnValue(INJECTED_URL));
}

describe('SanityLiteraryWorkRepository.fetchBySlug', () => {
	it('mapea el crudo a un agregado congelado con posiciones y total persistido', async () => {
		const literaryWork = await repoReturning(multiSectionRawLiteraryWork).fetchBySlug(
			'el-palacio-de-las-nueve-fronteras',
		);

		expect(Object.isFrozen(literaryWork)).toBe(true);
		expect(literaryWork?.content.map((section) => section.position)).toEqual(
			multiSectionRawLiteraryWork.content.map((_, index) => index),
		);
		expect(literaryWork?.sectionCount).toBe(multiSectionRawLiteraryWork.content.length);
		expect(literaryWork?.totalReadingTime).toBe(multiSectionRawLiteraryWork.totalReadingTime);
	});

	it('resuelve la portada, el autor y el avatar del anfitrión con el resolver inyectado', async () => {
		const [raw] = onoffRawLiteraryWorksWithMediaSources;

		const literaryWork = await repoWithImageResolver(raw).fetchBySlug(raw.slug);

		expect(literaryWork?.coverImage).toBe(INJECTED_URL);
		expect(literaryWork?.authors.every((author) => author.imageUrl === INJECTED_URL)).toBe(true);
		const [spaceRecording] = literaryWork?.mediaSources.filter(isSpaceRecording) ?? [];
		expect(spaceRecording?.data.hostAvatar).toBe(INJECTED_URL);
	});

	// El dato que no entra al dominio existió: obras con la fecha de publicación sin hora, que el value
	// object rechaza. Sobre una lectura puntual, el error crudo dice qué campo falló pero no de qué obra.
	it('nombra la obra cuando el crudo no se puede traducir', async () => {
		const repository = repoReturning({ ...onoffRawLiteraryWorksMock[0], publishedAt: '2022-01-23' });

		await expect(repository.fetchBySlug('una-venganza')).rejects.toThrow(MalformedLiteraryWorkError);
		await expect(repository.fetchBySlug('una-venganza')).rejects.toThrow('una-venganza');
	});

	it('preserva la causa original del rechazo', async () => {
		const repository = repoReturning({ ...onoffRawLiteraryWorksMock[0], publishedAt: '2022-01-23' });

		const error = await repository.fetchBySlug('una-venganza').catch((thrown: unknown) => thrown);

		expect((error as MalformedLiteraryWorkError).cause).toBeInstanceOf(Error);
		expect(String((error as MalformedLiteraryWorkError).cause)).toContain('2022-01-23');
	});

	it('convierte el body por el pipeline de sanitización', async () => {
		const literaryWork = await repoReturning(onoffRawLiteraryWorksMock[0]).fetchBySlug('x');

		expect(literaryWork?.content[0].bodyHtml).toContain('<strong>');
		expect(literaryWork?.content[0].bodyHtml).not.toContain('**');
	});

	it('sirve el total persistido de una obra recitada tal cual (no lo recalcula del texto)', async () => {
		const literaryWork = await repoReturning({ ...onoffRawLiteraryWorksMock[0], totalReadingTime: 40 }).fetchBySlug(
			'x',
		);

		expect(literaryWork?.totalReadingTime).toBe(40);
	});

	// Fallback de reading time del read-path: cuando el crudo no está backfilleado (campos en null), el
	// repository deriva el valor por sección en lectura, sin escribir — el único que persiste el derivado
	// es el script de backfill. El escenario *stale* (un derivado persistido inconsistente con el
	// cuerpo actual) está fuera de alcance acá: el read-path sirve el total persistido tal cual (write-once
	// confía en el publish); detectarlo/re-materializarlo es responsabilidad del script de backfill.
	it('deriva el reading time por sección igual que deriveSectionReadingTime, sin escribir', async () => {
		const client = { fetch: fn(() => Promise.resolve(unmaterializedRawLiteraryWork)) } as unknown as SanityClient;
		const literaryWork = await new SanityLiteraryWorkRepository(client).fetchBySlug('el-odio');

		unmaterializedRawLiteraryWork.content.forEach((rawSection, index) => {
			expect(literaryWork?.content[index].readingTime).toBe(deriveSectionReadingTime(createMarkdown(rawSection.body)));
		});
		// El total sin persistir es la suma exacta de las secciones derivadas (mismo algoritmo del dominio).
		const expectedTotal = sumReadingTimes(
			unmaterializedRawLiteraryWork.content.map((rawSection) =>
				deriveSectionReadingTime(createMarkdown(rawSection.body)),
			),
		);
		expect(literaryWork?.totalReadingTime).toBe(expectedTotal);
		// El read-path solo lee: el stub del client únicamente implementa `fetch` (cualquier intento de
		// escritura lanzaría), y se lo invoca una sola vez.
		expect(client.fetch).toHaveBeenCalledTimes(1);
	});

	it('sirve el reading time persistido de una sección y deriva el de la sección en null (materialización mixta)', async () => {
		const literaryWork = await repoReturning(mixedMaterializationRawLiteraryWork).fetchBySlug('x');

		expect(literaryWork?.content[0].readingTime).toBe(7);
		const derivedSecond = deriveSectionReadingTime(createMarkdown(mixedMaterializationRawLiteraryWork.content[1].body));
		expect(literaryWork?.content[1].readingTime).toBe(derivedSecond);
		// El total sin persistir combina el valor materializado y el derivado, sin recalcular el primero.
		expect(literaryWork?.totalReadingTime).toBe(sumReadingTimes([createReadingTime(7), derivedSecond]));
	});

	it('mapea un coverImage ausente a string vacío', async () => {
		const literaryWork = await repoReturning({ ...onoffRawLiteraryWorksMock[0], coverImage: null }).fetchBySlug('x');

		expect(literaryWork?.coverImage).toBe('');
	});

	it.each(onoffRawLiteraryWorksWithEpigraphs)(
		'mapea el epígrafe crudo del corpus a HTML saneado (%#)',
		async (rawLiteraryWork) => {
			const literaryWork = await repoReturning(rawLiteraryWork).fetchBySlug(rawLiteraryWork.slug);

			const rawReference = rawLiteraryWork.content.find((section) => section.epigraphs.length > 0)?.epigraphs[0]
				?.reference;
			const mappedEpigraph = literaryWork?.content.find((section) => (section.epigraphs?.length ?? 0) > 0)
				?.epigraphs?.[0];

			// El texto en Markdown (`*…*`) sale como énfasis saneado; la referencia en texto plano sobrevive.
			expect(mappedEpigraph?.text).toContain('<em>');
			expect(mappedEpigraph?.text).not.toContain('*');
			expect(mappedEpigraph?.reference).toContain(rawReference ?? '');
		},
	);

	// Sin esta guarda, un canon que perdiera el epígrafe multilínea dejaría el it.each de abajo sin
	// casos y la suite pasaría en verde sin haber ejercitado nada.
	it('el corpus declara al menos un epígrafe cortado en varias líneas', () => {
		expect(onoffRawLiteraryWorksWithMultilineEpigraphs.length).toBeGreaterThan(0);
	});

	it.each(onoffRawLiteraryWorksWithMultilineEpigraphs)(
		'conserva el corte de línea del epígrafe al materializar el HTML (%#)',
		async (rawLiteraryWork) => {
			const literaryWork = await repoReturning(rawLiteraryWork).fetchBySlug(rawLiteraryWork.slug);

			// Crudo y dominio se aparean por posición dentro de la misma obra, así que el índice del
			// epígrafe cortado en el origen es el que hay que leer en el resultado del mapeo.
			const rawEpigraphs = rawLiteraryWork.content.flatMap((section) => section.epigraphs);
			const multilineIndex = rawEpigraphs.findIndex((epigraph) => epigraph.text?.includes('\n'));
			expect(multilineIndex).toBeGreaterThanOrEqual(0);

			const rawText = rawEpigraphs[multilineIndex].text ?? '';
			const mappedText = literaryWork?.content.flatMap((section) => section.epigraphs ?? [])[multilineIndex]?.text;

			// La aserción va en positivo y sobre palabras completas: solo puede pasar si el <br> quedó
			// exactamente donde el origen cortaba. Una negativa ("no quedaron pegadas") aprobaría igual
			// si el término construido para buscar nunca hubiera podido aparecer en el HTML.
			const [beforeBreak, afterBreak] = rawText.split('\n');
			const lastWord = /([\p{L}\p{N}]+)[^\p{L}\p{N}]*$/u.exec(beforeBreak)?.[1];
			const firstWord = /^[^\p{L}\p{N}]*([\p{L}\p{N}]+)/u.exec(afterBreak)?.[1];
			expect(lastWord).toBeDefined();
			expect(firstWord).toBeDefined();

			expect(mappedText).toMatch(new RegExp(`${lastWord}[^\\p{L}\\p{N}]*<br\\s*/?>[^\\p{L}\\p{N}]*${firstWord}`, 'u'));
		},
	);

	it('lanza ante un epígrafe sin texto (mapeo defensivo en la frontera)', async () => {
		const broken = {
			...onoffRawLiteraryWorksMock[0],
			content: [{ ...onoffRawLiteraryWorksMock[0].content[0], epigraphs: [{ text: null, reference: null }] }],
		};

		// El rechazo viaja envuelto en el error del agregado, que nombra la obra; el motivo concreto
		// queda en la causa, que es donde se lee qué campo lo produjo.
		const error = await repoReturning(broken)
			.fetchBySlug('x')
			.catch((thrown: unknown) => thrown);

		expect(error).toBeInstanceOf(MalformedLiteraryWorkError);
		expect(String((error as MalformedLiteraryWorkError).cause)).toContain('Markdown inválido: contenido vacío');
	});

	it('convierte la nota editorial por el pipeline de sanitización', async () => {
		const literaryWork = await repoReturning(onoffRawLiteraryWorksMock[0]).fetchBySlug('x');

		expect(literaryWork?.editorialNote).toContain('<p>');
		expect(literaryWork?.editorialNote).not.toContain('**');
	});

	it('mapea a undefined la nota editorial de una obra que no la tiene', async () => {
		const literaryWork = await repoReturning(onoffRawLiteraryWorksWithoutEditorialNote[0]).fetchBySlug('x');

		expect(literaryWork?.editorialNote).toBeUndefined();
	});

	// Un coalesce a string vacío en la query haría lanzar a createMarkdown para toda obra sin nota:
	// la guarda por truthiness cubre el null y el vacío por igual.
	it('mapea a undefined una nota editorial vacía, sin lanzar', async () => {
		const literaryWork = await repoReturning({ ...onoffRawLiteraryWorksMock[0], editorialNote: '' }).fetchBySlug('x');

		expect(literaryWork?.editorialNote).toBeUndefined();
	});

	it('mapea las etiquetas de la obra a su modelo de dominio', async () => {
		const [rawLiteraryWork] = onoffRawLiteraryWorksWithTags;

		const literaryWork = await repoReturning(rawLiteraryWork).fetchBySlug(rawLiteraryWork.slug);

		expect(literaryWork?.tags.map((tag) => tag.slug)).toEqual(rawLiteraryWork.tags.map((raw) => raw.slug));
		expect(literaryWork?.tags.map((tag) => tag.title)).toEqual(rawLiteraryWork.tags.map((raw) => raw.title));
	});

	it('mapea a una lista vacía las etiquetas de una obra que no las tiene', async () => {
		const literaryWork = await repoReturning(onoffRawLiteraryWorksWithoutTags[0]).fetchBySlug('x');

		expect(literaryWork?.tags).toEqual([]);
	});

	// La mayoría del corpus crudo declara `mediaSources: []`, así que el caso se apoya en el selector por
	// capacidad: entrega una obra que sí los trae, en vez de atarse al slug de la que hoy los tiene.
	it('mapea los recursos multimedia de la obra, descartando los tipos que el dominio no modela', async () => {
		const [rawLiteraryWork] = onoffRawLiteraryWorksWithMediaSources;

		const literaryWork = await repoReturning(rawLiteraryWork).fetchBySlug(rawLiteraryWork.slug);

		const rawTypes = rawLiteraryWork.mediaSources.map((media) => media._type);
		expect(rawTypes).toContain('pdfLink');
		expect(literaryWork?.mediaSources.map((media) => media.type)).toEqual(
			rawTypes.filter((type) => type !== 'pdfLink'),
		);
	});

	// La proyección resuelve `audioUrl` dereferenciando el asset del archivo: es lo que el dominio
	// consume como `data.url` del space recording.
	it('resuelve la URL del audio en un space recording', async () => {
		const [rawLiteraryWork] = onoffRawLiteraryWorksWithMediaSources;
		const rawSpaceRecording = rawLiteraryWork.mediaSources.find((media) => media._type === 'spaceRecording');
		if (rawSpaceRecording?._type !== 'spaceRecording') throw new Error('el fixture no trae un space recording');

		const literaryWork = await repoReturning(rawLiteraryWork).fetchBySlug(rawLiteraryWork.slug);
		const spaceRecording = literaryWork?.mediaSources.find((media) => media.type === 'spaceRecording');

		expect((spaceRecording?.data as { url: string | null }).url).toBe(rawSpaceRecording.audioUrl);
	});

	it('devuelve null para un slug desconocido', async () => {
		expect(await repoReturning(null).fetchBySlug('no-existe')).toBeNull();
	});
});

describe('SanityLiteraryWorkRepository.fetchTeasers', () => {
	it('mapea el listado a teasers congelados con el extracto saneado', async () => {
		const { teasers, malformed } = await repoReturning(onoffRawLiteraryWorkTeasersMock).fetchTeasers({});

		expect(teasers).toHaveLength(onoffRawLiteraryWorkTeasersMock.length);
		expect(malformed).toEqual([]);
		teasers.forEach((teaser) => {
			expect(Object.isFrozen(teaser)).toBe(true);
			expect(teaser.excerpt.bodyHtml).not.toContain('**');
		});
	});

	it('resuelve la portada y los autores de cada teaser con el resolver inyectado', async () => {
		const { teasers } = await repoWithImageResolver(onoffRawLiteraryWorkTeasersMock).fetchTeasers({});

		const authors = teasers.flatMap((teaser) => teaser.authors);
		expect(teasers.length).toBeGreaterThan(0);
		expect(authors.length).toBeGreaterThan(0);
		expect(teasers.every((teaser) => teaser.coverImage === INJECTED_URL)).toBe(true);
		expect(authors.every((author) => author.imageUrl === INJECTED_URL)).toBe(true);
	});

	it('devuelve un listado vacío para un autor sin obras', async () => {
		const { teasers, malformed } = await repoReturning([]).fetchTeasers({ author: 'sin-obras' });

		expect(teasers).toEqual([]);
		expect(malformed).toEqual([]);
	});

	// El mapeo por obra falla rápido, pero la obra que no se puede traducir se reporta en vez de
	// propagarse: qué hacer con ella lo decide quien conoce el caso de uso, no este adaptador.
	it('reporta la obra mal formada sin llevarse puestas a las demás', async () => {
		const [sane, ...rest] = onoffRawLiteraryWorkTeasersMock;
		const broken = { ...sane, _id: `${sane._id}-rota`, slug: `${sane.slug}-rota`, totalReadingTime: null };

		const { teasers, malformed } = await repoReturning([broken, ...rest]).fetchTeasers({});

		expect(teasers).toHaveLength(rest.length);
		expect(malformed).toHaveLength(1);
		expect(malformed[0].slug).toBe(broken.slug);
		expect(String(malformed[0].cause)).toContain('totalReadingTime');
	});

	// Una obra sin líneas en blanco —poesía, o un cuerpo de un solo párrafo— llega de la query con la
	// sección entera como extracto.
	it('acota el extracto de un cuerpo sin líneas en blanco al largo visible máximo', async () => {
		const [sane] = onoffRawLiteraryWorkTeasersMock;
		const [opening] = sane.excerpt;
		const unbrokenBody = Array.from({ length: 10 }, () => opening.body).join('\n');

		const { teasers } = await repoReturning([{ ...sane, excerpt: [{ ...opening, body: unbrokenBody }] }]).fetchTeasers(
			{},
		);
		const { bodyHtml } = teasers[0].excerpt;

		expect(visibleText(bodyHtml).length).toBeLessThanOrEqual(LITERARY_WORK_EXCERPT_MAX_LENGTH);
		expect(bodyHtml.endsWith('…</p>')).toBe(true);
	});

	it('reporta como mal formada a la obra sin sección de apertura', async () => {
		const [sane] = onoffRawLiteraryWorkTeasersMock;
		const excerptless = { ...sane, excerpt: [] };

		const { teasers, malformed } = await repoReturning([excerptless]).fetchTeasers({});

		expect(teasers).toEqual([]);
		expect(malformed[0]).toBeInstanceOf(MalformedLiteraryWorkError);
	});
});

describe('SanityLiteraryWorkRepository.fetchCatalogEntries', () => {
	const [sane, ...rest] = onoffRawLiteraryWorkCatalogEntriesMock;

	it('mapea el listado a entradas congeladas de obra, sin nada que reportar', async () => {
		const { catalogEntries, malformed } = await repoReturning(
			onoffRawLiteraryWorkCatalogEntriesMock,
		).fetchCatalogEntries();

		expect(catalogEntries).toHaveLength(onoffRawLiteraryWorkCatalogEntriesMock.length);
		catalogEntries.forEach((entry) => {
			expect(Object.isFrozen(entry)).toBe(true);
			expect(entry.kind).toBe('literaryWork');
		});
		expect(malformed).toEqual([]);
	});

	it('pide la query del catálogo', async () => {
		const fetch = fn(() => Promise.resolve(onoffRawLiteraryWorkCatalogEntriesMock));
		const repository = new SanityLiteraryWorkRepository({ fetch } as unknown as SanityClient);

		await repository.fetchCatalogEntries();

		expect(fetch).toHaveBeenCalledWith(literaryWorkCatalogEntriesQuery);
	});

	// El orden lo da la query: el ACL entrega en el que recibe, así que un crudo invertido sale invertido.
	it('conserva el orden en que la query entrega las obras', async () => {
		const reversed = [...onoffRawLiteraryWorkCatalogEntriesMock].reverse();

		const { catalogEntries } = await repoReturning(reversed).fetchCatalogEntries();

		expect(catalogEntries.map(({ slug }) => slug)).toEqual(reversed.map(({ slug }) => slug));
	});

	it('reporta la obra sin tiempo de lectura persistido nombrando el campo, sin llevarse puestas a las demás', async () => {
		const broken = { ...sane, slug: `${sane.slug}-rota`, totalReadingTime: null };

		const { catalogEntries, malformed } = await repoReturning([broken, ...rest]).fetchCatalogEntries();

		expect(catalogEntries).toHaveLength(rest.length);
		expect(malformed).toHaveLength(1);
		expect(malformed[0].slug).toBe(broken.slug);
		expect(String(malformed[0].cause)).toContain('totalReadingTime');
	});

	it.each([
		['sin autores', { authors: [] }, 'sin autores'],
		['con título vacío', { title: '  ' }, 'título vacío'],
		['con slug mal formado', { slug: 'Una Obra' }, 'Slug inválido'],
	])('reporta la obra %s preservando la causa de la factory', async (_, override, cause) => {
		const broken = { ...sane, ...override };

		const { catalogEntries, malformed } = await repoReturning([broken, ...rest]).fetchCatalogEntries();

		expect(catalogEntries).toHaveLength(rest.length);
		expect(malformed).toHaveLength(1);
		expect(malformed[0]).toBeInstanceOf(MalformedLiteraryWorkError);
		expect(malformed[0].slug).toBe(broken.slug);
		expect(String(malformed[0].cause)).toContain(cause);
	});

	it('devuelve un listado vacío cuando no hay obras', async () => {
		expect(await repoReturning([]).fetchCatalogEntries()).toEqual({ catalogEntries: [], malformed: [] });
	});
});
