// Core
import { RESPONSE_INIT } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { renderDeferBlocks } from '@testing/defer-blocks';
import { precedes } from '@testing/document-order';

// 3rd party modules
import { render, screen, within } from '@testing-library/angular';
import { restoreAllMocks, spyOn } from '@test-utils';
import { of, Subject, throwError, type Observable } from 'rxjs';

// Models
import {
	createLiteraryWork,
	type LiteraryWork,
	type LiteraryWorkCatalogEntry,
	type LiteraryWorkTeaser,
} from '@models/literary-work.model';
import { type Catalog, createCatalog } from '@models/catalog.model';
import { onoffLiteraryWorkCatalogEntriesMock } from '@mocks/onoff-literary-work-catalog-entries.mock';
import { createLiteraryWorkSection, resolveSectionAnchors } from '@models/literary-work-section.model';
import { createMarkdown } from '@models/markdown.model';
import { createReadingTime } from '@models/reading-time.model';
import { createSectionTitle } from '@models/section-title.model';
import { markdownToSanitizedHtml } from '@utils/markdown-pipeline.utils';
import {
	onoffLiteraryWorksMock,
	onoffLiteraryWorksSingleSection,
	onoffLiteraryWorksWithEditorialNote,
	onoffLiteraryWorksWithEpigraphs,
	onoffLiteraryWorksWithoutEditorialNote,
	onoffLiteraryWorksWithMultipleMediaSources,
	onoffLiteraryWorksWithoutMediaSources,
	onoffLiteraryWorksWithSectionTitles,
	multiSectionLiteraryWork,
} from '@mocks/onoff-literary-works.mock';
import { provideLiteraryWorkApiMock, StubLiteraryWorkApi } from '../../providers/literary-work.mock';
import { onoffCollectionsMock } from '@mocks/onoff-collections.mock';
import { provideCollectionApiMock, InMemoryCollectionApi } from '../../providers/collection.mock';
import { onoffLiteraryWorkTeasersMock } from '@mocks/onoff-literary-work-teasers.mock';
import { provideRouter } from '@angular/router';
import type { LiteraryWorkApi } from '../../providers/literary-work.provider';
import { HeadMetadata } from '../../directives/head-metadata.directive';
import { buildCanonicalUrl } from '@app-utils/build-canonical-url.util';
import { AppRoutes } from '../../app.routes';
import LiteraryWorkPage from './literary-work.page';

class StubFailingLiteraryWorkApi implements LiteraryWorkApi {
	constructor(private readonly status: number) {}

	public getBySlug(): Observable<LiteraryWork> {
		return throwError(() => new HttpErrorResponse({ status: this.status, statusText: 'error' }));
	}

	public getTeasers(): Observable<LiteraryWorkTeaser[]> {
		return throwError(() => new HttpErrorResponse({ status: this.status, statusText: 'error' }));
	}

	public getCatalog(): Observable<Catalog<LiteraryWorkCatalogEntry>> {
		return throwError(() => new HttpErrorResponse({ status: this.status, statusText: 'error' }));
	}
}

// Sustituye el timing del entorno, no el dato: el test decide cuándo llega la obra, que es lo único que
// permite observar el estado intermedio. Los stubs emiten sincrónico y el skeleton nunca alcanza a verse.
class ControllableLiteraryWorkApi implements LiteraryWorkApi {
	private readonly work = new Subject<LiteraryWork>();

	public getBySlug(): Observable<LiteraryWork> {
		return this.work.asObservable();
	}

	// El control es sobre la obra que se lee: las sugerencias del pie llegan resueltas del corpus,
	// para que el estado intermedio que estos casos observan sea el de la obra y no el del bloque.
	public getTeasers(): Observable<LiteraryWorkTeaser[]> {
		return of([...onoffLiteraryWorkTeasersMock]);
	}

	public getCatalog(): Observable<Catalog<LiteraryWorkCatalogEntry>> {
		return of(createCatalog(onoffLiteraryWorkCatalogEntriesMock, onoffLiteraryWorkCatalogEntriesMock.length));
	}

	public emit(literaryWork: LiteraryWork): void {
		this.work.next(literaryWork);
	}
}

