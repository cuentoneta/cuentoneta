/**
 * Flujo de la página de lectura hidratada: el hero, el bloque multimedia y las sugerencias del pie.
 *
 * `e2e/seo/literary-work.spec.ts` mira esta misma ruta, pero mira el HTML que ve el crawler. Acá se ejercita lo
 * que sólo existe después de hidratar y en un navegador real: los bloques diferidos (`on idle` /
 * `on viewport`), la interacción de cambio de formato y la navegación entre páginas con sus query params.
 *
 * Las aserciones se derivan del DTO que entrega el API (`_utils/literary-work-fixtures.ts`), no de prosa clavada:
 * el spec afirma que la página muestra la obra que el API dice que es.
 */
import { expect, type Locator, type Page } from '@playwright/test';

import type { LiteraryWorkDto } from '@models/literary-work.dto';

import { test } from './_utils/test';
import { fetchLiteraryWork } from './_utils/literary-work-fixtures';
import { fetchCollectionCatalog, type CollectionTeaserFixture } from './_utils/collection-fixtures';
import { DESKTOP_VIEWPORT } from './_utils/viewports';
import { STABLE_SLUGS } from './_utils/seo-fixtures';

declare global {
	interface Window {
		/** Intenciones de compartir que registra el doble de `window.open` de este spec. */
		sharedIntents?: [string, string, string][];
	}
}

const ROUTE = `/literary-work/${STABLE_SLUGS.literaryWork}`;
const MEDIA_ROUTE = `/literary-work/${STABLE_SLUGS.literaryWorkWithMedia}`;
const COVER_HEIGHT = 164;
const COVER_MAX_WIDTH = 132;

let status = 0;
let work: LiteraryWorkDto | undefined;
// Los casos de multimedia y de sugerencias anclan en la obra preparada para eso: `el-fin` no declara
// recursos y su autor tiene una sola obra, así que ninguno de los dos frentes se puede afirmar sobre él.
let mediaWork: LiteraryWorkDto | undefined;
// Sin anclas el caso del salto no mide nada.
let titledSectionsWork: LiteraryWorkDto | undefined;
let stableCollection: CollectionTeaserFixture | undefined;

test.beforeAll(async ({ request }) => {
	status = (await request.get(ROUTE)).status();
	work = await fetchLiteraryWork(request, STABLE_SLUGS.literaryWork);
	mediaWork = await fetchLiteraryWork(request, STABLE_SLUGS.literaryWorkWithMedia);
	titledSectionsWork = await fetchLiteraryWork(request, STABLE_SLUGS.literaryWorkWithTitledSections);
	stableCollection = (await fetchCollectionCatalog(request)).find((entry) => entry.slug === STABLE_SLUGS.collection);
});

// Guardas como casos propios, no como `skip` silencioso: los e2e de esta ruta tienen historia de
// saltearse en verde cuando el dataset no acompaña, y un caso salteado en CI es cobertura que no existe.
test('literary-work — la obra estable existe en el dataset y cumple el contrato', () => {
	expect(status, `"${ROUTE}" no responde 200: nada de esta suite verifica la página real`).toBe(200);
	expect(work, `el API no sirve "${STABLE_SLUGS.literaryWork}": no habría con qué comparar`).toBeDefined();
});

test('literary-work — la obra con secciones tituladas existe y emite anclas', () => {
	expect(
		titledSectionsWork,
		`el API no sirve "${STABLE_SLUGS.literaryWorkWithTitledSections}": el caso del salto a un ancla no mediría nada`,
	).toBeDefined();
	expect(
		titledSectionsWork?.content.some((section) => section.title),
		`"${STABLE_SLUGS.literaryWorkWithTitledSections}" no titula ninguna sección: sin título no hay ancla`,
	).toBe(true);
});

