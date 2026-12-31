import type { AttributedText } from './attributed-text.model';
import type { SectionTitle } from './section-title.model';
import type { ReadingTime } from './reading-time.model';
import type { SanitizedHtml } from './sanitized-html.model';
import { createSlug, type Slug } from './slug.model';

export interface LiteraryWorkSection {
	// Identidad numérica de la sección en la obra: 0-based, igual al índice del array en el CMS
	// (sin transformación 0↔1 en el flujo); la numeración humana es de presentación.
	readonly position: number;
	readonly title?: SectionTitle;
	readonly epigraphs?: readonly AttributedText[];
	readonly bodyHtml: SanitizedHtml;
	readonly readingTime: ReadingTime;
}

interface CreateLiteraryWorkSectionOptions {
	position: number;
	title?: SectionTitle;
	epigraphs?: readonly AttributedText[];
	bodyHtml: SanitizedHtml;
	readingTime: ReadingTime;
}

export function createLiteraryWorkSection(options: CreateLiteraryWorkSectionOptions): LiteraryWorkSection {
	if (!Number.isInteger(options.position) || options.position < 0) {
		throw new Error(`LiteraryWorkSection inválida: position ${options.position} (debe ser un entero >= 0)`);
	}
	return Object.freeze({ ...options });
}

/**
 * El ancla de cada sección de una obra, en paralelo a `content`: el `id` del encabezado de la sección y
 * destino de los enlaces a ella. Una sección sin título no tiene ancla.
 *
 * Cada ancla es única en la obra: un título repetido toma el primer sufijo libre (`-2`, `-3`…) y uno sin
 * caracteres slugificables cae a `seccion-{n}`, con `n` la posición 1-based. Como depende del orden y de
 * los títulos vecinos, el ancla de una sección puede cambiar cuando se edita otra.
 */
export function resolveSectionAnchors(content: readonly LiteraryWorkSection[]): readonly (Slug | undefined)[] {
	const taken = new Set<Slug>();
	return content.map((section) => {
		if (section.title === undefined) {
			return undefined;
		}
		const base = section.title.toAnchor() ?? createSlug(`seccion-${section.position + 1}`);
		const anchor = firstFreeAnchor(base, taken);
		taken.add(anchor);
		return anchor;
	});
}

function firstFreeAnchor(base: Slug, taken: ReadonlySet<Slug>): Slug {
	let candidate = base;
	for (let suffix = 2; taken.has(candidate); suffix++) {
		candidate = createSlug(`${base}-${suffix}`);
	}
	return candidate;
}
