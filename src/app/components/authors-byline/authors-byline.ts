import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AppRoutes } from '../../app.routes';
import { ImageProfile } from '../image-profile/image-profile';

/** Campos que el bloque necesita de un autor; satisfechos por `Author` y `AuthorTeaser` por igual. */
export interface AuthorsBylineAuthor {
	readonly slug: string;
	readonly name: string;
	readonly imageUrl: string;
}

/** Tema visual del nombre (Design System v3): `on-light` para fondos claros, `on-dark` para el hero. */
export type AuthorsBylineTheme = 'on-light' | 'on-dark';

/**
 * Bloque de autor(es) de una obra (Design System v3): un chip (avatar + nombre) por autor, cada uno
 * con su propio enlace accesible a `/author/:slug`.
 *
 * Reutilizado por el hero, la card-teaser y la home-card-teaser de una obra, que antes repetían el
 * mismo markup limitado a `authors[0]`.
 */
@Component({
	selector: 'cuentoneta-authors-byline',
	imports: [RouterLink, ImageProfile],
	template: `
		@for (author of authors(); track author.slug) {
			<a [routerLink]="['/', appRoutes.Author, author.slug]" class="group flex items-center gap-2">
				<cuentoneta-image-profile [src]="author.imageUrl" size="small" class="shrink-0" />
				<span [class]="nameClasses()">{{ author.name }}</span>
			</a>
		}
	`,
	host: { class: 'flex min-w-0 flex-wrap items-center gap-2', 'data-testid': 'author' },
})
export class AuthorsByline {
	private readonly appRoutes = AppRoutes;

	// Al menos un autor: invariante que ya hacen cumplir `createLiteraryWork`/`createLiteraryWorkNavigationTeaser`.
	public readonly authors = input.required<readonly AuthorsBylineAuthor[]>();
	public readonly theme = input<AuthorsBylineTheme>('on-light');

	private readonly nameClassesByTheme: Record<AuthorsBylineTheme, string> = {
		'on-light': 'truncate font-inter text-sm font-medium text-neutral-900 group-hover:underline',
		'on-dark': 'font-inter text-sm font-medium text-neutral-50 group-hover:underline',
	};

	private readonly nameClasses = computed(() => this.nameClassesByTheme[this.theme()]);
}