/** Abre una obra con su contenido ya resuelto: el recurso bloquea el SSR, así que el h1 llega con el documento. */
async function openWork(page: Page, route: string): Promise<void> {
	await page.setViewportSize(DESKTOP_VIEWPORT);
	await page.goto(route);
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

test('literary-work — el hero presenta la obra que el API dice que es', async ({ page }) => {
	// eslint-disable-next-line playwright/no-skipped-test -- la ausencia del fixture ya la reporta la guarda de arriba; repetirla acá sería el mismo fallo dos veces
	test.skip(status !== 200, `"${ROUTE}" no responde 200 en el dataset`);
	// Separado del anterior: un motivo compuesto reporta siempre el primero, y el diagnóstico se pierde.
	// eslint-disable-next-line playwright/no-skipped-test -- ídem
	test.skip(!work, `el API no sirve "${STABLE_SLUGS.literaryWork}"`);

	await openWork(page, ROUTE);

	await expect(page.getByRole('heading', { level: 1 })).toHaveText(work?.title ?? '');

	// El enlace del autor se busca por su nombre accesible: es lo que un lector de pantalla anuncia, y
	// derivarlo del DTO descarta que la página muestre un autor que no es el de la obra.
	const author = work?.authors[0];
	const authorLink = page.getByRole('link', { name: author?.name ?? '' }).first();
	await expect(authorLink).toBeVisible();
	await expect(authorLink).toHaveAttribute('href', `/author/${author?.slug}`);

	await expect(page.getByText(`${work?.totalReadingTime} minutos de lectura`)).toBeVisible();
});

// El ancho de la caja de la portada sigue a su imagen, y eso solo lo mide un navegador: happy-dom no
// calcula layout. Vale para cualquier proporción, así que no depende de cómo sea la portada del dataset.
test('literary-work — la portada del hero fija su alto y su ancho sigue al de la imagen', async ({ page }) => {
	// eslint-disable-next-line playwright/no-skipped-test -- la ausencia del fixture ya la reporta la guarda de arriba; repetirla acá sería el mismo fallo dos veces
	test.skip(status !== 200, `"${ROUTE}" no responde 200 en el dataset`);

	await openWork(page, ROUTE);

	const box = page.locator('cuentoneta-literary-work-hero-header cuentoneta-cover-image');
	await expect(box.getByTestId('cover-image')).toBeVisible();

	const boxSize = await box.boundingBox();
	const imageSize = await box.getByTestId('cover-image').boundingBox();
	expect(boxSize?.height).toBe(COVER_HEIGHT);
	expect(boxSize?.width ?? Infinity).toBeLessThanOrEqual(COVER_MAX_WIDTH);
	expect(boxSize?.width).toBeCloseTo(imageSize?.width ?? -1, 0);
});

// El 404 del SSR ya lo afirma la suite de indexado; acá se cubre lo que sólo el navegador ve: que el
// estado no encontrado ofrece una salida navegable y que la salida efectivamente navega.
test('literary-work — una obra inexistente ofrece la vuelta al inicio', async ({ page }) => {
	await page.setViewportSize(DESKTOP_VIEWPORT);
	await page.goto('/literary-work/obra-inexistente-e2e');

	await expect(page.getByText('No encontramos esta obra')).toBeVisible();

	await page.getByRole('link', { name: 'Volver al inicio' }).click();
	await expect(page).toHaveURL((url) => url.pathname === '/');
});

// El caso del cambio de formato afirma por el tipo del widget montado, así que dos recursos del mismo
// tipo pasarían un conteo y lo matarían igual: la propiedad que la carga editorial debe sostener es de tipos
// distintos, y este derivador es el que consumen la guarda y los skips dependientes.
const distinctMediaTypes = (dto: LiteraryWorkDto | undefined): number =>
	new Set((dto?.mediaSources ?? []).map(({ type }) => type)).size;

// Guarda de carga editorial, como caso propio: el cambio de formato sólo se puede afirmar si la obra preparada
// ofrece formatos distintos, y ninguna otra puede buscarse porque el módulo no expone un listado. Si
// esto sale rojo, la acción es completar los datos de esa obra en development y staging.
test('literary-work — la obra con multimedia ofrece más de un formato', () => {
	expect(mediaWork, `el API no sirve "${STABLE_SLUGS.literaryWorkWithMedia}"`).toBeDefined();
	expect(
		distinctMediaTypes(mediaWork),
		`"${STABLE_SLUGS.literaryWorkWithMedia}" necesita al menos dos recursos multimedia de tipos distintos en el dataset: sin ellos, el cambio de formato no se verifica en ningún lado`,
	).toBeGreaterThan(1);
});

/** Espera el bloque multimedia, que difiere en idle y no viaja en el HTML del servidor. */
async function settleMediaBlock(page: Page) {
	const block = page.getByRole('region', { name: /diferentes formatos/i });
	await expect(block.getByRole('group', { name: 'Formatos disponibles' })).toBeVisible();
	return block;
}

test('literary-work — el bloque multimedia ofrece una opción por recurso', async ({ page }) => {
	// eslint-disable-next-line playwright/no-skipped-test -- la ausencia del fixture ya la reporta su guarda; repetirla acá sería el mismo fallo dos veces
	test.skip(!mediaWork, `"${MEDIA_ROUTE}" no está en el dataset`);
	// eslint-disable-next-line playwright/no-skipped-test -- ídem: la carga editorial faltante la reporta su propia guarda
	test.skip(distinctMediaTypes(mediaWork) < 2, 'la obra preparada no ofrece formatos distintos para elegir');

	await openWork(page, MEDIA_ROUTE);
	const block = await settleMediaBlock(page);

	// Una opción por recurso, contra el DTO: un grupo vacío o incompleto delataría un registro de widgets
	// que descarta formatos en silencio.
	await expect(block.getByRole('group', { name: 'Formatos disponibles' }).getByRole('button')).toHaveCount(
		mediaWork?.mediaSources.length ?? 0,
	);
});

test('literary-work — cambiar de formato monta el widget del formato elegido', async ({ page }) => {
	// eslint-disable-next-line playwright/no-skipped-test -- la ausencia del fixture ya la reporta su guarda; repetirla acá sería el mismo fallo dos veces
	test.skip(!mediaWork, `"${MEDIA_ROUTE}" no está en el dataset`);
	// eslint-disable-next-line playwright/no-skipped-test -- ídem: la carga editorial faltante la reporta su propia guarda
	test.skip(distinctMediaTypes(mediaWork) < 2, 'la obra preparada no ofrece formatos distintos para elegir');

	await openWork(page, MEDIA_ROUTE);
	const block = await settleMediaBlock(page);
	const options = block.getByRole('group', { name: 'Formatos disponibles' }).getByRole('button');

	// Se afirma por el componente de widget montado, no por el contenido del proveedor: YouTube y
	// Spotify en CI son flaky, y qué widget se monta es exactamente lo que el selector decide. El tag
	// del elemento delata el formato sin esperar ninguna carga externa. La lista enumera los widgets del
	// registro (`media-widget-registry.ts`): uno nuevo se suma acá para que el caso lo alcance.
	const widgets = block.locator(
		'cuentoneta-youtube-video-widget, cuentoneta-spotify-audio-widget, cuentoneta-audio-recording-widget, cuentoneta-space-recording-widget',
	);
	const mountedWidget = () => widgets.first().evaluate((element) => element.tagName.toLowerCase());

	// Control positivo: hay exactamente un widget montado antes de elegir.
	await expect(widgets).toHaveCount(1);
	const widgetBefore = await mountedWidget();

	await options.nth(1).click();

	await expect
		.poll(mountedWidget, { message: 'el widget no cambió tras elegir el segundo formato' })
		.not.toBe(widgetBefore);
	await expect(widgets).toHaveCount(1);
});

/**
 * Scrollea hasta el pie y espera las sugerencias, que difieren por viewport.
 *
 * El heading va como string y no como patrón: interpolar un nombre de autor o un título de colección en
 * una expresión regular reinterpreta su puntuación como sintaxis, y el nombre lo decide la carga editorial.
 */
async function settleSuggestions(page: Page, heading: string) {
	await page.locator('cuentoneta-reading-suggestions').scrollIntoViewIfNeeded();
	await expect(page.getByRole('heading', { name: heading })).toBeVisible();
}

// Ancla en la obra preparada y no en la estable: el autor de `el-fin` tiene una sola obra publicada, así
// que sus sugerencias por autor salen vacías y el caso no afirmaría nada.
test('literary-work — sin contexto, el pie sugiere más obras del autor', async ({ page }) => {
	// eslint-disable-next-line playwright/no-skipped-test -- la ausencia del fixture ya la reporta su guarda; repetirla acá sería el mismo fallo dos veces
	test.skip(!mediaWork, `"${MEDIA_ROUTE}" no está en el dataset`);

	await openWork(page, MEDIA_ROUTE);
	await settleSuggestions(page, `Más obras de ${mediaWork?.authors[0]?.name}`);

	// Los enlaces de lectura se acotan por prefijo: el bloque ofrece además el acceso a la página del
	// autor ("ver más"), que es parte del diseño y se afirma aparte.
	const readingLinks = page.locator('cuentoneta-reading-suggestions').locator('a[href^="/literary-work/"]');

	// Control positivo: sin él, una lista vacía dejaría la exclusión de abajo cumpliéndose en vacío.
	await expect(
		readingLinks.first(),
		'no hay sugerencias: falta en la carga editorial que el autor de la obra preparada tenga otra obra publicada',
	).toBeVisible();

	const destinations = await readingLinks.evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''));
	expect(
		destinations.some((href) => href.startsWith(MEDIA_ROUTE)),
		'la obra que se está leyendo se sugiere a sí misma',
	).toBe(false);

	// Las sugerencias arrastran el contexto de autor: navegar entre ellas no lo pierde.
	expect(
		destinations.every((href) => href.includes('navigation=author')),
		`sugerencias sin contexto: ${destinations}`,
	).toBe(true);

	const authorAccess = page
		.locator('cuentoneta-reading-suggestions')
		.locator(`a[href^="/author/${mediaWork?.authors[0]?.slug}"]`);
	await expect(authorAccess.first()).toBeVisible();
});