// Obra representativa del canon para los casos que solo necesitan una obra cualquiera (su slug, o el
// camino de error): se toma de la colección, no por import directo de un mock específico.
const [representativeLiteraryWork] = onoffLiteraryWorksMock;

// Una palabra del cuerpo saneado (sin tags) de la primera sección, derivada de la propia obra en vez
// de un texto clavado de una obra concreta.
const firstBodyWord = (literaryWork: LiteraryWork): string => {
	const bodyText = literaryWork.content[0].bodyHtml.replace(/<[^>]+>/g, ' ');
	const [word] = bodyText.match(/\p{L}{6,}/gu) ?? [];
	if (word === undefined) {
		throw new Error(`La primera sección de "${literaryWork.slug}" no tiene texto de cuerpo`);
	}
	return word;
};

// La página pinta con el mismo bloque del Design System la nota editorial y cada epígrafe, así que el
// testid no alcanza para elegir uno: se lo identifica por una palabra de su propio texto.
const editorialNoteBlockContaining = (blocks: readonly HTMLElement[], word: string): HTMLElement => {
	const block = blocks.find((candidate) => new RegExp(word, 'i').test(candidate.textContent ?? ''));
	if (block === undefined) {
		throw new Error(`Ningún bloque de nota editorial contiene "${word}"`);
	}
	return block;
};

// Payload que combina varios vectores XSS con texto benigno alrededor. Se procesa por el mismo
// pipeline de dominio que el corpus, así el bodyHtml es realmente SanitizedHtml — no un string
// clavado — y el test ejercita la cadena real pipeline → SanitizedHtml → [innerHTML]+bypass.
const MALICIOUS_MARKDOWN = [
	'Comienzo legible de la obra maliciosa.',
	'',
	'<script>window.__xssExecuted = true;</script>',
	'',
	'<img src=x onerror="window.__xssExecuted = true">',
	'',
	'[enlace trampa](javascript:window.__xssExecuted=true)',
	'',
	'Final legible de la obra maliciosa.',
].join('\n');

// Deriva del canon una obra cuya única sección tiene un cuerpo malicioso saneado, reusando el resto
// de la metadata de una obra real (sin hand-authorear un mock nuevo).
const literaryWorkWithMaliciousBody = (base: LiteraryWork): LiteraryWork => {
	const body = createMarkdown(MALICIOUS_MARKDOWN);
	return createLiteraryWork({
		_id: `${base._id}-xss`,
		slug: `${base.slug}-xss`,
		title: base.title,
		authors: [...base.authors],
		coverImage: base.coverImage,
		content: [
			createLiteraryWorkSection({
				position: 0,
				bodyHtml: markdownToSanitizedHtml(body),
				readingTime: createReadingTime(1),
			}),
		],
		mediaSources: [...base.mediaSources],
		resources: [...base.resources],
		tags: [...base.tags],
		originalPublication: base.originalPublication,
		publishedAt: base.publishedAt,
	});
};

// Deriva del canon una obra con una sección por título pedido, todas con el cuerpo de la obra base: sirve
// a los bordes de los títulos —repetidos, sin caracteres slugificables— que el corpus no ejercita.
const literaryWorkWithSectionTitles = (base: LiteraryWork, titles: readonly string[]): LiteraryWork =>
	createLiteraryWork({
		_id: `${base._id}-titles`,
		slug: `${base.slug}-titles`,
		title: base.title,
		authors: [...base.authors],
		coverImage: base.coverImage,
		content: titles.map((title, position) =>
			createLiteraryWorkSection({
				position,
				title: createSectionTitle(title),
				bodyHtml: base.content[0].bodyHtml,
				readingTime: base.content[0].readingTime,
			}),
		),
		mediaSources: [...base.mediaSources],
		resources: [...base.resources],
		tags: [...base.tags],
		originalPublication: base.originalPublication,
		publishedAt: base.publishedAt,
	});

