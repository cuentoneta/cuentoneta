<!-- Fuente: adaptado de ResetShop/angular-nx-standalone-starter · .claude/references/domain-model.md -->

# Modelo de Dominio — Guía estratégica (DDD)

> **Propósito:** esta referencia es la **guía conceptual/objetivo** de Domain-Driven Design para La Cuentoneta. Documenta los patrones **estratégicos** de DDD (agregados + invariantes, bounded contexts, lenguaje ubicuo, domain events, policies puras, decisiones de consistencia, value objects) re-ejemplificados con el dominio real: **Author, LiteraryWork, Collection, Resource**.
>
> **Idioma:** la guía va en **español**; el **código siempre en inglés**.
>
> **Estado del proyecto — leer primero.** Hoy cuentoneta es **DDD-lite**: módulos organizados en capas (`controller → service → repository`) con un **ACL de mappers** sólido, pero los **repositorios están acoplados a Sanity** y no existen todavía clases de agregado, specification ni domain events como código (los value objects sí, para `LiteraryWork` y `Collection`). La implementación profunda de estos patrones es un **ROADMAP**, no el estado actual:
>
> - El **modelo de dominio descriptivo** (agregados, vistas polimórficas, value objects, lenguaje ubicuo) vive en [`docs/DOMAIN_MODEL.md`](../../docs/DOMAIN_MODEL.md).
> - Las **mejoras propuestas** (domain events, specification, mapeo explícito) viven en [`docs/DDD_IMPROVEMENTS.md`](../../docs/DDD_IMPROVEMENTS.md).
> - El **issue de implementación** es **#1503**.
>
> Esta referencia es el **norte conceptual**; donde un patrón aún no esté implementado, se marca explícitamente como roadmap.

---

## Índice