// Una vez hidratada, la página sí sirve dos enlaces al mismo perfil: el del hero y el del pie. Se
// afirma que se distinguen entre sí y no que digan tal o cual cosa: la copy es carga editorial y puede
// cambiar sin que el criterio —dos destinos iguales no pueden anunciarse igual— deje de valer.
test('literary-work — los dos enlaces al perfil del autor tienen nombres accesibles distintos', async ({ page }) => {
	// eslint-disable-next-line playwright/no-skipped-test -- la ausencia del fixture ya la reporta su guarda; repetirla acá sería el mismo fallo dos veces
	test.skip(!mediaWork, `"${MEDIA_ROUTE}" no está en el dataset`);

	await openWork(page, MEDIA_ROUTE);
	await settleSuggestions(page, `Más obras de ${mediaWork?.authors[0]?.name}`);

	const profileLinks = page.locator(`a[href^="/author/${mediaWork?.authors[0]?.slug}"]`);
	await expect(
		profileLinks,
		'se esperan dos enlaces al perfil, el del hero y el del pie: con una sola obra del autor el bloque de sugerencias no se monta',
	).toHaveCount(2);

	// El nombre se aproxima con `aria-label ?? textContent`, que alcanza para estos dos enlaces, pero
	// omite `aria-labelledby`, el `alt` de una imagen descendiente y `title`. Un enlace que se nombre
	// por esas vías necesitaría el accname real, no esta aproximación.
	const names = await profileLinks.evaluateAll((links) =>
		links.map((link) => (link.getAttribute('aria-label') ?? link.textContent ?? '').replace(/\s+/g, ' ').trim()),
	);
	expect(
		names.every((name) => name.length > 0),
		`algún enlace al perfil no tiene nombre: ${names}`,
	).toBe(true);
	expect(new Set(names).size, `los dos enlaces al perfil se anuncian igual: ${names}`).toBe(2);
});

