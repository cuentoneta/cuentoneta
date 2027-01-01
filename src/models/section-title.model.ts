export interface SectionTitle {
	readonly value: string;
}

export function createSectionTitle(value: string): SectionTitle {
	if (value.trim() === '') {
		throw new Error('SectionTitle inválido: título vacío');
	}
	return Object.freeze({ value });
}
