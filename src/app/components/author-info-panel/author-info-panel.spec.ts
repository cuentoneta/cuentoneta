// Librería de pruebas
import { render, screen, within } from '@testing-library/angular';

// Componentes
import { AuthorInfoPanel } from './author-info-panel';

// Mocks
import { authorMock } from '@mocks/author.mock';
import { onoffImageAssets } from '@mocks/onoff-image-assets.mock';
import { cuentoTagMock, ensayoTagMock, novelaTagMock } from '@mocks/onoff-tags.mock';

// Modelos
import type { AuthorProfile } from '@models/author.model';
import { createMarkdown } from '@models/markdown.model';

// Utilidades de test
import { clearAllMocks, fn } from '@test-utils';
import { installMarkdownLinksSheet } from '@testing/markdown-links-sheet';
import { installResizeObserverStub, setMeasuredSize, triggerResize } from '@testing/resize-observer.stub';
import { cdnUrlFor } from '@testing/sanity-cdn-url';
import { markdownToSanitizedHtml } from '@utils/markdown-pipeline.utils';

const availableTags = [cuentoTagMock, novelaTagMock, ensayoTagMock];

function authorWithTags(count: number): AuthorProfile {
	return { ...authorMock, tags: availableTags.slice(0, count) };
}

describe('AuthorInfoPanel', () => {
	beforeEach(() => {
		clearAllMocks();
		installResizeObserverStub();
		installMarkdownLinksSheet();
	});

	describe('sin autor', () => {
		it('should render its skeleton', async () => {
			await render(AuthorInfoPanel);

			expect(screen.getByTestId('author-info-panel-skeleton')).toBeInTheDocument();
			expect(screen.queryByTestId('biography')).not.toBeInTheDocument();
		});
	});

	describe('con autor', () => {
		// El nombre es el encabezado de primer nivel de la página: la afirmación va por rol y nivel, no por
		// texto, porque lo que importa es la jerarquía que leen los crawlers y los lectores de pantalla.
		it('should render the name as the first level heading', async () => {
			await render(AuthorInfoPanel, { inputs: { author: authorMock } });

			expect(screen.getByRole('heading', { level: 1, name: authorMock.name })).toBeInTheDocument();
		});

		// El panel deslizable ya nombra al autor en su etiqueta accesible: repetirlo daría dos h1 iguales.
		it('should omit the name when the consumer already shows it', async () => {
			await render(AuthorInfoPanel, { inputs: { author: authorMock, showName: false } });

			expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
		});

		it('should render the country of the author', async () => {
			await render(AuthorInfoPanel, { inputs: { author: authorMock } });

			expect(screen.getByText(authorMock.nationality.country)).toBeInTheDocument();
		});

		// La biografía es HTML: si se interpolara en vez de bindearse, el marcado llegaría como texto.
		it('should preserve the markup of the sanitized biography', async () => {
			await render(AuthorInfoPanel, { inputs: { author: authorMock } });

			const biography = screen.getByTestId('biography');
			expect(biography).not.toBeEmptyDOMElement();
			expect(within(biography).getAllByRole('paragraph').length).toBeGreaterThan(0);
			expect(within(biography).getByText(authorMock.name).tagName).toBe('STRONG');
		});

		// Es la razón por la que el bypass existe: el sanitizer de Angular deja pasar el énfasis y `srcset`,
		// pero borra `loading`/`decoding`, así que solo esta aserción falla si se quita.
		it('should keep the loading hints the pipeline adds to an image', async () => {
			const url = cdnUrlFor(onoffImageAssets.francoisOnoffPortrait);
			const author = { ...authorMock, biography: markdownToSanitizedHtml(createMarkdown(`![Retrato](${url})`)) };

			await render(AuthorInfoPanel, { inputs: { author } });

			const image = screen.getByAltText('Retrato');
			expect(image.getAttribute('loading')).toBe('lazy');
			expect(image.getAttribute('decoding')).toBe('async');
		});

		it('should underline the links of the biography', async () => {
			const label = 'sitio del autor';
			const author = {
				...authorMock,
				biography: markdownToSanitizedHtml(createMarkdown(`Más en el [${label}](https://example.com/autor).`)),
			};

			await render(AuthorInfoPanel, { inputs: { author } });

			const link = within(screen.getByTestId('biography')).getByRole('link', { name: label });
			expect(link).toHaveStyle('text-decoration-line: underline');
		});

		// Todas las etiquetas del dominio, no la primera: recortar acá escondería en silencio las demás.
		// El corpus trae una sola por autor, así que el caso se deriva con tres — con una, una plantilla
		// que pintara `tags[0]` pasaría igual y el test no probaría nada.
		it('should render every tag of the author', async () => {
			const author = authorWithTags(3);
			await render(AuthorInfoPanel, { inputs: { author } });

			const tags = screen.getByTestId('tags');
			expect(author.tags).toHaveLength(3);
			author.tags.forEach((tag) => expect(within(tags).getByText(tag.title)).toBeInTheDocument());
		});

		it('should omit the tag list when the author has none', async () => {
			await render(AuthorInfoPanel, { inputs: { author: authorWithTags(0) } });

			expect(screen.queryByTestId('tags')).not.toBeInTheDocument();
		});
	});

	describe('recorte de la biografía', () => {
		// Cuántas líneas se muestran depende del alto de la columna que lo hospeda, así que lo decide el
		// consumidor: sin ese dato el panel no recorta.
		it('should not clamp when the consumer does not ask for it', async () => {
			await render(AuthorInfoPanel, { inputs: { author: authorMock } });

			expect(screen.getByTestId('biography').className).not.toMatch(/line-clamp-/);
		});

		it('should clamp to the requested number of lines', async () => {
			await render(AuthorInfoPanel, { inputs: { author: authorMock, biographyLines: 8 } });

			expect(screen.getByTestId('biography')).toHaveClass('line-clamp-8');
		});

		// El safelist de Tailwind llega hasta 10: pedir más produciría una clase que no existe.
		it('should cap the clamp at the highest safelisted value', async () => {
			await render(AuthorInfoPanel, { inputs: { author: authorMock, biographyLines: 40 } });

			expect(screen.getByTestId('biography')).toHaveClass('line-clamp-10');
		});

		// Un decimal produciría `line-clamp-8.5`, una clase que no existe: el recorte desaparecería sin que
		// nada falle.
		it('should truncate a fractional number of lines', async () => {
			await render(AuthorInfoPanel, { inputs: { author: authorMock, biographyLines: 8.5 } });

			expect(screen.getByTestId('biography')).toHaveClass('line-clamp-8');
		});

		it('should floor the clamp at the lowest safelisted value', async () => {
			await render(AuthorInfoPanel, { inputs: { author: authorMock, biographyLines: 0 } });

			expect(screen.getByTestId('biography')).toHaveClass('line-clamp-1');
		});
	});

	describe('acceso a la biografía completa', () => {
		const overflowing = () => {
			setMeasuredSize(screen.getByTestId('biography'), { scrollHeight: 400, clientHeight: 160 });
			triggerResize();
		};

		const readMoreButton = () => screen.queryByRole('button', { name: 'Leer más' });

		it('should offer the access when the biography overflows its clamp', async () => {
			const { detectChanges } = await render(AuthorInfoPanel, {
				inputs: { author: authorMock, biographyLines: 8, showReadMore: true },
			});

			overflowing();
			detectChanges();

			expect(readMoreButton()).toBeInTheDocument();
		});

		it('should report the request without applying it', async () => {
			const readMore = fn();
			const { detectChanges } = await render(AuthorInfoPanel, {
				inputs: { author: authorMock, biographyLines: 8, showReadMore: true },
				on: { readMore },
			});
			overflowing();
			detectChanges();

			readMoreButton()?.click();

			expect(readMore).toHaveBeenCalledTimes(1);
		});

		// El montaje del panel deslizable muestra la biografía entera: ahí no hay nada más que leer.
		it('should not offer the access when the consumer does not ask for it', async () => {
			const { detectChanges } = await render(AuthorInfoPanel, {
				inputs: { author: authorMock, biographyLines: 8 },
			});

			overflowing();
			detectChanges();

			expect(readMoreButton()).not.toBeInTheDocument();
		});

		it('should not offer the access when the biography fits', async () => {
			const { detectChanges } = await render(AuthorInfoPanel, {
				inputs: { author: authorMock, biographyLines: 8, showReadMore: true },
			});

			setMeasuredSize(screen.getByTestId('biography'), { scrollHeight: 160, clientHeight: 160 });
			triggerResize();
			detectChanges();

			expect(readMoreButton()).not.toBeInTheDocument();
		});

		// Precondición de la directiva de medición: el control dentro del elemento observado cambiaría
		// justamente lo que se mide.
		it('should keep the access outside the measured element', async () => {
			const { detectChanges } = await render(AuthorInfoPanel, {
				inputs: { author: authorMock, biographyLines: 8, showReadMore: true },
			});
			overflowing();
			detectChanges();

			expect(within(screen.getByTestId('biography')).queryByRole('button')).not.toBeInTheDocument();
		});
	});
});
