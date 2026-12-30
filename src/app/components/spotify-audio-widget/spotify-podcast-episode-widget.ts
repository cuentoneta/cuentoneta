import { Component, computed, input, inject } from '@angular/core';
import type { SafeResourceUrl } from '@angular/platform-browser';
import { DomSanitizer } from '@angular/platform-browser';

// Models
import type { SpotifyPodcastEpisode } from '@models/media.model';

@Component({
	selector: 'cuentoneta-spotify-audio-widget',
	template: `
		<figure>
			@if (mediaUrl(); as url) {
				<iframe
					[src]="url"
					width="100%"
					height="152"
					frameborder="0"
					allowfullscreen=""
					allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
					loading="lazy"
					data-testid="spotify-embed"
					class="mb-2 block"
				></iframe>
			}
			<figcaption
				[innerHTML]="media().description"
				data-markdown
				data-testid="media-description"
				class="font-inter text-xs font-medium text-brand-500"
			></figcaption>
		</figure>
	`,
})
export class SpotifyPodcastEpisodeWidget {
	public readonly media = input.required<SpotifyPodcastEpisode>();
	private readonly sanitizer = inject(DomSanitizer);

	// La URL cruza el wire dentro de un medio opaco, sin validar, y el bypass le abre el iframe a
	// cualquier origen: solo se embebe si es del reproductor de Spotify. Si no, no hay reproductor.
	private readonly mediaUrl = computed((): SafeResourceUrl | undefined => {
		const embedUrl = this.toSpotifyEmbedUrl(this.media().data.url);
		return embedUrl ? this.sanitizer.bypassSecurityTrustResourceUrl(embedUrl) : undefined;
	});

	private toSpotifyEmbedUrl(url: string): string | undefined {
		let parsed: URL;
		try {
			parsed = new URL(url);
		} catch {
			return undefined;
		}
		if (parsed.protocol !== 'https:' || parsed.hostname !== 'open.spotify.com') {
			return undefined;
		}
		// El enlace para compartir un episodio (/episode/…) se embebe por su variante /embed/episode/….
		if (parsed.pathname.startsWith('/episode/')) {
			parsed.pathname = `/embed${parsed.pathname}`;
		}
		return parsed.toString();
	}
}
