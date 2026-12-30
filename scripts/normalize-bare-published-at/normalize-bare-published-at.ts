/**
 * Remediación de las fechas de publicación que quedaron cargadas sin hora.
 *
 * El schema declara `publishedAt` como `datetime`, pero lo almacenado no siempre lo cumple: hay
 * documentos con la fecha sin componente horario (`"2022-01-23"`). El value object del dominio exige
 * el instante completo y rechaza esa forma, así que la página de la obra responde con un error de
 * servidor en vez de su contenido.
 *
 * Es remediación recurrente y no migración: `Rule.required()` y el tipo declarado validan la
 * **edición** en el Studio, no lo ya almacenado, así que un documento escrito por script vuelve a
 * aparecer con esa forma. La detecta el barrido `field-shape-sweep`.
 *
 * Uso:
 *   pnpm ops normalize:bare-published-at                 # corrida en seco: reporta qué se completaría
 *   pnpm ops normalize:bare-published-at --no-dry-run    # persiste
 */
import { writeClient } from '../../src/api/_helpers/sanity-connector';
import { environment } from '../../src/api/_helpers/environment';
import {
	formatPublishedAtNormalizationReport,
	PUBLISHED_AT_NORMALIZATION_PAGE_SIZE,
	runPublishedAtNormalization,
	type PublishedAtCandidate,
	type PublishedAtCandidatePageFetcher,
} from './normalize-bare-published-at.helpers';
import type { OpsTask } from '../ops/registry';
import { assertSanityWriteToken } from '../ops/sanity-write-token';

const CANDIDATES_QUERY = `*[_type == 'literaryWork' && _id > $cursor && defined(publishedAt) && !(publishedAt match "*T*")] | order(_id asc) [0...$pageSize] { _id, publishedAt }`;

const fetcher: PublishedAtCandidatePageFetcher = {
	fetchPage: (cursor, pageSize) =>
		writeClient.fetch<readonly PublishedAtCandidate[]>(CANDIDATES_QUERY, { cursor, pageSize }),
};

export const task: OpsTask = {
	run: async ({ apply }) => {
		console.log(
			`Normalización de fechas de publicación — proyecto ${environment.sanity.projectId}, dataset ${environment.sanity.dataset}, ` +
				`modo ${apply ? 'APLICAR' : 'seco'}`,
		);

		if (apply) {
			assertSanityWriteToken();
		}

		const report = await runPublishedAtNormalization({
			fetcher,
			writer: writeClient,
			apply,
			pageSize: PUBLISHED_AT_NORMALIZATION_PAGE_SIZE,
		});

		console.log(formatPublishedAtNormalizationReport(report, { apply }).join('\n'));

		if (report.failed.length > 0) {
			throw new Error(`Falló la normalización de fechas en ${report.failed.length} obras.`);
		}
	},
};
