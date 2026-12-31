import {
	checkCanonical,
	checkInternalLink,
	checkJsonLdBlocks,
	checkNoSkeletonMarkers,
	checkOgImage,
	checkPrimaryContentLength,
	checkPrimaryHeading,
	checkRobotsIndexable,
	checkNgServerContext,
	checkTitle,
	collectEmptyBodyViolations,
	collectIndexableHtmlViolations,
	getInternalLinkHrefs,
	type IndexableHtmlExpectations,
} from './seo-invariants';

const primaryText = 'texto '.repeat(40); // 240 caracteres, por encima del umbral por defecto (120)

const GOOD_HTML = `<!doctype html><html lang="es"><head>
	<title>El Aleph — La Cuentoneta</title>
	<link rel="canonical" href="https://www.cuentoneta.org/literary-work/el-aleph" />
	<meta name="robots" content="index, follow" />
	<meta property="og:image" content="https://www.cuentoneta.org/assets/img/og-default.jpg" />
	<script type="application/ld+json" data-schema-id="organization">{"@context":"https://schema.org","@type":"Organization","name":"La Cuentoneta","url":"https://x"}</script>
	<script type="application/ld+json" data-schema-id="website">{"@context":"https://schema.org","@type":"WebSite","name":"La Cuentoneta","url":"https://x"}</script>
</head><body>
	<header><h1>chrome fuera de main</h1></header>
	<cuentoneta-root ng-server-context="ssr">
		<main><h1>El Aleph</h1><p>${primaryText}</p><a href="/author/jorge-luis-borges">Borges</a></main>
	</cuentoneta-root>
	<footer>pie</footer>
</body></html>`;

const GOOD_EXPECTATIONS: IndexableHtmlExpectations = {
	path: '/literary-work/el-aleph',
	titlePattern: /aleph/i,
	h1Pattern: /aleph/i,
	requiredJsonLdIds: ['organization', 'website'],
	requiredInternalLinkPrefix: '/author/',
};

describe('checkNgServerContext', () => {
	it('pasa con ng-server-context="ssr"', () => {
		expect(checkNgServerContext(GOOD_HTML)).toBeNull();
	});

	// Una ruta prerenderizada sirve el HTML completo igual que una renderizada por request: lo que la
	// regla persigue es el deopt a cliente, no el modo de render.
	it('pasa con ng-server-context="ssg" de una ruta prerenderizada', () => {
		expect(checkNgServerContext(GOOD_HTML.replace('"ssr"', '"ssg"'))).toBeNull();
	});

	// El deopt a cliente deja el atributo puesto pero vacío, que es distinto de que falte.
	it('viola con el deopt a CSR e informa el valor encontrado', () => {
		const violation = checkNgServerContext(GOOD_HTML.replace('ng-server-context="ssr"', 'ng-server-context=""'));
		expect(violation?.rule).toBe('server-render-context');
		expect(violation?.message).toContain('se encontró ""');
	});

	it('viola cuando el atributo está ausente', () => {
		expect(checkNgServerContext('<html><head></head><body></body></html>')?.message).toContain('(ausente)');
	});
});

describe('checkTitle', () => {
	it('pasa con título no vacío que matchea el patrón', () => {
		expect(checkTitle(GOOD_HTML, /aleph/i)).toBeNull();
	});

	it('viola con título vacío', () => {
		expect(checkTitle('<head><title></title></head>')?.rule).toBe('title');
	});

	it('viola cuando el patrón no matchea', () => {
		expect(checkTitle(GOOD_HTML, /borges/i)?.rule).toBe('title');
	});
});

describe('checkCanonical', () => {
	it('pasa cuando la canónica contiene el path', () => {
		expect(checkCanonical(GOOD_HTML, '/literary-work/el-aleph')).toBeNull();
	});

	it('viola cuando la canónica apunta a otro path', () => {
		expect(checkCanonical(GOOD_HTML, '/literary-work/otro-cuento')?.rule).toBe('canonical');
	});

	it('viola cuando no hay canónica', () => {
		expect(checkCanonical('<head></head>', '/home')?.message).toContain('(ausente)');
	});
});