// El único cableado que ningún unitario ve: la tarjeta de la colección EMITE los query params de contexto
// y la página los CONSUME. Entrar directo con la URL armada probaría la mitad de consumo, que el spec
// unitario ya cubre.
test('literary-work — llegar desde una colección cambia la fuente de las sugerencias', async ({ page }) => {
	// eslint-disable-next-line playwright/no-skipped-test -- el catálogo sin la colección estable ya lo reportan los e2e de colección
	test.skip(!stableCollection, `el catálogo no trae "${STABLE_SLUGS.collection}"`);

	await page.setViewportSize(DESKTOP_VIEWPORT);
	await page.goto(`/collection/${STABLE_SLUGS.collection}`);
	await expect(page.locator('main h1')).toBeVisible();

	await page.getByTestId('literary-works').locator('a[href^="/literary-work/"]').first().click();

	await expect(page).toHaveURL(/navigation=collection/);
	await settleSuggestions(page, `Más obras de ${stableCollection?.title}`);
});

/**
 * Afirma que el elemento queda por debajo del encabezado fijo, leyendo su alto del token y no de un literal
 * para atrapar también un desfasaje entre el offset y la barra real. Sondea la caja en vez de medirla una
 * vez: la hidratación puede desprender el nodo entre la comprobación de visibilidad y la medición.
 */
