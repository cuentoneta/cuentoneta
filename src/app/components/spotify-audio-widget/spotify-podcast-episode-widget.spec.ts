// Testing library
import { render, screen, within } from '@testing-library/angular';

// Component
import { SpotifyPodcastEpisodeWidget } from './spotify-podcast-episode-widget';

// Mocks
import { mediaDescriptionText, onoffSpotifyPodcastEpisodesMock } from '@mocks/onoff-media.mock';

// Modelos y utilidades
import { createMarkdown } from '@models/markdown.model';
import { installMarkdownLinksSheet } from '@testing/markdown-links-sheet';
import { markdownToSanitizedHtml } from '@utils/markdown-pipeline.utils';

describe('SpotifyPodcastEpisodeWidget', () => {
	beforeEach(installMarkdownLinksSheet);

	it('should render the component', async () => {
		const { container } = await render(SpotifyPodcastEpisodeWidget, {
			inputs: { media: onoffSpotifyPodcastEpisodesMock[0] },
		});

		expect(container).toBeInTheDocument();
	});

	it('should render the spotify embed iframe', async () => {
		await render(SpotifyPodcastEpisodeWidget, {
			inputs: { media: onoffSpotifyPodcastEpisodesMock[0] },
		});

		const spotifyEmbed = screen.getByTestId('spotify-embed') as HTMLIFrameElement;
		expect(spotifyEmbed).toBeInTheDocument();
	});

	it('should convert spotify url to embed url', async () => {
		await render(SpotifyPodcastEpisodeWidget, {
			inputs: { media: onoffSpotifyPodcastEpisodesMock[0] },
		});

		const spotifyEmbed = screen.getByTestId('spotify-embed') as HTMLIFrameElement;
		expect(spotifyEmbed.src).toContain('embed/episode');
	});

	// El iframe se arma con bypass de la URL: fuera del reproductor de Spotify no se embebe nada, pero
	// la descripción sigue visible.
	it.each([
		['another host', 'https://example.com/episode/abc'],
		['a host that only starts like spotify', 'https://open.spotify.com.example.com/episode/abc'],
		['a plain http url', 'http://open.spotify.com/episode/abc'],
		['a script protocol', 'javascript:alert(1)'],
		['something that is not a url', 'no es una url'],
	])('should not embed a player for %s', async (_, url) => {
		const media = { ...onoffSpotifyPodcastEpisodesMock[0], data: { url } };

		await render(SpotifyPodcastEpisodeWidget, { inputs: { media } });

		expect(screen.queryByTestId('spotify-embed')).not.toBeInTheDocument();
		expect(screen.getByTestId('media-description')).toBeInTheDocument();
	});

	// La descripción llega como HTML saneado y se pinta con [innerHTML]: se verifica el texto completo y
	// que el marcado sobreviva, para distinguir "se pintó el HTML" de "se pintó el string escapado". El
	// contenedor no puede ser un p: el pipeline emite <p>…</p> y anidarlo lo rompería.
	it('should display the spotify audio description as rendered HTML', async () => {
		await render(SpotifyPodcastEpisodeWidget, {
			inputs: { media: onoffSpotifyPodcastEpisodesMock[0] },
		});

		const description = screen.getByTestId('media-description');

		expect(description.tagName.toLowerCase()).toBe('figcaption');
		expect(description.textContent?.trim()).toBe(mediaDescriptionText(onoffSpotifyPodcastEpisodesMock[0]));
		// El énfasis fuerte del Markdown del fixture: si el HTML se hubiera escapado, el texto seguiría
		// estando pero no habría un elemento propio que lo contenga.
		expect(within(description).getByText('podcast').tagName.toLowerCase()).toBe('strong');
	});

	it('should underline the links of the spotify audio description', async () => {
		const label = 'más información';
		const media = {
			...onoffSpotifyPodcastEpisodesMock[0],
			description: markdownToSanitizedHtml(createMarkdown(`Ver [${label}](https://example.com).`)),
		};

		await render(SpotifyPodcastEpisodeWidget, { inputs: { media } });

		const link = within(screen.getByTestId('media-description')).getByRole('link', { name: label });
		expect(link).toHaveStyle('text-decoration-line: underline');
	});
});