describe('checkRobotsIndexable', () => {
	it('pasa con index, follow', () => {
		expect(checkRobotsIndexable(GOOD_HTML)).toBeNull();
	});

	it('viola con noindex', () => {
		expect(checkRobotsIndexable('<meta name="robots" content="noindex, follow" />')?.rule).toBe('robots-indexable');
	});

	it('viola cuando no hay meta robots', () => {
		expect(checkRobotsIndexable('<head></head>')?.rule).toBe('robots-indexable');
	});
});

describe('checkOgImage', () => {
	const withOgImage = (content: string) => `<head><meta property="og:image" content="${content}" /></head>`;

	it.each([
		'https://www.cuentoneta.org/assets/img/og-default.jpg',
		'https://cdn.sanity.io/images/p/d/abc-1200x800.png?fm=jpg',
		// Lo que emite un build con `website` local, como el de los e2e.
		'/assets/img/og-default.jpg',
	])('acepta "%s"', (content) => {
		expect(checkOgImage(withOgImage(content))).toBeNull();
	});

	it.each([
		'assets/svg/logo.svg',
		'https://www.cuentoneta.org/assets/svg/logo.svg',
		'https://cdn.sanity.io/images/p/d/abc-600x800.SVG?rect=0,0,300,300',
		'assets/img/og-default.jpg',
		'http://www.cuentoneta.org/assets/img/og-default.jpg',
		'//www.cuentoneta.org/assets/img/og-default.jpg',
	])('rechaza "%s"', (content) => {
		expect(checkOgImage(withOgImage(content))?.rule).toBe('og-image');
	});

	it('rechaza la ausencia del tag', () => {
		expect(checkOgImage('<head></head>')?.rule).toBe('og-image');
	});
});

describe('checkPrimaryHeading', () => {
	it('pasa con un h1 real dentro de main que matchea el patrón', () => {
		expect(checkPrimaryHeading(GOOD_HTML, /aleph/i)).toBeNull();
	});

	it('ignora los h1 fuera de main (chrome del header)', () => {
		const noHeadingInMain = '<header><h1>logo</h1></header><main><p>sin heading</p></main>';
		expect(checkPrimaryHeading(noHeadingInMain)?.rule).toBe('primary-heading');
	});

	it('viola con h1 vacío', () => {
		expect(checkPrimaryHeading('<main><h1>   </h1></main>')?.rule).toBe('primary-heading');
	});

	it('viola cuando el patrón no matchea ningún h1', () => {
		expect(checkPrimaryHeading('<main><h1>Otro título</h1></main>', /aleph/i)?.rule).toBe('primary-heading');
	});

	it('no muta el lastIndex de un patrón con flag g (no arrastra estado entre h1)', () => {
		const pattern = /aleph/gi;
		checkPrimaryHeading('<main><h1>El Aleph</h1></main>', pattern);
		expect(pattern.lastIndex).toBe(0);
	});
});

describe('checkPrimaryContentLength', () => {
	it('pasa cuando el texto de main supera el umbral', () => {
		expect(checkPrimaryContentLength(GOOD_HTML)).toBeNull();
	});

	it('viola cuando el texto de main es demasiado corto', () => {
		expect(checkPrimaryContentLength('<main><p>hola</p></main>')?.rule).toBe('primary-content');
	});

	it('respeta un umbral custom', () => {
		expect(checkPrimaryContentLength('<main><p>hola mundo</p></main>', 5)).toBeNull();
	});
});

describe('checkNoSkeletonMarkers', () => {
	it('pasa cuando no hay markers de skeleton en main', () => {
		expect(checkNoSkeletonMarkers(GOOD_HTML)).toBeNull();
	});

	it('viola cuando hay un skeleton dentro de main', () => {
		expect(checkNoSkeletonMarkers('<main><div data-testid="skeleton"></div></main>')?.rule).toBe('no-skeleton');
	});

	it('ignora skeletons fuera de main', () => {
		expect(checkNoSkeletonMarkers('<header data-testid="skeleton"></header><main><p>ok</p></main>')).toBeNull();
	});
});