1. [Estructura por bounded context](#estructura-por-bounded-context)
2. [Diseño orientado a interfaces](#diseño-orientado-a-interfaces)
3. [Vistas polimórficas (projection pattern)](#vistas-polimórficas-projection-pattern)
4. [Inmutabilidad](#inmutabilidad)
5. [Value Objects (Slug, ReadingTime, DateString)](#value-objects-slug-readingtime-datestring)
6. [Validación en runtime (Zod)](#validación-en-runtime-zod)
7. [El ACL como frontera (mappers)](#el-acl-como-frontera-mappers)
8. [Binding en componentes: solo dominio](#binding-en-componentes-solo-dominio)
9. [Patrones estratégicos](#patrones-estratégicos)
   - [Diseño de agregados](#diseño-de-agregados)
   - [Domain events](#domain-events)
   - [Type-state pattern](#type-state-pattern)
   - [Policies como funciones puras](#policies-como-funciones-puras)
   - [Principios de bounded context](#principios-de-bounded-context)
   - [Lenguaje ubicuo](#lenguaje-ubicuo)
   - [Decisiones de consistencia](#decisiones-de-consistencia)

---

## Estructura por bounded context

Organizá el modelo de dominio por **contexto acotado**. Cuentoneta define cinco (ver `docs/DOMAIN_MODEL.md`): **Acervo** (`LiteraryWork`, `Author` y `Collection` como documentos; `Resource`, `Media`, `Tag`), **Catálogo** (modelo de lectura: entradas y pertenencia), **Selecciones** (`LandingPageContent`, `ContentCampaign`, `HighlightedAuthor`, la colección como selección permanente), **Lectura** (la obra para leer; contexto condicional) y **Administración** (`Contributor`).

El contexto **no es una capa**: `controller → service → repository` y el ACL atraviesan todos los contextos.

Hoy los tipos de dominio viven en `src/models/` (frontend) y la ACL/dominio del backend en `src/api/`. La estructura **objetivo** por contexto (roadmap #1503) agrupa, por agregado, el contrato + el modelo + el mapper + su spec:

```
<contexto>/                 # p. ej. holdings/, catalog/, selections/
├── <entidad>.interface.ts   # contrato de dominio (Author, LiteraryWork, …)
├── <entidad>.mapper.ts      # factory (hace cumplir las invariantes) + traducción desde Sanity
└── <entidad>.mapper.spec.ts
```

> **Roadmap:** la separación física por carpeta de contexto es objetivo. No inventar estos archivos al implementar features actuales; seguir la organización vigente (`src/models/`, `src/api/_utils/`) hasta que #1503 la migre.

---

## Diseño orientado a interfaces

Definí **interfaces** para las entidades de dominio. Los componentes dependen de esas interfaces, nunca de un tipo de infraestructura. Esto ya rige hoy: el frontend consume `Author`, `LiteraryWork`, `Collection`, `Resource` como contratos, nunca el shape crudo de Sanity.

```typescript
// literary-work.model.ts (implementado — el contrato de dominio, sin clase que lo duplique)
interface LiteraryWorkBase {
	readonly _id: string;
	readonly slug: Slug; // business key branded, invariante única
	readonly title: string;
	readonly totalReadingTime: ReadingTime;
	readonly sectionCount: number;
	readonly tags: readonly Tag[];
}

export interface LiteraryWork extends LiteraryWorkBase {
	readonly authors: readonly Author[]; // 1..N; la obra anónima referencia al author real "Anónimo"
	readonly mediaSources: readonly Media[]; // vista completa, con la carga del recurso
	readonly content: readonly LiteraryWorkSection[];
	readonly resources: readonly Resource[];
	// …
}

export interface LiteraryWorkTeaser extends LiteraryWorkBase {
	readonly authors: readonly AuthorTeaser[];
	readonly mediaSources: readonly MediaTeaser[]; // tag + título; el avance pinta el ícono y nombra el recurso, no lo reproduce
	// …
}
```

**`mediaSources` no vive en `LiteraryWorkBase`, igual que `authors`:** cada vista lo declara con su propio tipo, porque su proyección GROQ difiere. La vista completa trae `Media[]` (con `data` obligatorio); las vistas de teaser/navegación traen `MediaTeaser[]` (solo `type`), que es lo único que su proyección resuelve — detalle completo en [`docs/DOMAIN_MODEL.md`](../../docs/DOMAIN_MODEL.md#media-contenido-multimedia).

A diferencia de esta interfaz ya implementada, `Author` (`author.model.ts`) sigue siendo anémica: primitivos sin factory que valide invariantes — ver el contraste completo en [Diseño de agregados](#diseño-de-agregados).

**Sin prefijo `I`.** La interfaz de dominio lleva el **nombre limpio** (`LiteraryWork`, `Collection`, `Author`, `Resource`) y **nunca** el prefijo `I` — ver [`CLAUDE.md` → Naming](../../CLAUDE.md#naming). No se declara una clase homónima que duplique el contrato: quien hace cumplir las invariantes es la **factory** del mapper, que devuelve un objeto congelado tipado como la interfaz.

### Factory functions

La factory es el **único** punto de construcción de un objeto de dominio: ahí se validan las invariantes y se devuelve el contrato ya congelado. Es la evolución natural del rol que hoy cumplen los mappers del ACL (`mapAuthor`, `mapAuthorTeaser`), que devuelven objetos planos tipados:

```typescript
// literary-work.model.ts — implementado
interface CreateLiteraryWorkOptions {
	slug: string;
	title: string;
	authors: readonly Author[];
	content: readonly LiteraryWorkSection[];
	// …
}

export function createLiteraryWork(options: CreateLiteraryWorkOptions): LiteraryWork {
	if (options.title.trim() === '') {
		throw new Error(`LiteraryWork inválida: título vacío (slug "${options.slug}")`);
	}
	if (options.content.length === 0) {
		throw new Error(`LiteraryWork inválida: sin secciones de contenido (slug "${options.slug}")`);
	}
	if (options.authors.length === 0) {
		throw new Error(`LiteraryWork inválida: sin autores (slug "${options.slug}")`);
	}
	return Object.freeze({
		...options,
		slug: createSlug(options.slug),
		totalReadingTime: sumReadingTimes(options.content.map((s) => s.readingTime)),
		sectionCount: options.content.length,
	});
}
```

**Reglas:**

- **Options object** para funciones con 3+ parámetros.
- Mantené las interfaces de options **privadas** (no exportadas) — TS infiere el tipo en el call site.
- Devolvé el **tipo de la interfaz** de dominio.
- La construcción pasa **siempre** por la factory: es el único lugar donde una invariante puede quedar sin verificar.

**`create*` y `to*`.** En el frontend conviven dos funciones con roles distintos, y una no reemplaza a la otra:

| Prefijo   | Dónde vive   | Recibe                         | Hace                                                                                                                     |
| --------- | ------------ | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `create*` | `*.model.ts` | datos ya tipados como dominio  | Es la factory: valida las invariantes del agregado o value object y devuelve el objeto congelado.                        |
| `to*`     | `*.dto.ts`   | el DTO que ya validó su schema | Mapea DTO → dominio: rehidrata cada campo con su factory (`createSanitizedHtml`, `createSlug`, …) y delega en `create*`. |

```typescript
// collection.dto.ts
export function toCollectionTeaser(dto: CollectionTeaserDto): CollectionTeaser {
	return createCollectionTeaser({ ...dto, description: createSanitizedHtml(dto.description) });
}
```

El `to*` vive en el módulo del DTO y no en el provider para que todo provider que reciba el mismo DTO lo rehidrate igual: `toCollectionTeaser` lo usan `HttpCollectionApi.getAll` y la landing de `HttpContentApi`.

---

## Vistas polimórficas (projection pattern)

Un agregado expone **múltiples interfaces** para distintos casos de uso, optimizando la transferencia de datos. Este patrón **ya está implementado** y es central en cuentoneta:

```typescript
LiteraryWork; // vista completa: secciones, autores completos, tags
LiteraryWorkTeaser; // avance: para selecciones y para las listas de obras dentro de un destino (perfil del autor, página de colección); extracto del arranque + autores resumidos
LiteraryWorkNavigationTeaser; // mínima, sin autores, para navegación
LiteraryWorkNavigationTeaserWithAuthors; // mínima + autores resumidos
LiteraryWorkCatalogEntry; // entrada del catálogo: lo mínimo que justifican los criterios de acceso, localización y decisión
```

```typescript
// El resto del Acervo sigue el mismo patrón (real, vigente):
Author;
AuthorTeaser;

Collection;
CollectionTeaser;
```

Cada vista es una proyección coherente del mismo agregado; el mapper correspondiente del ACL produce exactamente la vista que la query GROQ pidió.

---

## Inmutabilidad

Los objetos de dominio deben ser **inmutables** tras su construcción:

```typescript
export interface LiteraryWorkBase {
	readonly _id: string;
	readonly slug: Slug;
	readonly title: string;
	readonly totalReadingTime: ReadingTime;
	readonly sectionCount: number;
	readonly tags: readonly Tag[];
}
```

- Marcá todas las propiedades `readonly`.
- Usá `readonly T[]` para arrays.
- Calculá los valores derivados en la factory, antes de congelar el objeto.
- `readonly` es una garantía **de tipos** (desaparece en runtime); el `Object.freeze` de la factory es la que sobrevive a la compilación.

El texto vinculado a contenido (`Markdown` → `SanitizedHtml`) **se trata como inmutable**: una vez producido por el pipeline, no se modifica en la aplicación.

---

## Value Objects (Slug, ReadingTime, DateString)

Un **Value Object** no tiene identidad propia: representa un concepto del dominio, es inmutable y se compara por su contenido. Hoy `Author` sigue usando **tipos primitivos** para estos conceptos (`slug: string`, `bornOn?: DateString`) — promoverlos a value objects es **roadmap (#1503)**, sin cambios. `LiteraryWork` ya implementa el patrón en producción: `Slug`, `WordCount`, `ReadingTime`, `Markdown`, `SanitizedHtml`, `SectionTitle` en `src/models/*.model.ts` (branded types + factory `create*` que valida y lanza), con specs, más `createIsoDateTime` en `src/utils/date.utils.ts`; los contratos están en `docs/DOMAIN_MODEL.md` ([Objetos de valor brandeados](../../docs/DOMAIN_MODEL.md#objetos-de-valor-brandeados)). `Collection` también lo adopta para su `Slug`. Los ejemplos de `Slug`/`ReadingTime` de abajo muestran esa implementación real; `DateString` (`Author.bornOn`/`diedOn`) sigue siendo el ejemplo roadmap, sin factory validadora.

### Slug — clave de negocio

`slug` es el patrón **Business Key** del proyecto: identificador amigable, único e **inmutable** que reemplaza al `_id` técnico de Sanity en URLs y rutas (`/literary-work/el-fin`, `/author/jorge-luis-borges`). El `_id` se reserva para GROQ y manipulación en la capa de datos.

```typescript
// slug.model.ts — implementado
export type Slug = string & { readonly __brand: 'Slug' };

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isSlug(value: unknown): value is Slug {
	return typeof value === 'string' && SLUG_PATTERN.test(value);
}

export function createSlug(value: string): Slug {
	if (!isSlug(value)) {
		throw new Error(`Slug inválido: "${value}"`);
	}
	return value as Slug;
}
```

`isSlug` es la **única** definición del formato y la consumen las fronteras que reciben o publican un slug, en vez de declarar cada una su propia regex. Una frontera más permisiva que `createSlug` deja pasar un valor que el dominio no puede construir, y la falla aparece recién al servirlo.

### ReadingTime — minutos de lectura

Invariante: el tiempo de lectura es un **número positivo** (`>= 1`). Como value object encapsula esa invariante en un solo lugar:

```typescript
// reading-time.model.ts — implementado
export type ReadingTime = number & { readonly __brand: 'ReadingTime' };

export function createReadingTime(minutes: number): ReadingTime {
	if (!Number.isInteger(minutes) || minutes < 1) {
		throw new Error(`ReadingTime inválido: ${minutes}`);
	}
	return minutes as ReadingTime;
}
```

### DateString — fechas de autor (`YYYY-MM-DD`)

`bornOn` / `diedOn` de `Author` usan el formato `YYYY-MM-DD`. La invariante de dominio — _si `diedOn` está definida, debe ser posterior a `bornOn`_ — se valida al construir el agregado `Author`, no en el value object aislado (es una regla entre dos campos del agregado).

```typescript
// objetivo (roadmap)
export type DateString = string & { readonly __brand: 'DateString' };

export function dateString(value: string): DateString {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
		throw new Error(`DateString inválida: "${value}"`);
	}
	return value as DateString;
}
```

> **Nota de estilo (CLAUDE.md):** para conjuntos cerrados de literales **nunca** usar `enum` de TS — usar `Object.freeze({...} as const)`. Esto aplica a `ResourceType.slug`, `MediaTypeKey`, `ContributorAreaType`, etc.

---

## Validación en runtime (Zod)

Zod valida **datos externos** en la frontera, antes de que el dominio confíe en su shape. Cuentoneta tiene **dos fronteras** distintas, con dos formas de import distintas — no son intercambiables:

**Backend (`src/api/**`, `@schemas/*`):** zod clásico, para params/query de los controllers Hono vía `@hono/zod-validator`. Corre en Node, donde el tamaño del paquete no importa:

```typescript
import { slugParamValidator } from '@middleware/slug-param-validator.middleware';

// en el controller Hono, para un recurso por slug (un `:slug` mal formado responde el 404 del recurso):
// slugParamValidator((slug) => new LiteraryWorkNotFoundError(slug))
```

**Frontend (`src/models/*.dto.ts`):** los DTO —cuyo schema valida la respuesta HTTP antes de mapearla a dominio— usan **`zod/mini`**, importado **como namespace**:

```typescript
// ✅ correcto — tree-shakea, solo entra al bundle lo que el schema usa
import * as z from 'zod/mini';

export const literaryWorkTeaserDtoSchema = z.object({
	slug: z.string(),
	title: z.optional(z.string()),
	// …
});

// ❌ incorrecto — `z` por nombre materializa el objeto reexportado; entra la librería entera al bundle
import { z } from 'zod/mini';
```

La forma del import no es cosmética —decide si la librería entera viaja al navegador— y con `zod/mini` el API encadenado no está disponible: el porqué, las mediciones y el enforcement están en [`typescript.md`](typescript.md#zodmini-como-namespace-en-los-dto-del-frontend).

**Tipos de otro módulo anidados en un DTO: `opaqueDomainObject`.** Cuando un DTO transporta un tipo de dominio anémico cuyo contrato es de otro módulo (`Tag`, `Media`, `Resource`, el `Author` embebido en una obra), lo declara con `opaqueDomainObject<T>()` (`@models/opaque-domain-object.dto.ts`). El schema verifica que el valor sea un objeto y le asigna el tipo `T`, sin revisar su estructura:

```typescript
import { opaqueDomainObject } from './opaque-domain-object.dto';

export const collectionDtoSchema = z.object({
	tags: z.array(opaqueDomainObject<Tag>()),
	mediaSources: z.array(opaqueDomainObject<Media>()),
	// …
});
```

El tipo que asigna es una promesa, no una verificación: un campo `SanitizedHtml` dentro de un objeto opaco nunca pasó por `createSanitizedHtml`. Por eso no se declara opaco lo que el frontend pinta con bypass del sanitizador, ni lo que una factory tiene que rehidratar. Eso se valida en profundidad, como `collections` en `landingPageContentDtoSchema`, y el componente que lo pinta recibe el tipo rehidratado: `AuthorInfoPanel` recibe `AuthorProfile`, no el `Author` opaco de una obra.

La validación cruza la frontera una sola vez; pasada esa frontera, el dominio confía en sus tipos.

---

## El ACL como frontera (mappers)

El **Anti-Corruption Layer es el patrón central** de cuentoneta y **ya está implementado**. Los resultados crudos de GROQ **nunca** se filtran al frontend: los mappers traducen el shape de Sanity al modelo de dominio.

```
GROQ → repository.fetch*()  →  service.get*()  →  mapX(raw): DomainType  →  controller
       (resultado crudo)                         (mapper / ACL en _utils)
```

- Mappers como **funciones puras**: `mapAuthor`, `mapAuthorTeaser`, `mapResources`, `mapTags`, …
- El helper de imágenes (`urlFor`) también vive en la capa de mappers, y emite la URL canónica: los parámetros de transformación los agrega el `IMAGE_LOADER` del frontend.
- Al cambiar una query GROQ o un tipo generado de Sanity, actualizá el **mapper** y los tipos de dominio en el **mismo** PR.

El ACL es la frontera explícita entre la infraestructura (Sanity) y el dominio: un cambio en el CMS no afecta al dominio mientras se mantengan los contratos. Detalle en [`sanity-acl.md`](sanity-acl.md).

---

## Binding en componentes: solo dominio

Los componentes deben hacer binding **exclusivamente** a interfaces de dominio (`Author`, `LiteraryWork`, `Collection`, `Resource`) o sus modelos. El **shape crudo de Sanity** y cualquier DTO de contrato pertenecen a la capa de API/provider — **nunca** se importan ni se referencian en componentes ni plantillas.

La frontera es clara: los repositories/services de Sanity manejan el shape crudo; desde la superficie pública del provider/store hacia arriba (componentes, plantillas), **solo** interfaces de dominio. Los modelos de dominio exponen propiedades computadas y métodos que encierran las reglas de negocio en un único lugar.

**Patrón:** el mapeo crudo → dominio se hace en la ACL (backend) y/o en el provider (frontend), de modo que las señales públicas ya exponen interfaces de dominio. El componente solo las consume.

---

# Patrones estratégicos

Las secciones de arriba son **tácticas** (_cómo_ construir bien un modelo). Las de abajo son **estratégicas**: _cuándo_ y _por qué_ aplicar esas tácticas y cómo se relacionan los modelos en el sistema. Son conceptos DDD framework-agnósticos adaptados al dominio TypeScript de cuentoneta.

## Diseño de agregados

Un **agregado** es un cluster de objetos de dominio tratado como una unidad para cambios de datos. Un objeto es la **raíz de agregado** — el único punto de entrada, responsable de hacer cumplir cada invariante del cluster. Los callers tienen referencia a la raíz, nunca a sus internos.

**Cómo identificar la raíz:** buscá la entidad que **posee más invariantes de negocio**; esa entidad es la raíz, porque las invariantes solo se garantizan si toda mutación pasa por ella.

En cuentoneta hay dos raíces de agregado con invariantes **hechas cumplir en código**: `LiteraryWork` y `Collection` — las dos más nuevas del Acervo, que es la dirección hacia la que el resto se mueve. **`LiteraryWork`** posee `authors: Author[]` (1..N), `content: LiteraryWorkSection[]`, `resources`, `tags` y `mediaSources`. Sus invariantes, garantizadas por la factory `createLiteraryWork` (`src/models/literary-work.model.ts`):

- El `slug` tiene formato válido (VO `Slug`) e inmutable una vez creado.
- El `title` no puede estar vacío.
- Debe tener **al menos una sección** de contenido.
- Debe tener **al menos un autor** (`authors.length >= 1`); la obra anónima referencia al author real "Anónimo" (`isAnonymous`, ver [Policies](#policies-como-funciones-puras)).
- Las posiciones de sección son contiguas en el agregado completo (`content[i].position === i`).
- `totalReadingTime`/`sectionCount` se derivan en la factory (suma de los `readingTime` de las secciones y `content.length`).

```typescript
// literary-work.model.ts — invariantes en tiempo de construcción
export function createLiteraryWork(options: CreateLiteraryWorkOptions): LiteraryWork {
	if (options.title.trim() === '') {
		throw new Error(`LiteraryWork inválida: título vacío (slug "${options.slug}")`);
	}
	if (options.content.length === 0) {
		throw new Error(`LiteraryWork inválida: sin secciones de contenido (slug "${options.slug}")`);
	}
	if (options.authors.length === 0) {
		throw new Error(`LiteraryWork inválida: sin autores (slug "${options.slug}")`);
	}
	return Object.freeze({
		...options,
		slug: createSlug(options.slug),
		totalReadingTime: sumReadingTimes(options.content.map((s) => s.readingTime)),
		sectionCount: options.content.length,
	});
}
```

**`Collection`** es la otra raíz con enforcement real: la factory `createCollection` (`src/models/collection.model.ts`) exige título no vacío, al menos una obra y un `slug` válido, y **deriva** `count` de las obras que transporta en vez de recibirlo — válido mientras la query no acote el listado.

`Author` es raíz de su propio agregado, con invariantes solo **descritas**, no hechas cumplir en código (roadmap #1503): _`diedOn` (si existe) es posterior a `bornOn`_ y _`nationality` siempre presente_.

> **Nota:** la frontera del agregado es también la frontera de consistencia — ver [Decisiones de consistencia](#decisiones-de-consistencia).
>
> **Estado:** hoy la invariante de `Author` está **descrita** en `docs/DOMAIN_MODEL.md` y garantizada de hecho por la carga editorial en Sanity; su **enforcement en código** (constructor que lanza) es roadmap.

## Domain events

Un **domain event** es un hecho en pasado sobre algo que **ya ocurrió**: `LiteraryWorkPublished`, `LiteraryWorkCreated`, `AuthorPublished`, `CollectionPublished`. Nombralos como hechos, nunca como comandos (`PublishLiteraryWork` es un comando; `LiteraryWorkPublished` es el evento).

Los eventos permiten que un bounded context reaccione a otro sin llamada directa: el contexto productor registra el hecho y los consumidores se suscriben. Esto **desacopla** contextos.

**Estado — roadmap (#1503).** Los domain events **no están implementados** todavía. La comunicación entre contextos hoy pasa por los **mappers del ACL** y llamadas directas a services. Esta sección documenta el patrón para el momento en que ese acoplamiento directo se vuelva una carga — por ejemplo, cuando publicar una obra deba propagarse a varios contextos (Selecciones: `mostRead`/`latestReads`; perfil de `Author`; notificaciones) que no conviene cablear en un único service. El diseño detallado (incluyendo `LiteraryWorkPublished`, `LiteraryWorkCreated`, `AuthorCreatedEvent`) vive en `docs/DDD_IMPROVEMENTS.md` §1. Los nombres son ilustrativos; los autoritativos se acordarán al introducir los eventos.

## Type-state pattern

Modelá los estados del ciclo de vida de una entidad como **tipos distintos** en vez de un único tipo con un campo `status`, para que el compilador rechace operaciones inválidas en un estado dado.

El ciclo de vida de `LiteraryWork` hoy es: `Borrador en el Acervo → Publicado en el Acervo → Entrada del catálogo + destino de Lectura`. El enfoque vigente es implícito: el contenido publicado es el que las queries GROQ recuperan.

**Dirección futura:** cuando las reglas de negocio diverjan lo bastante entre estados como para que un método deba existir solo en uno, promover los estados a tipos distintos (p. ej. `DraftLiteraryWork` vs `PublishedLiteraryWork`), de modo que una operación como "agregar a una `Collection`" exista solo sobre `PublishedLiteraryWork` y sea un **error de compilación** sobre un borrador, en vez de un guard en runtime. Para conjuntos de literales de estado, usar `Object.freeze({...} as const)` (nunca `enum`).

## Policies como funciones puras

Una **policy** es una regla de negocio extraída a una función pura — sin efectos secundarios, sin services inyectados — con la forma `(entity, context) → decision`. Al ser pura es testeable de forma aislada, componible y reutilizable.

En cuentoneta, la policy **implementada** es `isAnonymous` (`literary-work.model.ts`) — determina si una obra es anónima comparando por slug, no por `_id`:

```typescript
// policy pura implementada — literary-work.model.ts
export const ANONYMOUS_AUTHOR_SLUG = 'anonimo';

export function isAnonymous(authors: ReadonlyArray<{ readonly slug: string }>): boolean {
	return authors.length > 0 && authors.every((author) => author.slug === ANONYMOUS_AUTHOR_SLUG);
}
```

Además de la implementada arriba, otras candidatas naturales a policy en cuentoneta, aún no implementadas:

```typescript
// policy pura: ¿esta Collection debe mostrar info de autores en los avances de sus obras?
function shouldShowAuthors(collection: Collection): boolean {
	return collection.config.showAuthors;
}

// policy pura: ¿esta LiteraryWork lleva advertencia de lenguaje explícito?
function requiresLanguageWarning(literaryWork: LiteraryWork): boolean {
	return literaryWork.badLanguage === true;
}

// composición de predicados pequeños con && / ||
function isReadyForLanding(literaryWork: LiteraryWork): boolean {
	return literaryWork.sectionCount >= 1 && literaryWork.authors.length > 0;
}
```

**Reglas:**

- Mantené las policies **libres de I/O** — pasá los datos por parámetro, devolvé una decisión.
- Componé policies pequeñas con `&&` / `||` en vez de una función con mucho branching (recordá: complejidad ciclomática ≤ 10, anidamiento ≤ 3).
- Devolvé `boolean` para predicados simples; un tipo de resultado estructurado cuando el caller necesite el **motivo** del rechazo.

## Principios de bounded context

Un **bounded context** es un ámbito dentro del cual aplican consistentemente un lenguaje ubicuo y un modelo. El mismo concepto del mundo real puede — y debe — modelarse distinto en contextos distintos. Cuentoneta separa cinco:

| Contexto           | Modelos                                                                                                  | Perspectiva                                                                           |
| ------------------ | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| **Acervo**         | `LiteraryWork`, `Author`, `Collection` como documentos; `Resource`, `Media`, `Tag`                       | Bienes digitales y su ciclo de vida (borrador, publicado). Upstream de todos          |
| **Catálogo**       | `CatalogEntry`, la entrada de obra y `Catalog<E>`; las de autor y colección y su pertenencia, pendientes | Localizar y acceder a lo publicado; modelo de lectura, no escribe                     |
| **Selecciones**    | `LandingPageContent`, `ContentCampaign`, `HighlightedAuthor`, la colección como selección permanente     | Elegir y ordenar parte del Acervo para presentarlo; curadas por el editor o generadas |
| **Lectura**        | La obra para leer (`LiteraryWork`, vista completa)                                                       | Leer una obra y lo que el lector hace al leer. Contexto condicional                   |
| **Administración** | `Contributor`                                                                                            | Colaboradores del proyecto por área                                                   |

La idea clave: un mismo concepto se modela distinto según el contexto. En el **Acervo**, `LiteraryWork` es el documento completo (con sus secciones y autores completos), y esa vista completa es también el destino que **Lectura** muestra. En **Selecciones**, y dentro de una `Collection` o del perfil de un autor, la obra es un avance `LiteraryWorkTeaser` — solo lo esencial para invitar a leerla; los bloques de navegación de la home (`mostRead`/`latestReads`) usan `LiteraryWorkNavigationTeaserWithAuthors`. El **Catálogo** consume al Acervo a través del ACL y decide qué obras pertenecen. Las **vistas polimórficas + los mappers del ACL** son las fronteras explícitas entre estos modelos: cada contexto ve la misma obra a través de la proyección que necesita, sin que ninguno conozca el shape completo del otro.

El detalle de cada contexto, el mapeo contexto → módulo y el diagrama están en [`docs/DOMAIN_MODEL.md`](../../docs/DOMAIN_MODEL.md).

### Lenguaje ubicuo

Cada contexto **posee las definiciones** de sus términos, co-localizadas con sus interfaces. Una misma palabra puede tener un matiz distinto por contexto, y esa divergencia es esperada. Términos clave (de `docs/DOMAIN_MODEL.md`):

| Término            | Definición                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Contexto                                                |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| **Acervo**         | Obras, autores y colecciones como bienes digitales, con borradores y documentos publicados (`Holdings`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Acervo                                                  |
| **Obra literaria** | Obra narrativa con secciones/capítulos (`LiteraryWork`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Acervo                                                  |
| **Slug**           | Identificador amigable, único e inmutable basado en el título                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Todos                                                   |
| **Colección**      | Documento que agrupa obras con un criterio temático o editorial (`Collection`); en general inmutable, por eso funciona como selección permanente                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Acervo (documento) · Selecciones (selección permanente) |
| **Recurso**        | Enlace externo a información complementaria (`Resource`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Acervo                                                  |
| **Etiqueta**       | Tag de taxonomía (`Tag`) referenciable desde `LiteraryWork`, `Author` y `Collection`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Todos                                                   |
| **Catálogo**       | Instrumento para localizar y acceder a las entradas del Acervo publicado. Modelo de lectura, no aggregate (`Catalog`). Publica sus entradas en el sobre `Catalog<E>` = `{ entries, total }` (`src/models/catalog.model.ts`); `total` cuenta lo publicado después de excluir lo mal formado y antes de paginar                                                                                                                                                                                                                                                                                                                                    | Catálogo                                                |
| **Entrada**        | Lo que el catálogo muestra de una obra, un autor o una colección (`<Entidad>CatalogEntry`), unión discriminada `CatalogEntry` sobre `CatalogEntryBase<K>` en `src/models/catalog.model.ts`, con `K` restringido a `CatalogEntryKind` (los tipos de entrada que existen, en `CATALOG_ENTRY_KINDS`). La de obra (`LiteraryWorkCatalogEntry`, en `src/models/literary-work.model.ts`) está implementada: su factory hace cumplir slug válido, título no vacío y al menos un autor, y proyecta exactamente las propiedades del contrato. La consume la superficie de obras; las de autor y colección, pendientes, y sus superficies consumen avances | Catálogo                                                |
| **Destino**        | **Relación**, no contexto ni tipo: lleva de una entrada a la vista completa de su entidad (obra → Lectura, autor → perfil, colección → su página)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Catálogo → Lectura / perfil / colección                 |
| **Pertenencia**    | Especificación del Catálogo: "publicada y cumple las invariantes de su entrada" (`CatalogMembership`). Objetivo, no vigente: hoy la aproximan la query GROQ y el ACL                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Catálogo                                                |
| **Selección**      | Parte del Acervo elegida y ordenada para presentarla. **Curada** (la elige el editor) o **generada** (métricas o algoritmo)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Selecciones                                             |
| **Curaduría**      | Elegir y ordenar parte del Acervo para presentarlo: el origen de las selecciones curadas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Selecciones                                             |
| **Avance**         | Vista (`*Teaser`) para selecciones y para las listas de obras dentro de un destino (perfil del autor, página de colección), con lo que invita a leer o visitar la entidad (portada, extracto, medios)                                                                                                                                                                                                                                                                                                                                                                                                                                            | Selecciones · destinos                                  |
| **Mal formado**    | Estado de un documento del Acervo cuyos datos no permiten construir el modelo de dominio (`Malformed<Agregado>Error`). El error nombra el estado; la consecuencia la nombra quien descarta el documento.                                                                                                                                                                                                                                                                                                                                                                                                                                         | Acervo                                                  |
| **Faceta**         | Etiqueta con su conteo dentro del resultado visible y su estado de selección (`CollectionFacet`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Catálogo                                                |

**Faceta** es vocabulario **foráneo** al negocio: viene de la clasificación facetada de la biblioteconomía y del `faceting` de los motores de búsqueda, y nombra la etiqueta contada **sobre el resultado visible**, no sobre el conjunto completo que se está filtrando. Es un modelo de lectura derivado, no un agregado: no se persiste, ninguna query lo produce y hoy se calcula en el frontend. Su semántica —el conteo sigue a lo que está a la vista, la faceta vacía no se ofrece, combinar dos es conjunción— está en [`docs/DOMAIN_MODEL.md`](../../docs/DOMAIN_MODEL.md), y conviene leerla antes de tocar el filtrado: de ahí se sigue que elegir filtros no pueda vaciar un listado.

**Vocabulario de transporte.** Entre el backend y el navegador se distinguen tres cosas: **la respuesta HTTP** (o su JSON), que es lo que viaja; **el DTO**, la forma tipada de esa respuesta, declarada como schema en `src/models/*.dto.ts` (y, por extensión, un valor con esa forma, como el que devuelve `toDto` en los specs); y **el contrato del DTO**, la definición de esa forma y el módulo que es su dueño. No se usa «wire» («el wire», «DTO de wire»): es redundante con DTO, ambiguo entre los tres sentidos y jerga en inglés que no se deduce del contexto.

**Convención para contextos nuevos:** al introducir un bounded context, definí su vocabulario junto a sus interfaces y aclará, por cada término, a qué términos existentes mapea o de cuáles diverge deliberadamente.

## Decisiones de consistencia

Elegí el modelo de consistencia **por frontera**, no por proyecto:

| Modelo       | Cuándo aplicarlo                                        | Ejemplo en cuentoneta                                                                                                                                           |
| ------------ | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Fuerte**   | Invariantes que deben valer de inmediato, en una unidad | Agregado `LiteraryWork`: título no vacío, ≥1 autor y ≥1 sección con posiciones contiguas siempre consistentes al construir (`createLiteraryWork`, implementado) |
| **Eventual** | Estado best-effort donde un lag breve es aceptable      | El cron de "lo más leído": el ranking de `mostRead` se actualiza una vez al día, no al instante de cada lectura                                                 |

**Regla:** consistencia **fuerte** _dentro_ de la frontera de un agregado; consistencia **eventual** _entre_ agregados o contextos (propagada por [domain events](#domain-events)). El pivote de la decisión es la invariante: si _debe_ ser siempre verdadera, mantenela dentro de un agregado bajo consistencia fuerte; si tolera una ventana breve de staleness, dejá que converja.

> **Estado:** la implementación actual es fuertemente consistente de hecho (el contenido se carga y publica en Sanity, y las queries leen el estado publicado). La consistencia eventual cruzando contextos se documenta como guía futura, en tándem con los domain events del roadmap (#1503). `LiteraryWork` y `Collection` van un paso más allá: sus invariantes están además **forzadas en código** por sus factories, no solo garantizadas de hecho por la carga editorial.
