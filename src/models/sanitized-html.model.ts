export type SanitizedHtml = string & { readonly __brand: 'SanitizedHtml' };

// Construcciones que la allow-list del pipeline nunca emite. No son una sanitización —el brand no
// sanea, delega— sino una alarma en el único punto por el que se entra al tipo: si el backend
// regresara y sirviera HTML sin procesar, esto lo detiene en la frontera en vez de dejarlo llegar a
// un [innerHTML] con bypass. Se lee la marcación con las reglas del tokenizador HTML y no con
// patrones sobre el texto, para ver los tags y atributos que vería el navegador. El texto de una obra
// llega con `<` escapado, así que mencionar "<script>" o "javascript:" en la prosa no los dispara.
const FORBIDDEN_TAGS: ReadonlySet<string> = new Set([
	'script',
	'iframe',
	'frame',
	'frameset',
	'object',
	'embed',
	'applet',
	'form',
	'base',
	'style',
	'link',
	'meta',
	'svg',
	'math',
	'template',
	'noscript',
]);

// `srcset` no recibe filtro de protocolo del schema de rehype-sanitize (a diferencia de href/src), así
// que entra acá aunque el pipeline solo lo emita anclado a cdn.sanity.io.
const URL_ATTRIBUTES: ReadonlySet<string> = new Set(['href', 'src', 'srcset', 'xlink:href', 'action', 'formaction']);
const SCRIPT_SCHEME = /^(?:javascript|vbscript|data):/;
const HTML_WHITESPACE = /[\t\n\f\r ]/;

// No sanitiza: brandea un string que el llamador garantiza ya pasado por el pipeline
// compartido de sanitización (docs/MARKDOWN_PIPELINE.md#contrato-del-pipeline).
export function createSanitizedHtml(value: string): SanitizedHtml {
	if (value.trim() === '') {
		throw new Error('SanitizedHtml inválido: contenido vacío');
	}
	if (hasUnsafeTag(value)) {
		throw new Error('SanitizedHtml inválido: el contenido no pasó por el pipeline de sanitización');
	}
	return value as SanitizedHtml;
}

interface Cursor {
	readonly html: string;
	position: number;
}

// Una sola pasada: cada carácter se consume una vez, así que un payload hostil no puede hacerla
// retroceder.
function hasUnsafeTag(html: string): boolean {
	const cursor: Cursor = { html, position: html.indexOf('<') };
	while (cursor.position !== -1) {
		cursor.position++;
		if (/[a-z]/i.test(html.charAt(cursor.position))) {
			const start = cursor.position;
			advanceWhile(cursor, (char) => !HTML_WHITESPACE.test(char) && char !== '/' && char !== '>');
			const tagName = html.slice(start, cursor.position).toLowerCase();
			if (FORBIDDEN_TAGS.has(tagName) || readAttributes(cursor).some(isUnsafeAttribute)) {
				return true;
			}
		}
		cursor.position = html.indexOf('<', cursor.position);
	}
	return false;
}

// Deja el cursor después del `>` que cierra el tag, o al final si no lo hay.
function readAttributes(cursor: Cursor): Array<[string, string]> {
	const attributes: Array<[string, string]> = [];
	for (;;) {
		advanceWhile(cursor, (char) => HTML_WHITESPACE.test(char) || char === '/');
		if (cursor.position >= cursor.html.length || cursor.html.charAt(cursor.position) === '>') {
			cursor.position++;
			return attributes;
		}
		const name = readAttributeName(cursor);
		attributes.push([name, readAttributeValue(cursor)]);
	}
}

function readAttributeName(cursor: Cursor): string {
	const start = cursor.position;
	// El primer carácter es parte del nombre aunque sea `=`, como en el tokenizador del navegador.
	cursor.position++;
	advanceWhile(cursor, (char) => !HTML_WHITESPACE.test(char) && !'/>='.includes(char));
	return cursor.html.slice(start, cursor.position).toLowerCase();
}

// Un valor entre comillas puede contener `>` y espacios; uno sin comillas termina en el primer espacio
// o `>`. Un atributo sin `=` tiene valor vacío.
function readAttributeValue(cursor: Cursor): string {
	advanceWhile(cursor, (char) => HTML_WHITESPACE.test(char));
	if (cursor.html.charAt(cursor.position) !== '=') {
		return '';
	}
	cursor.position++;
	advanceWhile(cursor, (char) => HTML_WHITESPACE.test(char));
	const quote = cursor.html.charAt(cursor.position);
	if (quote === '"' || quote === "'") {
		const closing = cursor.html.indexOf(quote, cursor.position + 1);
		const end = closing === -1 ? cursor.html.length : closing;
		const value = cursor.html.slice(cursor.position + 1, end);
		cursor.position = end + 1;
		return value;
	}
	const start = cursor.position;
	advanceWhile(cursor, (char) => !HTML_WHITESPACE.test(char) && char !== '>');
	return cursor.html.slice(start, cursor.position);
}

function advanceWhile(cursor: Cursor, predicate: (char: string) => boolean): void {
	while (cursor.position < cursor.html.length && predicate(cursor.html.charAt(cursor.position))) {
		cursor.position++;
	}
}

function isUnsafeAttribute([name, value]: [string, string]): boolean {
	if (name.startsWith('on')) {
		return true;
	}
	if (!URL_ATTRIBUTES.has(name)) {
		return false;
	}
	const candidates = name === 'srcset' ? value.split(',') : [value];
	return candidates.some((candidate) => SCRIPT_SCHEME.test(normalizeUrl(candidate)));
}

const NAMED_URL_CHARACTERS: Readonly<Record<string, string>> = Object.freeze({
	colon: ':',
	tab: '\t',
	newline: '\n',
});

// Lo que el navegador ve como esquema: decodifica las referencias de carácter y descarta el espacio y
// los controles, que ignora dentro de una URL. Así ni una referencia numérica ni un tabulador en medio
// del esquema ocultan un `javascript:`.
function normalizeUrl(value: string): string {
	const decoded = value.replace(/&(?:#x([\da-f]+)|#(\d+)|([a-z]+));?/gi, (reference, hex, decimal, name) => {
		if (name !== undefined) {
			return NAMED_URL_CHARACTERS[name.toLowerCase()] ?? reference;
		}
		const codePoint = hex !== undefined ? parseInt(hex, 16) : parseInt(decimal, 10);
		return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : '';
	});
	return Array.from(decoded)
		.filter((char) => char.charCodeAt(0) > 0x20)
		.join('')
		.toLowerCase();
}
