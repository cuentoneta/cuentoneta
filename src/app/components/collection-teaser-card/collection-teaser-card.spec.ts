// Librería de pruebas
import { render, screen, within } from '@testing-library/angular';
import { provideRouter } from '@angular/router';

// Componentes
import { CollectionTeaserCard } from './collection-teaser-card';

// Mocks
import {
	onoffCollectionTeasersWithLinkedDescriptionMock,
	onoffCollectionTeasersWithMultipleTagsMock,
	onoffCollectionTeasersWithRepresentativeImageryMock,
	onoffCollectionTeasersWithSampleImageryMock,
	onoffCollectionTeasersWithSingleTagMock,
	singleLiteraryWorkCollectionTeaserMock,
} from '@mocks/onoff-collections.mock';
import { onoffImageAssets } from '@mocks/onoff-image-assets.mock';

// Modelos
import { createCollectionTeaser } from '@models/collection.model';
import { createMarkdown } from '@models/markdown.model';

// Utilidades de test
import { clearAllMocks } from '@test-utils';
import { cdnUrlFor } from '@testing/sanity-cdn-url';
import { markdownToLinklessSanitizedHtml } from '@utils/markdown-pipeline.utils';

const [representativeMock] = onoffCollectionTeasersWithRepresentativeImageryMock;
const [sampleMock] = onoffCollectionTeasersWithSampleImageryMock;

