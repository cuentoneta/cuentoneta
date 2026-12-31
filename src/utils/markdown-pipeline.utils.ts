import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkBreaks from 'remark-breaks';
import remarkRehype from 'remark-rehype';
import rehypeSanitize, { defaultSchema, type Options } from 'rehype-sanitize';
import rehypeStringify from 'rehype-stringify';
import type { Markdown } from '@models/markdown.model';
import { LITERARY_WORK_EXCERPT_MAX_LENGTH } from '@models/literary-work-excerpt.model';
import { createSanitizedHtml, type SanitizedHtml } from '@models/sanitized-html.model';
import { rehypeTruncate } from '@utils/rehype-truncate.utils';

// Tipado estructural mínimo del hast: alcanza para el walker sin acoplar @types/hast.
interface HtmlNode {
	readonly type: string;
	readonly tagName?: string;
	readonly properties?: Record<string, unknown>;
	readonly children?: readonly HtmlNode[];
}

function visitImages(node: HtmlNode, transform: (properties: Record<string, unknown>) => void): void {
	if (node.type === 'element' && node.tagName === 'img' && node.properties) {
		transform(node.properties);
	}
	node.children?.forEach((child) => visitImages(child, transform));
}

// Reproduce la optimización que ngSrc haría en templates: el cuerpo se pinta por [innerHTML],
// así que las dimensiones (CLS) y los hints de carga se inyectan acá, leyendo el WxH que la
// URL de cdn.sanity.io codifica en el assetId.
function rehypeSanityImages() {
	// Solo URLs del CDN de Sanity: srcSet se construye desde src ANTES de que rehypeSanitize valide
	// protocolos, y srcset no tiene validación de protocolo en el schema — anclar el host cierra ese
	// hueco de defensa en profundidad.
	const sanityImageDimensions = /^https:\/\/cdn\.sanity\.io\/.*-(\d+)x(\d+)\.\w+(?:\?.*)?$/;

	return (tree: HtmlNode) => {
		visitImages(tree, (properties) => {
			if (typeof properties['src'] !== 'string') {
				return;
			}
			const match = properties['src'].match(sanityImageDimensions);
			if (!match) {
				return;
			}
			const [, width, height] = match;
			properties['width'] = Number(width);
			properties['height'] = Number(height);
			properties['srcSet'] = `${properties['src']} ${width}w`;
			properties['loading'] = 'lazy';
			properties['decoding'] = 'async';
		});
	};
}

// Única fuente de verdad del allow-list (docs/MARKDOWN_PIPELINE.md#allow-list-de-sanitización):
// cambiarla exige actualizar los tests de XSS, y deja stale a la caché de borde hasta que revalide.
// Privada hasta que exista otro consumidor real.
const literaryWorkSanitizationSchema: Options = {
	...defaultSchema,
	attributes: {
		...defaultSchema.attributes,
		// src/alt/width/height ya están permitidos por el schema por defecto (img + global `*`).
		img: [...(defaultSchema.attributes?.['img'] ?? []), 'srcSet', 'loading', 'decoding'],
	},
};

// Sacar un tag del allow-list no descarta su contenido: el sanitizador desanida el elemento y
// conserva sus hijos, incluido el énfasis que lleve adentro.
const linklessSanitizationSchema: Options = {
	...literaryWorkSanitizationSchema,
	tagNames: (literaryWorkSanitizationSchema.tagNames ?? defaultSchema.tagNames ?? []).filter((tag) => tag !== 'a'),
};

// Singletons de módulo: construir el procesador unified es costoso y el pipeline es inmutable.
function buildPipeline(schema: Options, maxVisibleLength = Infinity) {
	return (
		unified()
			.use(remarkParse)
			// Va antes de remarkRehype: opera sobre mdast. El porqué del salto duro, en
			// docs/MARKDOWN_PIPELINE.md#saltos-de-línea.
			.use(remarkBreaks)
			.use(remarkRehype)
			.use(rehypeSanityImages)
			.use(rehypeSanitize, schema)
			.use(rehypeTruncate, maxVisibleLength)
			.use(rehypeStringify)
	);
}

const pipeline = buildPipeline(literaryWorkSanitizationSchema);
const linklessPipeline = buildPipeline(linklessSanitizationSchema);
const excerptPipeline = buildPipeline(linklessSanitizationSchema, LITERARY_WORK_EXCERPT_MAX_LENGTH);

export function markdownToSanitizedHtml(markdown: Markdown): SanitizedHtml {
	return createSanitizedHtml(String(pipeline.processSync(markdown)));
}

/**
 * Igual que `markdownToLinklessSanitizedHtml`, recortado a `LITERARY_WORK_EXCERPT_MAX_LENGTH` caracteres
 * visibles en límite de palabra y terminado en `…`. Un texto que ya cabe sale idéntico a
 * `markdownToLinklessSanitizedHtml`. Lo que queda después del corte se descarta entero, imágenes incluidas.
 * Va sin enlaces porque el extracto se pinta dentro del enlace de su tarjeta.
 */
export function markdownToExcerptHtml(markdown: Markdown): SanitizedHtml {
	return createSanitizedHtml(String(excerptPipeline.processSync(markdown)));
}

/**
 * Igual que `markdownToSanitizedHtml`, pero el resultado no lleva enlaces: el texto del enlace
 * sobrevive, la navegación no. Para la prosa que se pinta **dentro** de algo que ya es un destino,
 * como la tarjeta de un listado, donde un enlace propio anidaría anclas —marcación inválida— y
 * competiría con el destino de la tarjeta.
 */
export function markdownToLinklessSanitizedHtml(markdown: Markdown): SanitizedHtml {
	return createSanitizedHtml(String(linklessPipeline.processSync(markdown)));
}
