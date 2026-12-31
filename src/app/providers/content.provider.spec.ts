import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import type { LandingPageContent } from '@models/landing-page-content.model';
import type { LandingPageContentDto } from '@models/landing-page-content.dto';
import { onoffCollectionTeasersMock } from '@mocks/onoff-collections.mock';
import { onoffHighlightedAuthorsMock } from '@mocks/onoff-highlighted-authors.mock';
import { respondWith, toDto } from '@testing/http-response';
import { environment } from '../environments/environment';

// Servicios
import { ContentApi, HttpContentApi } from './content.provider';

// Proveedores
import { provideHttpClient } from '@angular/common/http';
import { provideContentApiMock, StubContentApi } from './content.mock';

// La landing vacía del doble es el sobre canónico; `of` emite en el acto, así que se lee sincrónico.
function emptyLandingPage(): LandingPageContent {
	let landingPage: LandingPageContent | undefined;
	new StubContentApi().getLandingPageContent().subscribe((value) => (landingPage = value));
	if (!landingPage) throw new Error('StubContentApi dejó de emitir sincrónicamente');
	return landingPage;
}

const landingPageDto = toDto<LandingPageContentDto>({
	...emptyLandingPage(),
	collections: onoffCollectionTeasersMock,
	highlightedAuthors: onoffHighlightedAuthorsMock,
});
const [teaserDto] = landingPageDto.collections;

describe('HttpContentApi', () => {
	let api: HttpContentApi;
	let http: HttpTestingController;
	const path = `${environment.apiUrl}api/content/landing-page`;

	beforeEach(() => {
		TestBed.configureTestingModule({
			providers: [provideHttpClient(), provideHttpClientTesting()],
		});
		api = TestBed.inject(HttpContentApi);
		http = TestBed.inject(HttpTestingController);
	});

	afterEach(() => {
		http.verify();
	});

	function requestLandingPage(body: object) {
		return respondWith(http, api.getLandingPageContent(), path, body);
	}

	it('rehydrates the collection teasers', async () => {
		const landingPage = await requestLandingPage(landingPageDto);

		expect(landingPage.collections.map(({ description }) => description)).toEqual(
			onoffCollectionTeasersMock.map(({ description }) => description),
		);
		landingPage.collections.forEach((teaser) => {
			expect(Object.isFrozen(teaser)).toBe(true);
			expect(teaser.literaryWorks).toEqual([]);
		});
	});

	it('keeps the opaque sections as they arrive', async () => {
		const landingPage = await requestLandingPage(landingPageDto);

		expect(landingPage.highlightedAuthors.map(({ author }) => author.slug)).toEqual(
			onoffHighlightedAuthorsMock.map(({ author }) => author.slug),
		);
	});

	// La descripción se pinta con bypass del sanitizador de Angular: la alarma de frontera de
	// `createSanitizedHtml` es lo único que se interpone entre la respuesta HTTP y el DOM.
	it('rejects a collection description carrying a script', async () => {
		const tampered = {
			...landingPageDto,
			collections: [{ ...teaserDto, description: '<p>Colección</p><script>alert(1)</script>' }],
		};

		await expect(requestLandingPage(tampered)).rejects.toThrow('SanitizedHtml inválido');
	});

	// El error de zod nombra el campo que no cumplió: afirmarlo distingue el rechazo del schema de
	// cualquier otro error que tire la frontera.
	it.each([
		['a collection count that is not a number', 'count', { collections: [{ ...teaserDto, count: 'muchas' }] }],
		[
			'a sample of imagery without three covers',
			'imagery',
			{ collections: [{ ...teaserDto, imagery: { kind: 'sample', images: ['a.png', 'b.png'] } }] },
		],
		['an envelope without collections', 'collections', { collections: undefined }],
		['an opaque section holding a non-object', 'campaigns', { campaigns: ['x'] }],
	])('rejects %s', async (_, field, override) => {
		await expect(requestLandingPage({ ...landingPageDto, ...override })).rejects.toThrow(field);
	});
});

describe('ContentApi', () => {
	it('resolves the http implementation with no explicit provider', () => {
		TestBed.configureTestingModule({
			providers: [provideHttpClient(), provideHttpClientTesting()],
		});

		expect(TestBed.inject(ContentApi)).toBeInstanceOf(HttpContentApi);
	});

	it('lets the test double override the default implementation', () => {
		TestBed.configureTestingModule({
			providers: [provideHttpClient(), provideHttpClientTesting(), provideContentApiMock()],
		});

		expect(TestBed.inject(ContentApi)).toBeInstanceOf(StubContentApi);
	});
});
