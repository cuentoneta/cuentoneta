import { Component, computed, input } from '@angular/core';

import type { LiteraryWorkSection as LiteraryWorkSectionModel } from '@models/literary-work-section.model';
import type { Slug } from '@models/slug.model';
import { EditorialNote } from '@components/editorial-note/editorial-note';
import { LiteraryWorkSectionBody } from '@components/literary-work-section-body/literary-work-section-body';
import { LiteraryWorkSectionTitle } from '../literary-work-section-title/literary-work-section-title';

/**
 * Una sección de obra en la página de lectura: sus epígrafes, su título si lo tiene y su cuerpo, en ese
 * orden. El epígrafe abre la sección por encima del título, como en la página impresa.
 */
@Component({
	selector: 'cuentoneta-literary-work-section',
	imports: [EditorialNote, LiteraryWorkSectionBody, LiteraryWorkSectionTitle],
	template: `
		<section class="flex flex-col gap-4">
			@for (epigraph of epigraphs(); track $index) {
				<cuentoneta-editorial-note [note]="epigraph" variant="highlight" />
			}
			@if (heading(); as heading) {
				<cuentoneta-literary-work-section-title [text]="heading.text" [anchor]="heading.anchor" />
			}
			<cuentoneta-literary-work-section-body [body]="section().bodyHtml" />
		</section>
	`,
	host: {
		class: 'block',
	},
})
export class LiteraryWorkSection {
	public readonly section = input.required<LiteraryWorkSectionModel>();

	/**
	 * Ancla del título de la sección. La resuelve quien conoce todas las secciones de la obra, porque
	 * tiene que ser única entre ellas; sin ancla el título no se pinta.
	 */
	public readonly anchor = input<Slug>();

	private readonly epigraphs = computed(() => this.section().epigraphs ?? []);

	private readonly heading = computed(() => {
		const title = this.section().title;
		const anchor = this.anchor();
		return title && anchor ? { text: title.value, anchor } : undefined;
	});
}
