import { Component, computed, input } from '@angular/core';

import type { LiteraryWorkSection as LiteraryWorkSectionModel } from '@models/literary-work-section.model';
import { EditorialNote } from '@components/editorial-note/editorial-note';
import { LiteraryWorkSectionBody } from '@components/literary-work-section-body/literary-work-section-body';
import { LiteraryWorkSectionTitle } from '../literary-work-section-title/literary-work-section-title';

/**
 * Una sección de obra en la página de lectura: sus epígrafes, su título si lo tiene y su cuerpo, en ese
 * orden. Los epígrafes abren la sección, por encima del título cuando lo hay.
 *
 * El `<section>` lleva el ancla de la sección, `section-{n}` con `n` su orden de aparición (1-based): es de la
 * sección y no del título, así que la tienen también las secciones sin título.
 */
@Component({
	selector: 'cuentoneta-literary-work-section',
	imports: [EditorialNote, LiteraryWorkSectionBody, LiteraryWorkSectionTitle],
	template: `
		<section [id]="anchor()" class="flex flex-col gap-4" data-testid="literary-work-section">
			@for (epigraph of epigraphs(); track $index) {
				<cuentoneta-editorial-note [note]="epigraph" variant="highlight" />
			}
			@if (section().title; as title) {
				<cuentoneta-literary-work-section-title [text]="title.value" />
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

	private readonly anchor = computed(() => `section-${this.section().position + 1}`);

	private readonly epigraphs = computed(() => this.section().epigraphs ?? []);
}
