import { Component, input } from '@angular/core';

import type { Slug } from '@models/slug.model';

/**
 * Título de una sección de obra, para las obras que nombran o numeran sus secciones. El texto —«I.»,
 * «1.», «Capítulo 1»— llega tal como lo define la obra: el componente no numera ni da formato.
 *
 * Una sección sin título no lleva este componente: no hay título vacío que pintar.
 */
@Component({
	selector: 'cuentoneta-literary-work-section-title',
	template: `<h2 [id]="anchor()" class="source-serif-2-5xl font-semibold text-brand-500">{{ text() }}</h2>`,
	host: {
		class: 'block',
	},
})
export class LiteraryWorkSectionTitle {
	public readonly text = input.required<string>();

	/**
	 * `id` del encabezado, destino de los enlaces a la sección. Tiene que ser único en la página, y por
	 * eso lo resuelve quien conoce todas las secciones: dos de ellas pueden compartir título.
	 */
	public readonly anchor = input.required<Slug>();
}
