import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import type { CollectionDto, CollectionTeaserDto } from '@models/collection.dto';
import { respondWith, toDto } from '@testing/http-response';
import {
	onoffCollectionsMock,
	onoffCollectionsWithSampleImageryMock,
	onoffCollectionTeasersMock,
} from '@mocks/onoff-collections.mock';
import { environment } from '../environments/environment';
import { Endpoints } from './endpoints';
import { CollectionApi, HttpCollectionApi } from './collection.provider';
import { provideCollectionApiMock, InMemoryCollectionApi } from './collection.mock';

const [canon] = onoffCollectionsMock;
const [sampleCanon] = onoffCollectionsWithSampleImageryMock;

describe('HttpCollectionApi', () => {
	let api: HttpCollectionApi;
	let http: HttpTestingController;
	const url = `${environment.apiUrl}${Endpoints.Collection}`;

	beforeEach(() => {
		TestBed.configureTestingModule({
			providers: [provideHttpClient(), provideHttpClientTesting()],
		});
		api = TestBed.inject(HttpCollectionApi);
		http = TestBed.inject(HttpTestingController);
	});

	afterEach(() => {
		http.verify();
	});

	it('rebuilds the aggregate from the response payload', async () => {
		const dto = toDto<CollectionDto>(canon);

		const collection = await respondWith(http, api.getBySlug(dto.slug), `${url}/${dto.slug}`, dto);

		expect(collection.slug).toBe(canon?.slug);
		expect(collection.title).toBe(canon?.title);
		expect(collection.literaryWorks).toHaveLength(canon?.literaryWorks.length ?? 0);
		expect(Object.isFrozen(collection)).toBe(true);
	});

	// Un servidor que mande campos de más en el extracto —uno desactualizado, que todavía sirva la forma
	// de sección— no debe tirar la página: el DTO llega con `readingTime` y `position` inyectados y se
	// afirma que la frontera lo acepta y rehidrata igual. Lo que haría fallar este caso es endurecer el
	// schema a `strictObject`, que pasaría a rechazar la respuesta entera.
	it('tolerates an excerpt in the response carrying fields the DTO does not declare', async () => {
		const dto = toDto<CollectionDto>(canon);
		const [firstWork] = dto.literaryWorks;
		const tampered = {
			...dto,
			literaryWorks: [
				{ ...firstWork, excerpt: { ...firstWork.excerpt, readingTime: 7, position: 0 } },
				...dto.literaryWorks.slice(1),
			],
		};

		const collection = await respondWith(http, api.getBySlug(dto.slug), `${url}/${dto.slug}`, tampered);
		const [work] = collection.literaryWorks;

		expect(work.excerpt.bodyHtml).toBe(canon?.literaryWorks[0]?.excerpt.bodyHtml);
		expect(work.excerpt).not.toHaveProperty('readingTime');
		expect(work.excerpt).not.toHaveProperty('position');
	});

	// Derivarlo en la factory es lo que impide que el servidor mande un total que no coincida.
	it('derives the count instead of trusting the payload', async () => {
		const dto = { ...toDto<CollectionDto>(canon), count: 99 };

		const collection = await respondWith(http, api.getBySlug(dto.slug), `${url}/${dto.slug}`, dto);

		expect(collection.count).toBe(canon?.literaryWorks.length);
	});

	// El listado sirve la vista de catálogo: cada colección con su total, sin sus obras.
	it('rebuilds the listing as teasers', async () => {
		const dto = toDto<CollectionTeaserDto[]>(onoffCollectionTeasersMock);

		const teasers = await respondWith(http, api.getAll(), url, dto);

		expect(teasers).toHaveLength(onoffCollectionTeasersMock.length);
		expect(teasers.map(({ slug }) => slug)).toEqual(onoffCollectionTeasersMock.map(({ slug }) => slug));
		teasers.forEach((teaser, index) => {
			expect(teaser.literaryWorks).toEqual([]);
			expect(teaser.count).toBe(onoffCollectionTeasersMock[index]?.count);
		});
	});

	// El listado tiene su propio schema y este es el único caso que lo ejercita de verdad: un `count`
	// que no es número atraviesa la factory —que solo lo compara contra 1, y esa comparación es falsa
	// para un string— así que si el schema dejara de validar sus elementos, nadie más lo atajaría.
	it('rejects a listing whose count is not a number', async () => {
		const [teaser] = toDto<CollectionTeaserDto[]>(onoffCollectionTeasersMock);
		const dto = [{ ...teaser, count: 'muchas' }];

		await expect(respondWith(http, api.getAll(), url, dto)).rejects.toThrow();
	});

	// La unión discriminada llega en la respuesta como datos planos: sin validarla, el componente que la
	// discrimina recibiría una tupla incompleta y lo descubriría al renderizar.
	it('rejects a sample of imagery without three covers', async () => {
		const dto = { ...toDto<CollectionDto>(sampleCanon), imagery: { kind: 'sample', images: ['a.png', 'b.png'] } };

		await expect(respondWith(http, api.getBySlug(dto.slug), `${url}/${dto.slug}`, dto)).rejects.toThrow();
	});

	// El largo del abanico es una garantía de dos lados: el caso anterior cubre el corto y este el largo.
	// Con el schema vigente lo rechaza zod, que corre antes que la factory; pero el largo está validado
	// dos veces, así que degradar la tupla del DTO a un array sin cota tampoco haría fallar este caso: lo
	// atajaría la invariante de dominio.
	it('rejects a sample of imagery with a fourth cover', async () => {
		const dto = {
			...toDto<CollectionDto>(sampleCanon),
			imagery: { kind: 'sample', images: ['a.png', 'b.png', 'c.png', 'd.png'] },
		};

		await expect(respondWith(http, api.getBySlug(dto.slug), `${url}/${dto.slug}`, dto)).rejects.toThrow();
	});

	it('rejects a payload whose imagery kind is unknown', async () => {
		const dto = { ...toDto<CollectionDto>(canon), imagery: { kind: 'mosaic', image: 'a.png' } };

		await expect(respondWith(http, api.getBySlug(dto.slug), `${url}/${dto.slug}`, dto)).rejects.toThrow();
	});

	// El HTML llega del servidor ya saneado, pero el tipo lo exige: rehidratarlo por la factory es lo que
	// extiende al frontend la garantía que el backend ya da.
	it('rehydrates the description as sanitized html', async () => {
		const dto = toDto<CollectionDto>(canon);

		const collection = await respondWith(http, api.getBySlug(dto.slug), `${url}/${dto.slug}`, dto);

		expect(collection.description).toBe(canon?.description);
	});

	// Las dos vistas alimentan un `[innerHTML]` con bypass del sanitizador de Angular: la alarma de
	// `createSanitizedHtml` es lo que se interpone entre la respuesta HTTP y el DOM.
	const hostileDescriptions = [
		['a script', '<p>Colección</p><script>alert(1)</script>'],
		['an event handler', '<p>Colección</p><img src="x" onerror="alert(1)">'],
	];

	it.each(hostileDescriptions)('rejects a collection whose description carries %s', async (_, description) => {
		const dto = { ...toDto<CollectionDto>(canon), description };

		await expect(respondWith(http, api.getBySlug(dto.slug), `${url}/${dto.slug}`, dto)).rejects.toThrow(
			'SanitizedHtml inválido',
		);
	});

	it.each(hostileDescriptions)('rejects a listing whose description carries %s', async (_, description) => {
		const [teaser] = toDto<CollectionTeaserDto[]>(onoffCollectionTeasersMock);

		await expect(respondWith(http, api.getAll(), url, [{ ...teaser, description }])).rejects.toThrow(
			'SanitizedHtml inválido',
		);
	});
});

