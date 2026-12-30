// Librería de pruebas
import { render, screen, within } from '@testing-library/angular';

// Componentes
import { CollectionInfoPanel } from './collection-info-panel';

// Mocks
import {
	onoffCollectionsWithLinkedDescriptionMock,
	onoffCollectionsWithRepresentativeImageryMock,
	onoffCollectionsWithSampleImageryMock,
} from '@mocks/onoff-collections.mock';
import { onoffImageAssets } from '@mocks/onoff-image-assets.mock';
import { cuentoTagMock, ensayoTagMock, novelaTagMock } from '@mocks/onoff-tags.mock';

// Modelos
import { createCollection, type Collection } from '@models/collection.model';
import { createMarkdown } from '@models/markdown.model';

// Utilidades de test
import { clearAllMocks, fn } from '@test-utils';
import { installMarkdownLinksSheet } from '@testing/markdown-links-sheet';
import { installResizeObserverStub, setMeasuredSize, triggerResize } from '@testing/resize-observer.stub';
import { cdnUrlFor } from '@testing/sanity-cdn-url';
import { markdownToSanitizedHtml } from '@utils/markdown-pipeline.utils';

const [linkedDescriptionMock] = onoffCollectionsWithLinkedDescriptionMock;
const [representativeMock] = onoffCollectionsWithRepresentativeImageryMock;
const [sampleMock] = onoffCollectionsWithSampleImageryMock;

const availableTags = [cuentoTagMock, novelaTagMock, ensayoTagMock];

// Deriva una variante del canon pasando por la factory, no por spread: el agregado está congelado y
// armarlo a mano saltearía las invariantes que la factory existe para hacer cumplir.
function collectionWithTags(base: Collection, count: number): Collection {
	return createCollection({ ...base, tags: availableTags.slice(0, count) });
}