describe('collectEmptyBodyViolations', () => {
	it('no reporta nada cuando main trae contenido real', () => {
		expect(collectEmptyBodyViolations(GOOD_HTML)).toEqual([]);
	});

	it('reporta contenido primario cuando main está vacío', () => {
		expect(collectEmptyBodyViolations('<main></main>').map((violation) => violation.rule)).toEqual(['primary-content']);
	});

	it('reporta las dos violaciones cuando main solo trae un skeleton', () => {
		expect(
			collectEmptyBodyViolations('<main><div data-testid="skeleton"></div></main>').map((violation) => violation.rule),
		).toEqual(['primary-content', 'no-skeleton']);
	});

	// La forma congelada del defecto que el barrido persigue en el sitemap: la página sirve su estado de
	// error con 200, así que el `<main>` tiene texto y pasa el umbral de contenido. Solo el marker lo delata.
	it('reporta el estado de error cuando main sirve su aviso en lugar del contenido', () => {
		const html = `<main><h1>Obras</h1><p>${primaryText}</p><p data-testid="catalog-error">No pudimos cargar las obras.</p></main>`;
		expect(collectEmptyBodyViolations(html).map((violation) => violation.rule)).toEqual(['no-error-state']);
	});

	it('ignora un marker de error fuera de main', () => {
		const html = `<header data-testid="chrome-error"></header><main><p>${primaryText}</p></main>`;
		expect(collectEmptyBodyViolations(html)).toEqual([]);
	});

	it('respeta un umbral explícito', () => {
		expect(collectEmptyBodyViolations('<main><p>corto</p></main>', 3)).toEqual([]);
		expect(collectEmptyBodyViolations('<main><p>corto</p></main>', 500)).toHaveLength(1);
	});

	// El shape del defecto que motivó el barrido: 200 y SSR real, pero el <main> quedó sin cuerpo
	// porque el constructor del schema falló. Un chequeo que mire status o ng-server-context lo da
	// por sano; solo mirar el contenido lo delata.
	it('detecta un SSR que respondió 200 con el cuerpo sin renderizar', () => {
		const html = `<html><body><cuentoneta-root ng-server-context="ssr"><main></main></cuentoneta-root></body></html>`;
		expect(collectEmptyBodyViolations(html).map((violation) => violation.rule)).toEqual(['primary-content']);
	});

	it('ignora el chrome global: header y footer no cuentan como cuerpo', () => {
		const html = `<header>${primaryText}</header><main></main><footer>${primaryText}</footer>`;
		expect(collectEmptyBodyViolations(html).map((violation) => violation.rule)).toEqual(['primary-content']);
	});
});

describe('checkInternalLink', () => {
	it('pasa cuando hay un enlace con el prefijo dentro de main', () => {
		expect(checkInternalLink(GOOD_HTML, '/author/')).toBeNull();
	});

	it('viola cuando no hay enlace con el prefijo', () => {
		expect(checkInternalLink(GOOD_HTML, '/literary-work/')?.rule).toBe('internal-link');
	});

	it('ignora enlaces fuera de main', () => {
		expect(
			checkInternalLink('<header><a href="/literary-work/x">x</a></header><main><p>ok</p></main>', '/literary-work/')
				?.rule,
		).toBe('internal-link');
	});
});

