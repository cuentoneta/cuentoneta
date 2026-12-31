// Core
import { Component, computed, effect, forwardRef, inject, input, RESPONSE_INIT } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';

// Models
import { createAttributedText } from '@models/attributed-text.model';
import { resolveSectionAnchors } from '@models/literary-work-section.model';

// Services
import { LiteraryWorkApi } from '../../providers/literary-work.provider';

// SEO
import { LiteraryWorkMetaTags } from './literary-work-meta-tags.directive';
import { LiteraryWorkStructuredData } from './literary-work-structured-data.directive';
import { LITERARY_WORK_HOST, type LiteraryWorkHost } from './literary-work-host';

// Components
import { LiteraryWorkHeroHeader } from '@components/literary-work-hero-header/literary-work-hero-header';
import { Button } from '@components/button/button';
import { EditorialNote } from '@components/editorial-note/editorial-note';
import { LiteraryWorkSection } from './literary-work-section/literary-work-section';
import { MediaWidgetSelector } from '@components/media-widget-selector/media-widget-selector';
import { MediaWidgetSelectorSkeleton } from '@components/media-widget-selector/media-widget-selector-skeleton';
import { Divider } from '@components/divider/divider';
import { ReadingSuggestions } from '@components/reading-suggestions/reading-suggestions';
import { LiteraryWorkPageSkeleton } from './literary-work-page-skeleton';
import { RouterLink } from '@angular/router';
import { toNavigationContext, type NavigationContext, type NavigationParams } from '@app-utils/navigation-params';

@Component({
	selector: 'cuentoneta-literary-work',
	templateUrl: './literary-work.page.html',
	providers: [{ provide: LITERARY_WORK_HOST, useExisting: forwardRef(() => LiteraryWorkPage) }],
	hostDirectives: [LiteraryWorkMetaTags, LiteraryWorkStructuredData],
	imports: [
		LiteraryWorkHeroHeader,
		Button,
		Divider,
		EditorialNote,
		LiteraryWorkSection,
		MediaWidgetSelector,
		MediaWidgetSelectorSkeleton,
		LiteraryWorkPageSkeleton,
		ReadingSuggestions,
		RouterLink,
	],
})
export default class LiteraryWorkPage implements LiteraryWorkHost {
	public readonly slug = input.required<string>();

	/** Contexto con el que se entró a la obra. Decide qué sugerencias se ofrecen al pie. */
	public readonly navigation = input<NavigationContext, string | undefined>('author', {
		transform: toNavigationContext,
	});

	public readonly navigationSlug = input<string>();

	private readonly literaryWorkApi = inject(LiteraryWorkApi);
	private readonly responseInit = inject(RESPONSE_INIT, { optional: true });

	private readonly literaryWorkResource = rxResource({
		params: this.slug,
		stream: ({ params }) => this.literaryWorkApi.getBySlug(params),
		defaultValue: undefined,
	});

	public readonly literaryWork = computed(() =>
		this.literaryWorkResource.hasValue() ? this.literaryWorkResource.value() : undefined,
	);

	private readonly notFound = computed(() => this.literaryWorkResource.status() === 'error');

	// El primer autor y no el `byline`: el nombre y el slug que consume la variante de autor tienen
	// que referirse al mismo, y el byline une a todos con coma.
	private readonly primaryAuthor = computed(() => this.literaryWork()?.authors[0]);

	private readonly primaryAuthorName = computed(() => this.primaryAuthor()?.name ?? '');

	// Sin contexto en la ruta se cae al autor de la obra: una obra abierta por URL directa igual
	// ofrece a dónde seguir leyendo.
	private readonly navigationParams = computed<NavigationParams>(() => {
		const navigationSlug = this.navigationSlug();

		if (navigationSlug) {
			return { navigation: this.navigation(), navigationSlug };
		}

		return { navigation: 'author', navigationSlug: this.primaryAuthor()?.slug ?? '' };
	});
	private readonly byline = computed(
		() =>
			this.literaryWork()
				?.authors.map((author) => author.name)
				.join(', ') ?? '',
	);

	private readonly sections = computed(() => {
		const content = this.literaryWork()?.content ?? [];
		const anchors = resolveSectionAnchors(content);
		return content.map((section, index) => ({
			section,
			anchor: anchors[index],
			// El divisor separa secciones consecutivas, así que también lo lleva una sección sin título:
			// sin encabezado, es lo único que marca dónde empieza.
			precededByDivider: index > 0,
		}));
	});

	private readonly editorialNote = computed(() => {
		const editorialNote = this.literaryWork()?.editorialNote;
		return editorialNote ? createAttributedText({ text: editorialNote }) : undefined;
	});

	// El estado de error se renderiza siempre igual ("No encontramos esta obra"), pero un 404 real y
	// un backend caído no son lo mismo para el borde ni para el crawler: si un fallo transitorio
	// saliera 200, el CDN lo cachearía como si fuera contenido —sin purga que lo desaloje— y el
	// crawler lo leería como soft-404.
	private readonly respondErrorStatusEffect = effect(() => {
		const error = this.literaryWorkResource.error();
		if (error === undefined || !this.responseInit) {
			return;
		}

		this.responseInit.status = error instanceof HttpErrorResponse && error.status === 404 ? 404 : 503;
	});
}