async function expectClearOfHeader(page: Page, target: Locator, message: string): Promise<void> {
	const headerHeight = await page.evaluate(() =>
		parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--spacing-header-height')),
	);
	expect(headerHeight, 'el token del alto del encabezado no resuelve a un número').toBeGreaterThan(0);

	await expect
		.poll(async () => (await target.boundingBox())?.y ?? -1, { message })
		.toBeGreaterThanOrEqual(headerHeight);
}

// El offset lo aplica el motor de scroll al resolver el fragmento, así que solo se ve en un navegador real.
// Se mide sobre una carga fresca porque es la única forma en que se llega a un ancla: el router no declara
// `anchorScrolling`, así que un fragmento navegado dentro del documento no desplaza nada.
test('literary-work — llegar a una sección por su ancla la deja debajo del encabezado fijo', async ({ page }) => {
	const route = `/literary-work/${STABLE_SLUGS.literaryWorkWithTitledSections}`;
	await page.setViewportSize(DESKTOP_VIEWPORT);
	await page.goto(route);
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

	// La última y no la primera: una sección temprana puede quedar despejada sin scrollear, y entonces la
	// medición pasaría por la disposición natural de la página.
	const lastSection = page.locator('h2[id]').last();
	await expect(lastSection, 'la obra con secciones tituladas no emitió ninguna ancla').toHaveAttribute('id', /.+/);
	const anchor = await lastSection.getAttribute('id');

	// Sale del documento para que volver con el fragmento sea una navegación real y no un salto interno.
	await page.goto('about:blank');
	await page.goto(`${route}#${anchor}`);

	const section = page.locator(`h2[id="${anchor}"]`);
	await expect(section).toBeVisible();
	await expect
		.poll(() => page.evaluate(() => window.scrollY), { message: 'el salto al ancla no desplazó la página' })
		.toBeGreaterThan(0);

	await expectClearOfHeader(page, section, `el título de la sección "${anchor}" quedó tapado por el encabezado fijo`);
});

// Esta rama antes quedaba tapada por la barra. Sin el caso, ponerle el opt-out "por simetría" con la rama
// de la obra devolvería el defecto sin señal.
test('literary-work — el aviso de obra inexistente no queda tapado por el encabezado fijo', async ({ page }) => {
	await page.setViewportSize(DESKTOP_VIEWPORT);
	await page.goto('/literary-work/obra-inexistente-e2e');

	const heading = page.getByRole('heading', { level: 1, name: 'No encontramos esta obra' });
	await expect(heading).toBeVisible();

	await expectClearOfHeader(page, heading, 'el aviso de obra inexistente quedó tapado por el encabezado fijo');
});

/**
 * Separaciones entre el panel y el disparador —debajo y encima, según qué lado eligió el
 * posicionamiento— y desalineación entre sus bordes derechos. Se leen como cajas: el anclaje es
 * geometría, no una clase.
 */
async function anchorOffsets(
	trigger: Locator,
	panel: Locator,
): Promise<{ gapBelow: number; gapAbove: number; rightOffset: number }> {
	const emptyBox = { x: 0, y: 0, width: 0, height: 0 };
	const buttonBox = (await trigger.boundingBox()) ?? emptyBox;
	const panelBox = (await panel.boundingBox()) ?? emptyBox;
	expect(buttonBox.width, 'el botón de compartir no tiene caja').toBeGreaterThan(0);
	expect(panelBox.width, 'el panel abierto no tiene caja').toBeGreaterThan(0);

	return {
		gapBelow: panelBox.y - (buttonBox.y + buttonBox.height),
		gapAbove: buttonBox.y - (panelBox.y + panelBox.height),
		rightOffset: Math.abs(panelBox.x + panelBox.width - (buttonBox.x + buttonBox.width)),
	};
}

/**
 * El menú de compartir existe recién con la página hidratada y lo abre y lo cierra la Popover API del
 * navegador —con el anclaje por CSS que lo pega al botón—, así que es lo que ninguna otra capa puede ver.
 * Las URL de cada red las fija el spec del componente; acá se ejercita que la intención salga con el
 * enlace de la obra y no con el del navegador.
 */
