# Testing — La Cuentoneta

> Referencia detallada de testing. En `CLAUDE.md` viven el stack ([Resumen del proyecto](../../CLAUDE.md#resumen-del-proyecto)) y la obligación de usar los wrappers de `@test-utils` en lugar de `vi.*` ([Restricciones duras](../../CLAUDE.md#restricciones-duras-hard-constraints)); este archivo profundiza en patrones y ejemplos.
>
> **Idioma:** documentación en español; **código e identificadores en inglés**.

---

## Stack y configuración

| Aspecto          | Valor                                                                                    |
| ---------------- | ---------------------------------------------------------------------------------------- |
| **Runner**       | **Vitest** (`pnpm test` / `pnpm test:watch` / `pnpm test:ui`)                            |
| **Entorno**      | `happy-dom`, Angular **zoneless** (sin `zone.js`)                                        |
| **Componentes**  | **Angular Testing Library** (`@testing-library/angular`) + `@testing-library/user-event` |
| **Matchers DOM** | `@testing-library/jest-dom` — **no es Jest** (ver abajo)                                 |
| **Mocks/timers** | Wrappers de **`@test-utils`** (`src/test-utils.ts`)                                      |
| **Compilación**  | `@analogjs/vite-plugin-angular` (JIT con `fastCompile` en tests)                         |

> **`@testing-library/jest-dom` no tiene relación con Jest.** El nombre viene de su origen, pero es una librería de matchers de DOM —`toBeInTheDocument`, `toHaveClass`, `toHaveAttribute`…— que se registra para Vitest en `src/test-setup.ts` (`import '@testing-library/jest-dom/vitest'`) y es parte del stack recomendado de Testing Library. Al barrer residuos de Jest del workspace, **no** es uno de ellos.

Archivos clave:

- **`vitest.config.ts`** — `globals: true`, `environment: 'happy-dom'`, `setupFiles: ['src/test-setup.ts']`, y un `include` que además de `src/**` alcanza los specs de `scripts/`, de `e2e/_utils/` y de `tools/`. Los de `tools/` cubren las reglas propias de ESLint y de Stylelint —cada módulo tiene el suyo— y los alcanzan además los gates `typecheck` —junto con los `.js` de las reglas que ejercitan— y `lint`. Inlina `@sanity` y bundles `fesm` para que Vite los transforme. Coverage solo en CI (`CI=true`/`COVERAGE=true`).
- **`src/test-setup.ts`** — inicializa el `TestBed` zoneless (Angular 22 corre zoneless por defecto cuando `zone.js` no está presente; no se llama a `provideZonelessChangeDetection()`). El `ErrorHandler` **relanza** cualquier error no manejado para que falle el test. Instala los stubs globales de `IntersectionObserver`, de `ResizeObserver` y de `document.fonts`.
- **`src/test-utils.ts`** — los wrappers obligatorios (ver abajo).

### Pool, workers y memoria

`@analogjs/vite-plugin-angular` pone por defecto el pool **`vmThreads`**, el más rápido para esta suite. Su costo es la memoria: los contextos de VM se **acumulan** en cada worker durante toda la corrida, en vez de liberarse al terminar cada archivo. `vmMemoryLimit` no lo acota.

Por eso `maxWorkers` está topeado en 8, sin superar nunca el default de Vitest (hilos − 1 en `vitest run`, la mitad en watch): por encima de unos 8 workers la suite ya no se acelera y la memoria sigue subiendo. Con menos workers el pico no baja proporcionalmente —con 4 y con 8 es el mismo—, así que bajar el tope no es la salida para poca RAM. En el runner de CI el tope coincide con el default.

Medido sobre la suite completa en una máquina de 28 hilos:

| Pool        | Workers | Tiempo | Pico de memoria |
| ----------- | ------- | ------ | --------------- |
| `vmThreads` | 27      | 15 s   | ~16 GiB         |
| `vmThreads` | 8       | 15 s   | ~12 GiB         |
| `forks`     | 27      | 28 s   | ~10 GiB         |
| `threads`   | 7       | 40 s   | ~5 GiB          |

En una máquina con poca RAM, el pool se cambia por línea de comandos, que le gana al default de Analog. `threads` libera la memoria de cada archivo al terminarlo y es el que menos consume, a cambio de casi el triple de tiempo:

```bash
pnpm exec vitest run --pool=threads
```

### Costo fijo y flujo de iteración

Cada corrida paga un arranque antes del primer test: levantar Vite, cargar `src/test-setup.ts` y transformar lo que importa el spec. Con `fastCompile` el plugin transforma solo los archivos que la corrida carga. Sin él, compila primero el programa entero de `tsconfig.spec.json`, unos 5 s aunque se pida un solo spec.

El transform de `fastCompile` deja `@Service()` e `@Injectable()` en la clase como decoradores estándar, que V8 no ejecuta. Analog apaga el paso de OXC de Vite, y declarar la clave `oxc` en la config lo vuelve a encender para todo `.ts` de la corrida, con `decorator.legacy` para bajar esos decoradores. Las dos opciones dependen en una sola dirección: `fastCompile` sin `oxc` rompe la carga de todo spec que importe un servicio, con un `SyntaxError: Invalid or unexpected token` sin stack. `oxc` sin `fastCompile` no rompe nada, pero vuelve al arranque lento.

Para iterar sobre un spec, el flujo es `pnpm test:watch <ruta>`. Arranca una vez, y cada edición re-corre solo los specs afectados, sobre el server ya caliente:

| Flujo (1 spec)                | Primer resultado | Cada edición |
| ----------------------------- | ---------------- | ------------ |
| `pnpm exec vitest run <ruta>` | ~2 s             | ~2 s         |
| `pnpm test:watch <ruta>`      | ~3 s             | ~1,4 s       |

Acotar por ruta no achica el pool ni el arranque: solo evita transformar y ejecutar el resto de los specs. `pnpm test` corre la suite completa y es lo que reproduce el gate de CI.

> Esta es la config de **la app** (`@cuentoneta/app`). El Studio de Sanity (`cms/`) tiene su propia config de Vitest, independiente — ver [Segunda config de Vitest: el Studio (`cms/`)](#segunda-config-de-vitest-el-studio-cms).

---

## Regla dura: nada de `vi.*` directo

ESLint (`viRestrictedSyntax` en `eslint.config.mjs`) **prohíbe** usar `vi.fn()`, `vi.spyOn()`, `vi.useFakeTimers()`, `vi.clearAllMocks()`, etc. directamente en los specs. **`src/test-utils.ts` es la única excepción** (es el wrapper que el resto del repo consume).

Importá siempre desde `@test-utils`:

| Export                           | Reemplaza a                       |
| -------------------------------- | --------------------------------- |
| `fn`                             | `vi.fn`                           |
| `spyOn`                          | `vi.spyOn`                        |
| `clearAllMocks()`                | `vi.clearAllMocks()`              |
| `resetAllMocks()`                | `vi.resetAllMocks()`              |
| `restoreAllMocks()`              | `vi.restoreAllMocks()`            |
| `useFakeTimers()`                | `vi.useFakeTimers()`              |
| `useRealTimers()`                | `vi.useRealTimers()`              |
| `advanceTimersByTime(ms)`        | `vi.advanceTimersByTime(ms)`      |
| `advanceTimersByTimeAsync(ms)`   | `vi.advanceTimersByTimeAsync(ms)` |
| `runOnlyPendingTimers()`         | `vi.runOnlyPendingTimers()`       |
| `setSystemTime(t)`               | `vi.setSystemTime(t)`             |
| `type Mock`, `type MockInstance` | tipos del runner                  |

`fn()` es genérico: `fn<[number], Promise<User>>()`. Para castear una función auto-mockeada por `vi.mock` usá `as Mock` importado de `@test-utils` (nunca `vi.mocked()`, también prohibido).

```typescript
import { clearAllMocks } from '@test-utils';

beforeEach(() => {
	clearAllMocks(); // resetea el historial de llamadas entre tests
});
```

---

## Regla dura: en `e2e/`, el `test` sale del fixture del repo

Los specs de Playwright importan `test` de **`e2e/_utils/test.ts`**, nunca de `@playwright/test`. Ese
`test` intercepta los assets del CDN de Sanity y responde una imagen local del mismo tamaño que el
original, en vez de descargarlos: el CDN factura ancho de banda y una corrida completa pide las
mismas portadas muchas veces —un proyecto por browser, contexto nuevo por test, sin cache HTTP entre
ellos—. Lo verifica el bloque `e2e-playwright-fixture` de `eslint.config.mjs`, porque el olvido no
tiene otra señal: el spec que sale al CDN pasa igual.

- **`expect` y los tipos** (`Page`, `Locator`, …) siguen saliendo de `@playwright/test`: no los toca
  ningún fixture.
- La sustitución se cuelga del fixture `context`, no de uno automático, para que los specs que solo
  usan `request` no paguen el arranque de un navegador.
- **`interceptedSanityAssets`** expone las URLs interceptadas del test. Quien lo use para afirmar
  cobertura tiene que exigirlo **no vacío**: una página que dejara de referenciar imágenes daría
  verde sin proteger nada.
- **Opt-out**: `test.use({ interceptSanityAssets: false })`, para los specs que miden **geometría** y
  no contenido. Sustituir una imagen cambia _cuándo_ llega, y eso corre las carreras que esos specs
  ya bordean — medido sobre el apilamiento contra la barra de navegación, que empezó a fallar de a
  ratos. Quien lo tome paga el ancho de banda real, así que la vara es alta.

---

## Regla dura: el corpus se consume por colecciones, nunca por obra

ESLint (`no-single-work-corpus-imports` en `eslint.config.mjs`) **prohíbe** importar una pieza puntual del corpus desde cualquier archivo fuera de `src/mocks/**` — los agregadores son justamente quienes las importan. El glob es `@mocks/onoff/**`, así que cubre las subcarpetas por entidad —`literary-work/`, `collection/`, `landing-page/`, `author/`, `media/`, `document/`— a cualquier profundidad.

Un spec o una story que importa una obra concreta queda atado a ella: sus aserciones citan la prosa de esa obra y enriquecer el canon no las alcanza. Las colecciones y los **selectores por capacidad** declaran el shape que el caso necesita y crecen solos.

La prohibición rige **por ruta y por nombre**, y cada vía la cubre un gate distinto:

- **Por ruta** la verifica `lint`, con el glob de arriba. Es la que ejercita `tools/eslint/single-work-corpus-imports.spec.ts`, que corre ESLint contra el config real (la restricción no es una regla propia, así que `RuleTester` no la alcanza). Arrancar ESLint cuesta lo bastante como para que sea el único spec de `tools/eslint/` al que no le alcanza el `testTimeout` por default de Vitest: declara el suyo como opción de su `describe`, y el archivo comenta de dónde sale ese costo.
- **Por nombre** la sostiene que los agregadores (`@mocks/onoff-*.mock`) expongan **solo** colecciones, derivados y selectores. Los handles nombrados por identidad —`<slugCamelCase>LiteraryWorkTeaserMock`, las colecciones de dominio y sus teasers— viven bajo `@mocks/onoff/<entidad>/`, o sea del lado que la restricción de ruta alcanza. No hay regla que los liste: un import por nombre falla porque **el símbolo no existe**, y lo reporta `typecheck`, no `lint`.

De ahí que volver a exportar un handle por identidad desde un agregador reabra el hueco. No lo bloquea ningún gate; queda como una adición visible en el diff, y es de las cosas que una review tiene que mirar.

| Necesitás…                                          | Importá                                                                                                                                                                                           |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Una obra cualquiera                                 | `onoffLiteraryWorksMock` (o `onoffRawLiteraryWorksMock` en el backend), y desestructurá la primera                                                                                                |
| Una obra con título de sección                      | `onoffLiteraryWorksWithSectionTitles`                                                                                                                                                             |
| Una obra de varias secciones                        | `multiSectionLiteraryWork` (o `multiSectionRawLiteraryWork` en el backend): una titulada con varios epígrafes, una sin título y una titulada con un epígrafe                                      |
| Una obra con epígrafes                              | `onoffLiteraryWorksWithEpigraphs` / `onoffRawLiteraryWorksWithEpigraphs`                                                                                                                          |
| Una obra que cita un texto en su cuerpo             | `onoffLiteraryWorksWithBlockquotes`                                                                                                                                                               |
| Una obra con o sin nota editorial                   | `onoffLiteraryWorksWith(out)EditorialNote` / `onoffRawLiteraryWorksWith(out)EditorialNote`                                                                                                        |
| Una obra con, sin, o con un solo recurso multimedia | `onoffLiteraryWorksWith(out)MediaSources`, `onoffLiteraryWorksWithSingleMediaSource`, `onoffLiteraryWorksWithMultipleMediaSources` — el umbral de "hay entre qué elegir" separa a los dos últimos |
| Un texto con atribución (epígrafe o nota)           | `onoffLiteraryWorkEpigraphsMock`; en stories, `corpusAttributedTexts` + `attributedTextSelectArgType`                                                                                             |
| Un epígrafe cortado en varias líneas                | `onoffRawLiteraryWorksWithMultilineEpigraphs`                                                                                                                                                     |
| Un dataset para evaluar una query con `groq-js`     | `onoffDatasetMock` — el dataset entero, no un subconjunto: una referencia sin documento resuelve a `null` sin fallar                                                                              |
| Una obra con o sin etiquetas                        | `onoffRawLiteraryWorksWith(out)Tags`                                                                                                                                                              |
| Un teaser de obra                                   | `onoffLiteraryWorkTeasersMock`; con extracto no vacío, `onoffLiteraryWorkTeasersWithExcerptMock`                                                                                                  |
| Un teaser de obra con multimedia                    | `onoffLiteraryWorkTeasersWithMediaSourcesMock` enriquece **todo** el canon; `onoffLiteraryWorkTeasersWithOwnMediaSourcesMock` conserva solo las obras que declaran medios propios                 |
| Una entrada del catálogo de obras                   | `onoffLiteraryWorkCatalogEntriesMock` (o `onoffRawLiteraryWorkCatalogEntriesMock` en el backend), en el orden por slug en que las entrega la query                                                |
| Una colección, o su teaser                          | `onoffCollectionsMock` / `onoffCollectionTeasersMock`, y desestructurá la primera                                                                                                                 |
| Una colección por rama de `imagery`                 | `onoffCollections(Teasers)With(Representative\|Sample)ImageryMock`                                                                                                                                |
| Una colección con etiquetas                         | `onoffCollectionsWithTagsMock` / `onoffCollectionTeasersWithTagsMock`                                                                                                                             |
| Una colección sin etiquetas                         | `onoffCollections(Teasers)WithoutTagsMock`                                                                                                                                                        |
| Una colección con una sola etiqueta, o con varias   | `onoffCollections(Teasers)With(Single\|Multiple)TagsMock`                                                                                                                                         |
| Una colección con obras de etiqueta distinta        | `onoffCollectionsWithDivergentLiteraryWorkTagsMock` — compara la primera etiqueta por título; no todas sus obras divergen, así que elegí la obra por predicado                                    |
| Una colección de título largo                       | `onoffCollections(Teasers)WithLongTitlesMock`                                                                                                                                                     |
| Una colección con un enlace propio en su prosa      | `onoffCollections(Teasers)WithLinkedDescriptionMock` — el teaser llega sin el ancla, que es lo que el selector permite afirmar                                                                    |
| Una colección cuyo título no empieza en ASCII       | `onoffCollections(Teasers)WithNonAsciiInitialMock` — para el orden con colación española                                                                                                          |
| Una colección de una sola obra                      | `singleLiteraryWorkCollectionTeaserMock` — el único teaser del corpus que no proviene de un documento                                                                                             |
| Una colección que muestra u oculta autores          | `onoffCollections(Showing\|Hiding)AuthorsMock`                                                                                                                                                    |
| Una etiqueta cualquiera                             | `onoffTagsMock` (o `onoffRawTagsMock` en el backend), y tomá un slice                                                                                                                             |
| Etiquetas de título corto                           | `onoffTagsWithShortTitles` — para stories donde un título de dos palabras fuerza el recorte por ancho                                                                                             |
| La página de inicio cruda, o sus campañas           | `onoffRawLandingPageMock` / `onoffRawContentCampaignsMock`, ambos de `@mocks/onoff-raw-landing-page.mock`                                                                                         |

Corolario: **las aserciones se derivan del fixture**, no de prosa clavada. Si el caso necesita una palabra del texto, extraela del propio mock (`bodyHtml.replace(/<[^>]+>/g, ' ')` y tomá una palabra) en vez de escribirla a mano — así sigue pasando cuando el canon cambie. Si falta un selector para el shape que necesitás, **agregalo al agregador** (derivado por predicado, no una lista en paralelo) en vez de importar la obra, y sumale en el spec del agregador la guarda de que no queda vacío: un selector vacío no rompe a su consumidor, lo deja desestructurando `undefined` o afirmando contra un `arrayContaining([])` que pasa trivialmente.

Al elegir un selector, mirá su **predicado y no su nombre**: dos selectores de nombre parecido pueden filtrar sobre capas distintas y devolver conjuntos distintos.

### Las tres capas del corpus de Onoff

`onoffDatasetMock` (`src/mocks/onoff-documents.mock.ts`) no es un fixture más: es el dataset de **documentos** — lo que Sanity guarda tal cual — y la única capa del corpus que se escribe a mano. Para `literary-work/`, `collection/` y `landing-page/`, la fixture **raw** que la tabla de arriba nombra (`onoffRawLiteraryWorksMock`, `onoffRawCollectionsMock`, `onoffRawLandingPageMock`) no se edita: la genera `pnpm ops corpus:generate` evaluando la query GROQ real con `groq-js` sobre `onoffDatasetMock`. `onoffRawContentCampaignsMock` deriva de la fixture de la landing, que es la única query que devuelve las campañas.

```
documentos (a mano)  →  (groq-js, query real)  →  raw (generado)  →  (ACL del repository)  →  dominio
```

El spec `src/mocks/onoff-documents.mock.spec.ts` es el **gate de frescura**: vuelve a evaluar esas mismas queries y compara, por valor, contra las fixtures raw commiteadas. Corre dentro de `pnpm test` (gate `test`) — no es un gate de CI aparte. El detalle completo —comando, qué se genera y la guarda contra referencias colgadas— vive en [`src/mocks/onoff/README.md`](../../src/mocks/onoff/README.md).

Las **imágenes** del corpus atraviesan las tres capas por una única tabla, `src/mocks/onoff-image-assets.mock.ts`: cada entrada asocia la referencia que declara el documento con la ruta del asset local que declara el dominio. Los specs de cruce contra el ACL (`onoff-*.acl-alignment.spec.ts`, uno por agregado) reciben un resolver de imágenes inyectado (`stubImageUrlResolver`, de `@testing/image-url-resolver.stub`) apoyado en esa tabla, y por eso comparan portadas, retrato, bandera, avatar y banners de campaña **sin excluir ningún campo**. Un cruce que necesitara volver a excluir una imagen sería la señal de que la tabla quedó incompleta, no de que la comparación pide una excepción.

---

## Componentes: Angular Testing Library

### Reglas core

1. **Siempre ATL.** `render()` + queries de `screen`. **Nunca** `ComponentFixture`, `TestBed.createComponent()`, ni acceso por `querySelector` / `container`.
2. **Testear comportamiento de usuario, no implementación.** Buscá por rol/texto/label como lo haría una persona; no por clases CSS ni estructura interna.
3. **`clearAllMocks()` en `beforeEach`.**
4. Interacciones con `userEvent` (`@testing-library/user-event`), no con eventos sintéticos crudos.

### Patrón básico

```typescript
import { render, screen } from '@testing-library/angular';
import { Tag } from './tag';

describe('Tag', () => {
	it('should display the label', async () => {
		await render(Tag, {
			inputs: { label: 'Crónica', variant: 'soft' },
		});

		expect(screen.getByText('Crónica')).toBeInTheDocument();
	});
});
```

Para inputs se usa `inputs: { ... }`; para proyectar plantilla con bindings, la sobrecarga string de `render('<cuentoneta-... />', { imports, componentProperties })`.

### Interacciones de usuario

```typescript
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { ContactForm } from './contact-form';

it('should react to a click', async () => {
	const user = userEvent.setup();
	await render(ContactForm);

	await user.click(screen.getByRole('button', { name: /enviar/i }));

	expect(screen.getByText('Enviado')).toBeInTheDocument();
});
```

### Asíncrono

`findBy*` y `waitFor` tienen espera incorporada; preferilos a esperas manuales.

```typescript
const heading = await screen.findByRole('heading', { name: /bienvenida/i });
expect(heading).toBeInTheDocument();
```

### Servicios inyectados (mock con `fn()`)

> Cuando el doble no necesita registrar llamadas, se provee la clase `Stub*` del propio provider en vez de `fn()` — es lo que hace `literary-work.page.spec.ts` con `StubLiteraryWorkApi` + `provideLiteraryWorkApiMock()`. `fn()` sigue siendo la herramienta cuando el test necesita **inspeccionar** la llamada (con qué slug se invocó, cuántas veces).

```typescript
import { fn } from '@test-utils';
import { of, type Observable } from 'rxjs';
import { onoffLiteraryWorksMock } from '@mocks/onoff-literary-works.mock';
import type { LiteraryWork } from '@models/literary-work.model';

const [literaryWorkMock] = onoffLiteraryWorksMock;
const getBySlug = fn<[string], Observable<LiteraryWork>>();
getBySlug.mockReturnValue(of(literaryWorkMock));

// El objeto parcial alcanza mientras el test no ejercite el resto de la interfaz. Cuando la ejercite,
// la forma es una clase completa: así lo hace `literary-work.page.spec.ts`.
await render(LiteraryWorkPage, {
	providers: [{ provide: LiteraryWorkApi, useValue: { getBySlug } }],
});

expect(await screen.findByText(literaryWorkMock.title)).toBeInTheDocument();
```

### Estilos de una hoja global

`happy-dom` no carga `src/styles.css`, así que un spec que quiera afirmar el estilo computado de un nodo (`toHaveStyle`) tiene que inyectar la hoja. Tres hechos condicionan cómo:

- **Solo CSS plano.** `getComputedStyle` resuelve contra un `<style>` inyectado, pero con `@layer` o selectores anidados el computado queda vacío.
- **La hoja se lee del disco.** Un `?raw` llega vacío en Vitest, y no hay motivo para esperar otra cosa de un `import` común: se lee con `fs`.
- **Un selector de elemento global no matchea.** Angular Testing Library monta el componente dentro de un `div`, no bajo su selector, así que una regla anclada a `cuentoneta-xxx` nunca aplica. Una regla anclada a un atributo de un elemento de la propia plantilla sí.

`installMarkdownLinksSheet()` (`src/testing/markdown-links-sheet.ts`) aplica los tres: inyecta la hoja que subraya los enlaces del HTML de Markdown. Lo que el entorno no puede observar es la capa: que la regla le gane al preflight lo decide el `layer()` con el que `styles.css` importa la hoja, y lo fija un spec aparte (`src/app/markdown-links.spec.ts`).

---

## Prioridad de queries

Elegí la query **más alta** de la tabla que aplique. `getByTestId` es el último recurso (no es accesible para usuarios reales).

| Prioridad | Query                  | Cuándo                                           |
| --------- | ---------------------- | ------------------------------------------------ |
| 1         | `getByRole`            | Casi siempre (botones, links, headings, inputs)  |
| 2         | `getByLabelText`       | Campos de formulario con label                   |
| 3         | `getByPlaceholderText` | Inputs sin label (preferí dar label)             |
| 4         | `getByText`            | Texto no interactivo                             |
| 5         | `getByDisplayValue`    | Valor actual de un input                         |
| 6         | `getByAltText`         | Imágenes / `area` / `input[type=image]`          |
| 7         | `getByTitle`           | Elementos con `title`                            |
| 8         | `getByTestId`          | Último recurso, cuando nada de lo anterior sirve |

Variantes: `queryBy*` (cuando se espera ausencia, no lanza), `findBy*` (async, espera).

---

## Providers HTTP (`Http*Api`)

Los specs de los providers HTTP arman la respuesta y la entregan con los dos helpers de `@testing/http-response`, en vez de declarar los suyos:

- **`toDto<T>(value)`** deriva el cuerpo de la respuesta de un valor del canon de Onoff, serializándolo a JSON igual que el endpoint: se pierden brands y métodos, y las claves `undefined` desaparecen. Así el DTO no se escribe a mano.
- **`respondWith(http, source, path, body)`** se suscribe al observable del provider, responde con `body` la request a `path` y devuelve una promesa. Un parse o una factory que fallan se afirman con `rejects`.

```typescript
function requestProfile(body: object) {
	return respondWith(http, api.getBySlug(authorMock.slug), path, body);
}

it('rejects a payload without nationality', async () => {
	const dto = toDto<AuthorProfileDto>({ ...authorMock, nationality: undefined });

	await expect(requestProfile(dto)).rejects.toThrow('nationality');
});
```

**Por qué `toDto` y no un serializador por agregado.** No hay funciones de dominio a DTO, porque el contrato de la API no las necesita: el cuerpo de la respuesta es el agregado serializado ([`docs/API.md` → Consumo desde el frontend](../../docs/API.md#consumo-desde-el-frontend)). Los controllers de Hono devuelven el objeto de dominio con `c.json(result)`, que lo pasa por `JSON.stringify`, y `toDto` reproduce exactamente ese paso para obtener desde el canon el mismo cuerpo que emitiría el backend. Las funciones que sí existen van en la otra dirección: `map*` en el ACL del backend (Sanity → dominio) y `to*` en `*.dto.ts` (DTO → dominio).

`toDto` vale mientras ese contrato se sostenga. Lo que devuelve pasa en cada caso por el schema zod del provider, así que una divergencia entre el canon serializado y el DTO hace fallar los specs. Si un endpoint pasara a emitir una forma distinta del agregado, con un serializador explícito en el backend, los specs de ese provider tendrían que usar ese serializador en vez de `toDto`.

---

## `IntersectionObserver` en tests

`happy-dom` trae un `IntersectionObserver` que no hace nada: alcanza para renderizar, pero nunca entrega un callback. `src/test-setup.ts` instala un **stub global** (`src/testing/intersection-observer.stub.ts`) que sí lo entrega bajo control del spec.

Los specs que necesitan **simular overflow** (p. ej. `TagsList` / `TagsOverflow`, que recorta tags por ancho con `IntersectionObserver`) reutilizan los helpers del mismo stub:

| Helper                              | Efecto                                                                 |
| ----------------------------------- | ---------------------------------------------------------------------- |
| `installIntersectionObserverStub()` | (Re)instala el stub y resetea el callback capturado                    |
| `markOutsideViewport(...els)`       | Simula que esos elementos quedaron fuera del contenedor                |
| `markInsideViewport(...els)`        | Simula que volvieron a entrar completos                                |
| `lastObserverOptions()`             | Opciones del último observer creado (p. ej. inspeccionar `rootMargin`) |

```typescript
import { render, screen } from '@testing-library/angular';
import { installIntersectionObserverStub, markOutsideViewport } from '../../testing/intersection-observer.stub';

describe('TagsOverflow', () => {
	beforeEach(() => installIntersectionObserverStub());

	it('should hide the tags the observer reports outside the container', async () => {
		const { fixture } = await renderHost(['A', 'B', 'C', 'D', 'E']);

		markOutsideViewport(screen.getByText('D'), screen.getByText('E'));
		await fixture.whenStable();

		expect(screen.getByTestId('counter')).toHaveTextContent('+2');
		expect(screen.getByText('E')).toHaveStyle({ visibility: 'hidden' });
	});
});
```

> Nota: el stub es temporal. El browser mode de Vitest provee un `IntersectionObserver` real, lo que permitiría testear con layout real en vez de simular el callback a mano.

---

## `ResizeObserver` en tests

`happy-dom` trae un `ResizeObserver` que no hace nada y **no computa layout**: todas las medidas dan cero y ningún resize ocurre. `src/test-setup.ts` instala un **stub global** (`src/testing/resize-observer.stub.ts`) que no está para poder renderizar —el no-op alcanza para eso— sino para **controlar** la medición.

Los specs que necesitan **simular una medición** (p. ej. `ClampOverflow`, que decide si ofrecer un "Leer más") reutilizan los helpers del mismo stub:

| Helper                        | Efecto                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------ |
| `installResizeObserverStub()` | (Re)instala el stub y resetea los observers capturados                                     |
| `setMeasuredSize(el, size)`   | Fija el `scrollHeight` y el `clientHeight` que el entorno de tests deja en cero            |
| `triggerResize()`             | Entrega el callback de los observers **conectados**, como haría un resize real             |
| `activeObserverCount()`       | Cuántos observers siguen conectados — afirma que una directiva desconecta el suyo al morir |

```typescript
const { detectChanges } = await render(ClampHostComponent);

setMeasuredSize(screen.getByTestId('text'), { scrollHeight: 200, clientHeight: 100 });
triggerResize();
detectChanges();

expect(screen.getByRole('button', { name: 'Leer más' })).toBeInTheDocument();
```

El `detectChanges()` aporta **sincronía**, no repintado: la escritura de la signal programa la detección igual, pero el spec asserta en la misma vuelta. La alternativa es esperarla —`await fixture.whenStable()`, como hace el spec de `TagsOverflow`—; lo que no funciona es assertar sin ninguna de las dos.

### Cuál de los dos observers, y por qué no da igual

No son intercambiables, porque responden preguntas distintas:

| Caso                                                      | Herramienta            | Por qué                                                                                                                                                           |
| --------------------------------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Recorte **horizontal** de una lista de hijos (`TagsList`) | `IntersectionObserver` | Hay N nodos reales que comparar contra la caja del contenedor: el observer **es** la medición                                                                     |
| Recorte **vertical** de un texto (`line-clamp-*`)         | `ResizeObserver`       | Lo que desborda son line boxes, no nodos: no hay target que observar. La medición es `scrollHeight > clientHeight`, y el observer solo decide **cuándo** re-medir |

Un centinela dentro del `-webkit-box` del clamp alteraría el conteo de líneas que se pretende medir, y fuera del clamp nunca se recortaría: por eso el eje vertical no se resuelve con IO.

### `document.fonts` en tests

`happy-dom` no lo expone. `src/test-setup.ts` instala un doble **controlable** (`src/testing/document-fonts.stub.ts`), que deja `document.fonts.ready` pendiente hasta que el spec llame a `resolveFontsReady()`. Es lo que hace afirmable el caso de la fuente que carga tarde: con un `leading` explícito la caja no cambia de alto, así que el `ResizeObserver` no dispara y solo crece el contenido.

---

## Timers

Usá siempre los wrappers de `@test-utils`, nunca `vi.useFakeTimers()` directo.

```typescript
import { advanceTimersByTime, useFakeTimers, useRealTimers } from '@test-utils';

beforeEach(() => useFakeTimers());
afterEach(() => useRealTimers());

it('should debounce', () => {
	triggerAction();
	advanceTimersByTime(300);
	expect(result).toBe(expected);
});
```

Para flujos asíncronos junto a timers, `advanceTimersByTimeAsync(ms)`.

---

## Backend (Hono): tests funcionales con module mocking

El backend (`src/api/modules/<dominio>/`) sigue **controller → service → repository** con **Hono plano** y **todavía no tiene inyección de dependencias**. Por eso, los specs de service/repository mockean el módulo del repository con **`vi.mock`**, que normalmente está prohibido.

**Patrón actual** (autorizado mediante `eslint-disable` puntual y comentado):

```typescript
import { clearAllMocks, type Mock } from '@test-utils';
import * as sitemapRepository from './sitemap.repository';
import { getSitemapUrls } from './sitemap.service';

/* eslint-disable no-restricted-syntax -- vi.mock/vi.fn: mock de módulo del repository; se migra a inyección de dependencias en #1503 */
vi.mock('./sitemap.repository', () => ({
	fetchSitemapSlugs: vi.fn(),
}));
/* eslint-enable no-restricted-syntax */

describe('SitemapService', () => {
	beforeEach(() => {
		clearAllMocks();
		process.env['BASE_URL'] = 'https://test.cuentoneta.ar';
	});

	it('should include literary work URLs', async () => {
		(sitemapRepository.fetchSitemapSlugs as Mock).mockResolvedValue({
			literaryWorks: [{ slug: 'el-fin', lastmod: '2025-01-01' }],
			authors: [],
			collections: [],
		});

		const urls = await getSitemapUrls();
		expect(urls).toContainEqual(expect.objectContaining({ loc: 'https://test.cuentoneta.ar/literary-work/el-fin' }));
	});
});
```

Reglas del patrón:

- El `vi.mock(...)` va envuelto en un bloque `/* eslint-disable no-restricted-syntax -- ... */` … `/* eslint-enable ... */` con **justificación y referencia a #1503**.
- La función auto-mockeada se castea con `as Mock` importado de `@test-utils` (no `vi.mocked()`).
- `clearAllMocks()` en `beforeEach`; limpiar `process.env` en `afterEach` si se setea.
- Testear **comportamiento de la función** (entrada → salida), agrupando por función en `describe` anidados.

> **Nota (deuda técnica #1503):** este es un patrón _transitorio_. El module mocking es necesario solo porque el backend carece de DI. Cuando se migre a inyección de dependencias, estos `vi.mock` + `eslint-disable` desaparecen a favor de dobles inyectados. **No** extender este patrón a código frontend.

---

## Segunda config de Vitest: el Studio (`cms/`)

`cms/` (el Studio de Sanity) tiene su **propia config de Vitest** (`cms/vitest.config.ts`), independiente de la de la app. Se corre con `pnpm sanity:test` desde la raíz (o `pnpm -C cms test`), y es el paso `Test Sanity Studio` del gate `studio-build` — junto con el paso previo `Typecheck Sanity Studio` (`pnpm sanity:typecheck` / `pnpm -C cms run typecheck`) — ver [Comandos comunes](../../CLAUDE.md#comandos-comunes).

### Qué cubre y qué no

Cubre **lógica Node pura del Studio**: resolvers de Desk Structure, utils que corren dentro del proceso del Studio (p. ej. `cms/utils/landing-page.ts`), las migraciones de datos de `cms/migrations/` (ver [`sanity-migrations.md`](sanity-migrations.md)) y los scripts de `cms/scripts/` que un workflow corre con `sanity exec` (ver [`scripts.md`](scripts.md)). No cubre la declaración de un document type: ver el checklist al pie. No hay nada de Angular, ni Angular Testing Library, ni `happy-dom` — el Studio no renderiza componentes Angular ni corre en un DOM simulado con esa configuración.

### Por qué es una config aparte

`cms/` es un **proyecto pnpm standalone**, con su propio árbol de `node_modules` y su propio `package.json`. La config raíz de Vitest carga `@analogjs/vite-plugin-angular`, que no tiene nada que resolver ahí. Un `include` adicional en el `vitest.config.ts` de la raíz correría por fuera del entorno de `cms/` y arrastraría ese plugin sin necesidad.

### Convenciones propias (no las de `@test-utils`)

- Los specs de `cms/` **importan `describe`/`it`/`expect` de `vitest` explícitamente** (`cms/vitest.config.ts` no declara `globals`), a diferencia de los specs de la app.
- **No usan `@test-utils`.** Esos wrappers viven en el árbol de `node_modules` de la app; arrastrarlos a `cms/` acoplaría dos proyectos pnpm por casos que se resuelven con diez líneas.
- Los dobles se escriben **a mano**, siguiendo la misma taxonomía por comportamiento del resto del repo — `Stub*`/`Fake*`/`Spy*`, **nunca** `Mock*` (ver [Naming](../../CLAUDE.md#naming)). El ejemplo vigente es `SpyGroqClient` en `cms/utils/landing-page.spec.ts`: registra la query y los params con los que se lo invocó, sin depender de `vi.fn()`.
- `cms/` **sí** está cubierto por ESLint (`pnpm lint` corre ESLint sobre `./src ./e2e ./cms ./scripts ./tools`) y por su propio type-check (`cms/tsconfig.typecheck.json`, dentro del gate `studio-build`). Lo que sigue sin tener es `@test-utils`: los specs de `cms/` se mantienen deliberadamente simples, sin abstracciones de test propias y con dobles chicos anotados a mano.

```typescript
import { describe, expect, it } from 'vitest';
import { buildWeekSlug } from '@utils/week-slug.utils';
import { ACTIVE_LANDING_ID_QUERY, resolveActiveLandingId } from './landing-page';

class SpyGroqClient {
	query: string | null = null;
	params: Record<string, unknown> | null = null;

	constructor(private readonly result: unknown) {}

	fetch<T>(query: string, params?: Record<string, unknown>): Promise<T> {
		this.query = query;
		this.params = params ?? null;
		return this.result instanceof Error ? Promise.reject(this.result) : Promise.resolve(this.result as T);
	}
}

describe('resolveActiveLandingId', () => {
	it('queries the active landing with the ISO week of the given date', async () => {
		const client = new SpyGroqClient('landing-page-current');

		await resolveActiveLandingId(client, new Date(2025, 10, 14));

		expect(client.query).toBe(ACTIVE_LANDING_ID_QUERY);
	});
});
```

### El kernel (`@models`/`@utils`) también es consumible desde `cms/`

El kernel compartido de paths (`@models/*`, `@utils/*` — ver [Aliases de paths](../../CLAUDE.md#resumen-del-proyecto)) no es exclusivo de `src/`: el Studio también lo consume (p. ej. `cms/utils/landing-page.ts` importa `buildWeekSlug` de `@utils/week-slug.utils`). Como `cms/` es un proyecto pnpm standalone con su propio tooling, el alias hay que declararlo en **cuatro** lugares independientes, cada uno con su propio resolutor:

| Lugar                         | Quién lo lee                        | Por qué no alcanza con uno solo                                                                              |
| ----------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `cms/sanity.cli.ts`           | El bundler del Studio (Vite/Rollup) | Es lo que hace que `sanity dev`/`sanity build` resuelvan el alias                                            |
| `cms/vitest.config.ts`        | Vitest                              | Vitest **no** lee `sanity.cli.ts`; hay que repetir el `alias` ahí                                            |
| `cms/tsconfig.json`           | El editor / IntelliSense y `tsc`    | Ya no es solo decorativo: `cms/tsconfig.typecheck.json` lo **extiende**, así que también alimenta el gate    |
| `cms/tsconfig.typecheck.json` | `tsc` en el gate `studio-build`     | Extiende `tsconfig.json` pero agrega lo propio de una corrida de `tsc` (`noEmit`, `include` de `.tsx`, etc.) |

Si falta declararlo en alguno de los cuatro, el síntoma es puntual a esa herramienta: el editor marca error pero el build pasa, el build falla pero el editor no se queja, los tests fallan al resolver el import mientras el resto compila bien, o el step de type-check del gate `studio-build` corta el CI sin que nada local lo haya anticipado.

#### Las dependencias del kernel también hay que aliasarlas

Si el archivo del kernel que consume el Studio importa un paquete (`date-fns`, por ejemplo), ese bare import se resuelve **desde el archivo que lo importa** — o sea desde `src/**`, fuera de `cms/`. En CI eso falla: el job del Studio hace checkout propio e instala **solo** `cms/`, así que `<repo>/node_modules` no existe y Rollup corta el build con `Failed to resolve import`. Lo mismo le pasa a `tsc`: resuelve el bare import subiendo hasta el `node_modules` de la raíz, que en el job del Studio tampoco existe.

Por eso cada paquete que el kernel importe tiene que estar declarado como dependencia de `cms/package.json` **y** aliasado a `cms/node_modules/<paquete>` en `sanity.cli.ts`, `vitest.config.ts` **y** en los `paths` de `cms/tsconfig.json` (heredados por `tsconfig.typecheck.json`).

**Este es el modo de falla más traicionero de todo el cruce de límites, porque no se reproduce en local por ningún medio:** cualquier checkout del repo tiene un `node_modules` en la raíz, y la resolución sube hasta encontrarlo. Un worktree bajo `.claude/worktrees/` es todavía peor, porque sube hasta el `node_modules` del checkout principal aunque se esconda el propio. La única señal es el gate `studio-build` en CI.

---

## Storybook

Todo componente nuevo en **`src/app/components/`** lleva su `*.stories.ts` (documentación viva + referencia visual en Storybook). Los componentes de página (`src/app/pages/`) están exentos, y también el que **delega toda su vista** en otro componente ya documentado en Storybook — las cuatro condiciones de esa excepción, y su verificación, viven en [`coding-agent-policies.md`](coding-agent-policies.md) (Sección 2), que es su fuente. El `*.spec.ts` no se exime en ninguno de los dos casos.

**La exención de las páginas es un permiso, no una prohibición.** Una página _puede_ documentarse en Storybook cuando lo que se quiere mirar es el **ensamblado**: cómo conviven sus bloques a lo largo del scroll, y cómo responde a los parámetros con que la ruta la invoca. Esas entradas van bajo la sección **`Páginas/`**, separadas de las entradas de componentes, y se montan con `applicationConfig` sobre los dobles de sus proveedores, resolviendo **por el mismo parámetro que resuelve la ruta** —el slug— en vez de devolver siempre el mismo dato: así los controles mueven la página de verdad y los estados de borde (una obra inexistente, un contexto ausente) quedan alcanzables desde el propio Storybook.

`LiteraryWorkPage` es la primera. Lo que justificó su entrada en Storybook es que ninguna otra vista permite evaluar el bloque de sugerencias contra los dos contextos de navegación sin levantar la aplicación entera.

### Convenciones (según las stories existentes)

- `title` en español bajo `Componentes V3/...` (p. ej. `'Componentes V3/Tag'`).
- **autodocs es global.** `.storybook/preview.js` exporta `tags = ['autodocs']`, así que **no** hace falta repetir `tags: ['autodocs']` por archivo (es redundante).
- `parameters.docs.description.component` con descripción en español (HTML, ver reglas abajo).
- `argTypes` para **cada `input()` público**, con `control`, `options`/`type` y `table` (`type` + `defaultValue`). Aplica también a inputs de tipo objeto complejo (p. ej. `literaryWork`, `collection`): aunque no se editen cómodamente en el panel, usar `control: { type: 'object' }` y documentar `table.type`/`table.defaultValue`.
- Una **story por estado/variante** (`Soft`, `Filled`, `Gray`, …) y opcionalmente un `Showcase` con todas las variantes en simultáneo. Cada story lleva su `docs.description.story` con el **comportamiento** y una línea **`<strong>Usos:</strong>`** que indica en qué páginas/componentes se usa la variante.
- Render con `argsToTemplate(args)` y el selector real del componente (`cuentoneta-...`).

```typescript
import { argsToTemplate, Meta, StoryObj } from '@storybook/angular';
import { Tag } from './tag';

const meta: Meta<Tag> = {
	component: Tag,
	title: 'Componentes V3/Tag',
	parameters: {
		docs: { description: { component: `<div><p>El <strong>Tag</strong> del Design System v3...</p></div>` } },
		layout: 'padded',
	},
	argTypes: {
		label: { control: { type: 'text' } },
		variant: {
			control: { type: 'inline-radio' },
			options: ['soft', 'filled', 'gray'],
			table: { defaultValue: { summary: 'soft' } },
		},
	},
};
export default meta;
type Story = StoryObj<Tag>;

export const Soft: Story = {
	render: (args) => ({ props: args, template: `<cuentoneta-tag ${argsToTemplate(args)} />` }),
	args: { label: 'Crónica', variant: 'soft' },
};
```

Para dependencias de DI usá los decoradores `moduleMetadata({ imports, providers })` (imports/iconos por story) o `applicationConfig({ providers })` (providers de entorno).

**Dónde va cada provider: el discriminante es la universalidad, no la gravedad.** Al preview va lo que _cualquier_ componente de Storybook podría necesitar sin declararlo — hoy `LayoutService`, un token sin factory, y el router. A la story va lo que depende de **ese** componente, por grave que sea su ausencia: los iconos que usa y sus imports de composición, como las directivas que el drawer proyecta o el esqueleto que el carrusel alterna.

Que sin el provider el canvas quede en la pantalla de error **no decide dónde va**: es el umbral que separa un provider necesario de uno cosmético. Los imports de composición lo cruzan —sin ellos el template de la story referencia un elemento que Angular no conoce— y aun así son de la story, porque un provider global que solo un componente necesita le miente al lector sobre qué depende de qué.

El set global vive en `src/testing/storybook-preview.provider.ts` y no en `.storybook/`, para que quede dentro del alcance de `lint`.

El router se provee con `withDisabledInitialNavigation()`: sin eso arranca contra `iframe.html`, que no matchea ninguna ruta, y cada canvas con `routerLink` emite un `NG04002` ajeno al componente. Los `routerLink` resuelven su `href` igual.

Storybook **acumula** los decoradores `applicationConfig`: los providers que declare una story se suman a los del preview, no los reemplazan. Aun así, una story no repite lo que el preview ya da — dos fuentes para la misma dependencia se desincronizan.

**Storybook no tiene gate que lo verifique.** `storybook:build` compila sin ejecutar las stories, así que un provider faltante deja el canvas en la pantalla de error y CI pasa en verde. Un spec tampoco lo cubre: Angular Testing Library aporta `ActivatedRoute` por su cuenta, con lo que un caso que monte el componente pasa con y sin el provider en el preview. La única comprobación real es montar cada story en el navegador y mirar el canvas y la consola.

Todo archivo de la app que el preview importe debe estar en el `include` de `.storybook/tsconfig.json`. Si tiene decoradores de Angular y queda fuera del programa, el compilador no lo procesa y el bundle del preview revienta con un `SyntaxError: Unexpected token 'export'` que **tumba Storybook entero**, no una story.

**Embeds de terceros: Storybook monta un reproductor de utilería dibujado con CSS.** `src/testing/storybook-embed-placeholders.ts` aporta `embedPlaceholdersDecorator` —que apaga la carga de la IFrame API de YouTube y pinta el reproductor sobre el propio placeholder que el player dibuja— y `withEmbedPlaceholder(s)`, que reapunta la URL del episodio de Spotify a una página HTML servida desde `assets/`. Son dos mecanismos porque hay dos seams distintos: el episodio expone su URL como dato, el video no (su `videoId` no es una URL). Los dos se dibujan en CSS y no con una imagen para que acompañen el ancho: el del video en unidades relativas a su caja, y la página del episodio con media queries que responden al ancho de su iframe.

El **corpus conserva** sus URLs e identificadores de plataforma: son la forma que producción tiene y hay specs que la afirman. Lo que se sustituye es lo que Storybook monta. Va a la story y no al preview por el discriminante de arriba — depende de esos componentes en concreto, no de cualquiera. Verificar un embed de verdad es un e2e contra el dataset real, no una entrada de Storybook.

**Siempre** actualizá las stories cuando cambien inputs, estados visuales o la API pública del componente.

### Documentación de la descripción (`description`)

`docs.description.component` y `docs.description.story` se renderizan como **Markdown** en los autodocs. Reglas:

- **Una sola línea por descripción.** El render de Markdown trata cualquier línea con indentación (tab / ≥ 4 espacios) como bloque de código, así que un HTML multilínea indentado se muestra dentro de un recuadro de código. Escribí el HTML de la descripción en una sola línea (sin saltos ni indentación interna).
- **Negrita para nombres de componentes.** El nombre del componente documentado y el de cualquier otro componente mencionado van en `<strong>…</strong>`.
- **La referencia sale de la entrada, no del teclado.** Cada story tiene su módulo `*.docs.ts` al lado, que declara el `title` de la entrada. La prosa que nombra o enlaza otra entrada la importa y la pasa por un helper de [`@testing/storybook-docs`](../../src/testing/storybook-docs.ts), en vez de escribir el nombre y el `kind-id` a mano:

  ```typescript
  import { literaryWorkTeaserCardDocs } from '@components/literary-work-teaser-card/literary-work-teaser-card.docs';
  import { docsMention, docsRef } from '@testing/storybook-docs';

  // docsRef → nombre resaltado y enlazado · docsMention → solo el nombre · docsLink → texto propio
  component: `<p>La portada la resuelve ${docsRef(literaryWorkTeaserCardDocs)}.</p>`;
  ```

  El nombre visible y el `kind-id` salen los dos del mismo `title`, así que no pueden discrepar, y borrar una entrada rompe el `typecheck` de cada story que la referenciaba. El módulo aparte existe para romper el ciclo: hay pares de stories que se referencian mutuamente, y un módulo que no importa nada no puede formar un ciclo ESM.

  El `title` del `meta` sigue siendo un **literal** porque el indexador CSF lo exige (leerlo de la entrada falla el build con `unexpected dynamic title`). Que ese literal siga igual al de su entrada lo verifica la regla de ESLint `storybook-docs-refs`, que además rechaza un `kind-id` escrito a mano y un nombre de entrada de Storybook puesto como texto en `<strong>` o `<code>`.

  Una clase Angular **sin story propia** —un sub-componente, un skeleton, una directiva— no tiene entrada que la publique con nombre corto, así que la prosa la nombra por su clase (`CollectionTeaserCardSkeleton`) y la story la declara en un `export type DocsSymbols`: el import type-only rompe el `typecheck` si deja de existir. Para las clases de `src/app/` decoradas como componente, directiva, pipe o servicio la declaración es **obligatoria** —la regla marca la que la prosa nombra y la tupla no incluye—; un modelo o un tipo puede declararse igual, pero la regla no lo exige.

  Los `*.docs.ts` de `src/app/components/` se importan por el alias `@components/…`, salvo el de la propia story (`./…`); los de `src/app/pages/`, que no tienen alias, por ruta relativa.

### Estado de carga (skeleton) → story intercambiable (obligatoria)

Si el componente **renderiza un skeleton en su propia plantilla**, su story debe exponer ese estado de forma **intercambiable** — la obligación es de quien lo dibuja, no de quien solo pasa un `loading` hacia abajo: un control booleano (`loading` / "Cargando") que alterna entre el estado real y el skeleton **en el mismo slot**, para poder evaluar la transición y la alineación 1:1 (sobre todo el **alto**, que es el que produce jitter de layout). Es obligatoria para todo componente con estado de carga; su omisión es bloqueante en review (ver [`coding-agent-policies.md`](coding-agent-policies.md)).

```typescript
// Un control booleano `loading` alterna real↔skeleton en el mismo slot.
export const Estados: StoryObj<MiComponente & { loading: boolean }> = {
	decorators: [moduleMetadata({ imports: [MiComponenteSkeleton] })],
	argTypes: { loading: { control: 'boolean', name: 'Cargando' } },
	render: (args) => ({
		props: args,
		template: `
			@if (loading) {
				<cuentoneta-mi-componente-skeleton />
			} @else {
				<cuentoneta-mi-componente [data]="data" />
			}
		`,
	}),
	args: { loading: true /* …datos del estado real */ },
};
```

Si el componente **renderiza su propio skeleton** según un input (p. ej. cuando `data` está ausente), alcanza con una sola instancia y se evita el `@if`: `[data]="loading ? undefined : data"`.

---

## Checklist por tipo de cambio

- **Componente nuevo/modificado en `src/app/components/`** → spec con ATL (comportamiento) **siempre**; `*.stories.ts` salvo delegación total.
- **Componente que renderiza un skeleton en su plantilla** → además, story con **estado intercambiable** (switch real↔skeleton en el mismo slot).
- **Service/repository de backend** → spec funcional; si necesita aislar el repository, module mocking con el bloque `eslint-disable` + nota #1503.
- **Mocks/timers** → siempre desde `@test-utils`; `clearAllMocks()` en `beforeEach`.
- **Componente que usa `IntersectionObserver`** → `installIntersectionObserverStub()` en `beforeEach`; simular overflow con `markOutsideViewport` / `markInsideViewport`.
- **Directiva que mide su host** → `installResizeObserverStub()` en `beforeEach`; fijar medidas con `setMeasuredSize`, entregar el callback con `triggerResize()` y llamar a `detectChanges()`; afirmar la desconexión con `activeObserverCount()`.
- **Spec que afirma el estilo de HTML inyectado por `[innerHTML]`** → `installMarkdownLinksSheet()` en `beforeEach` y `toHaveStyle` sobre el nodo; ver [Estilos de una hoja global](#estilos-de-una-hoja-global).
- **Lógica Node pura de `cms/`** → spec propio con Vitest standalone (`pnpm sanity:test`); dobles escritos a mano (`Spy*`/`Stub*`/`Fake*`), sin `@test-utils`.
- **Migración de datos de Sanity (`cms/migrations/<slug>/`)** → `index.spec.ts` co-locado que ejercita `migrate.document`; corre con `pnpm sanity:test` dentro del gate `studio-build`; sin `@test-utils` (imports explícitos de `vitest`, igual que el resto de `cms/`) — ver [`sanity-migrations.md`](sanity-migrations.md).
- **Document type de Sanity (`cms/schemas/<tipo>.ts`)** → **sin spec**. Un test que afirma que un campo se declara con cierto tipo, o que otro no está, repite lo que el archivo de al lado dice literalmente. Lo que sí protege contra una regresión ya existe: `cms/schema.json` y `src/sanity/types.ts` están versionados, así que un cambio de forma aparece en el diff de los generados, y el gate `studio-build` compila el Studio.
