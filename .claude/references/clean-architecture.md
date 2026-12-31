<!-- Fuente: CLAUDE.md | Adaptado para La Cuentoneta -->

# Principios de Clean Architecture

Construir sistemas **mantenibles, testeables e independientes** de los detalles externos (Sanity, Hono, Angular, el navegador). En cuentoneta esto se traduce en una sola idea operativa: **el modelo de dominio (`Author`, `LiteraryWork`, `Collection`, …) no conoce ni a GROQ ni al cliente HTTP**; los detalles externos se traducen en los bordes vía la **ACL de mappers**.

## Principios arquitectónicos centrales

### La regla de dependencia

- Las dependencias del código fuente apuntan **solo hacia adentro**, hacia las políticas de más alto nivel (el dominio).
- Nada de un círculo interno puede saber algo de un círculo externo.
- Los formatos de datos de los círculos externos (p. ej. el shape crudo de una query GROQ, los tipos generados de Sanity) **no deben usarse** en los círculos internos.
- Es la regla que prevalece sobre todas las demás y la que hace que la arquitectura funcione.

### Las capas en cuentoneta (de adentro hacia afuera)

| Capa                        | Contenido                                                        | Ejemplo en cuentoneta                                                           |
| --------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| **Modelo de dominio**       | Tipos de negocio y datos críticos, sin dependencias de framework | `Author`, `LiteraryWork`, `Collection`, `Resource` (`@models/*`)                |
| **Casos de uso / lógica**   | Reglas de aplicación: leer, mapear, coordinar                    | `getAuthorBySlug`, `getAllAuthors`, `getLiteraryWorkBySlug` (services)          |
| **Adaptadores de interfaz** | Traducen datos entre la lógica y los formatos externos           | Controllers Hono, **mappers / ACL** (`src/api/_utils/`), API services del front |
| **Frameworks y drivers**    | Detalles externos                                                | Sanity/GROQ, Hono, `@sanity/client`, Angular, el navegador                      |

### Principios de independencia

- **Independencia del framework** — Hono, Angular y Sanity son herramientas, no restricciones que dicten el modelo de dominio.
- **Independencia de la UI** — los componentes Angular signals-first pueden cambiar sin tocar las reglas de negocio.
- **Independencia de la persistencia** — el dominio no está atado a Sanity; cambiar de CMS afectaría solo a repositories y mappers.
- **Independencia de agencias externas** — el dominio no sabe nada del mundo exterior (Clarity, OG, etc.).

### Testabilidad por diseño

- Las reglas de negocio se testean sin UI, sin Sanity y sin servidor web.
- Los tipos de dominio son objetos planos sin dependencias de framework.
- Los services se testean sustituyendo el repository por un doble (nombrado por comportamiento — `Stub*`/`Fake*`, ver más abajo): ver los `*.service.spec.ts` existentes (`content.service.spec.ts`, `sitemap.service.spec.ts`).

### Cruce de fronteras

- Definir fronteras claras entre componentes con distintas tasas de cambio (la query GROQ cambia más seguido que el tipo de dominio).
- Cruzar fronteras vía **inversión de dependencias**: las capas internas definen la forma del dato; las externas se adaptan a ella.
- Lo que cruza la frontera hacia el frontend es siempre **modelo de dominio mapeado**, nunca el resultado crudo de Sanity.

---

## La regla de dependencia aplicada al backend

El backend es **Hono plano** (no OpenAPIHono). Cada módulo en `src/api/modules/<dominio>/` sigue **controller → service → repository**, con los **mappers (ACL)** traduciendo Sanity/GROQ al dominio.

```
HTTP → controller → service → repository → Sanity (GROQ)
                       │            │
                       │            └─ fetch*()   devuelve el resultado CRUDO de Sanity
                       └─ get*()    llama al repository y MAPEA al dominio vía la ACL (_utils)
```

- **Controller** (`<dominio>.controller.ts`): rutas Hono, validación con `zValidator('param'|'query', schema)`, delega en el service. No conoce GROQ.
- **Service** (`<dominio>.service.ts`): lógica de aplicación. `get*()` para lecturas; envuelve al repository y mapea al dominio.
- **Repository** (`<dominio>.repository.ts`): acceso a datos. `fetch*()` ejecuta `readClient.fetch(query, params)` (GROQ) y devuelve el shape **crudo**. El cliente se importa de `_helpers/sanity-connector`.
- **ACL / mappers** (`src/api/_utils/functions.ts` y `*.functions.ts` vecinos): funciones puras (`mapAuthor`, `mapAuthorTeaser`, `mapResources`, …) que traducen Sanity → dominio. Es el punto donde el shape externo **deja de propagarse hacia adentro**.