test('literary-work — el menú de compartir abre anclado al borde derecho del botón', async ({ page }) => {
	// eslint-disable-next-line playwright/no-skipped-test -- la ausencia del fixture ya la reporta la guarda de arriba; repetirla acá sería el mismo fallo dos veces
	test.skip(status !== 200, `"${ROUTE}" no responde 200 en el dataset`);

	await openWork(page, ROUTE);

	const trigger = page.getByRole('button', { name: 'Compartir' });
	const menu = page.getByRole('menu');
	await expect(menu, 'el panel nace abierto').toBeHidden();

	await trigger.click();
	await expect(menu).toBeVisible();
	await expect(trigger).toHaveAttribute('aria-expanded', 'true');

	const { gapBelow, rightOffset } = await anchorOffsets(trigger, menu);
	expect(gapBelow, 'el panel no cuelga debajo del botón').toBeGreaterThanOrEqual(0);
	expect(rightOffset, 'el panel no está anclado al borde derecho del botón').toBeLessThanOrEqual(1);
});

// El anclaje elige el lado con lugar: un panel que no entra debajo del disparador se sale del viewport,
// porque el top layer no scrollea con la página.
test('literary-work — sin lugar debajo del botón, el panel se abre encima', async ({ page }) => {
	// eslint-disable-next-line playwright/no-skipped-test -- la ausencia del fixture ya la reporta la guarda de arriba; repetirla acá sería el mismo fallo dos veces
	test.skip(status !== 200, `"${ROUTE}" no responde 200 en el dataset`);

	// Viewport que deja la barra de lectura al ras del borde inferior, con el scroll a mano: el
	// `click` de Playwright desplazaría la página para dejar el botón a la vista y volvería a haber
	// lugar debajo del panel.
	await page.setViewportSize({ width: 400, height: 400 });
	await page.goto(ROUTE);
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	await page.evaluate(() => {
		window.scrollTo(0, 0);
		document.querySelector<HTMLButtonElement>('button[popovertarget]')?.click();
	});

	const trigger = page.getByRole('button', { name: 'Compartir' });
	const menu = page.getByRole('menu');
	await expect(menu).toBeVisible();
	const { gapBelow, gapAbove, rightOffset } = await anchorOffsets(trigger, menu);
	expect(gapBelow, 'el panel se abrió debajo de un botón pegado al borde inferior').toBeLessThan(0);
	expect(gapAbove, 'el panel no se abrió encima del botón').toBeGreaterThanOrEqual(0);
	expect(rightOffset, 'el panel no está anclado al borde derecho del botón').toBeLessThanOrEqual(1);
});

test('literary-work — el menú de compartir cierra con Escape y con click afuera', async ({ page }) => {
	// eslint-disable-next-line playwright/no-skipped-test -- la ausencia del fixture ya la reporta la guarda de arriba; repetirla acá sería el mismo fallo dos veces
	test.skip(status !== 200, `"${ROUTE}" no responde 200 en el dataset`);

	await openWork(page, ROUTE);

	const trigger = page.getByRole('button', { name: 'Compartir' });
	const menu = page.getByRole('menu');

	await trigger.click();
	await expect(menu).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(menu).toBeHidden();
	await expect(trigger, 'el foco no volvió al disparador').toBeFocused();

	await trigger.click();
	await expect(menu).toBeVisible();
	await page.getByRole('heading', { level: 1 }).click();
	await expect(menu, 'el click afuera no cerró el panel').toBeHidden();
});

