<div align="center" width="100%">
    <h2>La Cuentoneta</h2>
    <img width="33%" alt="" src=".github/assets/cuentoneta-logo.png">
</div>

---

# Bitácora de cambios (changelog)

Esta bitácora de cambios detalla los hitos principales en el desarrollo de La Cuentoneta, listando las características agregadas en cada una de las versiones del proyecto.

La lista de características futuras a implementar puede hallarse en la sección [issues](https://github.com/cuentoneta/cuentoneta/issues) del repositorio de Github del proyecto.

Los hitos futuros de desarrollo, en los cuales se detallan las funcionalidades a desarrollar y los cambios a implementar, pueden encontrarse en las secciones [milestones](https://github.com/cuentoneta/cuentoneta/milestones) y [projects](https://github.com/cuentoneta/cuentoneta/projects) del repositorio de Github del proyecto.

## Versión 2.12.1 (2026-12-24)

La versión 2.12.1 corrige lo que el cutover a Cloudflare Workers de la 2.12.0 dejó desalineado entre el repositorio y lo que se arregló a mano en producción, y ajusta las redirecciones de las URLs viejas de obras.

El primer cambio es el **cutover a Cloudflare**. El dataset `production` de Sanity es privado, al contrario de lo que suponía la 2.12.0, así que el Worker de producción necesita un token: `deploy.yml` sube en cada deploy de producción un token de solo lectura (`SANITY_READ_TOKEN`) y antes de buildear verifica que con él se lean autores, porque Sanity responde con cero documentos, y no con un error, ante un token ausente o inválido. Staging y los previews siguen sin token. `docs/CLOUDFLARE.md` incorpora las dos reglas de zona que hacen falta porque la caché de Workers no distingue host ni esquema —Always Use HTTPS y la redirección del dominio pelado a `www`—, completa el rollback, que antes de recrear los registros DNS exige quitar los custom domains del Worker, y endurece el checklist de verificación (#2744).

El segundo son las **redirecciones de `/story/`**, que pasan a trasladar siempre el slug tal cual a `/literary-work/`. Se quita la tabla de slugs renombrados: su entrada para la obra de Salinger terminaba en 404 después del cambio de slug, y las otras dos ya no tenían tráfico de búsqueda, así que salen también del sitemap temporal (#2751).

### Cambios completos

Ver el changelog completo en [2.12.1](https://github.com/cuentoneta/cuentoneta/releases/tag/2.12.1)

### Cambios

#### Hosting

- [#2744] - Sube un token de lectura de Sanity al Worker de producción y verifica que lea el dataset antes del deploy; documenta las reglas de zona, el rollback y el checklist del cutover en `docs/CLOUDFLARE.md` (#2745).

#### Rutas heredadas

- [#2751] - Quita la tabla de slugs renombrados de las redirecciones de `/story/` y retira del sitemap temporal las rutas que quedan sin destino (#2752).

#### Dependencias

- [#2733] - Actualiza `@analogjs/vitest-angular` a 3.0.0.
- [#2734] - Actualiza `actions/setup-node` a 7.2.0.

## Versión 2.12.0 (2026-12-13)

La versión 2.12.0 muda el sitio de Vercel a Cloudflare Workers. La app —el SSR de Angular y la API de Hono— sigue siendo una sola, ahora con dos puntos de entrada: Node para desarrollo, build y e2e, y Workers para staging, producción y un preview por cada PR. El despliegue deja la integración Git de Vercel y pasa a GitHub Actions con `wrangler`, y el código deja de depender de la plataforma (#316).

Donde existe una opción agnóstica, se usa esa: `APP_ENV` reemplaza las variables `VERCEL_*`, la caché de borde se pide con el header estándar `CDN-Cache-Control` (RFC 9213), la API se despacha en proceso —un Worker no puede pedirse algo a su propio dominio— y la redirección a `https://www` la hace la app. Lo nativo de Cloudflare que es obligatorio —`wrangler.jsonc`, la configuración `cloudflare` del build, el alias de `xhr2` y los previews— queda inventariado con su porqué en `docs/CLOUDFLARE.md`, junto con el orden de cutover. El Worker no lleva token de Sanity, porque los datasets que lee son públicos, y el endpoint de imágenes OG responde 500 en Workers; hoy ninguna página lo usa.

### Cambios completos

Ver el changelog completo en [2.12.0](https://github.com/cuentoneta/cuentoneta/releases/tag/2.12.0)

### Cambios

#### Hosting

- [#316] - Migra el despliegue de Vercel a Cloudflare Workers: pipeline HTTP compartido entre los entries de Node y de Workers, `deploy.yml` (`develop` → staging, `master` → producción), `preview.yml` (un preview por PR) y retiro de `vercel.json`, `api/index.mjs` y toda mención a Vercel (#2737).

## Versión 2.11.6 (2026-11-26)

La versión 2.11.6 redefine el vocabulario de dominio del proyecto a partir de un ejercicio de diseño del catálogo y, sobre él, recorta el catálogo de obras a lo que su página usa: la respuesta del API y el estado que el servidor transfiere al navegador bajan en torno a un 80 %, y el HTML de `/literary-work` cerca de un 68 % en brotli.

El primero es el **vocabulario de dominio**. Los contextos acotados pasan a ser cinco —Acervo, Catálogo, Selecciones, Lectura y Administración—, con un mapeo explícito de contexto a módulo y un glosario que define cada término sin darle dos significados a la misma palabra: el catálogo es el instrumento para localizar y acceder a lo publicado, cada entidad tiene en él una entrada, y el avance es la vista de las selecciones. Los homónimos fuera del dominio se renombran: la lista de tareas de `pnpm ops`, la documentación de Storybook y las referencias completas de `CLAUDE.md` (#2533).

El segundo es el **catálogo de obras**. `GET /api/literary-work` sirve el catálogo como `{ entries, total }`, con una entrada de obra que transporta solo lo que justifican sus criterios —slug, título, autores, tiempo de lectura y etiquetas—, ordenado por slug en Sanity y sin reordenar en el cliente; cualquier query param responde 400. Los avances de la página de autor y de las sugerencias de lectura pasan a `GET /api/literary-work/teasers?author=`, y el Studio reserva `teasers` como slug. Cada endpoint registra con su propia consecuencia la obra mal formada que descarta (#2503).

### Cambios completos

Ver el changelog completo en [2.11.6](https://github.com/cuentoneta/cuentoneta/releases/tag/2.11.6)

### Cambios

#### Vocabulario de dominio

- [#2533] - Redefine los contextos acotados y el lenguaje ubicuo en `DOMAIN_MODEL.md`, y renombra los homónimos de "catálogo" fuera del dominio.

#### Catálogo de obras

- [#2503] - Sirve los avances por autor en `GET /api/literary-work/teasers` (#2720), agrega la entrada de obra del catálogo y su lectura desde Sanity (#2721), y sirve el catálogo en `GET /api/literary-work` como `{ entries, total }`, consumido por `/literary-work` (#2722).

#### Dependencias

- [#2709] - Actualiza el grupo minor-and-patch (11 paquetes).
- [#2708] - Actualiza el grupo minor-and-patch del Studio (4 paquetes).

## Versión 2.11.5 (2026-11-20)

La versión 2.11.5 corrige defectos visuales de la lectura, vuelve a servir el catálogo de obras renderizado en el servidor, cierra dos huecos de seguridad y saca Nx del proyecto, que pasa a correr cada herramienta directo, sobre Angular 22.3 y pnpm 12.

El primero es la **lectura**. Los enlaces del texto Markdown pasan a subrayarse (#2632), las portadas de obras y colecciones cubren su caja sin dejar una franja gris cuando la imagen es más apaisada (#2633) y los títulos de sección de las obras vuelven a verse en negrita (#2634). En la página de colección, cada obra muestra su propia etiqueta en lugar de la de la colección (#2653), y las etiquetas en sus variantes suaves dejan de pasar a minúscula los nombres propios (#2640). Los títulos de las tarjetas de colección bajan a `h3`, un nivel por debajo del encabezado de su sección, en la home y en `/collection` (#2698).

El segundo es el **catálogo de obras**. Su listado superaba el límite de 1 MiB que `HttpClient` acepta en el render del servidor, y la página respondía 503: el extracto de cada obra queda acotado a 200 caracteres visibles, recortado sobre el HTML ya saneado (#2658, #2656). Los catálogos publican su `BreadcrumbList` aunque el listado esté vacío (#2393), y el panel de descripción de la colección se compara contra la descripción con enlaces en los e2e (#2657).

El tercero es la **seguridad**. El tooltip sanitiza su contenido antes de inyectarlo como HTML, para que pueda conectarse a texto no confiable (#2035). pnpm pasa a la versión 12, que dejó de leer la configuración en `.npmrc`: los settings se migran a `pnpm-workspace.yaml`, se podan los overrides que ya no cambiaban ninguna resolución y queda activa la regla que no instala versiones publicadas hace menos de 24 horas (#2597).

El cuarto es el **tooling**. El proyecto deja de usar Nx: el build, el dev server y el SSR corren con Angular CLI, y Vitest, Stylelint, Playwright, Storybook, ESLint y los scripts del Studio, cada uno directo; CI deja de invocar Nx y de cachear un directorio que no guardaba nada (#2673). Angular sube a 22.3, salen `webpack` y `@angular-devkit/build-angular`, y se activan `strictUnknownElements` y `strictNgTemplateTypes` (#2672). El sync de datasets fortalece las referencias que el import deja débiles con un ritmo que el API acepta (#2638), los modelos de configuración de UI salen del kernel compartido (#2522), y se retiran comentarios que citaban issues cerrados (#2445).

### Cambios completos

Ver el changelog completo en [2.11.5](https://github.com/cuentoneta/cuentoneta/releases/tag/2.11.5)

### Cambios

#### Lectura

- [#2632] - Subraya los enlaces del texto Markdown.
- [#2633] - Cubre el alto de las portadas de obras y colecciones sin dejar fondo gris.
- [#2634] - Pone en negrita los títulos de sección de la obra.
- [#2653] - Muestra en cada obra de la página de colección su propia etiqueta.
- [#2640] - Deja de pasar a minúscula los nombres propios en las variantes suaves de la etiqueta.
- [#2698] - Baja a `h3` el título de la tarjeta de colección y le da encabezado al listado de `/collection`.

#### Catálogo de obras

- [#2658] - Acota el extracto del teaser de obra a 200 caracteres visibles; resuelve el 503 del catálogo (#2656).
- [#2393] - Publica el `BreadcrumbList` de los catálogos aunque el listado esté vacío.
- [#2657] - Compara el panel de descripción de la colección contra la descripción con enlaces.

#### Seguridad

- [#2035] - Sanitiza el sink `innerHTML` de la directiva de tooltip.
- [#2597] - Actualiza pnpm a 12.21.0, migra la configuración a `pnpm-workspace.yaml` y poda los overrides sin efecto.
- [#2704] - Genera el environment en el build de Storybook y en CI sin depender del `postinstall`, que pnpm 12 saltea cuando el install no tiene nada que hacer.
- [#2705] - Genera el environment antes del build de la app, con la postura indexable en el job `e2e`.

#### Tooling

- [#2673] - Saca Nx del proyecto: build y dev server con Angular CLI (#2674), Vitest, Stylelint y Playwright directos (#2675), Storybook sin executor (#2676), ESLint sin presets de Nx (#2677), scripts del Studio sin Nx (#2678), CI sin Nx (#2679), dependencias y configuración (#2680) y documentación (#2681).
- [#2672] - Actualiza Angular a 22.3, retira `webpack` y `@angular-devkit/build-angular`, y activa los flags estrictos de plantillas.
- [#2638] - Fortalece con throttle las referencias débiles del sync de datasets.
- [#2522] - Saca del kernel los modelos de configuración de UI.
- [#2445] - Retira los comentarios que citaban issues cerrados.

#### Dependencias

- [#2631] - Actualiza el grupo minor-and-patch (51 paquetes).
- [#2643] - Actualiza el grupo minor-and-patch (35 paquetes).
- [#2701] - Actualiza el grupo minor-and-patch (15 paquetes).
- [#2630] - Actualiza el grupo minor-and-patch del Studio (10 paquetes).
- [#2690] - Actualiza el grupo minor-and-patch del Studio (6 paquetes).
- [#2642] - Actualiza el grupo minor-and-patch del Studio (4 paquetes).
- [#2530] - Actualiza `@googleapis/searchconsole` a 11.0.1.
- [#2531] - Actualiza `eslint-plugin-unicorn` a 77.0.0.
- [#2641] - Actualiza `pnpm/action-setup` a 6.1.1.

## Versión 2.11.4 (2026-10-17)

La versión 2.11.4 es un patch de mantenimiento con un cambio de cara a los buscadores: actualiza Sanity Studio a la v6, completa el catálogo de nacionalidades, deja que el compilador garantice los imports type-only y da a los perfiles de autor y a las obras una descripción e imagen propias.

El primero es **Sanity**. El Studio pasa a la v6 con su CLI 8 y retira los dos plugins sin mantenimiento que lo trababan: los años de nacimiento y fallecimiento de un autor dejan de ser un campo calculado y se derivan de la fecha completa en el API, y las obras vuelven al panel nativo (#2579). El catálogo de nacionalidades queda completo: cada bandera disponible en `public/flags` tiene su documento en Sanity (#2334).

El segundo es el **indexado**. Los perfiles de autor y las obras sirven una descripción derivada de su contenido en lugar de la plantilla común, y una imagen propia, en JPG y con URL absoluta, como `og:image` y `twitter:image`. Las páginas sin imagen usan una por defecto que también es absoluta y rasterizada, en vez del logo SVG relativo que Google no usa como miniatura (#2606).

El tercero es el **tooling**. `verbatimModuleSyntax` pasa a verificar los imports type-only en el compilador y no solo en el linter, y `consistent-type-imports` rige sobre todo el árbol TypeScript (#2324, #1679, #2325). Las directivas y los pipes pierden el sufijo de su tipo, con una regla de lint que lo mantiene (#2404). Los specs del corpus ya no sustituyen `@sanity/image-url` con `vi.mock`: el ACL recibe un resolver de imágenes inyectable (#2366). Los overrides de pnpm pasan a `pnpm-workspace.yaml`, que es donde pnpm 11 los lee, y se cubren los avisos de `pnpm audit` que tienen versión parchada (#2320). Queda fijada la política de Node 24 (#2321), y la prosa del catálogo de Storybook se realinea con los nombres de página vigentes (#2467).

### Cambios completos

Ver el changelog completo en [2.11.4](https://github.com/cuentoneta/cuentoneta/releases/tag/2.11.4)

### Cambios

#### Sanity

- [#2579] - Actualiza Sanity Studio a la v6 y retira los plugins `computed-field` y `bulk-actions-table`; el API deriva el año de la fecha completa.
- [#2334] - Completa el catálogo de nacionalidades con las banderas de `public/flags`.

#### Indexado

- [#2606] - Da a perfiles y obras una descripción derivada de su contenido y un `og:image` / `twitter:image` propio, absoluto y rasterizado.

#### Tooling

- [#2324] - Activa `verbatimModuleSyntax` en la app y el Studio, y suma `no-import-type-side-effects`.
- [#1679] - Extiende `consistent-type-imports` a todo el árbol TypeScript y migra los archivos que quedaban fuera.
- [#2325] - Cubre `cms/` y `scripts/` con `consistent-type-imports`.
- [#2404] - Quita el sufijo de tipo a directivas y pipes, y agrega la regla `class-name-without-type-suffix`.
- [#2366] - Inyecta un resolver de imágenes en el ACL y retira los `vi.mock` de los specs del corpus.
- [#2320] - Mueve los overrides de pnpm a `pnpm-workspace.yaml` y cubre los avisos de `pnpm audit` con versión parchada.
- [#2321] - Documenta y fija la política de Node 24 con piso en 24.18.

#### Documentación

- [#2467] - Realinea la prosa de cuatro stories del catálogo con las páginas vigentes.

#### Dependencias

- [#2576] - Actualiza el grupo minor-and-patch (25 paquetes).
- [#2589] - Actualiza `actions/setup-node` a 7.1.0.

## Versión 2.11.3 (2026-10-13)

La versión 2.11.3 es un patch de mantenimiento: actualiza el framework, aprovecha lo que trae Angular 22.2 para simplificar la carga de datos y endurecer las plantillas, y hace más rápido y confiable el flujo local de tests y de caché.

El primero es el **framework**. Angular pasa a 22.2 y Nx a 23.3, y la suite de tests adopta Vitest 5 con la versión de Analog que lo soporta (#2538). Satori sale de la línea 0.32, en la que estaba congelado, y pasa a 0.56, que ya funciona dentro del bundle ESM del servidor (#2458).

El segundo es lo que **Angular 22.2 permite simplificar**. El SSR ya espera los recursos que cargan por `HttpClient`, así que las páginas usan `rxResource` directo y se retiran los wrappers propios de bloqueo y su regla de lint; los Router resources se evaluaron y se descartaron (#2551). El build rechaza un evento de plantilla que ninguna directiva emite (#2552), lo que lee la plantilla pasa a ser `private` (#2554), y una tarea nueva resume el bundle inicial a partir de las estadísticas por plataforma (#2553).

El tercero es el **tooling local**. La suite de tests topea sus workers y compila archivo por archivo: corre en 14 s y un spec suelto arranca en 2 s, contra 7 s (#2508, #2509). La caché de Nx deja de dar falso verde cuando cambia el environment generado o un archivo del Studio, y los scripts locales vuelven a reusarla, incluido el lint (#2339, #2540).

### Cambios completos

Ver el changelog completo en [2.11.3](https://github.com/cuentoneta/cuentoneta/releases/tag/2.11.3)

### Cambios

#### Framework

- [#2538] - Actualiza Angular a 22.2, Nx a 23.3, Vitest a 5 y Analog a 2.8; el target `e2e` pasa al plugin inferido de Nx.
- [#2458] - Actualiza satori a 0.56, que embebe el WASM de HarfBuzz y funciona en el bundle ESM del servidor.

#### Angular 22.2

- [#2551] - Carga los datos de las páginas con `rxResource` y retira los wrappers de bloqueo del SSR y su regla de lint.
- [#2552] - Activa `strictUnclaimedEventNames`: el build rechaza un evento que ninguna directiva del elemento emite.
- [#2554] - Pasa a `private` los miembros que lee la plantilla, y una regla de lint lo mantiene.
- [#2553] - Agrega la tarea `bundle:stats`, que resume el bundle inicial del navegador.

#### Tooling

- [#2508] - Topea los workers de Vitest y documenta la salida para máquinas con poca memoria.
- [#2509] - Compila los tests archivo por archivo con `fastCompile` y documenta el flujo de iteración.
- [#2339] - Suma al hash de Nx el environment generado, que estaba gitignoreado.
- [#2540] - Cachea el lint, declara los inputs entre la app y el Studio, y reusa la caché en los scripts locales.
- [#2571] - Fija qué CLI de Sanity ejecutan los targets del Studio.

#### Dependencias

- [#2580] - Actualiza el grupo minor-and-patch del Studio (5 paquetes).

## Versión 2.11.2 (2026-10-13)

La versión 2.11.2 es un patch de dos frentes: las tareas periódicas de la plataforma dejan de depender del proveedor de hosting, y se resuelven cuatro problemas de indexado que el barrido del sitemap y Search Console dejaron a la vista después de 2.11.0.

El primero es de **operación**. La actualización de lo más leído y la generación semanal de landing pages dejan de ser endpoints que disparaba un cron de Vercel y pasan a correr como tareas de `pnpm ops` dentro de GitHub Actions, sin una ruta HTTP que proteger (#2281). La generación de landings se vuelve el primer paso de una cadena semanal que dispara después la sincronización de datasets, así que cada copia de `staging` ya lleva la landing de la semana que empieza (#2559). La respuesta de Clarity se valida en la frontera en vez de castearse, y una llamada rechazada muestra su status en lugar de un error de JSON vacío (#2378, #2556).

El segundo es de **indexado**. Una obra con slug en mayúsculas estaba en el sitemap y respondía 503: el Studio, el API y el sitemap pasan a validar el slug con la misma regla que el dominio, y un slug mal formado responde 404 (#2562). La portada deja de tener dos URLs que se apuntaban entre sí: `/` sirve la página y `/home` redirige con 301 (#2563). El `lastmod` de autores y colecciones deja de ser la fecha de creación del documento y pasa a reflejar su obra más reciente (#2560), y un sitemap temporal con las URLs viejas de obras y colecciones le pide a Google que procese las redirecciones de 2.11.0 (#2561).

Queda **un paso manual antes del deploy**: reescribir como rutas desde la raíz las URLs de campaña de la portada, que hoy son relativas a `/home` y que el código nuevo, con la portada en `/`, no puede resolver.

### Cambios completos

Ver el changelog completo en [2.11.2](https://github.com/cuentoneta/cuentoneta/releases/tag/2.11.2)

### Cambios

#### Operación

- [#2281] - Agenda la actualización de lo más leído y la generación semanal de landings en GitHub Actions, sin endpoints.
- [#2377] - Acota a 26 las semanas que puede generar una sola corrida del generador de landings.
- [#2559] - Encadena el sync de datasets a la generación semanal de landing pages.
- [#2378] - Valida en la frontera la respuesta de la API de métricas.
- [#2556] - Hace visible el status de Clarity cuando rechaza la llamada.

#### Indexado

- [#2562] - Alinea con el dominio la validación del slug en el Studio, el API y el sitemap; un slug mal formado responde 404.
- [#2563] - Sirve la portada en una sola URL: `/` responde 200 y `/home` redirige con 301.
- [#2560] - Publica en el sitemap un `lastmod` de autores y colecciones que refleja su obra más reciente.
- [#2561] - Publica un sitemap temporal con las URLs viejas de obras y colecciones.

#### Tooling

- [#2569] - Usa la versión instalada de `sanity` en los targets del CMS en vez de `pnpx`.
- [#2521] - Estabiliza el test de anidamiento profundo de `countWords`, que volvía no determinista la suite.
- [#2518] - Valida que toda tarea de `pnpm ops` figure en su referencia.
- [#2472] - Completa los imports de un ejemplo de `angular-components.md`.

#### Dependencias

- [#2543] - Actualiza el grupo minor-and-patch del Studio (4 paquetes).

## Versión 2.11.1 (2026-09-27)

La versión 2.11.1 es un patch posterior a la migración de 2.11.0, con cuatro frentes y ningún cambio de modelo de contenido.

El primero es de **indexado** y corrige un defecto que el release anterior dejó en producción: `/literary-work` se prerenderizaba con los datos del deploy previo, y durante días sirvió congelado su estado de error —con código 200 y sin enlaces— como si fuera contenido. El catálogo de obras y el índice de autores pasan a renderizarse por request, detrás de la misma caché de borde que el resto de las páginas SSR, y el barrido de cuerpos deja de dar por buena una página que sirve su error (#2502). El índice de autores, además, se vuelve indexable, con datos estructurados mínimos (#1727). Se suman la descripción de indexado de cada colección, que ahora sale de su propio texto (#2314), y los extractos de los resultados de búsqueda, que dejan afuera epígrafes y notas editoriales (#2208).

El segundo es de **rendimiento**. El contenido de la página de inicio tenía la ventana de caché de borde de la página de lectura, que sobrevivía a la rotación semanal, y ahora tiene una propia (#2367). El shell de la aplicación difiere el footer y acota las directivas de router (#2245), y el pipeline de Markdown sale del navegador al separar la aritmética del tiempo de lectura de su derivación desde el texto (#2244).

El tercero es de **operación**. Las tareas recurrentes del repositorio se reúnen detrás de un único punto de entrada, `pnpm ops`, que reemplaza a los alias de `package.json` (#2030). El backfill del tiempo de lectura corre a diario contra producción, así que las obras nuevas se materializan sin intervención manual (#2041). Y `cms/migrations/` queda vacío: las migraciones inaplicables se dan de baja y las remediaciones recurrentes pasan a tareas propias (#2438).

El cuarto es de **calidad del catálogo y del tooling**. La prosa de Storybook referencia componentes y enlaces como símbolos, así que una referencia rota falla en el type-check (#2398). La ubicación y el nombre de las clases de componente pasan a verificarse por lint (#2506). El corpus de mocks suma colecciones reales y medios reproducibles (#2333, #2364), y los gates estáticos cubren también `tools/`, donde viven las reglas propias de lint (#2492).

### Cambios completos

Ver el changelog completo en [2.11.1](https://github.com/cuentoneta/cuentoneta/releases/tag/2.11.1)

### Cambios

#### Indexado

- [#2502] - Renderiza por request el catálogo de obras y el índice de autores, que servían congelado el estado de error del prerender.
- [#1727] - Vuelve indexable y rastreable el índice de autores con structured data mínimo.
- [#2314] - Deriva la descripción de indexado de cada colección de su propio texto.
- [#2208] - Excluye epígrafes y nota editorial de los extractos de los resultados de búsqueda.
- [#2274] - Completa los textos de cara al usuario en «colección».

#### Rendimiento

- [#2367] - Da a la página de inicio una ventana de caché de borde propia, más corta que la rotación semanal.
- [#2245] - Aligera el shell difiriendo el footer y acotando las directivas de router.
- [#2244] - Saca el pipeline de Markdown del navegador partiendo el modelo de reading time.

#### Operación

- [#2030] - Agrupa las tareas recurrentes del repositorio detrás de `pnpm ops`.
- [#2041] - Agenda el backfill de reading time para que las obras nuevas se materialicen solas.
- [#2438] - Vacía `cms/migrations` dando de baja las inaplicables y moviendo a scripts las remediaciones recurrentes.

#### Design System y accesibilidad

- [#2348] - Unifica el despeje del encabezado fijo y el landmark `main` en el shell de la aplicación.
- [#2310] - Corrige el drawer que quedaba abierto si se cerraba en el mismo frame en que se abría.
- [#2296] - Corrige el valor del token `neutral-200`, que no coincidía con el del diseño.
- [#2139] - Renombra los componentes CardTeaser a TeaserCard.
- [#2514] - Alinea @ng-icons a 36.1.0 y tipa los nombres de ícono con `IconName`.

#### Catálogo de Storybook y corpus

- [#2398] - Verifica las referencias de la prosa de autodocs con el compilador.
- [#2506] - Verifica por lint la ubicación y el nombre de las clases de componente.
- [#2333] - Amplía el corpus de Onoff con colecciones reales y deduplica sus fixtures generadas.
- [#2364] - Reemplaza los medios falsos del corpus por audio generado y placeholders de embed.
- [#2387] - Extiende la restricción de imports del corpus a los agregadores.

#### Tooling

- [#2492] - Cubre `tools/` con los gates estáticos de type-check y lint.
- [#2297] - Activa `consistent-type-imports` y adecua el catálogo de Storybook.
- [#2031] - Adopta la regla `prefer-smaller-scope` de eslint-plugin-unicorn.
- [#2464] - Corrige el timeout del spec de la restricción de imports del corpus.
- [#2370] - Colapsa en las reviews los archivos autogenerados de Sanity.

#### Build y dependencias

- [#2450] - Acota satori a la línea 0.32, que rompía la extracción de rutas del build.
- [#2460] - Congela satori y typescript en Dependabot.
- [#2429] - Actualiza el grupo minor-and-patch de la aplicación (33 paquetes).
- [#2461] - Actualiza el grupo minor-and-patch de la aplicación (37 paquetes).
- [#2484] - Actualiza el grupo minor-and-patch de la aplicación (46 paquetes).
- [#2479] - Actualiza @ng-icons/core de 35.1.0 a 36.0.0.
- [#2476] - Actualiza vitest de 4.1.11 a 5.0.0 en el Studio.
- [#2448] - Actualiza el grupo minor-and-patch del Studio (7 paquetes).
- [#2504] - Actualiza el grupo minor-and-patch del Studio (10 paquetes).
- [#2354] - Actualiza @sanity/vision a 5.31.2 en el Studio.
- [#2355] - Actualiza sanity a 5.31.2 en el Studio.
- [#2474] - Actualiza pnpm/action-setup a 6.1.0 en CI.

#### Documentación

- [#2237] - Versiona la imagen de cabecera de la documentación, que apuntaba al repositorio previo a la organización.
- [#2105] - Agrega el badge de Appgentina.

## Versión 2.11.0 (2026-08-31)

La versión 2.11.0 es la más grande del proyecto hasta hoy y tiene un solo objetivo: **la plataforma deja de tener dos modelos de contenido y se queda con uno**. `LiteraryWork` y `Collection` dejan de convivir con `Story` y `Storylist` —que se retiran del frontend, del backend, del Studio y del dataset— y pasan a ser, simplemente, el dominio.

El criterio de salida no era escribir el mundo nuevo sino **apagar el viejo sin perder lo indexado**, y esa restricción ordenó todo el hito. Las páginas nuevas se construyeron primero, cada una con su indexabilidad verificada contra el HTML que sirve el servidor; recién después se retiraron las viejas, con sus redirecciones 301 y el sitemap reapuntado en el mismo tren de release. La ruta de lectura se mudó de `/read/:slug` a **`/literary-work/:slug`** antes de ese merge y no después: `/read` nunca estuvo indexada, así que las 613 URLs de cuento que producción anunciaba saltan **una sola vez** a su destino definitivo en lugar de encadenar dos redirecciones.

**Cuatro páginas pasaron a V3.** La de lectura, con su selector de formatos multimedia y sus sugerencias por autor o por colección (#1471). La de colección y su catálogo filtrable por facetas (#1472). La de autor, con su columna de perfil, su biografía en panel deslizable y su listado de obras (#2396). Y la de inicio, con encabezado propio, secciones con bajada y acción, y —lo que más importa para el indexado— **los cuatro mazos servidos en el HTML del servidor**, sin marcadores de esqueleto (#1508). La home suma además el bloque de autores destacados (#1568).

Buena parte del trabajo fue **medir el dataset en vez de suponerlo**, y ahí aparecieron defectos que ninguna review de código habría encontrado: 27 obras publicadas respondían 503 porque su fecha de publicación no traía hora (#2423), dos obras compartían el mismo slug (#2421), y dos cuentos indexados tenían el slug cruzado respecto de su obra, así que la redirección los mandaba al lugar equivocado (#2424). Los tres se corrigieron sobre producción antes de este release.

Sobre el final, un **spike de consumo de ancho de banda** agotó más de un cuarto de la cuota mensual de Sanity en dos días. La causa de base era anterior al hito —el sitio servía los originales del CDN, 11,3 MB de imágenes solo en la página de inicio—, pero dos decisiones correctas de esta versión le sacaron el amortiguador: la home dejó de diferir sus mazos y dos superficies pasaron a indexables. Se contuvo en cuatro frentes, con la transformación de imágenes entrando por un `IMAGE_LOADER`, porque el ancho al que una imagen se pinta es un dato de la pantalla y no del backend (#2431, #2432).

Queda **un paso manual después del deploy**: la purga de los 708 cuentos y las 36 listas que siguen en el dataset como contenido invisible. No puede correr antes, porque la versión que hoy está en producción todavía lee los campos que esa purga desreferencia.

### Cambios completos

Ver el changelog completo en [2.11.0](https://github.com/cuentoneta/cuentoneta/releases/tag/2.11.0)

### Cambios

#### Retiro de Story y Storylist

- [#2266] - La landing sirve Collection y LiteraryWork desde el backend.
- [#2267] - La home renderiza las obras destacadas con los teasers de LiteraryWork.
- [#2287] - Traslada el listado de obras de /story a /literary-work.
- [#2184] - Da de baja Storylist en el frontend y borra los componentes descartables.
- [#2268] - Retira StoryComponent y la ruta /story/:slug.
- [#2269] - Retira StorylistComponent y la ruta /storylist/:slug.
- [#2270] - Reapunta el indexado a las rutas nuevas con redirecciones 301 desde las viejas.
- [#2425] - Sirve la página de lectura en /literary-work/:slug en lugar de /read/:slug.
- [#2271] - Da de baja los schemas story y storylist del Studio y sus módulos de backend.
- [#2282] - Aporta las migraciones y el runbook para purgar del dataset los documentos retirados.
- [#2363] - Refunda el lenguaje de dominio: elimina las migraciones de la transición y el relato de reemplazo.

#### Página de lectura

- [#2258] - Ofrece y monta los formatos multimedia de una obra.
- [#2283] - Ensambla la página de lectura V3 sobre el walking skeleton.
- [#2284] - Reviste las sugerencias de lectura en V3 y resuelve su acceso a la colección o al autor.
- [#2285] - Cubre en Storybook sus variantes con selector de obra del corpus.
- [#2036] - Integra ReadingSuggestions con los endpoints de LiteraryWork.
- [#2037] - Quita el adapter temporal Story→LiteraryWork de ReadingSuggestions.
- [#1855] - SEO/AEO de la página de lectura: canónica, meta tags y JSON-LD.
- [#1080] - Tests de la página de lectura: e2e con Playwright y unitarios.
- [#2419] - Afirma que la página enlaza al perfil del autor una sola vez.

#### Colecciones

- [#1834] - Directiva reutilizable de detección de overflow vertical.
- [#1836] - CollectionInfoPanel, que unifica portada, título, etiqueta y descripción.
- [#1837] - Componente de portada de colección que resuelve sus dos formas de imagery.
- [#1833] - CollectionPage con su ruta /collection/:slug y sus estados.
- [#1835] - Descripción de la colección con recorte, "Leer más" y panel deslizable.
- [#1838] - Directivas de meta tags y datos estructurados de CollectionPage.
- [#1840] - Test e2e del flujo de CollectionPage.
- [#2288] - Crea el listado de colecciones en /collection y retira /storylist.
- [#1841] - Alinea el modelo Collection con el rename Story → LiteraryWork.
- [#2286] - Recorta el extracto de las obras al primer párrafo de su primera sección en la query.
- [#2097] - Da entrada de catálogo a CollectionTeasersDeck.

#### Página de autor

- [#2396] - Página de autor V3: perfil, listado de obras y salida del mundo Story.

#### Página de inicio y autores destacados

- [#1508] - Página de inicio V3: hero, encabezados de sección y render server-side de los mazos.
- [#1570] - Declara los autores destacados en el documento de página de inicio, con su query y su contrato de dominio.
- [#1571] - Componente HighlightedAuthors en la home.

#### Design System

- [#2255] - Separa apariencia, geometría y estado en los ejes de Button.
- [#2256] - Crea un ButtonGroup de opciones excluyentes que emite el id elegido.
- [#2257] - Extrae el catálogo de widgets multimedia fuera del despachador.
- [#1811] - Componente Divider del Design System V3.
- [#2304] - Quita el nombre accesible de las barras de carga, que se repetía en cada una.
- [#2420] - Retira Tabs y Tab, que no tienen consumidor de producción.

#### Dominio y Portable Text

- [#2029] - Separa la vista de multimedia de teaser de la completa en el dominio.
- [#2049] - Cierra el epic de migración del contenido editorial a Markdown, cuyas conversiones shippearon en 2.9.0 y 2.10.0.
- [#2055] - Elimina la infraestructura de Portable Text del repositorio.

#### Datos de producción

- [#2423] - Corrige las obras publicadas que respondían 503 por tener la fecha de publicación sin hora.
- [#2421] - Resuelve las dos obras publicadas que compartían el slug el-taco-de-ebano.
- [#2424] - Corrige los dos cuentos indexados con el slug cruzado respecto de su obra.

#### Rendimiento y consumo

- [#2431] - Contiene el consumo de ancho de banda de Sanity en producción, CI y sincronización de datasets.
- [#2432] - Ajusta los tamaños de portada que se piden al CDN.

#### Tooling y documentación

- [#2394] - Reduce el costo por edición y por turno del flujo de Claude Code.
- [#2332] - Carga la doctrina de comentarios al escribir código y la audita en la review.
- [#2373] - Retira el bloque de tests deshabilitado del spec de la página de inicio.
- [#2236] - Quita los residuos de Jest de la configuración de TypeScript.
- [#1790] - Adopta las utilidades de tiempo de Vitest y TestBed.getLastFixture().
- [#1873] - Realinea la documentación y los ejemplos del corpus alrededor de LiteraryWork.

## Versión 2.10.3 (2026-08-19)

La versión 2.10.3 es un patch de un solo frente: pone al día las dependencias que Dependabot dejó acumuladas mientras 2.10.2 estaba cerrado. No trae cambios de producto, y por eso su verificación no pregunta si algo nuevo funciona sino si todo lo anterior sigue funcionando.

Lo que manda el riesgo son los **dos saltos mayores de Sanity**, que comparten línea de versión y se evaluaron como par: `@sanity/client` 7.25.0 → 8.0.0 en la aplicación (#2250) y `@sanity/cli` 7.18.0 → 8.0.0 en el Studio (#2247). El del CLI es el que más se siente en el release: el deploy del Studio deja de ser un paso desatendido y pasa a ser la primera ejecución real con la línea 8. El tercer mayor previsto para el hito, `@sanity/ui` 4.0.3, **no entra**: rompe el type-check del Studio y se difiere a 2.11.0 con su propio issue.

El resto es puesta al día sin cambio de mayor: el grupo `minor-and-patch` de la aplicación con 44 paquetes —Angular 22.1.2, Storybook 10.5.8, Hono 4.13.2, Vite 8.2.1 y typescript-eslint 8.67.0 entre ellos (#2249)—, el del Studio con 4 (#2246), y la familia `@ng-icons` —core, font-awesome y simple-icons— de 34.0.0 a 35.0.1, que se mueve en lockstep y por eso viajó junta (#2275).

Cierra una corrección de tooling detectada en el camino: Prettier reformateaba los lockfiles en cada corrida y su configuración declaraba una opción que ya no existe (#2277).

### Cambios completos

Ver el changelog completo en [2.10.3](https://github.com/cuentoneta/cuentoneta/releases/tag/2.10.3)

### Cambios

#### Sanity (saltos mayores)

- [#2250] - Actualiza @sanity/client de 7.25.0 a 8.0.0 en la aplicación.
- [#2247] - Actualiza @sanity/cli de 7.18.0 a 8.0.0 en el Studio.

#### Dependencias

- [#2249] - Actualiza el grupo minor-and-patch de la aplicación (44 paquetes).
- [#2246] - Actualiza el grupo minor-and-patch del Studio (4 paquetes).
- [#2275] - Actualiza @ng-icons a 35.0.1 en la aplicación.

#### Tooling

- [#2277] - Excluye los lockfiles del formateo de Prettier y quita una opción inexistente.

## Versión 2.10.2 (2026-08-19)

La versión 2.10.2 es un patch de cinco frentes, todos de alcance cerrado.

El primero nace del smoke post-deploy y es el más grave: **37 páginas indexables servían un cuerpo vacío**. El constructor del schema de Persona leía la URL de un recurso que no la tenía, lanzaba, y como corre en una directiva declarada como `hostDirective` de la página, la excepción se llevaba puesto el render entero — la ficha del autor y todas sus obras salían con `<main>` vacío en SSR (#2218). Se lo aborda en sus tres capas: el defecto de render con su invariante en la frontera del ACL, la validación en el Studio que impide volver a cargar un recurso sin enlace junto con el saneamiento de los 217 documentos que ya lo tenían (#2219), y la detección, porque el smoke muestrea al azar y por eso no puede encontrar una página vacía de forma confiable — ahora un barrido recorre el sitemap entero (#2220).

El segundo afina el **diagnóstico semanal de indexado**, recién puesto en marcha. Su reporte contaba como movimiento un par de estados que oscila entre corridas —"Discovered" y "URL is unknown to Google" caen los dos en "nunca rastreada", así que el parpadeo se leía como cambio real y enterraba el caso que importa entre veintitantos que no lo eran (#2225)—. Y el resumen había que acordarse de ir a buscarlo a la pestaña de la corrida: ahora el job mantiene una **bitácora**, un issue al que cada corrida con movimiento le agrega un comentario, y ninguna semana sin novedad lo ensucia (#2230).

El tercero ataca el **peso inicial de la aplicación**, que la adopción del decorador `@Service` dejó al descubierto (#1784): se quitaron los providers muertos y redundantes de la configuración (#2226), los DTO del frontend migraron a `zod/mini` —la librería completa era cerca de la mitad del arranque, y viajaba por dos providers eager (#2227)—, y los proveedores de API cuyos consumidores viven detrás de rutas lazy dejaron de cargarse por adelantado (#2228).

El cuarto corrige una **trampa de foco**: la barra de navegación oculta al hacer scroll seguía siendo tabulable y clickeable, porque el estado oculto solo la volvía transparente y colapsaba su alto sin recortar (#2232).

El quinto es de **datos y documentación**. Un barrido nuevo cuenta los documentos que incumplen un campo que el schema declara requerido, derivándolo de la misma fuente que consume el typegen, y mantiene su propio issue de seguimiento (#2233). Y dos correcciones detectadas durante el release anterior: la guía de desarrollo todavía nombraba Jest como framework de tests unitarios (#2221), y el procedimiento de una migración omitía un flag que el CLI exige (#2222).

### Cambios completos

Ver el changelog completo en [2.10.2](https://github.com/cuentoneta/cuentoneta/releases/tag/2.10.2)

### Cambios

#### Cuerpo servido e indexado

- [#2218] - Resiste en la frontera el recurso de autor sin URL que vaciaba la ficha y sus obras.
- [#2219] - Exige URL en los recursos y sanea los 217 documentos que no la tienen.
- [#2220] - Detecta páginas con cuerpo vacío en todo el sitemap, sin depender del muestreo.

#### Diagnóstico semanal de indexado

- [#2225] - Deja de contar como movimiento la oscilación entre Discovered y unknown to Google.
- [#2230] - Lleva el diagnóstico semanal a una bitácora que avisa solo cuando hay movimiento.

#### Peso inicial de la aplicación

- [#1784] - Adopta el decorador @Service como convención para los services singleton.
- [#2226] - Aligera el bundle inicial quitando providers innecesarios de app.config.ts.
- [#2227] - Migra los DTO del frontend a zod/mini para sacar la librería completa del bundle.
- [#2228] - Lazifica los proveedores de API cuyos consumidores viven en rutas lazy.

#### Accesibilidad

- [#2232] - Recorta la barra de navegación oculta para que deje de ser enfocable y clickeable.

#### Datos y documentación

- [#2233] - Audita los campos requeridos cuyo dato persistido no los cumple.
- [#2221] - Corrige la documentación que todavía nombraba a Jest como framework de tests.
- [#2222] - Suma a los comandos de migración documentados el flag que el CLI exige.

## Versión 2.10.1 (2026-08-15)

La versión 2.10.1 es un patch de dos frentes: el trabajo derivado del diagnóstico de indexado hecho con la URL Inspection API, y la primera pasada de acabado sobre la página de lectura.

El frente de **indexado** arranca por la señal que el sitio le da al crawler. El `lastmod` del sitemap derivaba de `_updatedAt`, así que cualquier escritura operativa —un sync de datasets, una migración— aplanaba la señal y anunciaba que todo el corpus había cambiado el mismo día; ahora deriva de una fecha de origen, y cada entrada respeta además la secuencia de elementos que exige el esquema de sitemaps.org (#2122). El smoke post-deploy pasa a chequear el documento del sitemap y no solo las páginas (#2196). Y la herramienta con la que se midió todo esto deja de ser un script local: se versiona (#2123), reintenta con backoff los errores transitorios de la API y reporta lo que costaron (#2125), y queda agendada semanalmente con su serie versionada en una rama de datos, para que el estado de indexado se lea como una serie y no como una foto (#2126).

El segundo frente es la **página de lectura**. El cuerpo de las obras deja de renderizar como un bloque plano y estrena hoja de prosa propia, con ritmo y cita distinguible (#2200), y el epígrafe y la nota editorial pasan a delegarse en el bloque del Design System (#2209). En el mismo movimiento se corrigen dos defectos que había dejado la migración a Markdown: el pipeline descartaba los saltos de línea simples y servía aplanada toda la poesía del sitio (#2211), y los pasajes que el original cargaba de sentido centrándolos —dos avisos impresos, una firma, un encabezado de parte— recuperan semántica como cita, énfasis y párrafos separados (#2130). Aparte, el hero dejaba de respetar la barra de navegación al hacer scroll (#2202); el arreglo puntual se generalizó en una escala de apilamiento del Design System, verificable por lint en TypeScript, plantillas y hojas de estilo (#2207).

Del lado del **Studio y del flujo de trabajo**, la búsqueda de Obra literaria se acota a los campos de primer nivel, para que el título pese más que una coincidencia en el cuerpo (#2205). El checklist de release incorpora la actualización de la descripción del milestone (#2112) y la clasificación de cada migración según su acoplamiento al código, que es lo que determina si corre antes o después del deploy (#2191). Y la story de `HeaderComponent` vuelve a renderizar, con el router en el preview de Storybook (#2182).

### Cambios completos

Ver el changelog completo en [2.10.1](https://github.com/cuentoneta/cuentoneta/releases/tag/2.10.1)

### Cambios

#### Indexado

- [#2122] - Corrige la señal de lastmod del sitemap y el orden de sus elementos.
- [#2196] - Chequea el documento del sitemap en el smoke de indexado.
- [#2123] - Versiona la herramienta de medición de indexado contra la URL Inspection API.
- [#2125] - Reintenta con backoff los errores transitorios de la URL Inspection API.
- [#2126] - Agenda un diagnóstico semanal de indexado con historial versionado.

#### Página de lectura

- [#2200] - Estila el cuerpo de las obras en la página de lectura.
- [#2209] - Delega el epígrafe y la nota editorial en EditorialNote.
- [#2211] - Preserva los saltos de línea simples en el pipeline de Markdown.
- [#2130] - Reexpresa en Markdown semántico los pasajes que el original centraba.
- [#2202] - Confina el apilamiento del hero para que no se dibuje sobre la barra de navegación.
- [#2207] - Fija una escala de z-index verificable para el Design System.

#### Studio y flujo de trabajo

- [#2205] - Acota la búsqueda de Obra literaria a los campos de primer nivel.
- [#2112] - Suma la descripción del milestone al checklist de release.
- [#2191] - Fija cuándo corre una migración según su acoplamiento al código.
- [#2182] - Restaura el renderizado de la story de HeaderComponent.

## Versión 2.10.0 (2026-08-13)

La versión 2.10.0 es la más grande de la serie 2.x, y tiene un solo hilo conductor: **el modelo de dominio nuevo deja de ser un plan y pasa a existir de punta a punta**, con el contenido real traspasado en los tres datasets.

`Collection` nace completa —modelo, GROQ, repository con su ACL, services con errores tipados, controller con validación y provider— y estrena document type propio en el Studio (#1828, #1829, #1830, #1831, #1832, #2137). No es `Storylist` renombrada: nace en paralelo, con la forma correcta desde el principio —sin pestañas, la descripción en Markdown y agregando obras literarias en vez de historias— porque Sanity no admite patchear el tipo de un documento y, si de todos modos hay que crear documentos nuevos, conviene crearlos ya bien. El contenido cargado se traspasa con migraciones idempotentes y reversibles, que preservan la integridad referencial del origen en vez de sintetizarla (#2053).

En paralelo avanza la **salida de Portable Text**. El corpus de cuentos migra a obras literarias en Markdown, publicadas y en borrador (#2128, #2133), la biografía de autor deja el formato viejo (#2051) y dos campos renombran su nombre de wire (#2066). El corte que faltaba —eliminar la infraestructura de Portable Text— queda para cuando `story` y `storylist` se den de baja como document types, que es su precondición real.

El tercer frente es de **verificación**. El corpus de mocks de Onoff deja de escribirse a mano y pasa a **generarse evaluando las queries GROQ reales con `groq-js`** sobre documentos curados (#2155), con un gate de frescura que corta si el generado y su fuente divergen. Alrededor de eso se ordena el corpus entero: capa de documentos (#2143), carpetas por entidad (#2149, #2150), referencias de imagen puenteadas a assets locales (#2159), campañas derivadas de su propia capa (#2160) y el cruce del dominio contra el ACL sobre el raw (#2158, #2171). El resultado es que un cambio de mapeo ya no puede pasar desapercibido porque el mock y el código se movieron juntos.

Del lado de **herramientas**, Angular sube a 22.1.1 y Nx a 23.1.1 (#2142). Rolldown pasa a ser el optimizador por defecto y recorta el bundle inicial un 23,6 % en crudo y un 29,9 % en transferencia; en el mismo movimiento el build y el dev server salen del envoltorio deprecado de la era webpack. Se incorporan las skills de estilo y auditoría de comentarios (#2164), se corre la primera auditoría sobre el código existente (#2170) y `scripts/` entra bajo los mismos controles de lint y de citas de issues que `src/` (#2169).

### Cambios completos

Ver el changelog completo en [2.10.0](https://github.com/cuentoneta/cuentoneta/releases/tag/2.10.0)

### Cambios

#### Dominio Collection

- [#1828] - Crea el modelo de dominio Collection, rename-friendly hacia LiteraryWork.
- [#1829] - Suma la query GROQ y el repository de Collection con su ACL.
- [#1830] - Suma los services de lectura de Collection con errores tipados.
- [#1831] - Suma el controller Hono de GET /collection/:slug con validación zod.
- [#1832] - Suma el provider CollectionApi con su interfaz, implementación HTTP y doble.
- [#2137] - Crea el document type Collection en el Studio.
- [#2053] - Traspasa el contenido de Storylist a Collection en los tres datasets.
- [#2141] - Migra el input de CollectionTeaserCard al tipo de dominio Collection.

#### Salida de Portable Text

- [#2128] - Migra el contenido de Story a LiteraryWork en Markdown.
- [#2133] - Migra los cuentos en borrador a obras en borrador.
- [#2051] - Migra la biografía de autor de blockContent a Markdown.
- [#2066] - Renombra shortDescription a description en resourceType y tag.

#### Corpus y verificación

- [#2155] - Genera las fixtures raw del corpus evaluando las queries reales con groq-js.
- [#2143] - Suma la capa de documentos al corpus de Onoff.
- [#2149] - Agrupa el corpus de mocks de Onoff en carpetas por entidad.
- [#2150] - Renombra la fixture cruda de storylist, que ocupaba el nombre de Collection.
- [#2158] - Cruza el corpus de dominio contra el mapeo del ACL sobre el raw.
- [#2159] - Puentea las referencias de imagen del corpus a los assets locales.
- [#2160] - Genera el raw de las campañas de contenido desde su capa de documentos.
- [#2171] - Consume la fixture generada de landing page en el spec del mapper.
- [#2175] - Agrupa el generador del corpus en su carpeta y documenta por qué está partido.

#### Tooling

- [#2142] - Actualiza Angular a 22.1.1 y Nx a 23.1.1, con Rolldown por defecto.
- [#2164] - Incorpora las skills aposd-comments-style y aposd-comment-audit al proyecto.
- [#2170] - Audita los comentarios existentes de src/ y cms/.
- [#2169] - Trae scripts/ bajo los mismos controles de lint y de citas de issues que src/.
- [#2172] - Codifica el criterio de no declarar cantidades en los comentarios.

#### Interfaz

- [#2084] - Da de baja BioSummaryCard y el pie de la página de obra.
- [#2180] - Restaura el renderizado del carousel en Storybook y su fidelidad responsive.
- [#2148] - Corrige el rojo de e2e que dejaba el sync nocturno de datasets al revertir la biografía de autor.

## Versión 2.9.2 (2026-08-04)

La versión 2.9.2 es un patch de dos frentes independientes.

El primero es de **indexado**: `/story` y `/authors` concentran 613 y 325 enlaces internos y ninguna página del sitio las enlazaba —solo se llegaba escribiendo la URL a mano, tanto una persona como un crawler—, así que pasan a formar parte de la navegación principal (#2114). En el mismo movimiento se expone toda la navegación al árbol de accesibilidad —la entrada `Inicio` estaba visible pero con `aria-hidden`, y el logo no anunciaba su destino—, se rediseña el índice de autores con el mismo formato que el listado de obras y se corrige su orden alfabético, que comparaba por punto de código y mandaba al final a todo nombre con acento.

El segundo es de **tooling**: el target de tests usaba el ejecutor `@nx/vitest:test`, deprecado y removido en Nx v24, lo que bloqueaba esa actualización; migra al plugin inferido `@nx/vitest` (#2115). Se suma la instalación de `@vitest/ui` —el script `test:ui` estaba publicado pero roto— y la limpieza de los últimos rastros de Jest y Cypress de la configuración de Nx.

### Cambios completos

Ver el changelog completo en [2.9.2](https://github.com/cuentoneta/cuentoneta/releases/tag/2.9.2)

### Cambios

#### Indexado

- [#2114] - Enlaza el catálogo de cuentos y autores desde la navegación principal.

#### Tooling

- [#2115] - Migra el target de tests al plugin inferido de Nx y elimina el ejecutor deprecado.

## Versión 2.9.1 (2026-08-04)

La versión 2.9.1 no cambia nada de lo que ve quien lee el sitio: es una versión de **tooling y flujos de trabajo**, y su tema es el tiempo que tarda el ciclo de desarrollo en dar señal. La corrida de integración continua deja de esperar a que termine la review y pasa a solaparse con ella mediante un **PR en borrador** (#2102), y el propio pipeline se reescribe para que los gates arranquen en paralelo desde el primer segundo, sin el job intermedio que empaquetaba y distribuía el workspace entre ellos (#2103).

En el mismo movimiento se cierran los **puntos ciegos de la verificación**. El Studio de Sanity entra a los gates de lint y typecheck (#2092) y estrena infraestructura de tests propia con Vitest standalone (#1760), con lo que `cms/` deja de ser código que solo se comprobaba al buildear. Se suma un gate nuevo —los required status checks de `develop` pasan de diez a once— que rechaza los mensajes de commit y los cuerpos de PR que citan identificadores de hallazgo de review, con un hook local que lo ataja antes de llegar a la nube (#2091).

Cierran la versión tres precisiones de convención: la configuración de componentes y servicios pasa a exigirse como campo de instancia y no como constante de módulo, ahora con una regla que la hace verificable (#2028); la exigencia de story por componente admite la cadena de delegación de los despachadores (#2062); y las menciones a issues en el repositorio ganan dos vías nuevas — un TODO puede citar el issue que lo destraba (#2064) y un job programado avisa cuando un issue citado en el código o en la documentación ya cerró (#2063).

### Cambios completos

Ver el changelog completo en [2.9.1](https://github.com/cuentoneta/cuentoneta/releases/tag/2.9.1)

### Cambios

#### Velocidad del ciclo de desarrollo

- [#2102] - Solapa la corrida de CI con la review mediante un PR en borrador y acota los gates locales por tier.
- [#2103] - Comprime el loop de la sesión, agrega el barrido de worktrees y elimina el job `setup` de CI.

#### Cobertura de verificación

- [#2092] - Cubre `cms/` con los gates de lint y typecheck.
- [#1760] - Suma infraestructura de tests (Vitest standalone) para la lógica runtime del Studio.
- [#2091] - Verifica que los mensajes de commit y los cuerpos de PR no citen identificadores de hallazgo de review.

#### Convenciones de código y de agentes

- [#2028] - Exige la config de componentes y servicios como campo de instancia, con regla que lo verifica.
- [#2062] - Admite la cadena de delegación en la exigencia de story por componente.
- [#2064] - Permite que un TODO cite el issue que lo destraba en comentarios de código.
- [#2063] - Agrega el job programado que avisa cuando un issue citado en el repo ya cerró.

## Versión 2.9.0 (2026-08-03)

La versión 2.9.0 es el release donde **`LiteraryWork` deja de ser un spike y pasa a ser una entidad viva**. Se levanta la arquitectura de referencia de contenido (#1852) y sobre ella un walking skeleton end-to-end de la vista de lectura `/read` (#1853), con el cuerpo de la obra en **Markdown servido como HTML saneado** por un pipeline compartido, caché de borde con `stale-while-revalidate` (#1856) y una pasada transversal de hardening de XSS, paridad y fallback (#1857). El corpus de mocks de Onoff se unifica bajo el kernel y pasa a ser el test-data único, retirando los stable slugs de prueba (#1981, #2006, #1653), con selectores por capacidad en vez de azar (#2008) y el mapper del ACL extraído como slice propio (#1985). Llegan la **nota editorial** a lo largo del stack (#2011, #2012, #2021) y el **reading time persistido** por sección, con su unidad compartida de cómputo y su script de backfill (#1953, #1982, #1959). `/read/:slug` queda en `noindex` temporal hasta que se decida su indexación (#2040).

El epic **#2049 saca `blockContent` del modelo de contenido**: migran las descripciones de los recursos multimedia a Markdown (#2027) y se eliminan del wire y del schema las de `contentCampaign` (#2052), `tag` (#2050) y `resourceType` (#2046), más los íconos de `tag` (#2071) y `resourceType` (#2069). Con eso sale del Studio el plugin de íconos (#2072), se sanea el mapa local que traducía slugs a íconos (#2073) y se purgan del dataset las propiedades que quedaron huérfanas (#2068).

En la **página de obra**, el rail lateral de navegación se reemplaza por una tríada de **sugerencias de lectura** al pie (#2038), que se resuelve en el cliente de forma diferida y muestra el extracto de cada obra sugerida (#2082). Al pasar el bloque a las proyecciones de teaser —que ya transportan el cuerpo recortado del que sale el extracto—, las vistas de navegación de `Story` y `Storylist` quedan sin ningún consumidor y se eliminan de punta a punta: sus dos endpoints, services, repositories, queries GROQ, el mapper exclusivo del ACL, los schemas de validación, los tipos generados y sus definiciones de Bruno.

En **arquitectura y tooling**, el kernel compartido (`@models`, `@utils`, `@sanity-types`, `@mocks`) se promueve a top-level (#1992) y sus imports se unifican en los subproyectos (#1996, #1792); el runtime pasa a **Node 24** (#1993, #2033), Storybook migra de Webpack a **Vite** (#1972), se elimina Nx Cloud del workspace (#1940) y la resolución de los `paths` del tsconfig pasa a la opción nativa de Vite, retirando `vite-tsconfig-paths` (#2061). Los building blocks del Design System V3 se renombran de `Story` a `LiteraryWork` (#1903, #1904).

Los **flujos de Claude Code** reciben una pasada larga: `issue-workflow` gana worktrees aislados (#1942), PRs apilados (#1913), artefactos por issue y reanudación (#1912), pausas con decisión explícita (#1916) y una decena de precisiones operativas (#1908–#1921); y se endurecen las reglas sobre menciones a issues en la documentación de agentes (#1948, #1955, #2057).

### Cambios completos

Ver el changelog completo en [2.9.0](https://github.com/cuentoneta/cuentoneta/releases/tag/2.9.0)

### Cambios

#### LiteraryWork y la vista de lectura

- [#1852] - Levanta la arquitectura de referencia de contenido para `LiteraryWork`.
- [#1853] - Suma el walking skeleton mono-sección end-to-end de `/read`.
- [#1856] - Agrega caché de respuesta en el borde para `/read`, con invariante y `stale-while-revalidate`.
- [#1857] - Cobertura transversal y hardening: XSS, paridad de contrato y fallback.
- [#1981] - Unifica el corpus de mocks de Onoff (frontend + backend) bajo el kernel `@mocks`.
- [#2006] - Adopta el corpus de Onoff como test-data único de los tests unitarios (el e2e conserva slugs reales, porque corre contra el dataset).
- [#1653] - Migra el corpus de mocks a Markdown/LiteraryWork y retira las fichas transitorias.
- [#2008] - Da ergonomía al test-data del canon: selectores por capacidad e `it.each` en vez de azar.
- [#1985] - Extrae el mapper del ACL (raw→dominio) como slice propio.
- [#2016] - Alinea el fixture raw de _El odio_ con su mock de dominio.
- [#2011] - Agrega la nota editorial (Markdown) a lo largo del stack.
- [#2012] - Suma el componente `EditorialNote`, que consume HTML saneado.
- [#2021] - Unifica el input de `EditorialNote` y depreca `EditorialTextBlock`.
- [#1953] - Persiste el `readingTime` derivado por sección para fetch parcial y teasers eficientes.
- [#1982] - Comparte la unidad de cómputo y persistencia de reading time.
- [#1959] - Suma el script batch de backfill de reading time.
- [#1935] - Expone la multimedia en las tarjetas de teaser de `LiteraryWork`.
- [#2040] - Deja `/read/:slug` en `noindex` temporal hasta resolver su indexación.

#### blockContent → Markdown (epic #2049)

- [#2027] - Migra la descripción de los recursos multimedia de blockContent a Markdown.
- [#2052] - Elimina la descripción de `contentCampaign` del wire y del schema.
- [#2050] - Elimina la descripción de `tag` del wire y del schema.
- [#2046] - Elimina la descripción de `resourceType` del wire y del schema.
- [#2071] - Elimina el ícono de `tag` del wire y del schema.
- [#2069] - Elimina el ícono de `resourceType` del wire y del schema.
- [#2072] - Retira `sanity-plugin-icon-picker` del Studio.
- [#2073] - Sanea `iconMappers`: poda las entradas sin consumidor y su TODO huérfano.
- [#2068] - Purga del dataset las propiedades huérfanas de `contentCampaign`, `resourceType` y `tag`.

#### Sugerencias de lectura

- [#2038] - Reemplaza el rail lateral de navegación por la tríada de sugerencias de lectura al pie.
- [#2082] - Muestra el extracto de la obra en las tarjetas de sugerencias y elimina las vistas de navegación de `Story` y `Storylist`, con sus endpoints `/author/:slug/navigation` y `/:slug/navigation`, que quedaron sin consumidor.

#### Arquitectura y kernel compartido

- [#1992] - Promueve el kernel compartido (`@models`, `@utils`, `@sanity-types`, `@mocks`) a top-level.
- [#1996] - Unifica los imports hacia el kernel a shortpaths en `e2e` y `cms`.
- [#1792] - Crea los path aliases `@schemas` y `@queries` para el backend.
- [#1903] - Renombra los building blocks del Design System V3 de `Story` a `LiteraryWork`.
- [#1904] - Renombra los ejemplos de las referencias para usar `LiteraryWork`.
- [#1963] - Endurece el manejo de tipos multimedia: type guards, dedup del ACL y asimetría de fallo.

#### Runtime y tooling

- [#1993] - Actualiza el runtime a Node 24.
- [#2033] - Alinea `cms/` con Node 24 (types y engines).
- [#1972] - Migra Storybook de Webpack a Vite.
- [#2061] - Resuelve los `paths` del tsconfig con la opción nativa de Vite y retira `vite-tsconfig-paths`.
- [#1940] - Elimina Nx Cloud del workspace.
- [#1923] - Excluye el build local del Studio de `stylelint`.
- [#1998] - Estabiliza el gate `test`: evita la carga real del iframe de Spotify en happy-dom.
- [#2000] - Corrige la resolución del alias `@testing` desde `e2e/_utils`.

#### Flujos de Claude Code

- [#1942] - Ejecuta `issue-workflow` en un worktree aislado.
- [#1913] - Soporta PRs apilados: base de rama, diff y PR configurables.
- [#1912] - Namespacea los artefactos por issue y habilita la reanudación del flujo.
- [#1916] - Suma pausas con decisión explícita e iteración del plan por continuación de agente.
- [#1911] - Recolecta body, milestone, labels y epic padre del issue.
- [#1914] - Agrega verificación barata por commit y recheck de la rama activa.
- [#1917] - Cablea `architecture-advisor`, `domain-model-advisor` y `test-generator` al flujo.
- [#1918] - Fija el criterio operativo para correr `test:e2e`.
- [#1919] - Exige disposición confirmada de los Críticos antes de shipear.
- [#1909] - Unifica el vocabulario de estados de hallazgos.
- [#1910] - Evita la colisión de numeración entre `code-reviewer` y `security-auditor`.
- [#1908] - Impide que el `code-reviewer` pise la sección del `security-auditor`.
- [#1915] - Hereda el modelo de la sesión en los subagentes del flujo.
- [#1921] - Aclara que el orquestador comitea la salida del `documentation-writer`.
- [#1920] - Deduplica la regla anti-`cd` en `coding-agent-policies.md`.
- [#1941] - Suma pausas con decisión explícita a `release-workflow`.
- [#1948] - Elimina de los `.md` las referencias a issues conforme cierra su trabajo.
- [#1955] - Prohíbe referenciar issues ya cerrados en la documentación de agentes.
- [#2057] - Hace que `check-agents` falle ante una mención a un issue cerrado.
- [#2056] - Corrige los ejemplos de labels del `code-reviewer` que nombraban labels inexistentes.
- [#2042] - Fija la convención de títulos de issue: sin prefijos de categoría.

## Versión 2.8.8 (2026-07-26)

La versión 2.8.8 es un **hotfix de SEO**: `staging.cuentoneta.ar` y las previews estaban siendo indexados por Google porque compartían el build de producción y no había ninguna señal de no-indexado gateada por entorno ([#1962](https://github.com/cuentoneta/cuentoneta/pull/1962)).

Se agregan dos capas complementarias que solo actúan fuera de producción (producción sigue indexable):

- **Server:** un middleware de Hono emite `X-Robots-Tag: noindex, nofollow` en toda respuesta —HTML (SSR o CSR degradado), `sitemap.xml`, estáticos y OG images—.
- **Frontend:** `HeadMetadataDirective.setRobots()` fuerza `noindex, nofollow` en builds no indexables, alineando el `<meta name="robots">` con el header y blindando páginas futuras.

Se desacopla la indexabilidad del string `environment` mediante `environment.indexable` (con override `SEO_INDEXABLE`), de modo que los tests e2e de SEO sigan validando la postura de producción con URLs locales.

## Versión 2.8.7 (2026-07-22)

La versión 2.8.7 es un release de **mantenimiento de tooling y deuda técnica**, centrado en el epic de **saneamiento de la configuración de Claude Code** (#1843). Se corrige la deriva acumulada en el corpus de configuración: los cinco sitios que transcribían los gates de CI omitían `e2e` y/o `studio-build` (#1844), el catálogo de referencias se declaraba completo con 13 de 15 archivos (#1845), ocho punteros apuntaban a secciones de `CLAUDE.md` inexistentes (#1846), y varias referencias y agentes describían rutas, archivos y deuda técnica ya eliminados (#1847). Se saldan además cuatro ejemplos del corpus que violaban sus propias reglas (#1848), las contradicciones semánticas entre referencias y dos agentes huérfanos que ningún flujo invocaba (#1849), y tres ejemplos de `angular-components.md` que inyectaban un `StoryService` inexistente (#1872). Se documenta como restricción dura que los hijos de un epic se crean como sub-issues reales (#1860), se repara la ausencia de `documentation-writer` en el registro de agentes (#1874), y se evalúa cómo acelerar la ejecución de los flujos sin perder calidad (#1850). Un conjunto de correcciones de endurecimiento cierra el epic: el gate `check-agents` pasa a validar también las rutas citadas en las referencias (#1888), se deduplican los gates en el `code-reviewer` (#1886), se prohíbe `git add -A` como política (#1887) y se corrige la taxonomía de dobles de test `Stub*`/`Fake*`/`InMemory*` (#1889).

En **deuda técnica de código** se salda la visibilidad de signals y el `readonly` en dependencias inyectadas en `src/` (#1877), y se renombra el doble de `LayoutService` a `ControllableLayoutService` —nombrado por mecanismo, no por almacenamiento— haciendo cumplir la **paridad de contrato por compilación** contra el `WindowLayoutService` real (#1882). Se deriva el `headerPosition` de la página de cuento con signals (`computed`/`toSignal`) en vez de una subscription (#1563), y se actualiza el `storylistMock` al corpus de Onoff (3 historias) ajustando los tests dependientes (#1891).

En **CI y tooling**, todos los gates documentados pasan a ser **required status checks** en `develop`, de modo que GitHub bloquee el merge si alguno queda en rojo (#1701). Se actualizan además dependencias de GitHub Actions (#1880).

### Cambios completos

Ver el changelog completo en [2.8.7](https://github.com/cuentoneta/cuentoneta/releases/tag/2.8.7)

### Cambios

#### Saneamiento de la configuración de Claude Code (epic #1843)

- [#1844] - Unifica los cinco sitios que transcribían los gates de CI, incluyendo `e2e` y `studio-build`.
- [#1845] - Completa el catálogo de referencias a los 15 archivos en los tres sitios que lo declaran.
- [#1846] - Corrige los ocho punteros a secciones de `CLAUDE.md` que no existían con ese nombre.
- [#1847] - Elimina de referencias y agentes las rutas, archivos y deuda técnica que ya no existen.
- [#1848] - Ajusta los cuatro ejemplos del corpus que violaban las reglas que el propio corpus enuncia.
- [#1849] - Resuelve las contradicciones semánticas entre referencias y retira los dos agentes huérfanos que ningún flujo invocaba.
- [#1850] - Acelera la ejecución de los flujos de Claude Code sin perder calidad.
- [#1860] - Documenta como restricción dura que los hijos de un epic se crean como sub-issues reales de GitHub.
- [#1872] - Corrige los tres ejemplos de `angular-components.md` que inyectaban un `StoryService` inexistente.
- [#1874] - Registra a `documentation-writer` en el listado de agentes de la sesión.
- [#1888] - Extiende el gate `check-agents` para validar también las rutas citadas en las referencias.
- [#1886] - Deduplica los gates de CI en el agente `code-reviewer`.
- [#1887] - Prohíbe `git add -A` / `git add .` como política de agentes.
- [#1889] - Corrige la taxonomía de dobles de test en el corpus: `Fake*` como categoría, `InMemory*` solo para almacenamiento.

#### Deuda técnica de código y calidad

- [#1877] - Salda la visibilidad de signals y el `readonly` en dependencias inyectadas en `src/`.
- [#1882] - Renombra el doble de `LayoutService` a `ControllableLayoutService` y hace cumplir la paridad de contrato por compilación con el `WindowLayoutService` real.
- [#1563] - Deriva el `headerPosition` de la página de cuento con signals (`computed`/`toSignal`) en vez de una subscription.
- [#1891] - Actualiza el `storylistMock` al corpus de Onoff (3 historias) y ajusta los tests dependientes.

#### CI y tooling

- [#1701] - Exige todos los gates documentados como required status checks en `develop`.
- [#1880] - Actualiza dependencias de GitHub Actions (grupo Dependabot).

## Versión 2.8.6 (2026-07-20)

La versión 2.8.6 avanza el **Design System v3** con una tanda de componentes nuevos para las páginas de dominio. Se incorpora el **StoryHeroHeader**, el hero de la página de cuento con portada de fondo difuminada y metadatos, listando todos los tags del cuento con `TagsList` (#1810, con una corrección posterior del listado de tags #1819); el **EditorialTextBlock**, un bloque de nota/destacado editorial que reemplaza al `EpigraphComponent` (#1812); el **NavigableCollectionTeaser**, un ítem compacto y navegable de colección enlazado a `/collection/:slug` (#1823); y el **DrawerComponent**, un panel modal direccional con transiciones sobre `<dialog>` nativo (#1827). Se corrige además el nombre accesible duplicado en el enlace de autor cuando el avatar queda dentro del `<a>`, dejándolo decorativo en las tarjetas afectadas (#1815).

En el frente de **SEO/AEO y verificación**, se agrega la validación estructural de **JSON-LD**: los builders se tipan con `schema-dts` y se valida en runtime con `assertValidJsonLd` (#1721). Los e2e de SEO pasan a correr contra el **dataset `staging`** aislado en CI —en lugar del `development` compartido— para estabilizar la suite (#1722), y un **guardrail estructural** exige que toda página indexable declare su host directive de SEO acorde a su indexabilidad, derivándola del código y cubriendo el camino de fallo con fixtures adversariales (#1726).

En **tooling y pipeline de release**, se elimina de la plantilla de PR del skill `issue-workflow` la leyenda de atribución prohibida, reemplazándola por una restricción dura (#1842), y se adapta el PR de release `develop → master` que genera `prepare-release-pr.yml`: nuevo título `[RELEASE] - Lanzamiento de la versión X.Y.Z de La Cuentoneta` y cuerpo reducido a los pasos manuales más el link al changelog de GitHub de la versión (#1863).

### Cambios completos

Ver el changelog completo en [2.8.6](https://github.com/cuentoneta/cuentoneta/releases/tag/2.8.6)

### Cambios

#### Design System v3 (componentes)

- [#1810] - Agrega el componente V3 `StoryHeroHeader` (portada de fondo difuminada + meta del cuento) con su skeleton y stories, listando todos los tags del cuento con `TagsList`.
- [#1812] - Agrega el componente V3 `EditorialTextBlock` (variantes nota y destacado) y migra la epígrafe de la página Story, eliminando `EpigraphComponent`.
- [#1823] - Agrega `NavigableCollectionTeaser` (DS v3): ítem compacto navegable de colección enlazado a `/collection/:slug`, con su skeleton y stories, e introduce la ruta de dominio Collection.
- [#1827] - Agrega `DrawerComponent` (DS v3): panel modal direccional con transiciones sobre `<dialog>` nativo, con slots header/footer y flags de cierre.
- [#1815] - Corrige el nombre accesible duplicado en el enlace de autor dejando avatar y bandera decorativos en `HomeStoryCard`, `StoryCardTeaser`, `StoryCardTeaserV3` y `AuthorTeaser`.

#### SEO / AEO y testing

- [#1721] - Validación estructural de JSON-LD: tipado de los builders con `schema-dts` y verificación en runtime con `assertValidJsonLd`.
- [#1722] - Apunta los e2e de SEO en CI al dataset `staging` aislado (local sigue en `development`).
- [#1726] - Guardrail estructural que exige a cada página indexable declarar su host directive de SEO según su indexabilidad, derivada del código.

#### Tooling / mantenimiento

- [#1842] - Quita la leyenda de atribución prohibida de la plantilla de PR del skill `issue-workflow` y la reemplaza por una restricción dura.
- [#1863] - Adapta el título y el cuerpo del PR de release `develop → master` generado por `prepare-release-pr.yml`.
- (Hotfix) Reemplaza `ts-node` por `tsx` en los scripts.

## Versión 2.8.5 (2026-07-15)

La versión 2.8.5 consolida la **indexación por SSR** de las fichas de autor, que era el mayor punto ciego de SEO pendiente. La ficha de autor ahora completa su render en el servidor —hidratación incremental y biografía servida aunque esté detrás de tabs— en lugar de emitir un body vacío por los `@defer`/tabs que solo montaban en cliente (#1771), con un hotfix previo que reemplazó los `@defer` por `@if` plano para restaurar el H1, la biografía y los enlaces `/story/` en el HTML crudo (#1773). Sobre esa corrección se incorpora una **suite de verificación del HTML SSR** (invariantes de indexado con cobertura Vitest, e2e contra el build de producción y un smoke post-deploy sobre el sitemap) para blindar que el indexado no vuelva a romperse silenciosamente (#1772).

En el frente de **tooling del Studio**, se cierra el punto ciego por el que un breakage de `cms/` llegaba a `develop` sin señal: se agrega el gate de CI `studio-build`, que compila el Studio (`sanity build`) en cada PR (#1799), y se arregla el build roto por el bump mayor de `@sanity/icons` v5 —imports migrados a subpaths + `packageExtensions` para plugins phantom— que había motivado el gate (#1800). El Studio además visibiliza la landing page activa (acceso directo y badges de estado en la lista) y corrige el subtítulo 'Inactiva' fantasma (#1759).

Finalmente, el proyecto adopta la actualización mayor de framework a **Angular 22.0 y Nx 23.1** (#1482), acompañada de un template de issue para futuras actualizaciones de Angular (#1778) y la extensión del gate de lint para cubrir `e2e/**`, antes fuera de su alcance (#1731). En el pipeline de release, se automatiza la creación del PR `develop → master` vía GitHub Action (#1758) y se limpian scripts de migración one-off ya obsoletos (#1754).

### Cambios completos

Ver el changelog completo en [2.8.5](https://github.com/cuentoneta/cuentoneta/releases/tag/2.8.5)

### Cambios

#### SEO / SSR / indexado

- [#1771] - Completa el render SSR de la ficha de autor: hidratación incremental y biografía tab-gated servida en el HTML del servidor.
- [#1773] - (Hotfix) Reemplaza los `@defer` de la ficha de autor por `@if` plano para restaurar H1, biografía y enlaces `/story/` en el SSR crudo.
- [#1772] - Suite de verificación del HTML SSR crudo: core puro de invariantes de indexado con cobertura Vitest, e2e contra el build de producción y smoke post-deploy (`pnpm seo:smoke`) muestreando el sitemap.

#### Studio / CMS y tooling de build

- [#1799] - Agrega el gate de CI `studio-build` (`sanity build`) que compila el Studio en cada PR, más el script `pnpm sanity:build` para reproducirlo en local.
- [#1800] - Arregla el build del Studio con `@sanity/icons` v5: imports migrados a subpaths y `packageExtensions` para plugins phantom.
- [#1759] - Visibiliza la landing page activa en el Studio (acceso directo + badges de estado en la lista) y corrige el subtítulo 'Inactiva' fantasma.

#### Framework y tooling

- [#1482] - Actualiza Angular a la versión 22.0 y Nx a la 23.1 (adopción de defaults de v22/TS6).
- [#1778] - Agrega un template de issue para actualizaciones de Angular.
- [#1731] - Extiende el gate de lint (`eslint:lint`) para cubrir `e2e/**`, antes fuera de su alcance.

#### Automatización de release y mantenimiento

- [#1758] - Automatiza la creación del PR de release `develop → master` vía GitHub Action.
- [#1754] - Limpieza de scripts de migración one-off ya obsoletos.

#### Correcciones

- [#1770] - (Hotfix) Correcciones en el lineado de `CollectionTeaser`.

## Versión 2.8.4 (2026-07-08)

La versión 2.8.4 corrige y endurece la generación automática de las páginas de inicio semanales. El cron `add-next-weeks-landing-page-content` había dejado de anclarse a la semana curada y clonaba indefinidamente el último stub futuro autogenerado, produciendo un bache entre la semana vigente y las siguientes; ahora la query selecciona la última semana válida no futura (`config <= semana actual`) y el formato del slug pasa a `YYYY-WW` para que su orden lexicográfico coincida con el cronológico (#1749).

Sobre esa base, la numeración de semana adopta la convención **ISO-8601** (lunes = día 1, semana del primer jueves) en lugar del default de locale de `date-fns` (domingo), alineando el identificador con la convención esperada. Ambos cambios incluyen scripts de migración de datos con dry-run y manejo de colisiones de borde de año (#1751).

Además, se incorpora formalmente el hotfix de SSR que restaura la confianza en los proxy headers de Vercel (`trustProxyHeaders`), corrigiendo el deopt a CSR que había afectado la indexación en Google Search Console (#1730).

### Cambios completos

Ver el changelog completo en [2.8.4](https://github.com/cuentoneta/cuentoneta/releases/tag/2.8.4)

### Cambios

#### Páginas de inicio y cron de contenido

- [#1749] - Anclaje del cron de páginas de inicio a la última semana válida no futura (`config <= semana actual`, orden `config desc`) y migración del formato de slug de `WW-YYYY` a `YYYY-WW` (orden lexicográfico = cronológico), con ordenamiento cronológico en Sanity Studio.
- [#1751] - Adopción de numeración de semana **ISO-8601** (lunes = día 1) para el slug de las páginas de inicio, con script de migración (dry-run + manejo de colisiones de borde de año).

#### Correcciones

- [#1730] - (Hotfix) Confianza en los proxy headers de Vercel en el SSR (`trustProxyHeaders`) para evitar el deopt a CSR que afectaba la indexación en Google Search Console.

## Versión 2.8.3 (2026-07-06)

La versión 2.8.3 se enfoca en la robustez del render SSR y en la higiene de SEO/AEO, cerrando dos epics. El epic de render SSR (#1697) corrige la causa raíz por la que las rutas dinámicas (`home`, `story/:slug`, `author/:slug`, `storylist/:slug`) servían un skeleton sin contenido ni meta indexables: los recursos de página ahora **bloquean la serialización del SSR** hasta resolver (`ssrBlockingRxResource` vía `pendingUntilEvent`), conservando la carga progresiva de los datos secundarios (`progressiveRxResource`). Una regla ESLint impide reintroducir la regresión al prohibir `rxResource`/`httpResource` crudos en páginas.

En el frente de SEO/AEO (epic #1525), se estandarizan las URLs canónicas con `buildCanonicalUrl` (corrige el bug de doble slash) tanto en las páginas de detalle como en `about`/`authors`/`dmca`/`stories`, se emite `og:url` por página en el SSR (antes estático al home) y se unifica el host de `sitemap.xml` y `robots.txt` a `www.cuentoneta.ar`.

En infraestructura, se incorpora un gate de CI de type-checking estricto (`tsc --noEmit`) y se depuran los casts del corpus de tests del ACL. Además, se proveen imágenes de ejemplo locales para las stories de `Carousel` y `Author`, se corrigen un fetch de navegación con slug vacío (404) y el `data-testid` de `MediaResourceTag`, y se suma una tanda de actualizaciones de dependencias.

### Cambios completos

Ver el changelog completo en [2.8.3](https://github.com/cuentoneta/cuentoneta/releases/tag/2.8.3)

### Cambios

#### SEO y render SSR

- [#1704] - Bloqueo del SSR hasta resolver los recursos async de las páginas (`ssrBlockingRxResource`/`progressiveRxResource` vía `pendingUntilEvent`), para que el HTML server-rendered sirva contenido y meta resueltos (epic #1697).
- [#1705] - Regla ESLint que prohíbe `rxResource`/`httpResource` crudos en páginas, forzando la decisión de bloqueo de SSR (`ssrBlockingRxResource`/`progressiveRxResource`).
- [#1706] - Estandarización de las URLs canónicas con `buildCanonicalUrl` (corrige el doble slash) en las directivas de meta de story, author y storylist.
- [#1709] - Extensión de `buildCanonicalUrl` a `about`/`authors`/`dmca`/`stories` (mismo bug de doble slash).
- [#1707] - Emisión de `og:url` por página en el SSR (antes estático al home).
- [#1703] - Unificación del host de `sitemap.xml` y `robots.txt` a `www.cuentoneta.ar`.

#### Tooling e infraestructura

- [#1691] - Gate de CI de type-checking estricto (`tsc --noEmit`) como gate obligatorio en cada PR.
- [#1681] - Eliminación de los casts `null as unknown as` en los tests del ACL (coverImage real).

#### Storybook y tests

- [#1676] - Imágenes de ejemplo locales para las stories del `Carousel` y de `Author`.

#### Correcciones

- [#1715] - Corrección del fetch a `/author//navigation` (404) cuando `navigationSlug` está vacío.
- [#1702] - Corrección del `data-testid` de `MediaResourceTagComponent` (deriva de la key del icono, no del objeto crudo).

#### Dependencias

- [#1664] - Bump de `@angular/ssr` de 21.2.14 a 21.2.17.
- [#1665] - Bump de `@angular/cli` de 21.2.14 a 21.2.18.
- [#1667] - Bump de `@eslint/js` de 9.39.2 a 9.39.4.

## Versión 2.8.2 (2026-07-01)

La versión 2.8.2 profundiza el Design System V3 y el modelo de dominio de historias: `story` gana una portada propia (`coverImage`) con su migración de backfill, `CollectionTeaser` incorpora la variante `Multiple` (tres portadas en abanico para colecciones multi-autor), la imagen de `Collection` se unifica alrededor del value object `imagery` (`representative`/`sample`, portada editorial opcional) y las tarjetas V3 derivan su portada del propio `story`. Además, se completan los skeletons faltantes de los componentes V3 mediante stories `Estados` intercambiables (real↔skeleton).

En el Anti-Corruption Layer de Sanity, la asignación de `tags` en los mappers de teaser pasa a ser explícita y se incorpora un corpus crudo (shape Sanity) para testear mappers y services. En paralelo, se refuerza la infraestructura de tests y Storybook con un corpus de mocks enriquecido a partir de las obras de François Onoff —con sus portadas migradas a PNG—, aplicado a `StoryCardTeaserV3` y `HomeStoryCard`, se unifica la documentación de Storybook al estándar V3 y se depuran tests que afirmaban clases CSS estructurales en `CollectionTeaser`.

Finalmente, sienta la base de las OG images dinámicas (`setImage()`/`removeImage()` en `HeadMetadataDirective`), corrige la generación de URLs de imágenes de Sanity con crop, incorpora un skill `/release-workflow` dedicado a los issues de release y suma una tanda de actualizaciones de dependencias (`groq`, Hono, Sanity CLI) y de GitHub Actions.

### Cambios completos

Ver el changelog completo en [2.8.2](https://github.com/cuentoneta/cuentoneta/releases/tag/2.8.2)

### Cambios

#### Modelo de dominio y ACL

- [#1648] - `coverImage` como atributo propio de `story` para su representación visual, con migración de backfill en historias existentes.
- [#1684] - Imagen de `Collection` modelada con el value object `imagery` (`representative`/`sample`) y portada editorial (`featuredImage`) opcional, en paridad con `CollectionTeaser`.
- [#1593] - Asignación explícita de `tags: []` en los mappers de teaser de story (ACL).
- [#1678] - Corpus Onoff crudo (shape Sanity) del lado del ACL para tests de mappers y services.

#### Design System V3 y componentes

- [#1638] - Variante `Multiple` de `CollectionTeaser`: tres portadas en abanico para colecciones multi-autor.
- [#1692] - Las tarjetas `HomeStoryCard` y `StoryCardTeaserV3` derivan la portada del propio `story`, eliminando el input redundante `coverImageUrl`.
- [#1675] - Skeletons faltantes de los componentes V3 con stories `Estados` intercambiables (real↔skeleton).

#### Storybook, tests y corpus de mocks

- [#1650] - Corpus de mocks de `Story` enriquecido con las obras de François Onoff.
- [#1655] - Portadas mock del corpus de Onoff migradas de SVG a PNG (236×328).
- [#1657] - Refuerzo de tests y Storybook de `StoryCardTeaserV3` con el corpus de Onoff.
- [#1669] - Refuerzo de tests y Storybook de `HomeStoryCard` con el corpus de Onoff.
- [#1631] - Auditoría de documentación V3 en Storybook: unificación al estándar de `StoryCardTeaserV3` y `TagComponent`.
- [#1639] - Limpieza de tests que afirmaban clases CSS en `collection-teaser` (testear comportamiento, no estructura).

#### SEO y OpenGraph

- [#1535] - Base de las OG images dinámicas: `setImage()` y `removeImage()` en `HeadMetadataDirective`, con fallback al logo estático.

#### Correcciones

- [#1694] - Corrección de la generación de URLs de imágenes de Sanity con crop (helper `withSanityImageParams`), que producía un doble `?` y un `rect` inválido.

#### Flujos de trabajo y agentes de IA (Claude)

- [#1685] - Skill `/release-workflow` dedicado a los issues de release.

#### Dependencias e infraestructura

- [#1613] - Actualización de `groq` a la versión 6.1.0.
- [#1619] - Actualización de `@hono/node-server` a la versión 2.0.6.
- [#1611] - Actualización de `@sanity/cli` a la versión 7.2.3 (CMS).
- [#1612] · [#1662] · [#1660] · [#1608] - Actualización de los grupos `minor-and-patch` de dependencias de app y CMS (Dependabot).
- [#1636] · [#1637] · [#1659] - Auto-bump de GitHub Actions (`pnpm/action-setup`, `actions/checkout`, `actions/cache`) vía Dependabot.

## Versión 2.8.1 (2026-06-23)

La versión 2.8.1 continúa la implementación del Design System V3 con cuatro nuevas entregas: el componente `StoryCardTeaserV3` y el nuevo `HomeStoryCard`, el reemplazo de `BadgeComponent` por `TagComponent` en todos sus usos con documentación de story desde Figma, la adopción de `CoverImageComponent` en el `CollectionTeaser` y la reconciliación de tags en las vistas de story y autor con soporte de override de color.

En paralelo, moderniza el tooling y la infraestructura de CI: actualización de Nx a la versión 23.0, angular-eslint a 21.4.0 con migración del executor `@nx/eslint:lint` deprecado, la migración de la configuración de Sanity TypeGen a `sanity.cli.ts`, la automatización completa del flujo de release (tag + release notes + deploy de Sanity Studio) y la configuración de Dependabot para el auto-bump de GitHub Actions.

### Cambios completos

Ver el changelog completo en [2.8.1](https://github.com/cuentoneta/cuentoneta/releases/tag/2.8.1)

### Cambios

#### Design System V3 y componentes

- [#1510] - Implementación de `StoryCardTeaserV3` y `HomeStoryCard` (Design System V3).
- [#1629] - Reemplazo de `BadgeComponent` por `TagComponent` y documentación de su story desde Figma.
- [#1633] - Adopción de `CoverImageComponent` en `CollectionTeaser`.
- [#1569] - Tags en las vistas de story y autor, reconciliación de tags de autor y override de color en tag.

#### Tooling, CI y mantenimiento

- [#1640] - Actualización de angular-eslint a 21.4.0 y migración del executor `@nx/eslint:lint` deprecado.
- [#1622] - Actualización de Nx a la versión 23.0.
- [#1624] - Migración de la configuración de Sanity TypeGen de `sanity-typegen.json` a `sanity.cli.ts`.
- [#1590] - Automatización del flujo de release: tag, release notes y deploy de Sanity Studio.
- [#1584] - Configuración de Dependabot para el auto-bump de versiones de GitHub Actions.

## Versión 2.8.0 (2026-06-20)

La versión 2.8.0 implementa parcialmente el Design System V3 con una nueva familia de componentes —avatares circulares, tags con recorte por ancho, teasers de autor y skeletons de carga propios— y reemplaza la dependencia `ngx-skeleton-loader` por una implementación in-house.

En paralelo, impulsa un trabajo extenso de SEO y AEO: datos estructurados con JSON-LD (`Organization`, `WebSite`, `Article`, `Person`, `CollectionPage` y `BreadcrumbList`), señales E-E-A-T en las páginas de cuento, una jerarquía de headings correcta (un único `H1` por página) y la encapsulación de toda la lógica SEO en host directives dedicadas por página, con cobertura de tests e2e.

Finalmente, moderniza el tooling y la arquitectura del proyecto —migración de Jest a Vitest, endurecimiento de las reglas de ESLint, adopción de la propiedad `host` del decorador y la incorporación de flujos de trabajo basados en agentes de IA (Claude)— y robustece la integración continua con cache de tareas de Nx, la automatización de la replicación de datasets de Sanity y mejoras de seguridad ante PRs externos.

### Cambios completos

Ver el changelog completo en [2.8.0](https://github.com/cuentoneta/cuentoneta/releases/tag/2.8.0)

### Cambios

#### Design System V3 y componentes

- [#1510] - Implementación del componente `StoryMediaSelectors`.
- [#1512] - Componente `ImageProfile`, el avatar circular del Design System v3.
- [#1514] - El campo de redes sociales del colaborador pasa a ser opcional.
- [#1515] - Componentes `Tag` y `TagsList` (DS v3) con recorte de etiquetas por ancho.
- [#1509] - Componente `AuthorTeaser` V3 con avatar, tags recortables y skeleton de carga.
- [#1486] - Reemplazo de `ngx-skeleton-loader` por un componente de skeleton propio.
- [#1581] - Convención de story de Storybook intercambiable para componentes con estado de carga.
- [#1583] - Categoría "Componentes V3" en Storybook y skeleton del componente `Tag`.

#### SEO y AEO

- [#1518] - Title descriptivo en la home y meta `robots` permisivo en el SSR.
- [#1519] - Corrección de la jerarquía de headings: un único `H1` por página.
- [#1520] - `SchemaOrgService` (SSR) e inyección del JSON-LD de `Organization` y `WebSite`.
- [#1521] - Datos estructurados `Article`/`Person` y señales E-E-A-T en las páginas de cuento.
- [#1522] - Datos estructurados en autor y storylist (`Person`, `CollectionPage`) más `BreadcrumbList`.
- [#1523] - Contenido indexable en la home mediante la sección "Sobre La Cuentoneta".
- [#1524] - Keywords específicas y relevantes en el meta tag de la home.
- [#1564] - Fechas de creación y actualización de la ficha de autor en el JSON-LD `ProfilePage`.
- [#1565] - Encapsulamiento de la lógica SEO de cada página en host directives dedicadas (meta tags + JSON-LD).
- [#1578] - Limpieza de los bloques JSON-LD de página al navegar hacia la home.
- [#1577] - Tests e2e de meta tags y JSON-LD en home, story, author y storylist.

#### Arquitectura, linting y testing

- [#1494] - Migración del proyecto de Jest a Vitest.
- [#1499] - Adopción del patrón de API providers (`*.service.ts` → `*.provider.ts`).
- [#1500] - Adopción del enforcement de ESLint al estilo ResetShop.
- [#1542] - Reemplazo de `@HostListener`/`@HostBinding`/`:host { @apply }` por la propiedad `host` del decorador.
- [#1547] - Regla de ESLint que prohíbe `@HostListener` y `@HostBinding`.
- [#1548] - Colapso de los wrappers de componentes a `host: { class }`.
- [#1552] - Habilitación de la regla `@angular-eslint/no-uncalled-signals` (typed-linting).

#### Flujos de trabajo y agentes de IA (Claude)

- [#1495] - Creación de `CLAUDE.md` y los archivos de referencia de Claude.
- [#1501] - Portado de los subagentes y el skill `issue-workflow`.
- [#1502] - Versionado de la configuración de Claude de equipo (`.mcp.json` + `settings.json`).

#### Integración continua e infraestructura

- [#1528] - Eliminación de la propiedad `public` en `vercel.json`.
- [#1550] - Hotfix de CI: compartir el workspace entre jobs mediante artifacts en lugar de cache.
- [#1587] - Configuración del workspace de Nx.
- [#1493] - Automatización de la replicación diaria del dataset de producción hacia staging y development.
- [#1553] - Cache de tareas de Nx en CI (Nx Cloud + fallback `actions/cache`) y hardening ante PRs desde forks.

## Versión 2.7.4 (2026-06-10)

La versión 2.7.4 está dominada por la puesta al día del stack: Angular 21.2, Nx 22.6, TailwindCSS v4.3, y la actualización de Sanity, las dependencias del CMS y Storybook, junto con la resolución de alertas de seguridad de Dependabot.

Suma nuevos componentes del Design System (`Button` y `CollectionTeaser`) y ajustes de layout para desktop, mejoras en los perfiles de autor (fechas anteriores a Cristo y nombres en negrita en las biografías), el reemplazo de `rettiwt-api` por audio self-hosted en las grabaciones de Spaces, y una guía de QA para escribir test plans.

### Cambios completos

Ver el changelog completo en [2.7.4](https://github.com/cuentoneta/cuentoneta/releases/tag/2.7.4)

### Cambios

#### Design System, componentes y layout

- [#1463] - Implementación del componente `Button`.
- [#1465] - Implementación del componente `CollectionTeaser`.
- [#1466] - Actualización del layout y los tamaños para pantallas desktop.

#### Actualizaciones de framework y dependencias

- [#1473] - Actualización a Angular 21.1 y Nx 22.4.
- [#1474] - Actualización del codebase a Nx v22.6.4 y Angular v21.2.6.
- [#1295] - Migración de TailwindCSS a v4.3 y su configuración completa.
- [#1487] - Actualización de Sanity y las dependencias del CMS a sus últimas versiones.
- [#1488] - Actualización de Storybook a la versión 10.4.2.
- [#1490] - Resolución de las alertas de seguridad de Dependabot en las dependencias de la raíz.

#### Contenido, autores y multimedia

- [#1478] - Soporte de fechas anteriores a Cristo (a.C.) en los perfiles de autor.
- [#1483] - Nombre del autor en negrita en las biografías y reubicación de los scripts de diagnóstico.
- [#1438] - Reemplazo de `rettiwt-api` por audio self-hosted en `spaceRecording`.

#### Integración continua, QA y documentación

- [#1497] - Eliminación de las actions de Claude Code del pipeline de CI.
- [#1115] - Guía de QA para escribir un test plan y reorganización de `docs/qa`.

## Versión 2.7.3 (2026-01-07)

Implementados primeros cambios relacionados al diseño de la V3, entre los que se incluyen el design system completo y el reemplazo del carousel de contenido por una implementación nativa en Angular propia del proyecto, reemplazando la dependencia de `ngx-owl-carousel-o`.

Agregadas mejoras en SEO de la mano de la implementación de un endpoint para sitemaps y modificados los perfiles de autor agregando fechas de nacimiento y fallecimiento, las cuales se usarán posteriormente para enriquecer la experiencia de la plataforma.

## Versión 2.7.2 (2025-12-22)

Abordados problemas visuales, de lógica y de accesibilidad menores, conjuntamente con la actualización de la plataforma a Nx 22.3 + Angular 21 y una serie de cambios orientados a simplificaciones arquitectónicas de la plataforma:

- Se eliminó de la base de código el uso de los modelos de dominio `Publication`, los cuales oficiaban de nexto entre los modelos de dominio `Story` y `Storylist`.
- Se eliminó el servicio `ThemeService`, reemplazando sus usos por código CSS nativo + ng-deep.

### Cambios completos

Ver el changelog completo en [2.7.2](https://github.com/cuentoneta/cuentoneta/releases/tag/2.7.1)

## Versión 2.7.1 (2025-12-10)

Versión menor que trae aparejados cambios para robustecer y volver más performante el backend, reemplazar la herramienta utilizada como API client y eliminar el uso de ngxtension. Respecto de características de la plataforma, se elimina el soporte multilenguaje.

### Cambios completos

Ver el changelog completo en [2.7.1](https://github.com/cuentoneta/cuentoneta/releases/tag/2.7.1)

## Versión 2.7.0 (2025-11-24)

Esta versión trae aparejados cambios estructurales, entre las cuales se incluyen la creación de las primeras iteraciones de una variedad de módulos y la eliminación de gran cantidad de información estática, a lo cual se agregan la expansión del soporte multimedia de la plataforma, ajustes en las características orientadas a SEO y, especialmente, en la capacidad de la plataforma para llevar adelante la actualización programada de contenido.

### Cambios completos

Ver el changelog completo en [2.7.0](https://github.com/cuentoneta/cuentoneta/releases/tag/2.7.0)

### Cambios

#### Visualización, gestión y actualización del contenido

- [#1176] - Agregado de la V1 del módulo Últimas novedades, permitiendo visualizar historias seleccionadas, a manera de novedad, en la landing page.
- [#455] - Listado de colaboradores en `/about` de forma programática, declarando los colaboradores en el nuevo schema `contributor` de Sanity Studio.
- [#914] - Definir estrategias de actualización de contenido
- [#1274] - Agregado de la V2 del Perfil de autor, a fin de poder separar la visualización de las stories de un autor con su biografía.

#### Imágenes y multimedia

- [#1373] - Agregado de nuevas imágenes y textos en carousel de la landing page
- [#1215] - Agregado de la Reproducción de contenido desde Spotify

#### SEO

- [#1366] - Introducción de keywords en vistas de detalles de Story, Storylist y Author

- [#1367] - Agregado de la V1 de la lista de stories, a manera de módulo interno. Si bien la navegación hacia el mismo se encuentra oculta, puede navegarse hacia la ruta `/stories` para ver la lista completa de stories y alimentar, así, a la indexación de los buscadores.

#### Testing y gestión de calidad

- [#1344] - Creación del archivo de plantilla de pruebas

#### Documentación y especificaciones

- [#912] - Agregada la especificación inicial del módulo `comunidades`
- [#831] - Agregar documentación sobre modelos de dominio

#### Mejoras en tooling e infraestructura

- [HF] - Remueve Vercel Speed Insights del proyecto
- [#1370] - Migración del proyecto desde SCSS a CSS
- [#1304] - Inyección dinámica de íconos

#### Resolución de errores

- [#1356] - Corrige `navigationSlug` para navegación desde vista de storylist

## Versión 2.6.5 (2025-11-02)

Ver el changelog completo en [2.6.5](https://github.com/cuentoneta/cuentoneta/releases/tag/2.6.5)

- Abordaje de warnings y optimizaciones en CI/CD, Tailwind y eslint
- Agregado de componente tabs
- Migración completa del proyecto a ESM
- Mejoras en SEO mediante configuración de metatags robots y canonical
- Agregado de vista de tablas para Sanity
- Transformación de la vista de storylist para mejorar experiencia de usuario y accesibilidad
- Mejoras en el parser de Portable Text para manejo de listas
- Publicación de la storylist "Misceláneas Tertulianas"

## Versión 2.6.4 (2025-09-29)

Ver el changelog completo en [2.6.4](https://github.com/cuentoneta/cuentoneta/releases/tag/2.6.4)

- Dependencias y herramientas
  - Actualización a Angular 20.3
  - Actualización de Express a v5
  - Agregado de regla `no-barrel-files` a eslint
- Componentes
  - Agregado de todas las variantes definidas en [Figma](https://www.figma.com/design/A9PdBCdmoyZrN7FKMpann8/La-Cuentoneta-v3?node-id=3233-8637&t=UxlOPYPb6BZAyXBr-0) del componente `StoryCardTeaserComponent`
  - Estandarización de íconos utilizando `ng-icons` en reemplazo de íconos en SVG.

- Cambios menores
  - Resuelto problema de flickering en carga de landing page al cambiar configuración para ejecución del backend en Vercel
  - Agregado de smoke tests para `AuthorSkeletonComponent` y `StoryCardSkeletonComponent`
  - Agregado de valores por default para usos de rxResource
  - Resolución de problemas de carga en variante Docs de las stories de Storybook
  - Refactor de `RouterTestingModule` por `providerRoute` en stories de Storybook y tests

## Versión 2.6.3 (2025-09-11)

Ver el changelog completo en [2.6.3](https://github.com/cuentoneta/cuentoneta/releases/tag/2.6.3)

- Agregado de nuevas reglas de eslint y actualización a Angular 20.2
- Redefinición de flujo de CI/CD en Github actions para correr tareas de forma paralela
- Agregado de campo `birthDate` a autores, para señalar opcionalmente su fecha de nacimiento

## Versión 2.6.2 (2025-05-03)

Ver el changelog completo en [2.6.2](https://github.com/cuentoneta/cuentoneta/releases/tag/2.6.2)

- Agregado de header de visualización dinámica para pantallas móviles
- Mejora en SEO mediante el manejo de URLs canónicas
- Actualización de Nx a versión 20.8.1

## Versión 2.6.1 (2025-03-17)

Ver el changelog completo en [2.6.1](https://github.com/cuentoneta/cuentoneta/releases/tag/2.6.1)

- Agregar alineación de texto para editor y parser de Portable Text
- Soporte para tests de integración y e2e con Playwright
- Soporte para Clarity vía el paquete `@microsoft/clarity`
- Exportar componentes como default y actualizar notación de rutas
- Solución a problemas de indexación en Google
- Actualizar proyecto a Nx 20.5.0 y Angular 19.2.1
- Reemplaza `provideServerRoutesConfig` con `provideServerRouting`
- Elimina usos forzosos de strings para routerLink
- Agregada primera versión del índice de autores, para mejorar la indexación de contenido de la web

## Versión 2.6.0 (2025-03-03)

Ver el changelog completo en [2.6.0](https://github.com/cuentoneta/cuentoneta/releases/tag/2.6.0)

- Agregada funcionalidad para visualizar historias más leídas en la landing page, con actualización diaria.
- Agregado nuevo componente para visualizar en formato resumido y escueto la navegación a stories desde la landing page.
- Eliminación de zone.js del proyecto, transformando la aplicación a zoneless.
- Implementación de rxResource para operaciones de fetch en componentes del proyecto.
- Actualización del proyecto a Angular v19.1 y Nx a versión 20.4.

## Versión 2.5.3 (2025-02-06)

Ver el changelog completo en [2.5.3](https://github.com/cuentoneta/cuentoneta/releases/tag/2.5.2)

- Completada la migración de tests unitarios funcionales utilizando Angular Testing Library.
- Optimizaciones en carga de imágenes e íconos.
- Arreglos en la generación de links del componente `ShareContentComponent`.
- Estandarización de tooltips en la plataforma.
- Agregado de archivo robots.txt a la plataforma para mejorar SEO.
- Actualización de guía de desarrollo.
- Actualización del proyecto a Angular v19.0 y Nx a versión 20.2.

## Versión 2.5.2 (2024-12-01)

Ver el changelog completo en [2.5.2](https://github.com/cuentoneta/cuentoneta/releases/tag/2.5.2)

- Incorporación de nuevos tests unitarios funcionales utilizando Angular Testing Library.
- Optimizaciones en carga de imágenes e íconos.
- Agregado de conector a Microsoft Clarity, incluyendo implementación mock.
- Agregado automático de tag `✍️ bosquejo` a los issue templates de Github.

## Versión 2.5.1 (2024-11-15)

Ver el changelog completo en [2.5.1](https://github.com/cuentoneta/cuentoneta/releases/tag/2.5.1)

- Migración completa del proyecto y su configuración a ESLint 9.
- Incorporación de nuevos tests unitarios funcionales utilizando Angular Testing Library.
- Mejoras de accesibilidad en uso de tags de heading y anchors de navegación.
- Agregado de filtrado de drafts para contenido de Sanity.
- Creación de archivo .env para proyecto de Sanity.
- Actualizado layout de vista /storylist
- Agregado de las storylists "Ciudades Campos, Pueblos, Islas" y "Conspiración Cero"

## Versión 2.5.0 (2024-10-28)

Ver el changelog completo en [2.5.0](https://github.com/cuentoneta/cuentoneta/releases/tag/2.5.0)

- Actualización a Angular 18.2 y Nx 20.0.
- Eliminación de grids dinámicas en favor de grids estáticas para el contenido de los decks de cards de las storylists, simplificando la estructura de los componentes y facilitando el mantenimiento y agregado de contenido a la plataforma.
- Implementación de la funcionalidad "Campañas de Contenido", que permitirá a los administradores de la plataforma crear y publicar campañas de contenido en la landing page.
- Mejoras en la experiencia de usuario de la plataforma, incluyendo mejoras en la navegación y en la visualización de los relatos acorde a un primer paso en la adaptación de los diseños de la v3 de la plataforma.
- Publicación de la primera campaña de contenido en la landing page: "Pluma de la semana #1: Horacio Quiroga".
- Incorporación de nuevos tests unitarios funcionales utilizando Angular Testing Library.
- Actualización de Storybook a la versión 8.3.5 y ESLint a la versión 9.10.

## Versión 2.4.3 (2024-08-12)

Ver el changelog completo en [2.4.3](https://github.com/cuentoneta/cuentoneta/releases/tag/2.4.2)

- Actualización a Angular 18.1 y Nx 19.3.
- Mejoras profundas relacionadas a la experiencia de desarrollo (DX) de la plataforma.
  - Cobertura de tipos del 100% a lo largo y ancho del proyecto.
  - Puesta en funcionamiento de Github Actions de linting y testing unitario en el pipeline de CI/CD del proyecto.
  - Migración total a signals de los inputs de los componentes del proyecto.

## Versión 2.4.2 (2024-06-24)

Ver el changelog completo en [2.4.2](https://github.com/cuentoneta/cuentoneta/releases/tag/2.4.2)

- Actualización a Angular 18 y Nx 19.1.
- Implementación de la funcionalidad "Perfil de Autor", mediante la cual pueden visualizarse todos los relatos de un autor en la plataforma.
- Múltiples mejoras de performance y experiencia de desarrollo interna de la plataforma.

## Versión 2.4.1 (2024-05-22)

Ver el changelog completo en [2.4.1](https://github.com/cuentoneta/cuentoneta/releases/tag/2.4.1)

- Actualización de documentación y creación de la guía completa de desarrollo de la plataforma.
- Evaluación de métricas utilizando Microsoft Clarity.
- Agregado soporte de epígrafes multilínea en la plataforma.
- Reintroducción de barra de progreso en la vista de lectura.
- Introducción de nuevo parser para visualización de Portable Text.
- Manejo de videos de YouTube como un recurso multimedia, eliminando lógica previa dedicada.
- Agregado de slugs para autores y modelos relacionados.
- Actualización de Angular a versión 17.3.3.
- Ajustes de márgenes en viewports mobile.
- Implementación de Github Actions para CI/CD.
- Otros ajustes menores en accesibilidad y DX.

## Versión 2.4.0 (2024-03-30)

- Lanzamiento de la edición "Cuentos por Malvinas" para conmemorar el 41° aniversario del "Día del Veterano y de los Caídos en la Guerra de Malvinas".
- Actualización del workspace a Nx 18.1.0 y de la aplicación a Angular 17.2.4
- Inclusión de recursos multimedia en formato audio
- Actualización de NodeJS a versión 20.11.1, eliminando la dependencia con dotenv.
- Aplicada nueva estrategia basada en esbuild y el builder application para compilación del proyecto.
- Solucionado problema con hot reload en modo dev.
- Reemplazo de queryParams por params en las rutas de la aplicación.
- Agregado ícono de stories con spaces de X para componente `PublicationCardComponent`.

## Versión 2.3.4 (2024-03-22)

- Migración de las tags \*ngFor a sintaxis de control de flujo de Angular 17 (@for)
- Implementación de estilos basados en TailwindCSS para todos los componentes de la aplicación.
- Actualización del workspace a Nx 18.0.0 y de la aplicación a Angular 17.1.2

## Versión 2.3.3 (2024-02-02)

- Agregado soporte para enlace de múltiples recursos web y multimedia a la plataforma
- Migración de tags \*ngIf a sintaxis de control de flujo de Angular 17.
- Mejoras en infraestructura de SCSS vía TailwindCSS.
- Corrección y flexibilidad en el estilizado de epígrafes.
- Agregado de Speed Insights de Vercel a la plataforma.
- Actualización de schemas y modelos para mayor flexibilidad en relaciones entre entidades.

## Versión 2.3.2 (2024-01-10)

- Agregado soporte para visualización de grabaciones de Spaces de X en vista de historia.

## Versión 2.3.1 (2024-01-04)

- Búsqueda de community manager y diseñadores gráficos para trabajar en las futuras características del sitio web.
- Agregado de mejoras en textos de reseñas y biografías de autores, soportando links y formato en negritas e itálicas.

## Versión 2.3.0 (2023-12-21)

- Preparación de la lista "Cuentos de Verano 2024" en la plataforma.
- Rediseño de la landing page, incluyendo storylists en formato tarjeta.

## Versión 2.2.2 (2023-11-23)

- Preparación de la storylist "Ensayos Latinoamericanos", en colaboración con la comunidad **[Tertulia Literaria](https://discord.gg/tertulia-literaria-795704695485235231)**.
- Actualizaciones de herramientas y tecnologías utilizadas en el desarrollo de la plataforma: soporte para Angular
  17 y Nx 17.

## Versión 2.2.0 (2023-10-16)

- Preparación de la storylist "Cuentos de Primavera", una colección de 15 cuentos de autoras latinoamericanas.
- Preparación del ciclo "Cuentos de Terror de Alberto Laiseca" mediante la publicación de los videos del ciclo televisivo transmitido en el canal "iSat" de la década del 2000. Cada cuento de la storylist estará acompañados de contenido multimedia en la plataforma. Esta storylist hará las veces de conmemoración del mes de Noche de Brujas, publicando originalmente un cuento por día durante todo el mes de octubre y se extenderá para cubrir paulatinamente todas las emisiones del ciclo original.

## Versión 2.1.0 (2023-07-06)

- Lanzamiento del ciclo "[Cuentos de Otoño 2023][storylist-otoño-2023]".

## Versión 2.0.0 (2023-05-31)

- Apertura a la [comunidad de FrontendCafé][dc-fec] para la colaboración en el desarrollo de la plataforma.
- Creación de las redes sociales de "La Cuentoneta" ([Instagram][instagram-cuentoneta], [Twitter][twitter-cuentoneta], [Facebook][facebook-cuentoneta]) para fomentar la participación del público general en la plataforma.
- Adaptación de la storylist Cuentos de Verano 2022 a la nueva plataforma, rebautizándola como "[La Cuentontoneta 1.0][storylist-verano-2022]".
- Lanzamiento de la storylist
  "[FEC English Sessions Short Stories][storylist-fec-english-sessions]", una storylist en constante actualización con cuentos cortos en inglés para practicar el idioma en el grupo de estudio de FrontendCafé.

## Versión 1.0.0 (2022-01-01)

- Versión inicial de La Cuentoneta (rama de desarrollo disponible en `release/1.0`.

<!-- Listado de enlaces de referencia, mantenerlos actualizados en cada archivo -->

[web]: https://cuentoneta.ar
[storylist-verano-2022]: https://www.cuentoneta.ar/storylist/verano-2022
[storylist-otoño-2023]: https://www.cuentoneta.ar/storylist/otono-2023
[storylist-fec-english-sessions]: https://www.cuentoneta.ar/storylist/fec-english-sessions
[dc-fec]: https://discord.com/invite/frontendcafe

<!-- Enlaces a Redes Sociales -->

[instagram-cuentoneta]: https://instagram.com/cuentoneta
[twitter-cuentoneta]: https://twitter.com/cuentoneta
[facebook-cuentoneta]: https://facebook.com/cuentoneta