// Estos tests cubren el layout de la página, sus estados y el cableado del contexto de navegación.
// La cobertura de extremo a extremo y las variantes en Storybook viven en sus propios issues.
describe('LiteraryWorkPage', () => {
	const setup = async (
		literaryWork: LiteraryWork,
		options: {
			api?: LiteraryWorkApi;
			responseInit?: ResponseInit;
			navigation?: string;
			navigationSlug?: string;
		} = {},
	) => {
		return await render(LiteraryWorkPage, {
			providers: [
				provideLiteraryWorkApiMock(
					options.api ?? new StubLiteraryWorkApi({ literaryWork, teasers: onoffLiteraryWorkTeasersMock }),
				),
				provideCollectionApiMock(new InMemoryCollectionApi(onoffCollectionsMock)),
				provideRouter([]),
				...(options.responseInit ? [{ provide: RESPONSE_INIT, useValue: options.responseInit }] : []),
			],
			inputs: {
				slug: literaryWork.slug,
				...(options.navigation ? { navigation: options.navigation } : {}),
				...(options.navigationSlug ? { navigationSlug: options.navigationSlug } : {}),
			},
		});
	};

	afterEach(() => restoreAllMocks());

	// Afirma la promesa del comentario de la plantilla —el esqueleto se pinta con `@if`/`@else` planos—
	// que hasta acá ningún test sostenía: quitarlo no rompía nada.
	describe('estado de carga', () => {
		it('muestra el esqueleto de página hasta que la obra llega, y el contenido después', async () => {
			const api = new ControllableLiteraryWorkApi();
			await setup(representativeLiteraryWork, { api });

			// Control positivo doble: el esqueleto está y el contenido todavía no. Sin la segunda mitad, un
			// esqueleto que conviviera con el contenido pasaría igual.
			expect(screen.getByTestId('literary-work-page-skeleton')).toBeTruthy();
			expect(screen.queryByRole('heading', { level: 1 })).toBeNull();

			api.emit(representativeLiteraryWork);

			expect(await screen.findByRole('heading', { level: 1, name: representativeLiteraryWork.title })).toBeTruthy();
			expect(screen.queryByTestId('literary-work-page-skeleton')).toBeNull();
		});
	});

	// Test de aceptación del criterio principal de la página: una obra de una sola sección ofrece al
	// lector título como encabezado principal, byline de autoría, indicador de tiempo de lectura,
	// control de compartir y el cuerpo saneado legible. Se corre sobre el selector mono-sección —hoy
	// todo el corpus— y consolida en un solo caso las aserciones que antes estaban dispersas.
	it.each(onoffLiteraryWorksSingleSection)(
		'ofrece las affordances de lectura de la obra mono-sección "$slug"',
		async (literaryWork) => {
			await setup(literaryWork);

			expect(await screen.findByRole('heading', { level: 1, name: literaryWork.title })).toBeTruthy();
			expect(screen.getByText(literaryWork.authors[0].name)).toBeTruthy();
			expect(screen.getByText(new RegExp(`${literaryWork.totalReadingTime} minutos de lectura`))).toBeTruthy();
			expect(screen.getByRole('button', { name: /compartir/i })).toBeTruthy();

			// Cuerpo saneado legible: una palabra del cuerpo de la propia obra (sin tags) aparece en el DOM.
			expect((await screen.findAllByText(new RegExp(firstBodyWord(literaryWork), 'i'))).length).toBeGreaterThan(0);
		},
	);

	// El cuerpo se pinta dentro del componente que lo posee —igual que la nota editorial—, no volcado
	// suelto en la plantilla: de ahí cuelgan el bypass y las reglas tipográficas del cuerpo.
	it.each(onoffLiteraryWorksMock)(
		'pinta el cuerpo de "$slug" dentro del componente del cuerpo de sección',
		async (literaryWork) => {
			await setup(literaryWork);

			const sectionBodies = await screen.findAllByTestId('literary-work-section-body');
			expect(sectionBodies.length).toBe(literaryWork.content.length);
			expect(sectionBodies[0].textContent).toMatch(new RegExp(firstBodyWord(literaryWork), 'i'));
		},
	);

	it('renderiza el cuerpo malicioso saneado de forma inerte en el DOM', async () => {
		const { container } = await setup(literaryWorkWithMaliciousBody(representativeLiteraryWork));

		// El texto benigno del cuerpo sí llega al lector...
		expect(await screen.findByText(/Final legible de la obra maliciosa/i)).toBeTruthy();

		// ...pero ningún vector sobrevive como elemento ejecutable ni como atributo de handler en el DOM
		// renderizado por [innerHTML]+bypassSecurityTrustHtml. Se consulta el `container` del render, que
		// acota la aserción al árbol de la página: la ausencia de estos tags/atributos no se expresa por
		// rol de ATL, de ahí el acceso directo al nodo. (No se afirma ausencia de <img> a secas: la página
		// renderiza la portada legítima; el handler malicioso lo cubre el selector [onerror] de abajo.)
		/* eslint-disable testing-library/no-container, testing-library/no-node-access */
		expect(container.querySelector('script')).toBeNull();
		expect(container.querySelector('a[href^="javascript:"]')).toBeNull();
		expect(container.querySelector('[onerror], [onclick], [onload], [onmouseover]')).toBeNull();
		/* eslint-enable testing-library/no-container, testing-library/no-node-access */
	});

	it.each(onoffLiteraryWorksWithSectionTitles)(
		'renderiza el título de sección de "$slug" con su ancla',
		async (literaryWork) => {
			await setup(literaryWork);

			const index = literaryWork.content.findIndex((section) => section.title !== undefined);
			const sectionTitle = literaryWork.content[index]?.title;
			if (sectionTitle === undefined) {
				throw new Error(
					`"${literaryWork.slug}" está en onoffLiteraryWorksWithSectionTitles pero no tiene sección con título`,
				);
			}

			const heading = await screen.findByRole('heading', { level: 2, name: sectionTitle.value });
			expect(heading.getAttribute('id')).toBe(resolveSectionAnchors(literaryWork.content)[index]);
		},
	);

	// `toAnchor()` no da slug para este título: la sección cae al ancla posicional en vez de tumbar el render.
	it('sirve la obra cuyo título de sección no tiene caracteres slugificables, con un ancla por posición', async () => {
		await setup(literaryWorkWithSectionTitles(representativeLiteraryWork, ['* * *']));

		expect(await screen.findByRole('heading', { level: 1, name: representativeLiteraryWork.title })).toBeTruthy();
		expect(screen.getByRole('heading', { level: 2, name: '* * *' }).id).toBe('seccion-1');
	});

	it('da anclas distintas a dos secciones con el mismo título', async () => {
		const [title] = onoffLiteraryWorksWithSectionTitles.flatMap((literaryWork) =>
			literaryWork.content.flatMap((section) => (section.title ? [section.title.value] : [])),
		);
		const literaryWork = literaryWorkWithSectionTitles(representativeLiteraryWork, [title, title]);
		await setup(literaryWork);

		const ids = (await screen.findAllByRole('heading', { level: 2, name: title })).map((heading) => heading.id);
		expect(new Set(ids).size).toBe(2);
		expect(ids).toEqual(resolveSectionAnchors(literaryWork.content));
	});

	// El título sale del componente del Design System: se afirma su clase de escala y no la tipografía
	// fina, que fija el spec del componente; happy-dom no carga las hojas de estilo.
	it.each(onoffLiteraryWorksWithSectionTitles)(
		'pinta los títulos de sección de "$slug" con el componente del Design System',
		async (literaryWork) => {
			await setup(literaryWork);

			for (const section of literaryWork.content) {
				if (section.title === undefined) continue;
				const heading = await screen.findByRole('heading', { level: 2, name: section.title.value });
				expect(heading).toHaveClass('source-serif-2-5xl');
			}
		},
	);

	it.each(onoffLiteraryWorksSingleSection)(
		'no separa con divisores la obra mono-sección "$slug"',
		async (literaryWork) => {
			await setup(literaryWork);

			expect(await screen.findByRole('heading', { level: 1, name: literaryWork.title })).toBeTruthy();
			expect(screen.queryAllByTestId('section-divider')).toHaveLength(0);
		},
	);

	describe('obra multi-sección', () => {
		const sections = multiSectionLiteraryWork.content;
		const anchors = resolveSectionAnchors(sections);

		// Reparte los bloques pintados entre las secciones. Epígrafes y cuerpos salen en el orden de la obra,
		// así que se aparean por conteo; el título, por su ancla.
		const partsBySection = () => {
			const notes = screen.getAllByTestId('editorial-note');
			const headings = screen.getAllByRole('heading', { level: 2 });
			const bodies = screen.getAllByTestId('literary-work-section-body');
			let next = 0;
			return sections.map((section, index) => {
				const epigraphs = notes.slice(next, next + (section.epigraphs?.length ?? 0));
				next += epigraphs.length;
				const heading = headings.find((candidate) => candidate.id === anchors[section.position]);
				const body = bodies[index];
				return { epigraphs, heading, body, first: epigraphs[0] ?? heading ?? body };
			});
		};

		it('pinta el cuerpo de cada sección', async () => {
			await setup(multiSectionLiteraryWork);

			expect(await screen.findAllByTestId('literary-work-section-body')).toHaveLength(sections.length);
		});

		it('titula solo las secciones con título, cada una con su ancla', async () => {
			await setup(multiSectionLiteraryWork);

			const headings = await screen.findAllByRole('heading', { level: 2 });
			const titled = sections.filter((section) => section.title !== undefined);

			expect(headings.map((heading) => heading.textContent?.trim())).toEqual(
				titled.map((section) => section.title?.value),
			);
			expect(headings.map((heading) => heading.id)).toEqual(titled.map((section) => anchors[section.position]));
		});

		it('pinta los epígrafes de cada sección antes de su título', async () => {
			await setup(multiSectionLiteraryWork);

			await screen.findAllByTestId('editorial-note');

			for (const { epigraphs, heading } of partsBySection()) {
				if (heading === undefined) continue;
				expect(epigraphs.every((epigraph) => precedes(epigraph, heading))).toBe(true);
			}
		});

		it('separa con un divisor anunciado cada sección de la anterior, también la que no tiene título', async () => {
			await setup(multiSectionLiteraryWork);

			const dividers = await screen.findAllByTestId('section-divider');
			const sectionParts = partsBySection();

			expect(dividers).toHaveLength(sections.length - 1);
			expect(dividers.every((divider) => divider.getAttribute('role') === 'separator')).toBe(true);
			// El divisor cierra la sección anterior y abre la siguiente antes que cualquiera de sus partes.
			dividers.forEach((divider, index) => {
				expect(precedes(sectionParts[index].body, divider)).toBe(true);
				expect(precedes(divider, sectionParts[index + 1].first)).toBe(true);
			});
		});
	});

	it.each(onoffLiteraryWorksWithEditorialNote)(
		'renderiza la nota editorial de "$slug" en el bloque del Design System',
		async (literaryWork) => {
			await setup(literaryWork);

			const noteText = (literaryWork.editorialNote ?? '').replace(/<[^>]+>/g, ' ');
			const [noteWord] = noteText.match(/\p{L}{6,}/gu) ?? [];
			if (noteWord === undefined) {
				throw new Error(`La nota editorial de "${literaryWork.slug}" no tiene texto`);
			}

			expect(screen.getAllByText(new RegExp(noteWord, 'i')).length).toBeGreaterThan(0);

			// La nota se pinta dentro del bloque del Design System, no suelta en la página: sin esto el
			// caso pasaría igual con el HTML volcado directamente en el template. Se lo identifica por su
			// texto y no por su posición, porque los epígrafes usan el mismo bloque en otra variante.
			const noteBlock = editorialNoteBlockContaining(await screen.findAllByTestId('editorial-note'), noteWord);

			// La nota se anuncia como región propia: sin el rótulo, quien navega por landmarks no tiene
			// forma de saber que dejó de leer la obra y pasó a leer a la redacción.
			expect(await screen.findByRole('complementary', { name: 'Nota editorial' })).toBeTruthy();
			// La nota no transporta atribución, así que el pie de la figura no debe existir.
			expect(within(noteBlock).queryByTestId('reference')).toBeNull();
		},
	);

	// El epígrafe es una cita de un tercero dentro de la obra: lo pinta el mismo bloque del Design
	// System en su variante `highlight`, que es la que existe para este caso.
	it.each(onoffLiteraryWorksWithEpigraphs)(
		'pinta los epígrafes de "$slug" como cita del Design System',
		async (literaryWork) => {
			await setup(literaryWork);

			const [epigraph] = literaryWork.content.flatMap((section) => [...(section.epigraphs ?? [])]);
			const epigraphText = epigraph.text.replace(/<[^>]+>/g, ' ');
			const [epigraphWord] = epigraphText.match(/\p{L}{6,}/gu) ?? [];
			if (epigraphWord === undefined) {
				throw new Error(`El epígrafe de "${literaryWork.slug}" no tiene texto`);
			}

			const epigraphBlock = editorialNoteBlockContaining(await screen.findAllByTestId('editorial-note'), epigraphWord);

			// La variante `highlight` cita a un tercero, y por eso rinde <blockquote> y no <aside>: es la
			// distinción semántica que la página perdería si volviera a volcar el epígrafe a mano.
			expect(within(epigraphBlock).getByRole('blockquote')).toBeTruthy();
			// La atribución acompaña al epígrafe que la trae; el canon podría sumar mañana uno sin fuente, y
			// la variante `highlight` cubre los dos casos.
			if (epigraph.reference === undefined) {
				expect(within(epigraphBlock).queryByTestId('reference')).toBeNull();
			} else {
				expect(within(epigraphBlock).getByTestId('reference')).toBeTruthy();
			}
		},
	);

	it.each(onoffLiteraryWorksWithoutEditorialNote)(
		'omite el bloque de nota editorial en "$slug", que no la tiene',
		async (literaryWork) => {
			await setup(literaryWork);

			expect(await screen.findByRole('heading', { level: 1, name: literaryWork.title })).toBeTruthy();

			// Sin nota editorial, los únicos bloques del Design System que quedan son los epígrafes: si la
			// página pintara una nota vacía, este conteo la delataría.
			const epigraphCount = literaryWork.content.reduce(
				(total, section) => total + (section.epigraphs?.length ?? 0),
				0,
			);
			expect(screen.queryAllByTestId('editorial-note').length).toBe(epigraphCount);
		},
	);

	// La página monta el bloque de formatos, no lo implementa: estos casos afirman el cableado —que la
	// obra le llegue y que su ausencia no deje nada dibujado—, y el comportamiento del bloque lo cubre
	// su propio spec.
	describe('bloque de formatos multimedia', () => {
		const [workWithFormats] = onoffLiteraryWorksWithMultipleMediaSources;
		const [workWithoutFormats] = onoffLiteraryWorksWithoutMediaSources;

		it('ofrece los formatos de una obra que trae varios', async () => {
			const { fixture } = await setup(workWithFormats);

			await renderDeferBlocks(fixture);

			expect(screen.getByRole('heading', { name: /diferentes formatos/i })).toBeInTheDocument();
			expect(screen.getByRole('group', { name: 'Formatos disponibles' })).toBeInTheDocument();
		});

		// El bloque no está en el primer render y llega recién cuando el diferido se resuelve. No es una
		// prueba de lo que sirve el servidor —el entorno de tests no renderiza en servidor—, sino de que
		// el diferido sigue en su lugar: sin este caso, sacarlo no rompería nada.
		it('no forma parte del render inicial', async () => {
			await setup(workWithFormats);

			expect(screen.queryByRole('heading', { name: /diferentes formatos/i })).not.toBeInTheDocument();
			expect(screen.queryByRole('group', { name: 'Formatos disponibles' })).not.toBeInTheDocument();
		});

		// La aserción de que el chunk no se pide: el marcador de posición existe solo dentro del bloque
		// diferido, así que su ausencia dice que el bloque ni siquiera se instanció y no queda
		// disparador que pueda descargarlo.
		it('declara el bloque diferido de formatos cuando la obra trae recursos', async () => {
			await setup(workWithFormats);

			expect(screen.getByTestId('media-formats-placeholder')).toBeInTheDocument();
		});

		it('no declara el bloque diferido de formatos cuando la obra no trae multimedia', async () => {
			await setup(workWithoutFormats);

			expect(screen.queryByTestId('media-formats-placeholder')).not.toBeInTheDocument();
		});

		it('no dibuja el bloque cuando la obra no trae multimedia', async () => {
			const { fixture } = await setup(workWithoutFormats);

			await renderDeferBlocks(fixture);

			expect(screen.queryByRole('heading', { name: /formatos?/i })).not.toBeInTheDocument();
			expect(screen.queryByRole('group', { name: 'Formatos disponibles' })).not.toBeInTheDocument();
		});
	});

	// La página transporta el contexto de navegación y elige con él la variante; qué sugiere cada
	// variante lo cubre el spec del despachador. Se afirma por el encabezado que cada una escribe,
	// que es lo observable de haber elegido bien.
	describe('sugerencias de lectura', () => {
		const [work] = onoffLiteraryWorksSingleSection;

		// Las dos variantes encabezan con "Más obras de …", así que lo que distingue a cuál se eligió es
		// el nombre: el de la colección o el del autor.
		it('ofrece las de la colección cuando se entró desde una', async () => {
			const { fixture } = await setup(work, { navigation: 'collection', navigationSlug: onoffCollectionsMock[0].slug });

			await renderDeferBlocks(fixture);

			expect(
				screen.getByRole('heading', { name: `Más obras de ${onoffCollectionsMock[0].title}` }),
			).toBeInTheDocument();
		});

		it('ofrece las del autor cuando se entró desde su listado', async () => {
			const { fixture } = await setup(work, { navigation: 'author', navigationSlug: work.authors[0].slug });

			await renderDeferBlocks(fixture);

			expect(screen.getByRole('heading', { name: `Más obras de ${work.authors[0].name}` })).toBeInTheDocument();
		});

		// Una obra abierta por URL directa no trae contexto, y aun así tiene que ofrecer a dónde seguir:
		// se cae al autor de la propia obra.
		it('cae en las del autor de la obra cuando no hay contexto en la ruta', async () => {
			const { fixture } = await setup(work);

			await renderDeferBlocks(fixture);

			expect(screen.getByRole('heading', { name: `Más obras de ${work.authors[0].name}` })).toBeInTheDocument();
		});
	});

	// La política de cabecera la escriben las hostDirectives de SEO de la página; estos casos fijan lo
	// observable a través de ellas y el borde sin obra, donde ambas hacen early-return.
	describe('metadata de la cabecera', () => {
		it('marca la página como indexable', async () => {
			const robotsSpy = spyOn(HeadMetadata.prototype, 'setRobots');

			await setup(representativeLiteraryWork);

			expect(robotsSpy).toHaveBeenCalledWith('index, follow');
		});

		// Sin obra no hay señal que escribir: las directivas no emiten nada y rige el default del
		// documento hasta que los datos llegan.
		it('no emite robots cuando la obra no carga', async () => {
			const robotsSpy = spyOn(HeadMetadata.prototype, 'setRobots');

			await setup(representativeLiteraryWork, { api: new StubFailingLiteraryWorkApi(404) });

			expect(robotsSpy).not.toHaveBeenCalled();
		});

		it('titula la página con el título de la obra y su byline', async () => {
			const titleSpy = spyOn(HeadMetadata.prototype, 'setTitle');

			await setup(representativeLiteraryWork);

			const byline = representativeLiteraryWork.authors.map((author) => author.name).join(', ');
			expect(titleSpy).toHaveBeenCalledWith(`${representativeLiteraryWork.title} - ${byline}`);
		});

		it('emite un canonical self-referencial derivado del slug de la obra', async () => {
			const canonicalSpy = spyOn(HeadMetadata.prototype, 'setCanonicalUrl');

			await setup(representativeLiteraryWork);

			expect(canonicalSpy).toHaveBeenCalledWith(
				buildCanonicalUrl(`${AppRoutes.LiteraryWork}/${representativeLiteraryWork.slug}`),
			);
		});
	});

	it('should render the not-found state and mark the SSR response as 404', async () => {
		const responseInit: ResponseInit = {};
		await setup(representativeLiteraryWork, { api: new StubFailingLiteraryWorkApi(404), responseInit });

		expect(await screen.findByText(/no encontramos esta obra/i)).toBeTruthy();
		expect(responseInit.status).toBe(404);
	});

	// Un 200 acá lo cachearía el borde como si fuera contenido, sin purga que lo desaloje.
	it('should mark the SSR response as 503 when the failure is not a 404', async () => {
		const responseInit: ResponseInit = {};
		await setup(representativeLiteraryWork, { api: new StubFailingLiteraryWorkApi(500), responseInit });

		expect(await screen.findByText(/no encontramos esta obra/i)).toBeTruthy();
		expect(responseInit.status).toBe(503);
	});
});