describe('CollectionApi', () => {
	// Única cobertura de inyección de este contrato: todavía no lo consume ninguna página, así que
	// ninguna spec de componente ni e2e lo ejercita.
	it('resolves the http implementation with no explicit provider', () => {
		TestBed.configureTestingModule({
			providers: [provideHttpClient(), provideHttpClientTesting()],
		});

		expect(TestBed.inject(CollectionApi)).toBeInstanceOf(HttpCollectionApi);
	});

	it('lets the test double override the default implementation', () => {
		TestBed.configureTestingModule({
			providers: [
				provideHttpClient(),
				provideHttpClientTesting(),
				provideCollectionApiMock(new InMemoryCollectionApi(onoffCollectionsMock)),
			],
		});

		expect(TestBed.inject(CollectionApi)).toBeInstanceOf(InMemoryCollectionApi);
	});
});

describe('InMemoryCollectionApi', () => {
	const api = new InMemoryCollectionApi(onoffCollectionsMock);

	it('resolves a collection it was loaded with', () => {
		const slug = canon?.slug ?? '';
		let resolved: string | undefined;
		api.getBySlug(slug).subscribe((collection) => (resolved = collection.slug));

		expect(resolved).toBe(slug);
	});

	// Que no emita valor es lo que importa: un doble que resolviera cualquier slug a otra colección
	// dejaría al test afirmando contra datos que no pidió.
	it('answers 404 for a slug it was not loaded with', () => {
		let emitted = false;
		let failure: unknown;
		api.getBySlug('inexistente').subscribe({ next: () => (emitted = true), error: (error) => (failure = error) });

		expect(emitted).toBe(false);
		expect(failure).toBeInstanceOf(HttpErrorResponse);
		expect(failure).toMatchObject({ status: 404 });
	});
});
