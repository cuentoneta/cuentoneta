import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const GITHUB_DIR = join(__dirname, '..', '.github');

/**
 * La única credencial de Sanity que cada archivo de `.github/` puede leer, según el rol que su tarea
 * necesita (ver docs/CLOUDFLARE.md#tokens-de-sanity). Uno que no figura acá no puede leer ninguna.
 */
const SANITY_TOKEN_BY_FILE: ReadonlyMap<string, string> = new Map([
	['workflows/deploy.yml', 'SANITY_READ_TOKEN'],
	['workflows/required-fields-sweep.yml', 'SANITY_READ_TOKEN'],
	['workflows/field-shape-sweep.yml', 'SANITY_READ_TOKEN'],
	['workflows/update-most-read.yml', 'SANITY_WRITE_TOKEN'],
	['workflows/add-next-weeks-landing-page-content.yml', 'SANITY_WRITE_TOKEN'],
	['workflows/backfill-reading-time.yml', 'SANITY_WRITE_TOKEN'],
	['workflows/release.yml', 'SANITY_AUTH_TOKEN'],
	['workflows/sync-datasets.yml', 'SANITY_AUTH_TOKEN'],
]);

// El projectId identifica al proyecto y no da acceso a nada. El dataset tampoco es secreto, pero no se
// exceptúa: leído de un secret, nadie puede saber contra qué dataset corre el job, así que falla igual
// que una credencial no declarada.
const NOT_A_CREDENTIAL = 'SANITY_STUDIO_PROJECT_ID';

// GitHub no distingue mayúsculas en el contexto ni en el nombre del secret, y acepta el acceso por
// índice además del acceso por punto.
const SANITY_SECRET = /secrets\s*(?:\.\s*|\[\s*['"])(sanity_\w+)/gi;

// Dan acceso a todos los secrets a la vez sin nombrar ninguno, así que la tabla no los ve.
const WHOLESALE_SECRETS = /secrets\s*:\s*inherit\b|toJSON\(\s*secrets\s*\)/i;

// Encabezado de un bloque literal o plegado (`run: |`, `if: >-`). Las líneas más indentadas que lo
// siguen son texto, y GitHub evalúa sus expresiones aunque vayan detrás de un `#`.
const BLOCK_SCALAR_HEADER = /(?:^|\s)[|>][-+\d]*$/;

// Un `#` abre un comentario al inicio de la línea o detrás de un blanco, y nunca dentro de comillas.
const QUOTED_OR_COMMENT = /("(?:[^"\\]|\\.)*"|'[^']*')|(?:^|\s)#.*$/g;

/** Workflows y acciones locales, con la ruta relativa a `.github/` y separada por `/`. */
function githubFiles(): string[] {
	const workflows = readdirSync(join(GITHUB_DIR, 'workflows'))
		.filter((file) => /\.ya?ml$/.test(file))
		.map((file) => `workflows/${file}`);
	const actions = readdirSync(join(GITHUB_DIR, 'actions'), { recursive: true, encoding: 'utf8' })
		.map((file) => `actions/${file.replaceAll('\\', '/')}`)
		.filter((file) => /\/action\.ya?ml$/.test(file));
	return [...workflows, ...actions];
}

function githubFile(file: string): string {
	return readFileSync(join(GITHUB_DIR, file), 'utf8');
}

function indentation(line: string): number {
	return line.length - line.trimStart().length;
}

function withoutComment(line: string): string {
	return line.replace(QUOTED_OR_COMMENT, (_match: string, quoted: string | undefined) => quoted ?? '');
}

/** El YAML sin sus comentarios. El texto de los bloques literales queda entero. */
function withoutComments(source: string): string {
	const lines: string[] = [];
	let blockIndent: number | null = null;
	for (const line of source.split(/\r?\n/)) {
		if (blockIndent !== null && (line.trim() === '' || indentation(line) > blockIndent)) {
			lines.push(line);
			continue;
		}
		const code = withoutComment(line);
		blockIndent = BLOCK_SCALAR_HEADER.test(code.trimEnd()) ? indentation(line) : null;
		lines.push(code);
	}
	return lines.join('\n');
}

/** Credenciales de Sanity que lee el YAML, en mayúsculas, sin repetir y en orden alfabético. */
function sanityCredentials(source: string): string[] {
	const names = [...withoutComments(source).matchAll(SANITY_SECRET)].map((match) => match[1].toUpperCase());
	return [...new Set(names)].filter((name) => name !== NOT_A_CREDENTIAL).sort();
}

describe('credenciales de Sanity en .github/', () => {
	it.each(githubFiles())('should read only the Sanity credential of its role in %s', (file) => {
		const expected = SANITY_TOKEN_BY_FILE.get(file);
		expect(sanityCredentials(githubFile(file))).toEqual(expected ? [expected] : []);
	});

	it.each(githubFiles())('should not expose every secret at once in %s', (file) => {
		expect(withoutComments(githubFile(file))).not.toMatch(WHOLESALE_SECRETS);
	});

	it('should only list files that exist', () => {
		expect(githubFiles()).toEqual(expect.arrayContaining([...SANITY_TOKEN_BY_FILE.keys()]));
	});
});

describe('detección de credenciales de Sanity', () => {
	it('should normalize the case of the context and the secret name', () => {
		expect(sanityCredentials('T: ${{ Secrets.sanity_write_Token }}')).toEqual(['SANITY_WRITE_TOKEN']);
	});

	it('should detect the index notation with either quote', () => {
		const source = `A: \${{ secrets['SANITY_A'] }}\nB: \${{ secrets[ "sanity_b" ] }}`;
		expect(sanityCredentials(source)).toEqual(['SANITY_A', 'SANITY_B']);
	});

	it('should detect a credential whose name does not end in TOKEN', () => {
		expect(sanityCredentials('K: ${{ secrets.SANITY_API_KEY }}')).toEqual(['SANITY_API_KEY']);
	});

	it('should exempt only the project id, not the dataset', () => {
		const source = 'P: ${{ secrets.SANITY_STUDIO_PROJECT_ID }}\nD: ${{ secrets.SANITY_STUDIO_DATASET }}';
		expect(sanityCredentials(source)).toEqual(['SANITY_STUDIO_DATASET']);
	});

	it('should ignore comments but not a # inside a quoted string', () => {
		const source = [
			'# ${{ secrets.SANITY_A }}',
			"X: 'a # ${{ secrets.SANITY_B }}' # ${{ secrets.SANITY_C }}",
			'Y: "b # ${{ secrets.SANITY_D }}"',
		].join('\n');
		expect(sanityCredentials(source)).toEqual(['SANITY_B', 'SANITY_D']);
	});

	it('should keep a # line inside a block scalar, which GitHub still evaluates', () => {
		const source = ['run: | # bloque', '  echo ok', '  # ${{ secrets.SANITY_A }}', 'next: 1 # ${{ secrets.SANITY_B }}'];
		expect(sanityCredentials(source.join('\n'))).toEqual(['SANITY_A']);
	});

	it('should flag the forms that expose every secret at once', () => {
		expect('    secrets: inherit').toMatch(WHOLESALE_SECRETS);
		expect('J: ${{ toJSON(secrets) }}').toMatch(WHOLESALE_SECRETS);
	});
});