> Las queries GROQ viven en `src/api/_queries/`, los schemas Zod del módulo en `<dominio>.schema.ts`. Detalle completo del flujo: [`sanity-acl.md`](sanity-acl.md).

La dirección de las dependencias respeta la regla: el **service** (lógica) depende de la **abstracción** del repository, no del cliente de Sanity; el **dominio** no depende de nadie.

---

## La regla de dependencia aplicada al frontend

Angular **signals-first** (sin NgRx). Los componentes y servicios consumen **modelo de dominio**, nunca el shape de la API cruda. Los servicios de acceso a datos viven en `src/app/providers/` y exponen estado como signals; los componentes son `OnPush`, zoneless, con `@if`/`@for`.

- Los componentes no conocen URLs ni el shape de transporte: dependen de la abstracción del servicio de datos.
- Los valores derivados son `computed()` / `toSignal()`, nunca estado duplicado.

> Detalle: [`domain-model.md`](domain-model.md) (qué es el dominio compartido entre back y front).

---

## Qualified Implementation (convención de nombres)

La interfaz lleva el **nombre limpio** (la responsabilidad), y la **implementación** lleva un **prefijo de tecnología/propósito** (`Sanity*`, `Http*`).

El **doble de test** se nombra por lo que **es**, no con el término vago `Mock*`:

- **`Stub*`** — devuelve valores fijos e ignora la entrada. Es el caso de la mayoría de los API providers del front: `StubLiteraryWorkApi.getBySlug()` devuelve siempre la misma obra fijada por constructor, sin mirar el slug. No hay nada "en memoria" que consultar, así que llamarlo `InMemory*` prometería una implementación que no existe.
- **`Fake*`** — la **categoría**: una implementación real con un atajo (sí ejecuta lógica de verdad, pero se salta la dependencia costosa o externa). Se califica por lo que sustituye:
  - **`InMemory*`** — sustituye **almacenamiento**: un repository/DB real reemplazado por una lista en memoria. `InMemoryLiteraryWorkRepository` guarda datos reales y los consulta con lógica real, solo que sin Sanity de por medio.
  - **`Controllable*`** (o `Static*`, según el mecanismo) — sustituye un **entorno** cuyo input el test necesita fijar (viewport, reloj, random, geolocalización). `ControllableLayoutService` es el ejemplo: no reemplaza un almacén de datos, fija el viewport que el real (`WindowLayoutService`) leería de `window`. "En memoria" no distingue nada acá — todo objeto guarda su estado en memoria; lo que importa es que el input lo fija el test, no el entorno real.
- **`Spy*`** — registra las llamadas recibidas, cuando el test las inspecciona.

El **archivo** sigue siendo `<dominio>.mock.ts` y la **factory** `provide<X>ApiMock()`: ahí "mock" nombra genéricamente al proveedor del doble, no reclama una categoría de la taxonomía.

**Regla del prefijo `I`:** la interfaz **nunca** lleva prefijo `I` (no `ILiteraryWorkRepository`), sin excepciones. Si una clase necesitara el mismo nombre que la interfaz, el problema es el **nombre de la clase**, no el de la interfaz: la implementación se califica (`Sanity*`, `Http*`, `InMemory*`), o directamente no se declara la clase — ver el caso de los modelos de dominio en [`domain-model.md`](domain-model.md).

### Backend

| Rol                             | Interfaz (nombre limpio)   | Implementación real              | Doble de test                      |
| ------------------------------- | -------------------------- | -------------------------------- | ---------------------------------- |
| Repository de autores           | `AuthorRepository`         | `SanityAuthorRepository`         | `InMemoryAuthorRepository`         |
| Repository de obras literarias  | `LiteraryWorkRepository`\* | `SanityLiteraryWorkRepository`\* | `InMemoryLiteraryWorkRepository`\* |
| Repository de colecciones       | `CollectionRepository`†    | `SanityCollectionRepository`†    | `InMemoryCollectionRepository`†    |
| Repository de contenido de home | `ContentRepository`‡       | `SanityContentRepository`‡       | `InMemoryContentRepository`‡       |
| Service (impl. única)           | `AuthorService`            | `AuthorService` (mismo nombre)   | `InMemoryAuthorService`            |

