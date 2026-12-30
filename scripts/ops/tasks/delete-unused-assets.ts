/**
 * Borra los assets huérfanos de Sanity: imágenes y archivos que ningún documento referencia.
 *
 * Uso:
 *   pnpm ops assets:delete-unused --no-dry-run
 *
 * No tiene corrida en seco: sin el flag, el dispatcher la rechaza sin cargarla.
 */
import { writeClient } from '../../../src/api/_helpers/sanity-connector';
import type { Transaction } from '@sanity/client';
import type { OpsTask } from '../registry';
import { assertSanityWriteToken } from '../sanity-write-token';

const UNUSED_ASSETS_QUERY = `
  *[_type in ["sanity.imageAsset", "sanity.fileAsset"]]
  {_id, "refs": count(*[references(^._id)])}
  [refs == 0]
  ._id
`;

export function isInsufficientPermissionsError(error: unknown): error is Error {
	return error instanceof Error && error.message.includes('Insufficient permissions');
}

export const task: OpsTask = {
	run: async () => {
		assertSanityWriteToken();
		try {
			const ids = await writeClient.fetch<string[]>(UNUSED_ASSETS_QUERY);

			if (!ids.length) {
				console.log('No assets to delete');
				return;
			}

			console.log(`Deleting ${ids.length} assets`);
			await ids
				.reduce((trx: Transaction, id: string) => trx.delete(id), writeClient.transaction())
				.commit({ visibility: 'async' });
			console.log('Done!');
		} catch (error) {
			if (isInsufficientPermissionsError(error)) {
				throw new Error(`${error.message} ¿SANITY_WRITE_TOKEN tiene rol Editor?`, { cause: error });
			}
			throw error;
		}
	},
};
