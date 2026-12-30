/**
 * Backfill del reading time persistido de las obras literarias.
 *
 * Recorre las obras a las que les falta `totalReadingTime` o el `readingTime` de alguna sección, los
 * computa con los helpers de dominio y los persiste con `setIfMissing`: idempotente, no pisa un valor
 * ya cargado. Eso respeta la duración editorial de las obras recitadas o audiovisuales, donde el total
 * lo carga a mano quien edita.
 *
 * Uso:
 *   pnpm ops reading-time:backfill                 # corrida en seco: reporta qué se llenaría
 *   pnpm ops reading-time:backfill --no-dry-run    # persiste
 */
import { writeClient } from '../../../src/api/_helpers/sanity-connector';
import { environment } from '../../../src/api/_helpers/environment';
import { readingTimeBackfillCandidatesQuery } from '@queries/literary-work.query';
import {
	formatReadingTimeBackfillReport,
	READING_TIME_BACKFILL_PAGE_SIZE,
	runReadingTimeBackfill,
	type LiteraryWorkCandidatePageFetcher,
} from '../../backfill-reading-time.helpers';
import type { OpsTask } from '../registry';
import { assertSanityWriteToken } from '../sanity-write-token';

export const task: OpsTask = {
	run: async ({ apply }) => {
		console.log(
			`Backfill de reading time — proyecto ${environment.sanity.projectId}, dataset ${environment.sanity.dataset}, ` +
				`modo ${apply ? 'APLICAR' : 'seco'}`,
		);

		if (apply) {
			assertSanityWriteToken();
		}

		const fetcher: LiteraryWorkCandidatePageFetcher = {
			fetchPage: (cursor, pageSize) => writeClient.fetch(readingTimeBackfillCandidatesQuery, { cursor, pageSize }),
		};

		const report = await runReadingTimeBackfill({
			fetcher,
			writer: writeClient,
			apply,
			pageSize: READING_TIME_BACKFILL_PAGE_SIZE,
		});

		console.log(formatReadingTimeBackfillReport(report, { apply }).join('\n'));

		if (report.failed.length > 0) {
			throw new Error(`Falló la materialización de reading time en ${report.failed.length} obras.`);
		}
	},
};
