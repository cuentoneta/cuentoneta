/**
 * El cruce del corpus de dominio de `LiteraryWork` contra su ACL, y el lugar donde vive el porqué que
 * comparten todos los cruces del corpus.
 *
 * **Qué protege.** El corpus de dominio es el fixture con el que specs y stories hacen de cuenta que son la
 * respuesta de la API. Nada lo ataba a esa respuesta: se escribió a mano mirando el modelo, no evaluando el
 * mapeo. Si deja de coincidir con lo que el ACL produce a partir del raw, todo lo que lo consume sigue
 * pasando en verde mientras afirma una forma que la API no devuelve — y el desvío recién aparece en
 * producción, donde ningún test mira.
 *
 * **Por qué acá y no en un spec del repository.** Un spec del repository afirma que el mapeo hace lo que su
 * autor quiso; este afirma que el corpus **y** el mapeo dicen lo mismo. Son cosas distintas: el primero
 * puede estar verde con un corpus que miente.
 *
 * **Qué no cubre.** El autor de la página de perfil: su repository resuelve el cliente de Sanity a nivel de
 * módulo, sin punto de inyección, y el corpus no declara una fixture cruda tipada contra el resultado de su
 * query. El autor **embebido** sí queda cubierto, acá y en el cruce de `Collection`. Y el teaser de obra
 * solo llega al dominio dentro de una colección, así que lo cubre aquel cruce y no este.
 */
import type { LiteraryWork } from '@models/literary-work.model';
import type { SanityClient } from '@sanity/client';
import { fn } from '@test-utils';
import { stubImageUrlResolver } from '@testing/image-url-resolver.stub';
import { SanityLiteraryWorkRepository } from '../api/modules/literary-work/literary-work.repository.sanity';
import { multiSectionLiteraryWork, onoffLiteraryWorksMock } from './onoff-literary-works.mock';
import { multiSectionRawLiteraryWork, onoffRawLiteraryWorksMock } from './onoff-raw-literary-works.mock';

function comparable(work: LiteraryWork): unknown {
	return {
		...work,
		// `SectionTitle` lleva `toAnchor`, y las funciones se comparan por referencia: dos instancias con el
		// mismo texto nunca son iguales. Se compara su valor, que es lo que el título afirma.
		content: work.content.map((section) => ({ ...section, title: section.title?.value })),
	};
}

function repoReturning(raw: unknown): SanityLiteraryWorkRepository {
	const client = { fetch: fn(() => Promise.resolve(raw)) } as unknown as SanityClient;
	return new SanityLiteraryWorkRepository(client, stubImageUrlResolver);
}

describe('el corpus de dominio de LiteraryWork coincide con el mapeo del ACL', () => {
	it.each(onoffRawLiteraryWorksMock.map((raw) => raw.slug))(
		'maps the raw of "%s" into its domain mock',
		async (slug) => {
			const raw = onoffRawLiteraryWorksMock.find((candidate) => candidate.slug === slug);
			const expected = onoffLiteraryWorksMock.find((work) => work.slug === slug);
			const mapped = await repoReturning(raw).fetchBySlug(slug);

			expect(mapped).toBeDefined();
			expect(expected).toBeDefined();
			// `toEqual` y no `toStrictEqual`: una clave ausente y una en `undefined` significan lo mismo acá —un
			// campo opcional que la obra no trae— y cuál de las dos formas queda depende de si el lado la pasó
			// explícitamente a la factory. Es diferencia de invocación, no de valor.
			expect(comparable(mapped as LiteraryWork)).toEqual(comparable(expected as LiteraryWork));
		},
	);

	it('maps the multi-section raw scenario into its domain twin', async () => {
		const mapped = await repoReturning(multiSectionRawLiteraryWork).fetchBySlug(multiSectionRawLiteraryWork.slug);

		expect(mapped).toBeDefined();
		expect(comparable(mapped as LiteraryWork)).toEqual(comparable(multiSectionLiteraryWork));
	});
});
