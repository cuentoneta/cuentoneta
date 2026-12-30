import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import type { AuthorProfileDto } from '@models/author.dto';
import { authorMock } from '@mocks/author.mock';
import { respondWith, toWire } from '@testing/http-wire';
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

	it('rebuilds the profile from the wire payload', async () => {
		const profile = await requestProfile(toWire<AuthorProfileDto>(authorMock));

		expect(profile.slug).toBe(authorMock.slug);
		expect(profile.biography).toBe(authorMock.biography);
		expect(profile.createdAt).toBe(authorMock.createdAt);
		expect(profile.updatedAt).toBe(authorMock.updatedAt);
	});

	// El backend emite `undefined` para las fechas de vida que no se conocen, y el JSON las omite.
	it('accepts an author whose life dates are unknown', async () => {
		const wire = toWire<AuthorProfileDto>({
			...authorMock,
			bornOn: undefined,
			diedOn: undefined,
			bornOnYear: undefined,
			diedOnYear: undefined,
		});

		const profile = await requestProfile(wire);

		expect(profile.bornOn).toBeUndefined();
		expect(profile.diedOnYear).toBeUndefined();
	});

	// La biografía se pinta con bypass del sanitizador de Angular: la alarma de frontera de
	// `createSanitizedHtml` es lo único que se interpone entre el wire y el DOM.
	it.each([
		['a script', '<p>Biografía</p><script>alert(1)</script>'],
		['an event handler', '<p>Biografía</p><img src="x" onerror="alert(1)">'],
		['no content', ''],
	])('rejects a biography with %s', async (_, biography) => {
		await expect(requestProfile({ ...toWire<AuthorProfileDto>(authorMock), biography })).rejects.toThrow(
			'SanitizedHtml inválido',
		);
	});

	// El error de zod nombra el campo que no cumplió: afirmarlo distingue el rechazo del schema de
	// cualquier otro error que tire la frontera.
	it('rejects a payload without nationality', async () => {
		const wire = toWire<AuthorProfileDto>({ ...authorMock, nationality: undefined });

		await expect(requestProfile(wire)).rejects.toThrow('nationality');
	});

	it('rejects a creation date that is not an ISO date-time', async () => {
		await expect(requestProfile({ ...toWire<AuthorProfileDto>(authorMock), createdAt: '28/12/2021' })).rejects.toThrow(
			'IsoDateTime inválida',
		);
	});

	it('accepts a life date before the common era', async () => {
		const profile = await requestProfile({ ...toWire<AuthorProfileDto>(authorMock), bornOn: '-0043-03-20' });

		expect(profile.bornOn).toBe('-0043-03-20');
	});

	it('rejects a life date outside the format the Studio accepts', async () => {
		await expect(requestProfile({ ...toWire<AuthorProfileDto>(authorMock), diedOn: '31/12/1994' })).rejects.toThrow(
			'diedOn',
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
