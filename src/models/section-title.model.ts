import slugify from 'slugify';
import { isSlug, type Slug } from './slug.model';

export interface SectionTitle {
	readonly value: string;
	/**
	 * El slug del título, o `undefined` si el título no tiene caracteres que sobrevivan al slugify
	 * —`* * *`, `§`, `—`—, que son títulos editoriales válidos pero no dan un ancla legible.
	 */
	toAnchor(): Slug | undefined;
}

export function createSectionTitle(value: string): SectionTitle {
	if (value.trim() === '') {
		throw new Error('SectionTitle inválido: título vacío');
	}
	return Object.freeze({
		value,
		toAnchor: () => {
			const anchor = slugify(value, { lower: true, strict: true });
			return isSlug(anchor) ? anchor : undefined;
		},
	});
}
