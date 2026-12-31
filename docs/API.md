<div align="center" width="100%">
    <h2>La Cuentoneta</h2>
    <img width="33%" alt="" src="../.github/assets/cuentoneta-logo.png">
</div>

# API

El backend es una app Hono plana montada bajo `/api`: cada dominio vive en `src/api/modules/<dominio>/` y se registra en `src/api/routes.ts`. La colección de Bruno de [`docs/api/bruno/`](api/bruno/) es la forma de ejercitar los endpoints a mano, y se mantiene **en el mismo PR** que el endpoint que cubre (ver la [guía de desarrollo](DEVELOPMENT_GUIDE.md#documentación-de-la-api)).

## Convenciones

Rigen para todo endpoint nuevo, y `literary-work` las cumple completas. Los módulos anteriores las cumplen en parte: la excepción vigente es `author`, donde un slug bien formado pero inexistente responde 500 y no 404 (ver [`sanity-acl.md`](../.claude/references/sanity-acl.md)). Cada endpoint remite acá en vez de repetirlas.

| Tema                | Convención                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Envelope de error   | Los errores propios responden JSON `{ error: string }`: el 404 de un `*NotFoundError` y el 500 del `onError` global (`src/create-http-app.ts`), que lleva el mensaje genérico `Internal Server Error` salvo en desarrollo. El 400 de validación es la excepción: lo emite `@hono/zod-validator` con su propio cuerpo, `{ success: false, error }`, donde `error` es el error de zod.  |
| `:slug` mal formado | Un slug que no tiene formato de `Slug` (`slugParamSchema`, validado por `slugParamValidator`) responde **404** con el mismo cuerpo que un recurso inexistente: nombra algo que no puede existir. Un 400 lo volvería un error genérico, y las páginas traducen a 503 todo error que no sea 404.                                                                                        |
| Query params        | Se validan con zod (`@hono/zod-validator`) y un valor inválido responde **400**. Un recurso sin filtros declara un schema estricto vacío, así quien pide un filtro que no existe se entera en vez de recibir la colección sin filtrar; hoy solo el catálogo de obras lo declara. El 400 nunca se cachea.                                                                              |
| Filtrado            | Un criterio nuevo es un campo más del schema de query del recurso, no una sub-ruta. Una sub-ruta se justifica cuando es otra representación del recurso (los avances) y no otro criterio.                                                                                                                                                                                             |
| Orden de rutas      | Hono despacha en orden de registro. Las rutas estáticas (`/teasers`) van **antes** de `/:slug`, porque un segmento estático es un slug bien formado. Cada segmento estático se reserva en la lista de slugs reservados del módulo (en `literary-work`, `RESERVED_LITERARY_WORK_SLUGS`), y el Studio rechaza un slug reservado.                                                        |
| Obra mal formada    | Un listado nunca cae por una obra que el CMS dejó inconsistente: el repository la **reporta** y el service **decide**. Hoy la excluye y la registra en el servidor con la causa, que es lo único que distingue una exclusión de una ausencia legítima. La lectura puntual de esa misma obra no la ablanda: el error llega al `onError` global como 500, y la página lo traduce a 503. |
| Caché               | Los controllers no conocen la caché de borde: la aplican middlewares registrados por módulo. La única excepción es la landing, cuyo handler declara su propia ventana (ver [Alcance](#alcance)).                                                                                                                                                                                      |
| Colección Bruno     | Un endpoint nuevo suma su `.bru` en el mismo PR. Este documento es la fuente del contrato que el `.bru` ejercita.                                                                                                                                                                                                                                                                     |

## LiteraryWork

Las lecturas de `LiteraryWork` se montan en `/api/literary-work`. El agregado y sus vistas están en [DOMAIN_MODEL.md](DOMAIN_MODEL.md#agregado-literarywork-obra-literaria); el criterio de las entradas del catálogo, en [DOMAIN_MODEL.md](DOMAIN_MODEL.md#patrón-criterios-de-una-entrada).

| Endpoint                                 | Qué devuelve                     |
| ---------------------------------------- | -------------------------------- |
| `GET /api/literary-work`                 | Catálogo de obras                |
| `GET /api/literary-work/teasers?author=` | Avances de las obras de un autor |
| `GET /api/literary-work/:slug`           | Obra completa                    |

### Obra completa por slug

`GET /api/literary-work/:slug` devuelve la obra con **todas** sus secciones.

| Aspecto         | Contrato                                                                                                                                                                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Params          | `{ slug: string }`, con el `slugParamSchema` de `src/api/schemas/common.schemas.ts`: formato del value object `Slug`, sin mayúsculas.                                                                                                       |
| Respuesta 200   | `LiteraryWork` serializado a JSON, con la forma de la interfaz de dominio. `content` transporta todas las secciones: `sectionCount === content.length`.                                                                                     |
| Respuesta 404   | `{ error }` cuando el slug no existe, y la misma respuesta cuando no tiene formato de `Slug` (ver [Convenciones](#convenciones)). El controller atrapa `LiteraryWorkNotFoundError` en vez de dejar que degrade al 500 del `onError` global. |
| Fecha           | `publishedAt` se resuelve en la query con `coalesce(publishedAt, _createdAt)` (`src/api/_queries/literary-work.query.ts`): cae al `_createdAt` del documento cuando el campo editorial no está cargado, en vez de quedar sin valor.         |
| Nota editorial  | `editorialNote` viaja solo si la obra la tiene. Una obra sin nota no lleva el campo, no un string vacío.                                                                                                                                    |
| Caché           | Cacheable en el borde. Ver [Caché de borde](#caché-de-borde).                                                                                                                                                                               |
| Colección Bruno | `docs/api/bruno/literary-work/get-literary-work-by-slug.bru`                                                                                                                                                                                |

### Catálogo de obras

`GET /api/literary-work` devuelve una entrada por obra, para la superficie `/literary-work`.

| Aspecto          | Contrato                                                                                                                                                                                                                                                                                                |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Query params     | Ninguno. El schema está declarado y es estricto (`literaryWorkCatalogQuerySchema = z.strictObject({})`): cualquier param, `author` incluido, responde 400. Los avances por autor están en `/teasers`. El schema es el lugar donde la paginación sumaría `limit` y `offset`.                             |
| Respuesta 200    | `Catalog<LiteraryWorkCatalogEntry>`, o sea `{ entries, total }`. Cada entrada transporta `kind` (el discriminante), `slug`, `title`, `authors{slug, name}`, `totalReadingTime` y `tags{slug, title}`: ni `_id`, ni portada, ni extracto. Un catálogo vacío es `{ entries: [], total: 0 }`, no un error. |
| Orden            | Por slug, con desempate por `_id` en la query. Nadie lo reordena después, ni el service ni la página. `total` cuenta las entradas que publica el catálogo, después de excluir lo mal formado y antes de paginar: hoy coincide con `entries.length`.                                                     |
| Obra mal formada | Se excluye y se registra como `[LiteraryWork] Obra mal formada excluida del catálogo: "<slug>"`, con la causa. No cuenta en `total`. Una obra sin `totalReadingTime` persistido es mal formada (ver [Tiempo de lectura](DOMAIN_MODEL.md#tiempo-de-lectura)).                                            |
| Registro         | Se registra antes que `/teasers` y que `/:slug`, en el mismo mount.                                                                                                                                                                                                                                     |
| Caché            | La hereda por el comodín `/literary-work/*`, que cubre también la raíz. Ver [Caché de borde](#caché-de-borde).                                                                                                                                                                                          |
| Colección Bruno  | `docs/api/bruno/literary-work/get-literary-works.bru`                                                                                                                                                                                                                                                   |

### Avances por autor

`GET /api/literary-work/teasers?author=<slug>` devuelve los avances de las obras de un autor. Los consumen el perfil del autor y las sugerencias de lectura.

| Aspecto          | Contrato                                                                                                                                                                                                                |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Query params     | `{ author: string }`, **obligatorio**: slug del autor, con el mismo formato que `Slug`. Si falta o lo viola, 400. Ningún consumidor pide los avances sin acotar, y sin filtro el endpoint serviría la colección entera. |
| Respuesta 200    | `LiteraryWorkTeaser[]` ordenado por título. Cada avance trae la metadata de tarjeta y el extracto de la sección de apertura. Un autor sin obras, o inexistente, es `[]`, no 404.                                        |
| Obra mal formada | Se descarta y se registra como `[LiteraryWork] Obra mal formada descartada de los avances: "<slug>"`, con la causa. Si todas son mal formadas, la respuesta es `[]`.                                                    |
| Caché            | La hereda por el comodín `/literary-work/*`. La clave del CDN incluye el query string: una entrada por autor.                                                                                                           |
| Colección Bruno  | `docs/api/bruno/literary-work/get-literary-work-teasers.bru`                                                                                                                                                            |

El listado vive acá y no en el módulo `author`, porque la bibliografía de un autor es una **proyección derivada del Acervo**: una query y no una relación persistida. `Author` no transporta obras. La asimetría con `Collection`, que sí las transporta, es deliberada: una colección es una selección permanente con invariante propia, y la bibliografía no tiene invariante que custodiar.

El repository admite además filtrar por un lote de slugs, un criterio que el endpoint no expone.

### Lectura de una sección puntual

La obra se sirve completa por slug y no existe ninguna variante de obtención parcial. Se difiere hasta que haya un consumidor que necesite traer una sección suelta, lo que no pasa mientras el corpus sea mono-sección: la navegación multi-sección está en #1854.

Dos piezas ya sirven de base. Cada sección transporta su `position` (0-based), una identidad numérica estable e independiente del índice del array de la respuesta. Y la query `literaryWorkSectionBySlugQuery` ya proyecta la metadata junto al cuerpo de una sola sección, aunque ningún endpoint la consuma todavía.

### Consumo desde el frontend

El body de la respuesta **es** la proyección serializada del agregado: no se define un shape distinto, porque con un solo cliente y sin versionado una tercera forma solo sumaría riesgo de deriva. Pero el **tipo** con el que el frontend lo recibe no es `LiteraryWork`, porque la serialización pierde exactamente lo que hace dominio al dominio:

- **Métodos.** `SectionTitle.toAnchor()` no viaja por JSON: tipear la respuesta como `LiteraryWork` fallaría en runtime al invocarlo.
- **Brands.** `Slug`, `SanitizedHtml` y `ReadingTime` existen solo en compilación, y `HttpClient.get<T>` es un cast, no una validación.
- **`Object.freeze`.** La inmutabilidad en runtime no viaja en el JSON de la respuesta.

| Pieza         | Contrato                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DTO           | `literaryWorkDtoSchema` (zod/mini) es la fuente única del contrato, y `LiteraryWorkDto = z.infer<...>` evita un tipo mantenido a mano que derive. Vive en el kernel (`@models/literary-work.dto.ts`) para que lo compartan el backend y el frontend. Describe el agregado serializado: `title` de sección como `{ value: string }`, `bodyHtml` como string, `editorialNote` opcional. Los tipos anémicos anidados (`Author`, `Tag`, `Media`, `Resource`) se validan como **opacos** con `opaqueDomainObject` (que sean un objeto): su contrato es de sus propios módulos. Cuándo usarlo y cuándo no, en [`domain-model.md`](../.claude/references/domain-model.md#validación-en-runtime-zod). |
| Rehidratación | `HttpLiteraryWorkApi` es el ACL del frontend, simétrico al del repository de Sanity. Valida la respuesta con `literaryWorkDtoSchema.parse(...)` en la frontera y mapea el DTO con las mismas factories del dominio (`createLiteraryWork`, `createSanitizedHtml`, `createAttributedText`, …). Son **dos capas complementarias**: zod valida shape y tipos, las factories hacen cumplir las invariantes, y ambas lanzan en la frontera, no en una plantilla. La descripción de los medios, que cruza como objeto opaco, se rehidrata con `createSanitizedHtml` igual que el cuerpo y los epígrafes.                                                                                             |
| Superficie    | El DTO **no sale del provider**: services, signals públicas y componentes consumen `LiteraryWork` y sus vistas, nunca el DTO.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Avances       | `GET /api/literary-work/teasers` se valida con `literaryWorkTeaserListDtoSchema` y se rehidrata con `toLiteraryWorkTeaser`, que reconstruye `slug`, `totalReadingTime` y el extracto por sus factories.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Catálogo      | `GET /api/literary-work` se valida con `literaryWorkCatalogDtoSchema` y se rehidrata con `toLiteraryWorkCatalog`, que reutiliza `createLiteraryWorkCatalogEntry` y `createCatalog`. Autores y etiquetas se validan en profundidad, no como opacos, porque esos dos campos son exactamente el contrato de la entrada. Un campo de más en la respuesta no llega al dominio.                                                                                                                                                                                                                                                                                                                     |

**Garantía de transporte.** Todo campo HTML de la respuesta es salida del pipeline de Markdown: ver [MARKDOWN_PIPELINE.md → Contrato del pipeline](MARKDOWN_PIPELINE.md#contrato-del-pipeline).

`LiteraryWorkApi` expone `getBySlug`, `getTeasers` y `getCatalog`. El token es tree-shakable y la implementación, `HttpLiteraryWorkApi`; el patrón de los API providers está en [`clean-architecture.md`](../.claude/references/clean-architecture.md).

**El mismo patrón en los demás providers.** DTO `zod/mini` en `@models/*.dto.ts`, `parse` en la frontera y rehidratación por las factories del dominio rigen también fuera de `LiteraryWork`:

| Provider                               | DTO y rehidratación                                                                                                                                                                                                                                        |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `HttpCollectionApi`                    | La colección por slug y el listado de teasers. Cada teaser se rehidrata con `toCollectionTeaser`, que reconstruye `description` con `createSanitizedHtml`.                                                                                                 |
| `HttpAuthorApi.getBySlug`              | `authorProfileDtoSchema` + `toAuthorProfile`: `biography` por `createSanitizedHtml`, `createdAt` y `updatedAt` por `createIsoDateTime`. `getAll` no transporta HTML y sigue sin validar.                                                                   |
| `HttpContentApi.getLandingPageContent` | `landingPageContentDtoSchema` + `toLandingPageContent`: valida el sobre y solo `collections` en profundidad, vía `toCollectionTeaser`. Campañas, más leídas, últimas lecturas y autores destacados cruzan como objetos opacos, porque no transportan HTML. |

Un `parse` fallido se propaga por el observable, sin `catchError`: el error aparece en la frontera y no en una plantilla.

**Alternativa descartada.** Volver el modelo serializable de forma transparente, demoviendo `toAnchor()` a una función pura y compartiendo el tipo de dominio como contrato de la respuesta, sin un DTO propio. Renuncia al modelo rico, y las factories ya existen y están testeadas: rehidratar cuesta poco frente a recuperar métodos, brands re-validados e inmutabilidad en el cliente.

## Caché de borde

Las lecturas del sitio se sirven desde la caché del CDN con un TTL corto y un `stale-while-revalidate` largo. Un hit elimina de una vez el fetch a Sanity, la transformación de Markdown a HTML y el render SSR. El contenido de una obra ya publicada no cambia, así que el miss es el caso raro.

**Sin invalidación explícita.** No hay purge al publicar: la frescura la da el `stale-while-revalidate`. Vencido el TTL, el CDN sigue sirviendo la copia al instante y revalida contra el origen en background, así que el lector nunca espera y una edición se ve en la visita siguiente al vencimiento. Un purge por webhook habría exigido un módulo, un secreto compartido, verificación de firma y un alta manual, para acelerar la propagación de un evento infrecuente por diseño: la corrección de una obra ya publicada.

### Mecánica

| Elemento          | Diseño                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Qué se cachea     | La **respuesta entera**: el HTML de las páginas SSR y el JSON de las rutas de lectura del API. No hay un derivado intermedio.                                                                                                                                                                                                                                                                                                                                               |
| Páginas SSR       | Middleware `ssrCacheControl` (`src/api/_middleware/ssr-cache-control.middleware.ts`), registrado en `src/create-http-app.ts`. **Guarda anti-CSR:** bufferiza el body (`c.res.clone().text()`) y busca el marcador `ng-server-context="ssr"` antes de cachear. El fallback CSR degradado responde el mismo `200 text/html` sin ningún header distintivo, y cachearlo serviría una página vacía durante todo el TTL. No cachea respuestas que no sean 200.                    |
| Endpoints JSON    | Middleware `readCacheHeaders` (`src/api/_middleware/read-cache-headers.middleware.ts`), registrado por módulo en `src/api/routes.ts`. Solo actúa sobre un 200, y no inspecciona el body: el JSON lo produce el controller y es determinístico. Un handler que ya se declaró `no-store`, o que trae su propio `CDN-Cache-Control`, gana sobre el default del módulo.                                                                                                         |
| Headers           | `CDN-Cache-Control` (RFC 9213) lleva `max-age` + `stale-while-revalidate=604800` (7 días), y solo lo honra el CDN. Va `max-age` y no `s-maxage` porque Cloudflare descarta el `stale-while-revalidate` de una directiva con `s-maxage`. `Cache-Control` del browser es `public, max-age=0, must-revalidate`: el TTL vive en un solo lugar, porque con uno propio en el navegador una edición ya revalidada por el CDN seguiría sin verse hasta que venciera el del browser. |
| `x-request-id`    | Se quita de las respuestas cacheables. El id de quien produjo el miss quedaría congelado en la copia y se devolvería idéntico a todos los hits, lo que rompe la correlación de logs en vez de ayudarla.                                                                                                                                                                                                                                                                     |
| Fuente única      | `applyReadCacheHeaders` (`src/api/_helpers/cache-control.ts`) emite ambos headers. Los dos middlewares lo llaman, así que la política tiene un solo dueño.                                                                                                                                                                                                                                                                                                                  |
| TTL del CDN       | Variable `READ_CACHE_TTL` (`environment.readCacheTtl`), en segundos. Si no está seteada, o no es un entero positivo, vale el default de **300** (5 minutos): un valor no entero invalida la directiva `max-age` y el borde dejaría de cachear en silencio. Es la ventana de propagación de una edición, no un límite de disponibilidad. En CI sale de la variable de repo `READ_CACHE_TTL`, que `deploy.yml` pasa al Worker con `--var`.                                    |
| Corte por entorno | `applyReadCacheHeaders` no emite nada fuera de producción (`APP_ENV=production`), coherente con `noindexNonProduction`: un preview comparte el CDN y serviría contenido de un dataset que no es el de producción. La condición vive en el helper y no en cada llamador. En Cloudflare, además, solo el Worker de producción activa Workers Cache (ver [CLOUDFLARE.md](CLOUDFLARE.md)).                                                                                      |

La clave de caché del CDN incluye el query string: una ruta con variantes por query se cachea por variante.

### Alcance

La política es **del sitio**, no de una obra. El registro es explícito, por módulo y por página, y nunca un middleware global: cada módulo decide qué respuestas son cacheables, y uno ciego cachearía las que no corresponde.

| Superficie        | Qué cubre                                                                                                                                                                           |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Páginas SSR       | `/`, `/about`, `/collection`, `/collection/*`, `/author/*`, `/authors`, `/literary-work` y `/literary-work/*`: las rutas que `app.routes.server.ts` declara `RenderMode.Server`.    |
| Módulos del API   | `/author`, `/collection`, `/content`, `/contributor` y `/literary-work`, cada uno en par (`/x` y `/x/*`) porque el comodín de Hono exige al menos un segmento.                      |
| Fuera de la caché | `/og`, cuya caché es otra decisión, y las páginas `Prerender`, cuyo HTML sale del build y no consulta a Sanity: Angular emite `ssg` y el marcador de la guarda anti-CSR no aparece. |

**El TTL es único, salvo la landing.** `GET /api/content/landing-page` comparte el TTL pero declara su propio `stale-while-revalidate` de 1 día (`applyLandingPageCacheHeaders`), que el middleware respeta en vez de pisar: la landing rota cada semana bajo el mismo path, y la ventana larga de lectura sobreviviría a la rotación sirviendo la semana anterior como vigente. Solo un 200 lleva esa ventana, porque una copia de error cacheada serviría un 404 o un 500 como si fuera la semana vigente.

**El trade-off de frescura.** La ventana de propagación de una edición alcanza también al contenido rotativo de la home y a las colecciones, que se editan más seguido que una obra publicada.

**El orden de registro es parte del mecanismo.** Los handlers de los controllers no llaman `next()`, así que un middleware registrado después de ellos no correría nunca y la caché se apagaría en silencio. `src/api/routes.spec.ts` es la guardia: afirma el conjunto exacto de módulos cacheados, escrito a mano y no derivado del registro, y que cada uno se registre antes de su controller. Sumar un módulo obliga a decidir su cacheabilidad en vez de heredarla por olvido.

### Invariante de deploy

El corte por entorno mira `environment.production`, o sea `APP_ENV`, no qué dataset se está leyendo. Da por supuesto que un deploy marcado como producción lee el dataset de producción. Si no fuera así —una prueba, una variable mal puesta—, ese contenido se serviría desde un CDN compartido en todas las superficies de arriba.

`deploy.yml` sostiene el supuesto: `APP_ENV` y `SANITY_STUDIO_DATASET` salen de la misma expresión sobre la rama, así que el workflow no puede separarlos. Un `wrangler deploy` hecho a mano con `--var` sí puede, y nada lo verifica en runtime. Si alguna vez conviene volverlo verificable, la vía es comparar además el dataset efectivo contra el esperado.
