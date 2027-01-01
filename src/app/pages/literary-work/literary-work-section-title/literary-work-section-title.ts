import { Component, input } from '@angular/core';

/**
 * Título de una sección de obra, para las obras que nombran o numeran sus secciones. El texto —«I.»,
 * «1.», «Capítulo 1»— llega tal como lo define la obra: el componente no numera ni da formato.
 *
 * Una sección sin título no lleva este componente: no hay título vacío que pintar. El ancla es de la
 * sección, no del título, así que tampoco la lleva.
 */
@Component({
	selector: 'cuentoneta-literary-work-section-title',
	template: `<h2 class="source-serif-2-5xl font-semibold text-brand-500">{{ text() }}</h2>`,
	host: {
		class: 'block',
	},
})
export class LiteraryWorkSectionTitle {
	public readonly text = input.required<string>();
}