- Prefijo **`Sanity*`** para implementaciones de repository respaldadas por Sanity/GROQ.
- El doble se nombra por su comportamiento (`Stub*` / `Fake*` — `InMemory*` para almacenamiento — / `Spy*`), **jamás `Mock*`**. Un repository de test con datos cargados en memoria sí es un `InMemory*Repository` (un fake de almacenamiento); uno que devuelve una lista fija es un `Stub*Repository`.
- Los services de implementación única **conservan el nombre de la interfaz** (sin prefijo, sin sufijo `Impl`).

> Nota sobre el estado actual: hoy `author`, `contributor` y `sitemap` exponen funciones (`getAuthorBySlug`, `fetchAllAuthors`) más que clases con interfaz explícita, así que **los nombres de esta tabla son ilustrativos de la convención, no símbolos existentes para esas filas** — las clases llegan con #1503. La convención rige al introducir abstracciones de repository/service o sus dobles de test, y es la dirección a la que tienden los `*.service.spec.ts`.
>
> \* Contrato en `docs/SANITY.md` (Repository de LiteraryWork). `LiteraryWork` es la primera fila con
> clases reales: `SanityLiteraryWorkRepository`/`InMemoryLiteraryWorkRepository` implementan el puerto
> `LiteraryWorkRepository` (`src/api/modules/literary-work/literary-work.repository.ts`). Divergencia
> intencional respecto del resto de la tabla: acá la ACL (traducción raw Sanity → dominio) no es un
> mapper separado en `_utils/`, sino **métodos privados del repository** — el repository es dueño de
> su propia ACL, la dirección objetivo del patrón. El **service** (`getLiteraryWorkBySlug`,
> `literary-work.service.ts`) recibe dominio ya mapeado: resuelve el caso "no encontrado"
> (`LiteraryWorkNotFoundError`) y toma el repository por parámetro con default, sin capa de mappers
> intermedia.
>
> † Mismo patrón que la fila anterior, aplicado a `Collection`: puerto, adaptador de Sanity con la ACL
> en privados, y doble en memoria. Se distingue con otra marca por lo que expone: dos lecturas —la
> colección por slug, que transporta sus obras, y el catálogo, que devuelve teasers— y un error propio
> ante datos que no permiten construir el agregado, distinto del de "no encontrado".
>
> ‡ Mismo patrón otra vez, aplicado a `content` (la landing page y el contenido rotativo). Se
> distingue con su propia marca porque, además de tener la ACL en privados, es el único de los tres
> que **reutiliza** la ACL de otro repository: para el teaser de colección de la landing llama a
> `mapSanityCollectionTeaser` (`collection/collection-teaser.acl.ts`) en vez de reensamblarlo — ver
> [`sanity-acl.md`](sanity-acl.md#por-qué-existe-el-acl). El controller adoptó además el helper
> `respond()` con errores tipados en `content.errors.ts` (`LandingPageNotFoundError`,
> `MalformedLandingPageError`, `RotatingContentNotFoundError`), en vez de un `try/catch` ad hoc por ruta.

### Frontend

| Rol                     | Interfaz + token (tree-shakable) | Implementación          | Doble de test               |
| ----------------------- | -------------------------------- | ----------------------- | --------------------------- |
| API de autores          | `AuthorApi`\*                    | `HttpAuthorApi`\*       | `StubAuthorApi`\*           |
| API de obras literarias | `LiteraryWorkApi`\*              | `HttpLiteraryWorkApi`\* | `StubLiteraryWorkApi`\*     |
| API de colecciones      | `CollectionApi`*                 | `HttpCollectionApi`*    | `InMemoryCollectionApi`*    |
| Service (impl. única)   | `LayoutService` (token homónimo) | `WindowLayoutService`   | `ControllableLayoutService` |

> Los dobles de API son **`Stub*`** (devuelven canned, ignoran la entrada) salvo `InMemoryCollectionApi`, que consulta las colecciones que recibe por slug y responde 404 ante una que no tiene, como el endpoint: sustituye el almacén del backend, no solo la respuesta. El de `LayoutService` es un **`Fake*` de entorno**, calificado `Controllable*` porque el viewport lo fija el test (`simulateViewport()`), no `window` como en el real (`WindowLayoutService`). No es `InMemory*`: no sustituye almacenamiento, sustituye el navegador. La diferencia no es de capa sino de qué sustituye el doble — ver la taxonomía de arriba.
>
> \* Contrato en `docs/API.md` (consumo desde el frontend): el transporte es el DTO de cada respuesta —`LiteraryWorkDto`, `LiteraryWorkTeaserDto` y `LiteraryWorkCatalogDto` para las obras; `CollectionDto` y `CollectionTeaserDto` para las colecciones; `AuthorProfileDto` para el perfil del autor— y el provider `Http*` lo **rehidrata** al dominio con las mismas factories de dominio que el backend. Qué factory rehidrata cada campo, provider por provider, está en `docs/API.md`; el backend llega a `SanitizedHtml` desde Markdown, vía `markdownToSanitizedHtml`. Es un ACL de frontend simétrico al del repository: un DTO inválido lanza en el provider, no en un template. `HttpAuthorApi` rehidrata solo `getBySlug`: `getAll` no transporta HTML y no se valida.

- Prefijo **`Http*`** para implementaciones de servicios de API basadas en HTTP.
- Un service **con doble de test** usa el par interfaz + `InjectionToken` homónimo, igual que los API providers: real y doble son dos implementaciones intercambiables del mismo contrato. `LayoutService` es el caso — interfaz + token `LayoutService`, real `WindowLayoutService` (prefijo de mecanismo), doble `ControllableLayoutService` (`layout.mock.ts`). Un service de **implementación única sin doble** (`SchemaOrgService`) no necesita ni interfaz ni token: se inyecta la clase directamente.
- El token de un API provider es **tree-shakable**: `new InjectionToken<<X>Api>('<X>Api', { providedIn: 'root', factory: () => inject(Http<X>Api) })`. La factory por defecto es lo que permite que la implementación viaje al chunk de quien la inyecta; un `provide<X>Api()` eager en la configuración de la aplicación la fijaría en el chunk inicial aunque su consumidor viva detrás de una ruta perezosa. Por eso **no existe** `provide<X>Api()`: el contrato se resuelve solo. El doble sí se cablea explícito, con `provide<X>ApiMock()` y `makeEnvironmentProviders`, y su provider tiene precedencia sobre la factory en cualquier nivel del árbol de inyectores.
- **Archivos (2 por API provider):**
  - `<dominio>.provider.ts` — la interfaz `<X>Api`, `Http<X>Api implements <X>Api` y el `InjectionToken` homónimo. Los tres viven juntos porque la declaración mergeada tipo+valor de `<X>Api` solo funciona si interfaz y token se declaran en el **mismo** módulo, y la factory necesita referenciar la implementación: separarlos obligaría a un alias permanente en cada consumidor.
  - `<dominio>.mock.ts` — `Stub<X>Api` (los API providers devuelven canned) + `provide<X>ApiMock()`.
- Un service con doble pero **sin** este layout —`LayoutService`— conserva su archivo de interfaz aparte (`layout.interface.ts`) y su `provide*()` explícito: lo inyecta el shell de la aplicación, así que no hay nada que diferir.

**Resumen de reglas:**

- Interfaz sin prefijo `I`, sin excepciones.
- `Sanity*` para repositories sobre Sanity/GROQ; `Http*` para API services del front.
- Doble de test nombrado por comportamiento: `Stub*` (canned), `Fake*` (implementación real con un atajo — `InMemory*` para almacenamiento, `Controllable*` para entorno), `Spy*` (registra) — nunca `Mock*`.
- Servicio de implementación única → conserva el nombre de la interfaz.
- Los prefijos de esta convención no son sufijos de tipo: la regla de directivas y pipes sin sufijo (`cuentoneta/class-name-without-type-suffix`) no los alcanza.

---

## Guías prácticas

1. **Empezar por el caso de uso** (`get*` del service) — define la intención del sistema.
2. **Diferir decisiones** — el shape de Sanity y el de transporte HTTP se deciden en los bordes, no en el dominio.
3. **Arquitectura que grita** — la estructura de `src/api/modules/<dominio>/` revela el dominio (author, literary-work, collection), no el framework.
4. **Objetos humildes** — lo difícil de testear (cliente Sanity, HTTP) queda en wrappers mínimos (repository / API service).
5. **El borde es sucio** — controllers y mappers absorben el formato externo para que el dominio quede limpio.

_Basado en Robert C. Martin, "Clean Architecture" (2018), adaptado al stack de La Cuentoneta._

---

## Referencias relacionadas

- [`sanity-acl.md`](sanity-acl.md) — el ACL central: GROQ → repository → mapper → modelo de dominio.
- [`domain-model.md`](domain-model.md) — DDD estratégico: agregados e invariantes (Author / LiteraryWork / Collection).
- [`solid.md`](solid.md) — principios SOLID (la inversión de dependencias subyace a "Qualified Implementation").
- [`cupid.md`](cupid.md) — propiedades CUPID.
