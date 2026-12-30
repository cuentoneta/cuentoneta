// Core
import { inject, InjectionToken, Service } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, type Observable } from 'rxjs';

// Environment
import { environment } from '../environments/environment';

// Models
import type { AuthorProfile, AuthorTeaser } from '@models/author.model';
import { authorProfileDtoSchema, toAuthorProfile } from '@models/author.dto';
import { Endpoints, type ApiUrl } from './endpoints';

export interface AuthorApi {
	getAll(): Observable<AuthorTeaser[]>;
	getBySlug(slug: string): Observable<AuthorProfile>;
}

@Service()
export class HttpAuthorApi implements AuthorApi {
	private readonly url: ApiUrl = `${environment.apiUrl}${Endpoints.Author}`;
	private readonly http = inject(HttpClient);

	public getAll(): Observable<AuthorTeaser[]> {
		return this.http.get<AuthorTeaser[]>(this.url);
	}

	public getBySlug(slug: string): Observable<AuthorProfile> {
		return this.http
			.get<unknown>(`${this.url}/${slug}`)
			.pipe(map((response) => toAuthorProfile(authorProfileDtoSchema.parse(response))));
	}
}

export const AuthorApi = new InjectionToken<AuthorApi>('AuthorApi', {
	providedIn: 'root',
	factory: () => inject(HttpAuthorApi),
});
