import { environment } from '@api/_helpers/environment';
import { writeClient } from '@api/_helpers/sanity-connector';
import { restoreAllMocks, spyOn } from '@test-utils';
import { OPS_TASKS } from './registry';
import { assertSanityWriteToken } from './sanity-write-token';

// Inventario de las tareas que escriben en Sanity: son las que reciben `SANITY_WRITE_TOKEN`.
const WRITING_TASKS = [
	'most-read:update',
	'landing-pages:add-next-weeks',
	'reading-time:backfill',
	'normalize:bare-published-at',
	'sanitize:resources-without-url',
	'assets:delete-unused',
	'drafts:remove-unpublished',
] as const satisfies readonly (keyof typeof OPS_TASKS)[];

const CLIENT_METHODS = ['fetch', 'create', 'patch', 'delete', 'transaction'] as const;

describe('assertSanityWriteToken', () => {
	const original = { ...environment.sanity };

	afterEach(() => {
		Object.assign(environment.sanity, original);
		restoreAllMocks();
	});

	it('should pass when the write token is set', () => {
		environment.sanity.writeToken = 'write';

		expect(() => assertSanityWriteToken()).not.toThrow();
	});

	it.each(WRITING_TASKS)('should stop %s before touching Sanity when only the read token is set', async (id) => {
		Object.assign(environment.sanity, { projectId: 'project', readToken: 'read', writeToken: undefined });
		const spies = CLIENT_METHODS.map((method) =>
			spyOn(writeClient, method).mockImplementation(() => {
				throw new Error(`writeClient.${method} no debía llamarse`);
			}),
		);

		const task = await OPS_TASKS[id].load();

		await expect(task.run({ apply: true, argv: [] })).rejects.toThrow('SANITY_WRITE_TOKEN');
		for (const spy of spies) {
			expect(spy).not.toHaveBeenCalled();
		}
	});
});
