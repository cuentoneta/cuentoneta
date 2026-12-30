/**
 * Fixtures del catálogo de colecciones para los e2e de la página de colección.
 *
 * La identidad de la colección que se lee sale de `STABLE_SLUGS`, pero el largo de su descripción no:
 * un slug no dice nada sobre cuánto texto se le cargó, y ese texto es justamente lo que decide
 * si el recorte desborda. Se resuelve entonces contra el catálogo real, en runtime.
 */
import type { APIRequestContext } from '@playwright/test';

import { collectionDtoSchema } from '@models/collection.dto';
import { collectionTeaserListDtoSchema, type CollectionTeaserDto } from '@models/collection-teaser.dto';

const CATALOG_ROUTE = '/api/collection';

/**
 * Lo único que los specs consumen del teaser que entrega el catálogo.
 *
 * Se deriva del DTO en lugar de reescribirlo: un rename en el contrato de wire rompe acá en compilación,
 * y no en runtime como una descripción que llega vacía.
 */
export type CollectionTeaserFixture = Readonly<Pick<CollectionTeaserDto, 'slug' | 'title' | 'description'>>;

export async function fetchCollectionCatalog(request: APIRequestContext): Promise<CollectionTeaserFixture[]> {
	const response = await request.get(CATALOG_ROUTE);
	// Un catálogo caído y un catálogo vacío llevan a fixtures distintos, y sin esto los dos llegarían
	// como una lista sin entradas.
	if (response.status() !== 200) {
		throw new Error(`"${CATALOG_ROUTE}" respondió ${response.status()}: el catálogo de colecciones no está`);
	}

	// Se valida contra el schema que ya define el contrato: sin esto, un cambio de shape llegaría al spec
	// como una descripción vacía —o sea, como "esta colección no desborda"— en vez de como lo que es.
	const catalog = collectionTeaserListDtoSchema.safeParse(await response.json());
	if (!catalog.success) {
		throw new Error(`"${CATALOG_ROUTE}" no cumple el contrato del catálogo: ${catalog.error.message}`);
	}
	return catalog.data;
}

/**
 * La descripción de una colección tal como la pinta su página. No es la del catálogo: el listado la
 * entrega sin enlaces, porque cada tarjeta ya es un enlace, y la página la entrega con ellos.
 */
export async function fetchCollectionDescription(request: APIRequestContext, slug: string): Promise<string> {
	const route = `${CATALOG_ROUTE}/${slug}`;
	const response = await request.get(route);
	if (response.status() !== 200) {
		throw new Error(`"${route}" respondió ${response.status()}: la colección no está`);
	}

	const collection = collectionDtoSchema.safeParse(await response.json());
	if (!collection.success) {
		throw new Error(`"${route}" no cumple el contrato de la colección: ${collection.error.message}`);
	}
	return collection.data.description;
}

/** Texto plano de una descripción saneada, para compararla contra lo que se lee en pantalla. */
export function descriptionText(html: string): string {
	return html
		.replace(/<[^>]+>/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

/**
 * La colección de descripción más larga del catálogo, que es la candidata a desbordar el recorte.
 *
 * El desempate por slug mantiene la elección estable entre corridas: sin él, dos descripciones del mismo
 * largo harían que el spec leyera una página distinta según el orden en que el CMS devolvió el catálogo.
 */
export function pickMostDescriptiveCollection(
	catalog: readonly CollectionTeaserFixture[],
): CollectionTeaserFixture | undefined {
	return catalog.reduce<CollectionTeaserFixture | undefined>((mostDescriptive, candidate) => {
		if (!mostDescriptive) {
			return candidate;
		}
		const candidateLength = descriptionText(candidate.description).length;
		const currentLength = descriptionText(mostDescriptive.description).length;
		if (candidateLength > currentLength) {
			return candidate;
		}
		return candidateLength === currentLength && candidate.slug < mostDescriptive.slug ? candidate : mostDescriptive;
	}, undefined);
}
