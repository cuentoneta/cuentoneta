import { LiteraryWorkTeaserCard } from './literary-work-teaser-card';
import type { UrlTree } from '@angular/router';
import { DefaultUrlSerializer } from '@angular/router';
import { render, screen, within } from '@testing-library/angular';
import {
	onoffLiteraryWorkNavigationTeasersMock,
	onoffLiteraryWorkTeasersMock,
	onoffLiteraryWorkTeasersWithExcerptMock,
} from '@mocks/onoff-literary-work-teasers.mock';
import { clearAllMocks } from '@test-utils';
import type { MediaTeaser } from '@models/media.model';
import { onoffSpotifyPodcastEpisodesMock, onoffYouTubeVideosMock, toMediaTeaser } from '@mocks/onoff-media.mock';
import type { LiteraryWorkTeaser } from '@models/literary-work.model';
import type { NavigationParams } from '@app-utils/navigation-params';
import { createLiteraryWorkExcerpt } from '@models/literary-work-excerpt.model';
import { createMarkdown } from '@models/markdown.model';
import { markdownToExcerptHtml } from '@utils/markdown-pipeline.utils';

const [teaser] = onoffLiteraryWorkTeasersMock;
const [teaserAuthor] = teaser.authors;

describe('LiteraryWorkTeaserCard', () => {
	const literaryWorkUrl = `/literary-work/${teaser.slug}?navigation=author&navigationSlug=${teaserAuthor.slug}`;
	const authorUrl = `/author/${teaserAuthor.slug}`;

	let navigationParams: NavigationParams = { navigation: 'author', navigationSlug: '' };

	beforeEach(() => {
		clearAllMocks();
		const urlSerializer = new DefaultUrlSerializer();
		const urlTree: UrlTree = urlSerializer.parse(literaryWorkUrl);
		navigationParams = urlTree.queryParams as NavigationParams;
	});

	it('should render the component', async () => {
		const { container } = await render(LiteraryWorkTeaserCard, {
			inputs: { literaryWork: teaser, navigationParams },
		});
		expect(container).toBeTruthy();
	});

	it('should display the literary work title', async () => {
		await render(LiteraryWorkTeaserCard, {
			inputs: { literaryWork: teaser, navigationParams },
		});
		expect(screen.getByText(teaser.title)).toBeInTheDocument();
	});

	it('should display the total reading time', async () => {
		await render(LiteraryWorkTeaserCard, {
			inputs: { literaryWork: teaser, navigationParams },
		});
		expect(screen.getByText(`${teaser.totalReadingTime} minutos de lectura`)).toBeInTheDocument();
	});

	it('should link to the literary work', async () => {
		await render(LiteraryWorkTeaserCard, {
			inputs: { literaryWork: teaser, navigationParams },
		});
		const link = screen.getAllByRole('link').find((l) => l.getAttribute('href')?.includes('/literary-work/'));
		expect(link?.getAttribute('href')).toContain(literaryWorkUrl);
	});

	describe('Order', () => {
		it('should display the order without leading zero in row variants', async () => {
			await render(LiteraryWorkTeaserCard, {
				inputs: {
					literaryWork: teaser,
					navigationParams,
					order: 3,
					variant: 'on-white',
				},
			});
			expect(screen.getByText('3.')).toBeInTheDocument();
		});

		it('should not display the order when not provided', async () => {
			await render(LiteraryWorkTeaserCard, {
				inputs: { literaryWork: teaser, navigationParams },
			});
			expect(screen.queryByText('3.')).not.toBeInTheDocument();
		});

		it('should display an order of 0 (not treated as absent)', async () => {
			await render(LiteraryWorkTeaserCard, {
				inputs: {
					literaryWork: teaser,
					navigationParams,
					order: 0,
					variant: 'on-white',
				},
			});
			expect(screen.getByText('0.')).toBeInTheDocument();
		});
	});

	describe('Author', () => {
		it('should display the author name and avatar when showAuthor is true', async () => {
			await render(LiteraryWorkTeaserCard, {
				inputs: { literaryWork: teaser, navigationParams, showAuthor: true },
			});
			expect(screen.getByText(teaser.authors[0].name)).toBeInTheDocument();
			expect(screen.getByTestId('author')).toBeInTheDocument();
		});

		it('should link the author photo and name to the author profile', async () => {
			await render(LiteraryWorkTeaserCard, {
				inputs: { literaryWork: teaser, navigationParams, showAuthor: true },
			});
			// El bloque del autor (foto + nombre) es un enlace propio a /author/:slug, elevado por encima del
			// enlace de la obra que se estira sobre toda la tarjeta.
			const link = screen.getAllByRole('link').find((l) => l.getAttribute('href')?.includes('/author/'));
			expect(link?.getAttribute('href')).toContain(authorUrl);
		});

		it('should expose the author name as the accessible name of the author link', async () => {
			await render(LiteraryWorkTeaserCard, {
				inputs: { literaryWork: teaser, navigationParams, showAuthor: true },
			});
			// El avatar es decorativo (alt vacío): el nombre accesible del enlace es solo el nombre del autor.
			expect(screen.getByRole('link', { name: teaser.authors[0].name })).toBeInTheDocument();
		});

		it('should not display the author when showAuthor is false', async () => {
			await render(LiteraryWorkTeaserCard, {
				inputs: { literaryWork: teaser, navigationParams, showAuthor: false },
			});
			expect(screen.queryByTestId('author')).not.toBeInTheDocument();
		});
	});

	describe('Cover image', () => {
		it('should render the cover image when the literary work has a cover', async () => {
			await render(LiteraryWorkTeaserCard, {
				inputs: {
					literaryWork: { ...teaser, coverImage: 'https://example.com/cover.jpg' },
					navigationParams,
				},
			});
			expect(screen.getByTestId('cover-image')).toBeInTheDocument();
		});

		it('should render a placeholder when the literary work has no cover', async () => {
			await render(LiteraryWorkTeaserCard, {
				inputs: {
					literaryWork: { ...teaser, coverImage: '' },
					navigationParams,
				},
			});
			expect(screen.getByTestId('cover-placeholder')).toBeInTheDocument();
		});

		// happy-dom no mide layout: se afirma la clase de la ranura, no la posición de la columna de texto.
		it('should place the cover in a fixed-width slot so the text column starts at the same place in every card', async () => {
			await render(LiteraryWorkTeaserCard, {
				inputs: {
					literaryWork: { ...teaser, coverImage: 'https://example.com/cover.jpg' },
					navigationParams,
				},
			});
			const slot = screen.getByTestId('cover-slot');
			expect(slot).toHaveClass('w-33', 'shrink-0');
			expect(slot).toContainElement(screen.getByTestId('cover-image'));
		});

		it('should keep the cover decorative, leaving a single accessible literary work link when the author is hidden', async () => {
			await render(LiteraryWorkTeaserCard, {
				inputs: {
					literaryWork: { ...teaser, coverImage: 'https://example.com/cover.jpg' },
					navigationParams,
					showAuthor: false,
				},
			});
			// El cover se renderiza como target visual (el click se delega al enlace estirado de la obra),
			// pero no es un enlace propio: con el autor oculto queda un único enlace accesible, el de la obra.
			expect(screen.getByTestId('cover-image')).toBeInTheDocument();
			const links = screen.getAllByRole('link');
			expect(links).toHaveLength(1);
			expect(links[0]).toHaveAttribute('href', expect.stringContaining('/literary-work/'));
		});
	});

	describe('Description', () => {
		// El teaser expone un extracto del arranque de la obra, con el cuerpo ya saneado a HTML.
		const [literaryWorkWithExcerpt] = onoffLiteraryWorkTeasersWithExcerptMock;

		it('should display the description when showExcerpt is true and there is a teaser section', async () => {
			await render(LiteraryWorkTeaserCard, {
				inputs: { literaryWork: literaryWorkWithExcerpt, showExcerpt: true, excerptLines: 2 },
			});
			expect(screen.getByTestId('description')).toBeInTheDocument();
		});

		it('should render the sanitized section body as HTML and not as escaped text', async () => {
			await render(LiteraryWorkTeaserCard, {
				inputs: { literaryWork: literaryWorkWithExcerpt, showExcerpt: true },
			});

			const firstParagraph = literaryWorkWithExcerpt.excerpt?.bodyHtml.match(/<p>([\s\S]*?)<\/p>/)?.[1] ?? '';

			// El pipeline emite un <p> por párrafo. Si el HTML llegara escapado, el texto igual estaría
			// —por eso no alcanza con verificar que el elemento no quedó vacío—, pero lo contendría el div
			// del binding como un único nodo de texto, no un párrafo propio.
			expect(within(screen.getByTestId('description')).getByText(firstParagraph).tagName.toLowerCase()).toBe('p');
		});

		it('should not display the description when showExcerpt is false', async () => {
			await render(LiteraryWorkTeaserCard, {
				inputs: { literaryWork: literaryWorkWithExcerpt, showExcerpt: false },
			});
			expect(screen.queryByTestId('description')).not.toBeInTheDocument();
		});

		it('should apply the configured number of excerpt lines', async () => {
			await render(LiteraryWorkTeaserCard, {
				inputs: { literaryWork: literaryWorkWithExcerpt, showExcerpt: true, excerptLines: 3 },
			});
			expect(screen.getByTestId('description')).toHaveClass('line-clamp-3');
		});

		it('should clamp excerptLines to the supported range (1-10)', async () => {
			await render(LiteraryWorkTeaserCard, {
				inputs: { literaryWork: literaryWorkWithExcerpt, showExcerpt: true, excerptLines: 99 },
			});
			expect(screen.getByTestId('description')).toHaveClass('line-clamp-10');
		});

		// El extracto se pinta dentro del enlace estirado de la obra: un enlace propio anidaría anclas.
		it('should not render a link inside the description when the work opening carries one', async () => {
			const linkText = 'un enlace en el arranque';
			const excerpt = createLiteraryWorkExcerpt({
				bodyHtml: markdownToExcerptHtml(createMarkdown(`Empieza con [${linkText}](https://x.test) y sigue.`)),
			});

			await render(LiteraryWorkTeaserCard, {
				inputs: { literaryWork: { ...literaryWorkWithExcerpt, excerpt }, showExcerpt: true },
			});

			const description = screen.getByTestId('description');
			expect(within(description).queryByRole('link')).not.toBeInTheDocument();
			// Control positivo: el texto del enlace sobrevive, así que la ausencia no es un extracto vacío.
			expect(description).toHaveTextContent(linkText);
		});

		// La vista de navegación no transporta extracto, así que pedirlo no puede producir un hueco ni
		// romper la tarjeta.
		it('should omit the description for a navigation teaser that carries no excerpt', async () => {
			const [navigationTeaser] = onoffLiteraryWorkNavigationTeasersMock;

			await render(LiteraryWorkTeaserCard, {
				inputs: { literaryWork: navigationTeaser, showExcerpt: true },
			});

			expect(screen.queryByTestId('description')).not.toBeInTheDocument();
			// Control positivo: la tarjeta sí se dibujó, así que la ausencia es del extracto y no del render.
			expect(screen.getByRole('link', { name: navigationTeaser.title })).toBeInTheDocument();
		});
	});

	// El detalle de agrupación, contador y emisión vive en media-selectors.spec.ts.
	// Aquí solo se verifica la integración: que la tarjeta delegue en el componente cuando corresponde.
	describe('Multimedia selectors', () => {
		// Dos plataformas distintas del canon: es lo que la tarjeta delega al selector.
		const richMedia: MediaTeaser[] = [...onoffYouTubeVideosMock, ...onoffSpotifyPodcastEpisodesMock].map(toMediaTeaser);
		const literaryWorkWithMedia: LiteraryWorkTeaser = {
			...teaser,
			mediaSources: richMedia,
		};

		it('should display the multimedia selectors when showMultimedia is true and there is media', async () => {
			await render(LiteraryWorkTeaserCard, {
				inputs: { literaryWork: literaryWorkWithMedia, showMultimedia: true },
			});
			expect(screen.getByTestId('media')).toBeInTheDocument();
		});

		it('should not display the multimedia selectors when showMultimedia is false', async () => {
			await render(LiteraryWorkTeaserCard, {
				inputs: { literaryWork: literaryWorkWithMedia, showMultimedia: false },
			});
			expect(screen.queryByTestId('media')).not.toBeInTheDocument();
		});

		it('should not display the multimedia selectors when the literary work has no media', async () => {
			await render(LiteraryWorkTeaserCard, {
				inputs: { literaryWork: { ...literaryWorkWithMedia, mediaSources: [] }, showMultimedia: true },
			});
			expect(screen.queryByTestId('media')).not.toBeInTheDocument();
		});
	});

	describe('Tag label', () => {
		it('should display the tag label when provided', async () => {
			await render(LiteraryWorkTeaserCard, {
				inputs: { literaryWork: teaser, navigationParams, tagLabel: 'Cuento' },
			});
			expect(screen.getByText('Cuento')).toBeInTheDocument();
		});

		it('should not display the tag label when not provided', async () => {
			await render(LiteraryWorkTeaserCard, {
				inputs: { literaryWork: teaser, navigationParams },
			});
			expect(screen.queryByText('Cuento')).not.toBeInTheDocument();
		});
	});

	describe('Loading state', () => {
		it('should render the skeleton when no literary work is provided', async () => {
			await render(LiteraryWorkTeaserCard, {
				inputs: { literaryWork: undefined, variant: 'on-white' },
			});
			expect(screen.getByTestId('skeleton')).toBeInTheDocument();
		});

		it('should not render the skeleton when a literary work is provided', async () => {
			await render(LiteraryWorkTeaserCard, {
				inputs: { literaryWork: teaser, navigationParams },
			});
			expect(screen.queryByTestId('skeleton')).not.toBeInTheDocument();
		});
	});

	// Variedad de obras reales del corpus de François Onoff: detecta regresiones de datos del corpus.
	describe('Onoff corpus — literary work variety', () => {
		beforeEach(() => clearAllMocks());

		it.each(onoffLiteraryWorkTeasersMock)('should render title and reading time for "$title"', async (teaser) => {
			await render(LiteraryWorkTeaserCard, {
				inputs: { literaryWork: teaser },
			});

			expect(screen.getByText(teaser.title)).toBeInTheDocument();
			expect(screen.getByText(`${teaser.totalReadingTime} minutos de lectura`)).toBeInTheDocument();
		});
	});
});