describe('getInternalLinkHrefs', () => {
	it('devuelve el href cuando hay un enlace con el prefijo dentro de main', () => {
		expect(getInternalLinkHrefs(GOOD_HTML, '/author/')).toEqual(['/author/jorge-luis-borges']);
	});

	// El caso que la guarda de la página de lectura existe para atrapar: el destino repetido no
	// colapsa, porque son dos enlaces y cada uno necesita su propio nombre accesible.
	it('devuelve una entrada por enlace aunque repitan destino', () => {
		const html = GOOD_HTML.replace('</main>', '<a href="/author/jorge-luis-borges">Ver más</a></main>');
		expect(getInternalLinkHrefs(html, '/author/')).toEqual(['/author/jorge-luis-borges', '/author/jorge-luis-borges']);
	});

	it('devuelve los href en orden de documento', () => {
		const html = '<main><a href="/author/segundo">b</a><a href="/author/primero">a</a></main>';
		expect(getInternalLinkHrefs(html, '/author/')).toEqual(['/author/segundo', '/author/primero']);
	});

	it('ignora enlaces fuera de main', () => {
		expect(
			getInternalLinkHrefs(
				'<header><a href="/literary-work/x">x</a></header><main><p>ok</p></main>',
				'/literary-work/',
			),
		).toEqual([]);
	});

	// Un ancla sin destino no es un enlace: cuenta como cero, no como una entrada vacía que descuadre
	// el conteo de la página.
	it('ignora las anclas sin href', () => {
		expect(getInternalLinkHrefs('<main><a>sin destino</a><a href="/author/x">x</a></main>', '/author/')).toEqual([
			'/author/x',
		]);
	});

	it('devuelve lista vacía cuando ningún enlace matchea el prefijo', () => {
		expect(getInternalLinkHrefs(GOOD_HTML, '/literary-work/')).toEqual([]);
	});
});

describe('checkJsonLdBlocks', () => {
	it('no devuelve violaciones cuando los bloques están presentes y son schema.org válidos', async () => {
		expect(await checkJsonLdBlocks(GOOD_HTML, ['organization', 'website'])).toEqual([]);
	});

	it('reporta cada id faltante', async () => {
		const violations = await checkJsonLdBlocks(GOOD_HTML, ['organization', 'article']);
		expect(violations).toHaveLength(1);
		expect(violations[0].message).toContain('article');
	});

	it('reporta JSON-LD malformado como violación en vez de tirar', async () => {
		const malformed = '<script data-schema-id="organization">{ malformado }</script>';
		const violations = await checkJsonLdBlocks(malformed, ['organization']);
		expect(violations[0].rule).toBe('json-ld');
		expect(violations[0].message).toContain('parsear');
	});

	it('reporta un bloque presente y parseable pero estructuralmente inválido (Organization sin name/url)', async () => {
		const invalid =
			'<script data-schema-id="organization">{"@context":"https://schema.org","@type":"Organization"}</script>';
		const violations = await checkJsonLdBlocks(invalid, ['organization']);
		expect(violations.map((violation) => violation.message).join(' ')).toContain('name');
	});
});

describe('collectIndexableHtmlViolations', () => {
	it('no devuelve violaciones para un HTML indexable completo', async () => {
		expect(await collectIndexableHtmlViolations(GOOD_HTML, GOOD_EXPECTATIONS)).toEqual([]);
	});

	it('acumula todas las violaciones simultáneas (no fail-fast)', async () => {
		const broken =
			'<html><head><title></title></head><body><main><div data-testid="skeleton"></div></main></body></html>';
		const rules = (await collectIndexableHtmlViolations(broken, GOOD_EXPECTATIONS)).map((violation) => violation.rule);
		expect(rules).toEqual(
			expect.arrayContaining([
				'server-render-context',
				'title',
				'canonical',
				'robots-indexable',
				'og-image',
				'primary-heading',
				'primary-content',
				'no-skeleton',
				'internal-link',
				'json-ld',
			]),
		);
	});

	it('afirma la canónica con canonicalContains cuando difiere del path', async () => {
		const homeLike = GOOD_HTML.replace('/literary-work/el-aleph', 'https://www.cuentoneta.org');
		const expectations = { path: '/home', requiredJsonLdIds: [], canonicalContains: 'cuentoneta.org' };
		expect(
			(await collectIndexableHtmlViolations(homeLike, expectations)).map((violation) => violation.rule),
		).not.toContain('canonical');
	});

	it('omite el check de enlace interno cuando no se pide prefijo', async () => {
		const rules = (
			await collectIndexableHtmlViolations(GOOD_HTML, {
				...GOOD_EXPECTATIONS,
				requiredInternalLinkPrefix: undefined,
			})
		).map((violation) => violation.rule);
		expect(rules).not.toContain('internal-link');
	});
});
