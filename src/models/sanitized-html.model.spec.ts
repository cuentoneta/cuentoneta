import { createSanitizedHtml } from './sanitized-html.model';

describe('createSanitizedHtml', () => {
	it('returns the value branded as SanitizedHtml when it has content', () => {
		expect(createSanitizedHtml('<p>Un párrafo.</p>')).toBe('<p>Un párrafo.</p>');
	});

	it('throws on an empty string', () => {
		expect(() => createSanitizedHtml('')).toThrow('SanitizedHtml inválido: contenido vacío');
	});

	it('throws on a whitespace-only string', () => {
		expect(() => createSanitizedHtml('   ')).toThrow('SanitizedHtml inválido: contenido vacío');
	});

	it.each([
		['a script tag', '<p>Hola</p><script>alert(1)</script>'],
		['an iframe', '<iframe src="https://example.com"></iframe>'],
		['an inline event handler', '<img src="x" onerror="alert(1)" />'],
		['a javascript: link', '<a href="javascript:alert(1)">Leer</a>'],
		['a script protocol inside srcset', '<img src="a.png" srcset="javascript:alert(1) 2x" />'],
		['a script protocol after a comma in srcset', '<img src="a.png" srcset="a.png 1x, vbscript:msgbox(1) 2x" />'],
		// Variantes que el navegador lee como tag o atributo aunque no tengan la forma canónica.
		['a tag in upper case', '<SCRIPT>alert(1)</SCRIPT>'],
		['an event handler after a slash', '<img/src="x"/onerror=alert(1)>'],
		['an event handler glued to the previous value', '<img src="x"onerror=alert(1)>'],
		['an event handler after a quoted closing bracket', '<img alt=">" onerror=alert(1)>'],
		['an event handler on an svg', '<svg onload=alert(1)>'],
		['a script protocol behind a numeric reference', '<a href="&#106;avascript:alert(1)">Leer</a>'],
		['a script protocol behind a hexadecimal reference', '<a href="&#x6A;avascript:alert(1)">Leer</a>'],
		['a script protocol split by a tab reference', '<a href="java&#9;script:alert(1)">Leer</a>'],
		['a script protocol behind a named colon', '<a href="javascript&colon;alert(1)">Leer</a>'],
		['a script protocol in mixed case and unquoted', '<a HREF=JaVaScRiPt:alert(1)>Leer</a>'],
		['a vbscript link', '<a href=vbscript:msgbox(1)>Leer</a>'],
		['a data link', '<a href="data:text/html;base64,PHNjcmlwdD4=">Leer</a>'],
		['a style tag', '<style>body { display: none; }</style>'],
		['a stylesheet link', '<link rel="stylesheet" href="https://example.com/x.css">'],
		['a meta refresh', '<meta http-equiv="refresh" content="0;url=https://example.com">'],
	])('throws when the content carries %s', (_case, value) => {
		expect(() => createSanitizedHtml(value)).toThrow(
			'SanitizedHtml inválido: el contenido no pasó por el pipeline de sanitización',
		);
	});

	it.each([
		['prose naming a tag, already escaped', '<p>El módulo declara &lt;script&gt; en su cabecera.</p>'],
		['prose naming a protocol', '<p>Escribió javascript: en la barra de direcciones.</p>'],
		['an image with the attributes the pipeline injects', '<img src="a.png" srcset="a.png 1x" loading="lazy" />'],
		['a link to an external site', '<a href="https://example.com">Leer</a>'],
		['a link whose query carries an escaped ampersand', '<a href="https://example.com/?a=1&amp;b=2">Leer</a>'],
		[
			'an image whose alt text carries a closing bracket',
			'<img src="https://cdn.sanity.io/images/x/y/abc-800x600.jpg" alt="a > b" srcset="https://cdn.sanity.io/images/x/y/abc-800x600.jpg 800w" loading="lazy" decoding="async" width="800" height="600">',
		],
		['a task list checkbox', '<ul><li><input type="checkbox" disabled> Leer</li></ul>'],
	])('accepts %s', (_case, value) => {
		expect(createSanitizedHtml(value)).toBe(value);
	});

	// Una cadena de tags sin cerrar es el peor caso de un recorrido que retrocede; con una sola pasada
	// termina en el acto.
	it('scans a long run of unclosed tags without backtracking', () => {
		const value = '<a '.repeat(100_000);

		expect(createSanitizedHtml(value)).toBe(value);
	});
});
