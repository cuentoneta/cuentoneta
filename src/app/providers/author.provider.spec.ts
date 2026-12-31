import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import type { AuthorProfileDto } from '@models/author.dto';
import { authorMock } from '@mocks/author.mock';
import { respondWith, toDto } from '@testing/http-response';
import { environment } from '../environments/environment';
import { Endpoints } from './endpoints';

// Services
import { AuthorApi, HttpAuthorApi } from './author.provider';

// Providers
import { provideHttpClient } from '@angular/common/http';
import { provideAuthorApiMock, StubAuthorApi } from './author.mock';

describe('HttpAuthorApi', () => {
	let api: HttpAuthorApi;
	let http: HttpTestingController;
	const path = `${environment.apiUrl}${Endpoints.Author}/${authorMock.slug}`;

	beforeEach(() => {
		TestBed.configureTestingModule({
			providers: [provideHttpClient(), provideHttpClientTesting()],
		});
		api = TestBed.inject(HttpAuthorApi);
		http = TestBed.inject(HttpTestingController);
	});

	afterEach(() => {
		http.verify();
	});

	function requestProfile(body: object) {
		return respondWith(http, api.getBySlug(authorMock.slug), path, body);
	}

	it('rebuilds the profile from the response DTO', async () => {
		const profile = await requestProfile(toDto<AuthorProfileDto>(authorMock));

		expect(profile.slug).toBe(authorMock.slug);
		expect(profile.biography).toBe(authorMock.biography);
		expect(profile.createdAt).toBe(authorMock.createdAt);
		expect(profile.updatedAt).toBe(authorMock.updatedAt);
	});

	// El backend emite `undefined` para las fechas de vida que no se conocen, y el JSON las omite.
	it('accepts an author whose life dates are unknown', async () => {
		const dto = toDto<AuthorProfileDto>({
			...authorMock,
			bornOn: undefined,
			diedOn: undefined,
			bornOnYear: undefined,
			diedOnYear: undefined,
		});

		const profile = await requestProfile(dto);

		expect(profile.bornOn).toBeUndefined();
		expect(profile.diedOnYear).toBeUndefined();
	});

	// La biografía se pinta con bypass del sanitizador de Angular: la alarma de frontera de
	// `createSanitizedHtml` es lo único que se interpone entre la respuesta HTTP y el DOM.
	it.each([
		['a script', '<p>Biografía</p><script>alert(1)</script>'],
		['an event handler', '<p>Biografía</p><img src="x" onerror="alert(1)">'],
		['no content', ''],
	])('rejects a biography with %s', async (_, biography) => {
		await expect(requestProfile({ ...toDto<AuthorProfileDto>(authorMock), biography })).rejects.toThrow(
			'SanitizedHtml inválido',
		);
	});

	// El error de zod nombra el campo que no cumplió: afirmarlo distingue el rechazo del schema de
	// cualquier otro error que tire la frontera.
	it('rejects a payload without nationality', async () => {
		const dto = toDto<AuthorProfileDto>({ ...authorMock, nationality: undefined });

		await expect(requestProfile(dto)).rejects.toThrow('nationality');
	});

	it('rejects a creation date that is not an ISO date-time', async () => {
		await expect(requestProfile({ ...toDto<AuthorProfileDto>(authorMock), createdAt: '28/12/2021' })).rejects.toThrow(
			'IsoDateTime inválida',
		);
	});
});

describe('AuthorApi', () => {
	it('resolves the http implementation with no explicit provider', () => {
		TestBed.configureTestingModule({
			providers: [provideHttpClient(), provideHttpClientTesting()],
		});

		expect(TestBed.inject(AuthorApi)).toBeInstanceOf(HttpAuthorApi);
	});

	it('lets the test double override the default implementation', () => {
		TestBed.configureTestingModule({
			providers: [provideHttpClient(), provideHttpClientTesting(), provideAuthorApiMock()],
		});

		expect(TestBed.inject(AuthorApi)).toBeInstanceOf(StubAuthorApi);
	});
});
