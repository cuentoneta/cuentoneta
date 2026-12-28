import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const WORKFLOWS_DIR = join(__dirname, '..', '.github', 'workflows');

/**
 * El único token de Sanity que cada workflow puede leer, según el rol que su tarea necesita (ver
 * docs/CLOUDFLARE.md#tokens-de-sanity). Un workflow que no figura acá no puede referenciar ninguno.
 */
const SANITY_TOKEN_BY_WORKFLOW: ReadonlyMap<string, string> = new Map([
	['deploy.yml', 'SANITY_READ_TOKEN'],
	['required-fields-sweep.yml', 'SANITY_READ_TOKEN'],
	['field-shape-sweep.yml', 'SANITY_READ_TOKEN'],
	['update-most-read.yml', 'SANITY_WRITE_TOKEN'],
	['add-next-weeks-landing-page-content.yml', 'SANITY_WRITE_TOKEN'],
	['backfill-reading-time.yml', 'SANITY_WRITE_TOKEN'],
	['release.yml', 'SANITY_AUTH_TOKEN'],
	['sync-datasets.yml', 'SANITY_AUTH_TOKEN'],
]);

function workflowFiles(): string[] {
	return readdirSync(WORKFLOWS_DIR).filter((file) => /\.ya?ml$/.test(file));
}

function workflow(file: string): string {
	return readFileSync(join(WORKFLOWS_DIR, file), 'utf8');
}

/** Secrets de token de Sanity que el workflow referencia, sin repetir y en orden alfabético. */
function sanityTokenSecrets(file: string): string[] {
	const names = [...workflow(file).matchAll(/secrets\.(SANITY_\w*TOKEN)\b/g)].map((match) => match[1]);
	return [...new Set(names)].sort();
}

describe('tokens de Sanity de los workflows', () => {
	it.each(workflowFiles())('should reference only the Sanity token of its role in %s', (file) => {
		const expected = SANITY_TOKEN_BY_WORKFLOW.get(file);
		expect(sanityTokenSecrets(file)).toEqual(expected ? [expected] : []);
	});

	it('should only list workflows that exist', () => {
		expect(workflowFiles()).toEqual(expect.arrayContaining([...SANITY_TOKEN_BY_WORKFLOW.keys()]));
	});

	// El dataset de cada job va escrito en el workflow: un secret oculta un valor que no es secreto, y
	// nadie puede leerlo para saber contra qué dataset corre el job.
	it.each(workflowFiles())('should not read the Sanity dataset from a secret in %s', (file) => {
		expect(workflow(file)).not.toContain('secrets.SANITY_STUDIO_DATASET');
	});
});
