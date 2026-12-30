import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const SRC = join(process.cwd(), 'src');
const ALIASES: Readonly<Record<string, string>> = Object.freeze({
	'@models/': join(SRC, 'models'),
	'@utils/': join(SRC, 'utils'),
});
// Imports con efecto en runtime: un `import type` desaparece del bundle y no arrastra el módulo.
const RUNTIME_IMPORT = /^import\s+(?!type\s)[^;]*?from\s+'([^']+)'/gm;

// Los paquetes externos no son del kernel y quedan afuera: devuelve `undefined`.
function resolveKernelImport(fromFile: string, specifier: string): string | undefined {
	const alias = Object.keys(ALIASES).find((prefix) => specifier.startsWith(prefix));
	let base: string | undefined;
	if (alias) {
		base = join(ALIASES[alias] ?? '', specifier.slice(alias.length));
	} else if (specifier.startsWith('.')) {
		base = resolve(dirname(fromFile), specifier);
	}
	return base !== undefined && existsSync(`${base}.ts`) ? `${base}.ts` : undefined;
}

// Los módulos del kernel que cargar `entry` arrastra en runtime, incluido él mismo.
function runtimeClosure(entry: string): Set<string> {
	const visited = new Set<string>();
	const pending = [join(SRC, entry)];
	while (pending.length > 0) {
		const file = pending.pop() ?? '';
		if (visited.has(file)) continue;
		visited.add(file);
		for (const [, specifier] of readFileSync(file, 'utf-8').matchAll(RUNTIME_IMPORT)) {
			const dependency = resolveKernelImport(file, specifier ?? '');
			if (dependency) pending.push(dependency);
		}
	}
	return visited;
}

// La home solo muestra teasers de colección: que su DTO no arrastre el de obra literaria es lo que
// mantiene ese DTO, y el modelo de obra que importa, fuera del chunk de la home.
describe('collection teaser DTO', () => {
	it.each(['models/collection-teaser.dto.ts', 'models/landing-page-content.dto.ts'])(
		'%s does not load the literary work DTO at runtime',
		(entry) => {
			const closure = runtimeClosure(entry);

			expect(closure).toContain(join(SRC, entry));
			expect(closure).not.toContain(join(SRC, 'models/literary-work.dto.ts'));
		},
	);

	it('detects the literary work DTO when a module does load it', () => {
		expect(runtimeClosure('models/collection.dto.ts')).toContain(join(SRC, 'models/literary-work.dto.ts'));
	});
});