test('literary-work — el menú de compartir es operable por teclado', async ({ page }) => {
	// eslint-disable-next-line playwright/no-skipped-test -- la ausencia del fixture ya la reporta la guarda de arriba; repetirla acá sería el mismo fallo dos veces
	test.skip(status !== 200, `"${ROUTE}" no responde 200 en el dataset`);

	await openWork(page, ROUTE);

	const trigger = page.getByRole('button', { name: 'Compartir' });
	await trigger.focus();
	await page.keyboard.press('Enter');

	await expect(page.getByRole('menu')).toBeVisible();
	await expect(page.getByRole('menuitem', { name: 'Facebook' }), 'el foco no entró al menú').toBeFocused();

	await page.keyboard.press('ArrowDown');
	await expect(page.getByRole('menuitem', { name: 'Whatsapp' })).toBeFocused();

	await page.keyboard.press('End');
	await expect(page.getByRole('menuitem', { name: 'Copiar link' })).toBeFocused();

	await page.keyboard.press('Escape');
	await expect(page.getByRole('menu')).toBeHidden();
	await expect(trigger).toBeFocused();

	// Un `menu` no retiene el foco: salir con `Tab` lo cierra en vez de dejarlo abierto detrás.
	await page.keyboard.press('Enter');
	await expect(page.getByRole('menuitem', { name: 'Facebook' })).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(page.getByRole('menu'), 'el menú quedó abierto con el foco afuera').toBeHidden();
});

test('literary-work — las redes comparten la URL canónica de la obra, sin el contexto de navegación', async ({
	page,
}) => {
	// eslint-disable-next-line playwright/no-skipped-test -- la ausencia del fixture ya la reporta la guarda de arriba; repetirla acá sería el mismo fallo dos veces
	test.skip(status !== 200, `"${ROUTE}" no responde 200 en el dataset`);
	// eslint-disable-next-line playwright/no-skipped-test -- ídem
	test.skip(!work, `el API no sirve "${STABLE_SLUGS.literaryWork}"`);

	// El doble de `window.open` registra la intención en vez de abrir la ventana de la red: ninguna
	// navegación externa entra en la aserción, solo la URL con la que el menú la invoca.
	await page.addInitScript(() => {
		window.sharedIntents = [];
		window.open = (url?: string | URL, target?: string, features?: string): Window | null => {
			window.sharedIntents?.push([String(url), String(target), String(features)]);
			return null;
		};
	});

	await page.setViewportSize(DESKTOP_VIEWPORT);
	await page.goto(`${ROUTE}?navigation=author&navigationSlug=${work?.authors[0]?.slug}`);
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

	const trigger = page.getByRole('button', { name: 'Compartir' });
	for (const destination of ['Facebook', 'Whatsapp', 'X']) {
		await trigger.click();
		await page.getByRole('menuitem', { name: destination }).click();
	}

	const intents = await page.evaluate(() => window.sharedIntents ?? []);
	const canonicalUrl = new URL(ROUTE, page.url()).href;
	expect(intents, `no se registraron las tres intenciones: ${JSON.stringify(intents)}`).toHaveLength(3);
	expect(
		intents.every(([intent]) => decodeURIComponent(intent).includes(canonicalUrl)),
		`alguna intención no lleva la URL canónica de la obra: ${JSON.stringify(intents)}`,
	).toBe(true);
	expect(
		intents.some(([intent]) => intent.includes('navigation')),
		`la intención compartida arrastra el contexto de navegación: ${JSON.stringify(intents)}`,
	).toBe(false);
});

test('literary-work — copiar link deja la URL canónica en el portapapeles y lo confirma', async ({
	page,
	context,
	browserName,
}) => {
	// eslint-disable-next-line playwright/no-skipped-test -- la ausencia del fixture ya la reporta la guarda de arriba; repetirla acá sería el mismo fallo dos veces
	test.skip(status !== 200, `"${ROUTE}" no responde 200 en el dataset`);

	// Playwright solo otorga `clipboard-read` en Chromium —en Firefox responde `Unknown permission`—,
	// y ahí el contexto de confianza alcanza para leer el portapapeles.
	const chromiumPermissions = ['clipboard-read', 'clipboard-write'];
	await context.grantPermissions(browserName === 'chromium' ? chromiumPermissions : []);

	await openWork(page, ROUTE);

	await page.getByRole('button', { name: 'Compartir' }).click();
	await page.getByRole('menuitem', { name: 'Copiar link' }).click();

	await expect(page.getByRole('button', { name: 'Copiado' }), 'no confirmó el copiado').toBeVisible();
	await expect(page.getByRole('status')).toHaveText('Enlace copiado al portapapeles');
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(new URL(ROUTE, page.url()).href);

	// La confirmación es transitoria: el botón vuelve a ofrecer compartir.
	await expect(page.getByRole('button', { name: 'Compartir' })).toBeVisible({ timeout: 5_000 });
});