describe('CollectionTeaserCard', () => {
	const defaultProviders = [provideRouter([])];

	beforeEach(() => {
		clearAllMocks();
	});

	describe('Renderizado del componente', () => {
		it('should render an article element', async () => {
			await render(CollectionTeaserCard, {
				inputs: { collection: representativeMock },
				providers: defaultProviders,
			});

			expect(screen.getByRole('article')).toBeInTheDocument();
		});

		it('should not render link when collection is undefined', async () => {
			await render(CollectionTeaserCard, { providers: defaultProviders });

			expect(screen.getByRole('article')).toBeInTheDocument();
			expect(screen.queryByRole('link')).not.toBeInTheDocument();
		});
	});

	describe('Enlace de navegación', () => {
		it('should link to the collection page', async () => {
			await render(CollectionTeaserCard, {
				inputs: { collection: representativeMock },
				providers: defaultProviders,
			});

			expect(screen.getByRole('link')).toHaveAttribute('href', `/collection/${representativeMock.slug}`);
		});
	});

	// La descripción llega como `SanitizedHtml` del pipeline del backend: se pinta como marcación, no
	// como texto.
	describe('Descripción', () => {
		it('renders the description as markup, not as escaped text', async () => {
			await render(CollectionTeaserCard, {
				inputs: { collection: representativeMock },
				providers: defaultProviders,
			});

			const description = screen.getByTestId('description');
			expect(description.innerHTML).toContain('<p>');
			expect(description.textContent).not.toContain('<p>');
		});

		// Es la razón por la que el bypass existe: el sanitizer de Angular deja pasar el énfasis y `srcset`,
		// pero borra `loading`/`decoding`, así que solo esta aserción falla si se quita.
		it('keeps the loading hints the pipeline adds to an image', async () => {
			const url = cdnUrlFor(onoffImageAssets.francoisOnoffPortrait);
			const collection = createCollectionTeaser({
				...representativeMock,
				description: markdownToLinklessSanitizedHtml(createMarkdown(`![Retrato](${url})`)),
			});

			await render(CollectionTeaserCard, { inputs: { collection }, providers: defaultProviders });

			const image = screen.getByAltText('Retrato');
			expect(image.getAttribute('loading')).toBe('lazy');
			expect(image.getAttribute('decoding')).toBe('async');
		});

		// Que la prosa no traiga enlaces lo garantiza el ACL, y lo cubre su propio spec: acá se afirma la
		// consecuencia, que es el único destino de la tarjeta.
		it('should leave the card with a single destination', async () => {
			const [withLinkedDescription] = onoffCollectionTeasersWithLinkedDescriptionMock;

			await render(CollectionTeaserCard, {
				inputs: { collection: withLinkedDescription },
				providers: defaultProviders,
			});

			expect(screen.getAllByRole('link')).toHaveLength(1);
			expect(screen.getByRole('link')).toHaveAttribute('href', `/collection/${withLinkedDescription.slug}`);
		});
	});

	// La forma de la portada la resuelve CollectionCover y la cubre su spec: acá solo se afirma que la
	// tarjeta le entrega el dato de dominio, que es lo único suyo en juego.
	describe('Portada', () => {
		it('should hand the imagery of the collection to the cover', async () => {
			await render(CollectionTeaserCard, {
				inputs: { collection: sampleMock },
				providers: defaultProviders,
			});

			expect(screen.getByTestId('cover-fan')).toBeInTheDocument();
		});
	});

	describe('Título de la colección', () => {
		it('should render the title as a level 3 heading that links to the collection', async () => {
			await render(CollectionTeaserCard, {
				inputs: { collection: representativeMock },
				providers: defaultProviders,
			});

			const heading = screen.getByRole('heading', { level: 3, name: representativeMock.title });
			expect(within(heading).getByRole('link')).toHaveAttribute('href', `/collection/${representativeMock.slug}`);
		});
	});

	// El contador cuenta obras literarias, que es lo que la colección agrupa.
	describe('Footer con tag y contador de obras', () => {
		it('should display the literary work count', async () => {
			await render(CollectionTeaserCard, {
				inputs: { collection: representativeMock },
				providers: defaultProviders,
			});

			expect(screen.getByText(`${representativeMock.count} obras`)).toBeInTheDocument();
		});

		it('should say "obra" for a collection of a single work', async () => {
			await render(CollectionTeaserCard, {
				inputs: { collection: singleLiteraryWorkCollectionTeaserMock },
				providers: defaultProviders,
			});

			expect(screen.getByText('1 obra')).toBeInTheDocument();
		});

		it('should display the tag', async () => {
			const [withSingleTag] = onoffCollectionTeasersWithSingleTagMock;

			await render(CollectionTeaserCard, {
				inputs: { collection: withSingleTag },
				providers: defaultProviders,
			});

			expect(screen.getByText(withSingleTag.tags[0].title)).toBeInTheDocument();
			expect(screen.queryByText(/\+\d/)).not.toBeInTheDocument();
		});

		it('should announce the tags it does not name with a counter', async () => {
			const [withMultipleTags] = onoffCollectionTeasersWithMultipleTagsMock;
			const [firstTag, ...remainingTags] = withMultipleTags.tags;

			await render(CollectionTeaserCard, { inputs: { collection: withMultipleTags }, providers: defaultProviders });

			expect(screen.getByText(new RegExp(`${firstTag.title}\\s*\\+${remainingTags.length}`))).toBeInTheDocument();
		});
	});

	describe('Inputs del componente', () => {
		it('should have undefined collection by default', async () => {
			const { fixture } = await render(CollectionTeaserCard, { providers: defaultProviders });

			expect(fixture.componentInstance.collection()).toBeUndefined();
		});

		it('should update when collection input changes', async () => {
			const { fixture } = await render(CollectionTeaserCard, {
				inputs: { collection: representativeMock },
				providers: defaultProviders,
			});

			fixture.componentRef.setInput('collection', sampleMock);
			fixture.detectChanges();

			expect(screen.getByText(sampleMock.title)).toBeInTheDocument();
		});
	});

	describe('Accesibilidad', () => {
		it('should have a decorative cover and the link named by the collection title', async () => {
			await render(CollectionTeaserCard, {
				inputs: { collection: representativeMock },
				providers: defaultProviders,
			});

			expect(screen.getByTestId('cover-image')).toHaveAttribute('alt', '');
			const link = screen.getByRole('link');
			expect(within(link).getByText(representativeMock.title)).toBeInTheDocument();
		});
	});
});