describe('CollectionInfoPanel', () => {
	beforeEach(() => {
		clearAllMocks();
		installResizeObserverStub();
		installMarkdownLinksSheet();
	});

	describe('sin colección', () => {
		it('should render its skeleton', async () => {
			await render(CollectionInfoPanel);

			expect(screen.getByTestId('collection-info-panel-skeleton')).toBeInTheDocument();
			expect(screen.queryByTestId('description')).not.toBeInTheDocument();
		});
	});

	describe('con colección', () => {
		it('should render the title', async () => {
			await render(CollectionInfoPanel, { inputs: { collection: representativeMock } });

			expect(screen.getByText(representativeMock.title)).toBeInTheDocument();
		});

		// El panel deslizable ya nombra la colección en su encabezado: repetirlo la anunciaría dos veces.
		it('should omit the title when the consumer already shows it', async () => {
			await render(CollectionInfoPanel, {
				inputs: { collection: representativeMock, showTitle: false },
			});

			expect(screen.queryByText(representativeMock.title)).not.toBeInTheDocument();
		});

		// La descripción es HTML: si se interpolara en vez de bindearse, el marcado llegaría como texto.
		it('should preserve the markup of the sanitized description', async () => {
			await render(CollectionInfoPanel, { inputs: { collection: representativeMock } });

			const description = screen.getByTestId('description');
			expect(description).not.toBeEmptyDOMElement();
			expect(within(description).getAllByRole('paragraph').length).toBeGreaterThan(0);
		});

		// Es la razón por la que el bypass existe: el sanitizer de Angular deja pasar el énfasis y `srcset`,
		// pero borra `loading`/`decoding`, así que solo esta aserción falla si se quita.
		it('should keep the loading hints the pipeline adds to an image', async () => {
			const url = cdnUrlFor(onoffImageAssets.francoisOnoffPortrait);
			const collection = createCollection({
				...representativeMock,
				description: markdownToSanitizedHtml(createMarkdown(`![Retrato](${url})`)),
			});

			await render(CollectionInfoPanel, { inputs: { collection } });

			const image = screen.getByAltText('Retrato');
			expect(image.getAttribute('loading')).toBe('lazy');
			expect(image.getAttribute('decoding')).toBe('async');
		});

		it('should underline every link of the description', async () => {
			await render(CollectionInfoPanel, { inputs: { collection: linkedDescriptionMock } });

			const links = within(screen.getByTestId('description')).getAllByRole('link');
			for (const link of links) {
				expect(link).toHaveStyle('text-decoration-line: underline');
			}
		});

		// Todas las etiquetas del dominio, no la primera: recortar acá escondería en silencio las demás.
		// El corpus trae una sola por colección, así que el caso se deriva por la factory con tres — con
		// una, una plantilla que pintara `tags[0]` pasaría igual y el test no probaría nada.
		it('should render every tag of the collection', async () => {
			const collection = collectionWithTags(representativeMock, 3);
			await render(CollectionInfoPanel, { inputs: { collection } });

			const tags = screen.getByTestId('tags');
			expect(collection.tags).toHaveLength(3);
			collection.tags.forEach((tag) => expect(within(tags).getByText(tag.title)).toBeInTheDocument());
		});

		it('should omit the tag list when the collection has none', async () => {
			await render(CollectionInfoPanel, {
				inputs: { collection: { ...representativeMock, tags: [] } },
			});

			expect(screen.queryByTestId('tags')).not.toBeInTheDocument();
		});
	});

	// La forma de la portada la resuelve CollectionCover y la cubre su spec: acá solo se afirma que el
	// panel le entrega el dato de dominio.
	describe('portada', () => {
		it('should hand the imagery of the collection to the cover', async () => {
			await render(CollectionInfoPanel, { inputs: { collection: sampleMock } });

			expect(screen.getByTestId('cover-fan')).toBeInTheDocument();
		});
	});

	describe('recorte de la descripción', () => {
		// Cuántas líneas se muestran depende del alto de la columna que lo hospeda, así que lo decide el
		// consumidor: sin ese dato el panel no recorta.
		it('should not clamp when the consumer does not ask for it', async () => {
			await render(CollectionInfoPanel, { inputs: { collection: representativeMock } });

			expect(screen.getByTestId('description').className).not.toMatch(/line-clamp-/);
		});

		it('should clamp to the requested number of lines', async () => {
			await render(CollectionInfoPanel, {
				inputs: { collection: representativeMock, descriptionLines: 8 },
			});

			expect(screen.getByTestId('description')).toHaveClass('line-clamp-8');
		});

		// El safelist de Tailwind llega hasta 10: pedir más produciría una clase que no existe.
		it('should cap the clamp at the highest safelisted value', async () => {
			await render(CollectionInfoPanel, {
				inputs: { collection: representativeMock, descriptionLines: 40 },
			});

			expect(screen.getByTestId('description')).toHaveClass('line-clamp-10');
		});
	});

	describe('acceso a la descripción completa', () => {
		const overflowing = () => {
			setMeasuredSize(screen.getByTestId('description'), { scrollHeight: 400, clientHeight: 160 });
			triggerResize();
		};

		const readMoreButton = () => screen.queryByRole('button', { name: 'Leer más' });

		it('should offer the access when the description overflows its clamp', async () => {
			const { detectChanges } = await render(CollectionInfoPanel, {
				inputs: { collection: representativeMock, descriptionLines: 8, showReadMore: true },
			});

			overflowing();
			detectChanges();

			expect(readMoreButton()).toBeInTheDocument();
		});

		it('should report the request without applying it', async () => {
			const readMore = fn();
			const { detectChanges } = await render(CollectionInfoPanel, {
				inputs: { collection: representativeMock, descriptionLines: 8, showReadMore: true },
				on: { readMore },
			});
			overflowing();
			detectChanges();

			readMoreButton()?.click();

			expect(readMore).toHaveBeenCalledTimes(1);
		});

		// El montaje del panel deslizable muestra la descripción entera: ahí no hay nada más que leer.
		it('should not offer the access when the consumer does not ask for it', async () => {
			const { detectChanges } = await render(CollectionInfoPanel, {
				inputs: { collection: representativeMock, descriptionLines: 8 },
			});

			overflowing();
			detectChanges();

			expect(readMoreButton()).not.toBeInTheDocument();
		});

		it('should not offer the access when the description fits', async () => {
			const { detectChanges } = await render(CollectionInfoPanel, {
				inputs: { collection: representativeMock, descriptionLines: 8, showReadMore: true },
			});

			setMeasuredSize(screen.getByTestId('description'), { scrollHeight: 160, clientHeight: 160 });
			triggerResize();
			detectChanges();

			expect(readMoreButton()).not.toBeInTheDocument();
		});

		// Precondición de la directiva de medición: el control dentro del elemento observado cambiaría
		// justamente lo que se mide.
		it('should keep the access outside the measured element', async () => {
			const { detectChanges } = await render(CollectionInfoPanel, {
				inputs: { collection: representativeMock, descriptionLines: 8, showReadMore: true },
			});
			overflowing();
			detectChanges();

			expect(within(screen.getByTestId('description')).queryByRole('button', { name: 'Leer más' })).toBeNull();
		});
	});
});
