# LiteraryWork — Diseño y contratos cerrados

> **Origen:** entregable del Slice 0 del epic [#1481](https://github.com/cuentoneta/cuentoneta/issues/1481) (issue [#1852](https://github.com/cuentoneta/cuentoneta/issues/1852)). Este documento **cierra los contratos** del módulo `LiteraryWork` para que los slices siguientes (walking skeleton [#1853](https://github.com/cuentoneta/cuentoneta/issues/1853) en adelante) los implementen sin rediseñar. El prototipo descartable que validó los riesgos vive en la rama `spike/1481-literarywork-schema` (PR draft #1859, no mergeable).

---

## Índice

1. [Contexto y decisiones heredadas](#1-contexto-y-decisiones-heredadas)
2. [Modelo de dominio y vistas polimórficas](#2-modelo-de-dominio-y-vistas-polimórficas)
3. [Shape de sección](#3-shape-de-sección)
4. [Value objects](#4-value-objects)
5. [Helper de reading time](#5-helper-de-reading-time)
6. [Repository: puerto, adaptador y doble](#6-repository-puerto-adaptador-y-doble)
7. [Contrato del endpoint](#7-contrato-del-endpoint)
8. [Estrategia de caché de borde](#8-estrategia-de-caché-de-borde)
9. [Allow-list de sanitización](#9-allow-list-de-sanitización)
10. [Autoría y obra anónima](#10-autoría-y-obra-anónima)
11. [Corte de #1852 vs. Slice 1 (#1853)](#11-corte-de-1852-vs-slice-1-1853)

---

## 1. Contexto y decisiones heredadas

Decisiones cerradas en la planificación del epic #1481 — **no se reabren**:

| Decisión              | Detalle                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contenido             | Array de **secciones**; el teaser expone un **extracto** del arranque de la primera, no la sección entera. La navegación multi-sección en UI se difiere (Slice 2). El endpoint de lectura ([§7](#7-contrato-del-endpoint)) expone la **obra completa por slug** (`fetchBySlug`) y los **avances filtrables** (`fetchTeasers`, hoy con el filtro por autor para las sugerencias de lectura); la lectura de una sección puntual se difiere hasta que exista un caso de uso concreto: hoy no hay consumidor que necesite traer una sección suelta, porque todo el corpus es mono-sección.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Pipeline de contenido | Markdown → HTML **saneado server-side** vía `unified` (`remark-parse → remark-breaks → remark-rehype → rehype-sanitize → rehype-stringify`); el cliente solo hace `bypassSecurityTrustHtml` + `[innerHTML]`. Ningún markdown crudo cruza al frontend.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Ruta                  | `/literary-work/:slug`, self-canonical 200 (sin redirect), un documento SSR indexable (ver [§7](#7-contrato-del-endpoint), "Estado de indexación").                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Repository            | Puerto + adaptador + doble (ver [§6](#6-repository-puerto-adaptador-y-doble)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Reading time          | **Persistido write-once**: `readingTime` por sección (`section.readingTime`) y `totalReadingTime` en el documento `literaryWork` — el texto de la obra es inmutable una vez creada, no hace falta recalcular en lectura. Poblado por un **script de backfill** ([#1959](https://github.com/cuentoneta/cuentoneta/issues/1959)), única vía de persistencia, que corre a demanda y agendado una vez por día (workflow `backfill-reading-time`); la lectura (`fetchBySlug`) deriva un **fallback puro, sin persistir**, cuando el campo todavía viene vacío (ver [§5](#5-helper-de-reading-time)). **Decisión actualizada:** la Opción B de [#1953](https://github.com/cuentoneta/cuentoneta/issues/1953) (materialización self-healing en la primera lectura del backend) queda **superseded** por el script — se prefirió simplicidad: sin patch en un endpoint público, sin estado de coalescing en el adaptador. La caché de borde de [§8](#8-estrategia-de-caché-de-borde) es una capa aparte, sobre la respuesta ya renderizada: no depende de este campo ni lo materializa. |
| Imágenes              | Assets de Sanity. La URL de `cdn.sanity.io` codifica dimensiones (`assetId-WxH`) → CLS recuperable vía rewrite en un plugin `rehype` (ver [§9](#9-allow-list-de-sanitización)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

Hallazgos del prototipo (validados, rama `spike/1481-literarywork-schema`):

- `sanity-plugin-markdown@^9.0.6` es compatible con Sanity v5; `sanity build` (gate `studio-build`) verde, incluso en Node 26.
- El tipo `markdown` se almacena como `string` crudo → en la frontera se valida como `Markdown` y el ACL produce `SanitizedHtml`.
- El hallazgo del spike "typegen tipa todo `optional`" aplicaba a una extracción **sin** `--enforce-required-fields`; el script `extract-schema` del Studio (`cms/package.json`) extrae **con** ese flag, así que los campos con `Rule.required()` sí se tipan como no opcionales en `types.ts`. Las invariantes se hacen cumplir **igualmente** en el mapper/dominio: el flag garantiza el tipo, no los datos en runtime (documentos legacy o drafts pueden violar el schema), y las proyecciones GROQ parciales tienen sus propios shapes.
- Autoría multi-autor como `array<reference → author>` con default de alta en Studio verificado (`initialValue` con referencia al author `anonimo`); el modelo de anonimato quedó definido en [§10](#10-autoría-y-obra-anónima).

---

## 2. Modelo de dominio y vistas polimórficas

`LiteraryWork` es una raíz de agregado, un documento del **Acervo** junto a `Author`; su vista completa es el destino de Lectura. Su contrato es autónomo: no extiende ningún supertipo.

```typescript
interface LiteraryWorkBase {
	readonly _id: string;
	readonly slug: Slug;
	readonly title: string;
	readonly coverImage: string;
	readonly totalReadingTime: ReadingTime;
	readonly sectionCount: number; // total de secciones de la obra (>= 1)
	readonly tags: readonly Tag[];
}

export interface LiteraryWork extends LiteraryWorkBase {
	readonly authors: readonly Author[]; // 1..N; la obra anónima referencia al author "Anónimo" (ver §10)
	readonly mediaSources: readonly Media[]; // vista completa, con la carga del recurso (ver §2 nota mediaSources)
	readonly content: readonly LiteraryWorkSection[]; // >= 1
	readonly resources: readonly Resource[];
	readonly badLanguage?: boolean;
	readonly originalPublication: string;
	readonly publishedAt: IsoDateTime;
	readonly editorialNote?: SanitizedHtml; // paratexto editorial sobre la obra, ver nota abajo
}

export interface LiteraryWorkTeaser extends LiteraryWorkBase {
	readonly authors: readonly AuthorTeaser[];
	readonly mediaSources: readonly MediaTeaser[]; // tag + título; la tarjeta pinta el ícono y nombra el recurso, no lo reproduce
	readonly excerpt: LiteraryWorkExcerpt; // arranque de la sección de apertura, acotado a LITERARY_WORK_EXCERPT_MAX_LENGTH caracteres visibles
}

export interface LiteraryWorkNavigationTeaser extends LiteraryWorkBase {
	readonly authors: Array<never>;
	readonly mediaSources: readonly MediaTeaser[];
}

export interface LiteraryWorkNavigationTeaserWithAuthors extends LiteraryWorkBase {
	readonly authors: readonly AuthorTeaser[];
	readonly mediaSources: readonly MediaTeaser[];
}

export interface LiteraryWorkCatalogEntry extends CatalogEntryBase<typeof CATALOG_ENTRY_KINDS.literaryWork> {
	readonly title: string;
	readonly authors: readonly Pick<Author, 'slug' | 'name'>[];
	readonly totalReadingTime: ReadingTime;
	readonly tags: readonly Pick<Tag, 'slug' | 'title'>[];
}
```

**La entrada del catálogo no extiende `LiteraryWorkBase`.** Es la vista del contexto Catálogo, no del Acervo: extiende `CatalogEntryBase<typeof CATALOG_ENTRY_KINDS.literaryWork>` (`kind` + `slug`, en `src/models/catalog.model.ts`) y no transporta `_id`, `coverImage` ni `sectionCount`, que ningún criterio del catálogo justifica (ver la tabla de propiedades de la entrada en [`DOMAIN_MODEL.md`](DOMAIN_MODEL.md)). `createLiteraryWorkCatalogEntry` lanza si el slug no tiene formato válido, si el título está vacío o si no hay autores, y **proyecta** autores y etiquetas a `{ slug, name }` y `{ slug, title }` en lugar de esparcirlos: el tipado estructural dejaría pasar un `Author` o un `Tag` completo, y la entrada transportaría campos que su contrato excluye. Las etiquetas pueden ser una lista vacía, y `totalReadingTime` llega ya construido: lo resuelve la ACL desde el valor persistido ([§6](#6-repository-puerto-adaptador-y-doble)).

**`mediaSources` sigue el mismo patrón que `authors`: cada vista lo declara con su propio tipo, no `LiteraryWorkBase`.** `LiteraryWork` trae `Media[]` — la vista completa, con la carga (`data`, obligatorio) con la que un widget reproduce el recurso. Las tres vistas de teaser/navegación traen `MediaTeaser[]` — el `type` con el que la tarjeta pinta el ícono de la plataforma y el `title` que identifica al recurso dentro de ella; su proyección GROQ no resuelve la carga, así que no puede prometerla. Declararlo en la base obligaría a esas vistas a transportar algo que su proyección no trae — mismo razonamiento que ya aplica a `authors`. Detalle del tipo `Media`/`MediaTeaser` en [`DOMAIN_MODEL.md`](DOMAIN_MODEL.md#media-contenido-multimedia).

**`editorialNote` es exclusivo del agregado completo.** Vive únicamente en `LiteraryWork` — no en `LiteraryWorkBase` ni en ninguna vista de teaser/navegación (`LiteraryWorkTeaser`, `LiteraryWorkNavigationTeaser`, `LiteraryWorkNavigationTeaserWithAuthors`): las tarjetas de listado y la navegación no lo muestran ni deben transportarlo — misma razón por la que `resources`, `badLanguage`, `originalPublication` y `publishedAt` tampoco están en la base. Es un campo opcional puro: **no agrega invariante** a `createLiteraryWork` (a diferencia de `title`, `content` o `authors`, su ausencia es un estado válido del agregado). En el dominio es un `SanitizedHtml` **plano** (sin `reference`) — no `AttributedText` ([§3](#3-shape-de-sección)): el frontend lo adapta recién al construir el binding de `EditorialNote`, vía `createAttributedText({ text: editorialNote })`.

### Mapeo de `editorialNote` (CMS → dominio)

| CMS                                                                            | Dominio                         | Transformación                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------ | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `editorialNote?: markdown` (opcional, **a nivel de documento**, no de sección) | `editorialNote?: SanitizedHtml` | **Mismo pipeline MD→HTML que el cuerpo y los epígrafes** ([§9](#9-allow-list-de-sanitización)); ausente o vacío en el CMS → `undefined` en dominio, **nunca** string vacío (las factories de `Markdown`/`SanitizedHtml` rechazan contenido vacío) |

**Decisiones de las vistas:**

- `LiteraryWorkTeaser` expone un **extracto** del arranque de la obra (`excerpt`), acotado al primer bloque en la query y a `LITERARY_WORK_EXCERPT_MAX_LENGTH` caracteres visibles en el ACL, en límite de palabra y con `…`; por eso el tipo no declara `readingTime` ni `position` — declararlos obligaría a inventarlos.
- `authors` es 1..N; el anonimato se expresa con el author "Anónimo" (ver [§10](#10-autoría-y-obra-anónima)).
- `totalReadingTime` es **derivado del texto** (suma de los `readingTime` de sus secciones, ensamblado en la factory) y **materializado write-once** en Sanity — ver [§5](#5-helper-de-reading-time).
- `editorialNote` es paratexto editorial de la redacción, en Markdown saneado (`SanitizedHtml`), con nombre propio.

**Invariantes del agregado** (validadas en `createLiteraryWork`, la única vía de construcción):

| Invariante                                   | Enforcement                                                                                                                                                                                                                              |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `slug` con formato válido e inmutable        | VO `Slug` (`createSlug` lanza ante formato inválido); unicidad garantizada por Sanity                                                                                                                                                    |
| `title` no vacío                             | `createLiteraryWork` lanza                                                                                                                                                                                                               |
| Al menos una sección de contenido            | `createLiteraryWork` lanza si `content.length === 0`                                                                                                                                                                                     |
| `totalReadingTime` = suma de secciones       | Derivado en la factory (suma de los `readingTime` de las secciones); persistido/editable a nivel schema y materializado por el backend (ver [§5](#5-helper-de-reading-time))                                                             |
| `sectionCount` = número real de secciones    | Derivado en la factory (`content.length`); en las vistas parciales/teaser lo provee el mapper (GROQ `count()`) y puede ser mayor que las secciones transportadas                                                                         |
| Posiciones contiguas en el agregado completo | `createLiteraryWork` lanza si `content[i].position !== i` — el agregado completo siempre transporta las secciones `0..sectionCount-1` en orden; las proyecciones parciales (construidas por el mapper) conservan el `position` de origen |
| `authors` con al menos un autor              | `createLiteraryWork` lanza si `authors.length === 0`; la obra anónima referencia al author "Anónimo" ([§10](#10-autoría-y-obra-anónima))                                                                                                 |

---

## 3. Shape de sección

### En el CMS (schema `literaryWork`, campo `content`)

```
section {
	title?: string
	epigraphs?: Array<{ text: string (markdown), reference: string (markdown) }>
	body: string (markdown, required)
}
```

### En el dominio

```typescript
export interface LiteraryWorkSection {
	readonly position: number; // identidad numérica de la sección en la obra (0-based, igual al índice del array)
	readonly title?: SectionTitle;
	readonly epigraphs?: readonly AttributedText[];
	readonly bodyHtml: SanitizedHtml;
	readonly readingTime: ReadingTime;
}
```

**El shape `{ text: SanitizedHtml; reference?: SanitizedHtml }` es `AttributedText`** (`src/models/attributed-text.model.ts`), no `LiteraryWorkEpigraph`. El nombre es deliberadamente neutro: nombra la **forma** —un bloque de texto con atribución opcional— y no un rol, porque la comparten dos usos con significados opuestos: el epígrafe de una sección **cita a un tercero**, mientras que `editorialNote` ([§2](#2-modelo-de-dominio-y-vistas-polimórficas)) es **comentario de la redacción** y no cita a nadie. `createAttributedText` es una factory de composición pura, **sin validación propia**: la invariante real —contenido saneado y no vacío— la sostiene `SanitizedHtml` en cada campo (`text`/`reference`); `AttributedText` no está brandeado. **El campo de la sección sigue llamándose `epigraphs`** en todas las capas (schema de Sanity, GROQ, DTO de wire y dominio) — solo cambió el tipo de sus elementos.

Hoy **todo el corpus es mono-sección** y ninguna sección lleva `title`: el campo es opcional a propósito, y la vista de lectura lo consume con optional chaining.

### Mapeo campo a campo (CMS → dominio, responsabilidad de la ACL del repository, ver [§6](#6-repository-puerto-adaptador-y-doble))

| CMS                                        | Dominio                                 | Transformación                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------ | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title?: string`                           | `title?: SectionTitle`                  | `createSectionTitle` (si presente); habilita `toAnchor(): Slug` para anclas de navegación                                                                                                                                                                                                                                                                                                                                                       |
| `epigraphs[].text: markdown`               | `epigraphs[].text: SanitizedHtml`       | **Pasa por el mismo pipeline MD→HTML que el body** (el texto del epígrafe también es markdown); el elemento resultante es un `AttributedText`                                                                                                                                                                                                                                                                                                   |
| `epigraphs[].reference: string (markdown)` | `epigraphs[].reference?: SanitizedHtml` | **Mismo pipeline MD→HTML**; ausente o vacío en CMS → `undefined` en dominio                                                                                                                                                                                                                                                                                                                                                                     |
| `body: markdown`                           | `bodyHtml: SanitizedHtml`               | Pipeline `unified` + rewrite de imágenes ([§9](#9-allow-list-de-sanitización))                                                                                                                                                                                                                                                                                                                                                                  |
| —                                          | `readingTime: ReadingTime`              | Derivado: texto plano del markdown → `WordCount` → `deriveReadingTime` ([§5](#5-helper-de-reading-time))                                                                                                                                                                                                                                                                                                                                        |
| —                                          | `position: number`                      | **Igual al índice en el array de secciones** (0-based, sin transformación: `position === index`) — el orden del array en Sanity es la fuente de verdad. Identidad numérica estable de la sección — su valor no depende de cómo se transporte la sección en una eventual obtención parcial futura ([§7](#7-contrato-del-endpoint)). La numeración humana ("Sección 1 de N") es un concern de presentación (`position + 1`), nunca del transporte |

> `editorialNote` no es un campo de sección — es a nivel de documento; su mapeo está en [§2](#2-modelo-de-dominio-y-vistas-polimórficas).

---

## 4. Value objects

Implementados en `src/models/*.model.ts` (#1852) — primera implementación real del patrón branded-type + factory del roadmap de [`domain-model.md`](../.claude/references/domain-model.md). `Author` sigue sin brandear (roadmap #1503, sin cambios).

| VO              | Tipo                          | Invariante (la factory lanza si no se cumple)                                                                          | Archivo                   |
| --------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| `Slug`          | `string & Brand`              | Formato `/^[a-z0-9]+(?:-[a-z0-9]+)*$/`                                                                                 | `slug.model.ts`           |
| `WordCount`     | `number & Brand`              | Entero `>= 0`. **Interno**: no forma parte de ninguna interfaz de dominio pública; solo lo consume `deriveReadingTime` | `word-count.model.ts`     |
| `ReadingTime`   | `number & Brand`              | Entero `>= 1` (minutos)                                                                                                | `reading-time.model.ts`   |
| `Markdown`      | `string & Brand`              | No vacío (`trim() !== ''`). Marca la **frontera CMS**: markdown crudo validado                                         | `markdown.model.ts`       |
| `SanitizedHtml` | `string & Brand`              | No vacío. **No sanitiza** (ver corte abajo)                                                                            | `sanitized-html.model.ts` |
| `SectionTitle`  | `{ value; toAnchor(): Slug }` | No vacío; `toAnchor()` deriva un `Slug` válido vía `slugify`                                                           | `section-title.model.ts`  |

**`AttributedText` no es un VO brandeado y no está en la tabla de arriba.** Vive en `attributed-text.model.ts`; su factory `createAttributedText` es composición pura sin invariante propia — no valida ni lanza. La invariante real (contenido saneado y no vacío) la sostienen los `SanitizedHtml` de sus campos `text`/`reference` (ver [§3](#3-shape-de-sección)).

### Anclas de sección — cómo funciona `toAnchor()`

`toAnchor()` normaliza el título de la sección vía `slugify` (`lower: true, strict: true` — quita tildes y signos, kebab-case) y valida el resultado con `createSlug`: `createSectionTitle('¡Capítulo Uno!').toAnchor()` → `'capitulo-uno'` (tipado `Slug`). Su propósito es la **navegación intra-documento** en `/literary-work/:slug`: anclas estables para la tabla de contenidos y deep-links (`/literary-work/la-obra#capitulo-uno`), a consumir por la navegación multi-sección (Slice 2). Es complementaria a una eventual obtención parcial futura por sección ([§7](#7-contrato-del-endpoint), hoy diferida): el ancla desplaza dentro del documento **ya cargado**, mientras que traer una porción por request es un caso de uso todavía sin implementar.

Casos límite documentados para Slice 2 (no resueltos acá):

- **Títulos duplicados** producen anclas duplicadas — la deduplicación (p. ej. sufijo `-2`) es responsabilidad de la capa que renderiza la navegación.
- **Secciones sin `title`** no tienen ancla derivable del título — el fallback natural es el ancla posicional construida desde `position` (p. ej. `#seccion-3`); su formato exacto se decide al construir la navegación.

**`IsoDateTime` — reutilizado, no duplicado.** `publishedAt` usa el tipo `IsoDateTime` ya existente en `src/utils/date.utils.ts`; #1852 le suma la factory validadora `createIsoDateTime(value: string): IsoDateTime`. No se crea un segundo símbolo ni se brandea el tipo existente (lo consumen `Author`/`AuthorProfile` sin factory; migrarlos excede este issue).

> **Corte importante — qué hace `createSanitizedHtml` hoy:** brandea + valida no-vacío un string que el llamador **garantiza** que ya pasó por el pipeline compartido de sanitización. **No ejecuta sanitización.** El pipeline real (`unified`/`rehype-sanitize`, [§9](#9-allow-list-de-sanitización)) se implementa en Slice 1, donde vive su único caller (la ACL del repository). Ídem el cómputo de reading time desde markdown ([§5](#5-helper-de-reading-time)): la conversión markdown→texto plano es de Slice 1; la aritmética es de #1852.

---

## 5. Helper de reading time

Dos partes con acoplamiento distinto:

**Implementado en #1852** (`reading-time.model.ts`, aritmética pura, sin dependencias):

```typescript
export function deriveReadingTime(wordCount: WordCount, wordsPerMinute?: number): ReadingTime;
// Math.max(1, Math.ceil(wordCount / (wordsPerMinute ?? 200))) — mínimo 1 minuto

export function sumReadingTimes(times: readonly ReadingTime[]): ReadingTime;
// suma por sección → total del agregado; mínimo 1
```

**Implementado** (`reading-time-derivation.model.ts`, sobre `unified`/`remark-parse`; vive aparte del value object para que quien solo consume la aritmética pura no arrastre el parser al bundle del navegador):

```typescript
export function countWords(markdown: Markdown): WordCount;
// texto legible del AST de remark-parse → split por whitespace → createWordCount

export function deriveSectionReadingTime(body: Markdown): ReadingTime;
// deriveReadingTime(countWords(body)) — reading time de una sección desde su cuerpo

export function deriveTotalReadingTime(bodies: readonly Markdown[]): ReadingTime;
// sumReadingTimes(bodies.map(deriveSectionReadingTime)) — total = suma pura del texto
```

`deriveSectionReadingTime`/`deriveTotalReadingTime` son la **fuente única** del algoritmo, para que el script de backfill ([#1959](https://github.com/cuentoneta/cuentoneta/issues/1959)) y el fallback de lectura del repository produzcan el mismo número por sección.

### Persistencia por script, no en el read path (supersede a la Opción B de #1953)

El texto de una obra es **inmutable una vez creada**, así que el reading time es **write-once**: se computa una sola vez y se **persiste** en Sanity en lugar de recalcularse en cada lectura —

- `readingTime` **por sección**, en `section.readingTime` (campo del object `section` del schema).
- `totalReadingTime` **en el documento `literaryWork`**.

Ambos campos son **opcionales** en el schema y arrancan vacíos. El poblado lo hace un **script** ([#1959](https://github.com/cuentoneta/cuentoneta/issues/1959)) — la **única vía de persistencia** de estos campos: no ocurre en el Studio, ni por migración, ni en el read path del backend.

El script corre por dos vías: **a demanda** (`pnpm ops reading-time:backfill`, en seco por defecto) y **una vez por día**, agendado en el workflow `backfill-reading-time` de GitHub Actions, que lo invoca con `--no-dry-run` contra `production`. La corrida diaria es la que hace que una obra recién publicada se materialice sin intervención manual; el fallback puro de lectura cubre la ventana intermedia. Que el schedule pueda aplicar sin supervisión depende de que el patch use `setIfMissing`: la duración editorial cargada a mano no se pisa.

> **Decisión actualizada.** La planificación original ([#1953](https://github.com/cuentoneta/cuentoneta/issues/1953), Opción B) proponía poblar estos campos por **materialización self-healing en la primera lectura** del backend: el repository computaba y, si algo faltaba, lo **persistía de vuelta** (patch) antes de responder, con coalescing de escrituras concurrentes por documento para acotar el consumo de cuota en un endpoint público. Esa vía queda **superseded** por el script — patchear Sanity dentro del read path se consideró un detalle de implementación excesivo frente al beneficio: se prefirió la opción más simple (adaptador sin estado de coalescing ni dependencia de un cliente con token de escritura en el read path). El costo de esa elección —que el backfill fuera un paso operativo manual— lo salda el schedule diario descrito arriba, que lo automatiza fuera del read path en vez de dentro.

El flujo por sección sigue siendo el mismo de siempre —

```
body (Markdown) → countWords → WordCount → deriveReadingTime → ReadingTime
```

— y el total del agregado sigue siendo `sumReadingTimes(sections.map(s => s.readingTime))`.

### Fallback puro en lectura (sin persistir)

Cuando `fetchBySlug` ([§6](#6-repository-puerto-adaptador-y-doble)) lee una obra a la que le falta `readingTime`/`totalReadingTime` (todavía no pasó por el script), el adaptador Sanity **deriva** el valor faltante con los mismos helpers de dominio (`deriveSectionReadingTime` por sección; `createLiteraryWork` deriva el total como `sumReadingTimes` cuando no hay un valor editorial persistido) para servir una respuesta válida — **sin escribir nada de vuelta en Sanity**. Es cómputo de lectura puro: mientras la obra no pase por el script, cada lectura vuelve a derivar; no hay estado ni caché en el adaptador.

### Unidad compartida de cómputo + persistencia (consumida por el script)

`buildReadingTimeMaterialization` + `applyReadingTimeMaterialization` (`src/models/reading-time-materialization.model.ts`) son la **fuente única** del patch `setIfMissing` y de la semántica de campos descrita arriba. Es la unidad que consume, en exclusiva, el **script de backfill** ([#1959](https://github.com/cuentoneta/cuentoneta/issues/1959)) — el repository **no** la usa: su fallback de lectura (arriba) deriva directo con `deriveSectionReadingTime`, sin patch ni escritura.

```typescript
export function buildReadingTimeMaterialization(input: ReadingTimeMaterializationInput): ReadingTimeMaterialization;
// compute-if-missing puro: por cada sección ausente deriva con `deriveSectionReadingTime`; el total ausente lo computa
// como `sumReadingTimes` de las secciones resueltas (mismo contrato que `createLiteraryWork`, sin re-parsear bodies).
// Arma el patch `setIfMissing` (secciones direccionadas por `_key`: `content[_key=="…"].readingTime`; total como
// `totalReadingTime`); un `totalReadingTime` presente (duración editorial de un recitado) se sirve tal cual y nunca
// se pisa ni se recalcula del texto. Devuelve también los reading times resueltos (presente ∪ computado) para que el
// script no tenga que releer el documento tras persistir.

export function applyReadingTimeMaterialization(
	writer: ReadingTimeMaterializationWriter,
	documentId: string,
	materialization: ReadingTimeMaterialization,
): Promise<void>;
// persiste `setIfMissing` vía un puerto de escritura angosto (la capa de dominio no importa `@sanity/client`); sin
// campos faltantes (`isEmpty`) no hace round-trip de red.
```

El **guard de `_key`** (validación del patrón alfanumérico antes de interpolarlo en el path del patch, [#2003](https://github.com/cuentoneta/cuentoneta/issues/2003)) protege esta misma unidad — hoy, exclusivamente al script, su único consumidor.

> **Estado de implementación:** el schema (campos opcionales, arrancan vacíos), esta unidad de cómputo + persistencia (#1986) y el **repository** (con su fallback puro de lectura) ya existen en `develop`/en review. `SanityLiteraryWorkRepository` (`src/api/modules/literary-work/literary-work.repository.sanity.ts`) es dueño de la traducción raw Sanity → dominio (la ACL vive **dentro del repository**, como métodos privados, no como un mapper separado en `_utils/`) y, ante `readingTime`/`totalReadingTime` ausentes, deriva el fallback puro descrito arriba — **no** escribe en Sanity. Es el **Slice 1a**, revisado en **PR #2002**, desde `develop` (el PR #1929 fue solo el draft del modelo de #1852, no la base de este incremento). El **script de backfill** ya existe: `pnpm ops reading-time:backfill` (`scripts/ops/tasks/backfill-reading-time.ts`), en seco por defecto y con `--no-dry-run` para persistir. El **service** (`getLiteraryWorkBySlug`) sigue pendiente.

### Duración de obras recitadas/audiovisuales

Para obras cuyo contenido principal es un **recitado o audiovisual** (p. ej. narraciones verbales sin texto fuente), la duración relevante es la del medio, no la del texto. No hay un campo aparte para esto: `literaryWork.totalReadingTime` es **editable** en el schema, así que el editor lo carga a mano con la duración del medio y tanto el script de backfill como el fallback de lectura del backend lo **respetan** (`setIfMissing`/la derivación no pisan un valor ya cargado). En obras de texto ese mismo campo lo completa el backend con `sumReadingTimes` sobre las secciones.

`createLiteraryWork` deriva `totalReadingTime` de las secciones en cada construcción del agregado; el valor persistido/editorial vive en el campo del schema y lo sirve el repository del backend. El `readingTime` **por sección** siempre se deriva del texto; lo persiste el script [#1959](https://github.com/cuentoneta/cuentoneta/issues/1959) en `section.readingTime` (con el fallback puro en lectura mientras tanto, ver arriba).

### Obras solo-recitado (sin texto fuente)

La invariante `content >= 1` **se mantiene**: una obra cuyo contenido es únicamente un recitado (p. ej. narraciones de Alberto Laiseca adaptadas de una película, sin versión textual) se publica con:

1. Una **sección editorial mínima** (presentación/contexto curatorial del recitado) — le da a `/literary-work/:slug` el cuerpo SSR indexable que la estrategia SEO del epic exige, y mantiene válidos `excerpt` y `sectionCount`.
2. El medio en **`mediaSources`** (el schema ya soporta `youTubeVideo`/`audioRecording`/etc.).
3. **`totalReadingTime`** (editable) cargado a mano con la duración real del medio.

Permitir `content: []` se evaluó y descartó: degeneraría `totalReadingTime` (mínimo 1 falso), `excerpt` (pasaría a opcional en cascada) y la premisa "un documento SSR indexable" del epic. Una `MediaSection` como tipo de sección (unión `TextSection | MediaSection`) queda como extensión futura si surge necesidad curatorial concreta — reabre pipeline, reading time y render, y no se justifica hoy.

---

## 6. Repository: puerto, adaptador y doble

Contrato para Slice 1 (patrón `fetch*`/`get*` de [`sanity-acl.md`](../.claude/references/sanity-acl.md) + Qualified Implementation de [`clean-architecture.md`](../.claude/references/clean-architecture.md)):

```typescript
// Puerto (nombre limpio)
interface LiteraryWorkRepository {
	// Desviación intencional del patrón fetch*()-crudo de sanity-acl.md: devuelve dominio mapeado
	// (repositorio-como-puerto, dirección roadmap #1503). Materializa el shape crudo puertas adentro.
	// La lectura de una sección puntual se difiere hasta que exista un caso de uso.
	fetchBySlug(slug: string): Promise<LiteraryWork | null>;
	// Los avances de obra, filtrables por criterios (hoy solo `author`; un criterio nuevo se suma al
	// mismo registro de filtro, no como firma nueva). Devuelve un registro con las
	// obras sanas junto a los errores de las que no se pudieron traducir: el repository reporta y no
	// decide, porque la misma obra intraducible debe tumbar el agregado que la transporta (colección) y no
	// puede tumbar un bloque accesorio — la política vive en el service, que conoce el caso de uso.
	fetchTeasers(filter: LiteraryWorkTeaserFilter): Promise<LiteraryWorkTeaserFetchResult>;
	// Las entradas del catálogo de obras (§2), con las obras que no se pudieron traducir al lado: como
	// en los avances, el repository reporta y no decide. Entrega ordenadas por slug —entre slugs iguales,
	// en un orden estable que el contrato no fija— y la ACL no reordena. Una obra sin totalReadingTime persistido es
	// mal formada: la proyección no trae los cuerpos de los que derivarlo.
	fetchCatalogEntries(): Promise<LiteraryWorkCatalogEntryFetchResult>;
}

// Adaptador real: SanityLiteraryWorkRepository implements LiteraryWorkRepository (GROQ)
// Doble de test:  InMemoryLiteraryWorkRepository implements LiteraryWorkRepository
//                 (calificado InMemory* por sustituir almacenamiento; categoría Fake* de la
//                  taxonomía Stub*/Fake*/Spy*, nunca Mock*)
```

**La ACL vive dentro del repository, no en `_utils/`.** A diferencia del resto de los módulos backend (ver [`sanity-acl.md`](../.claude/references/sanity-acl.md)), `SanityLiteraryWorkRepository` no delega la traducción raw → dominio a funciones separadas en `src/api/_utils/*.functions.ts`: la implementa como **métodos privados propios** (`mapLiteraryWork`, `mapLiteraryWorkTeaser`, `mapLiteraryWorkCatalogEntry`, `mapMetadata`, `mapSection`, `mapEpigraph`, `mapExcerpt`, `resolveTotalReadingTime`, y `translateEach`, que reparte un lote entre las obras traducidas y las mal formadas), reutilizando como building blocks los sub-mappers transversales ya existentes (`mapAuthor`, `mapResources`, `mapTags`, `mapMediaSources`). Es una **divergencia intencional**: el repository es la única frontera que conoce el shape de Sanity y entrega `LiteraryWork` de dominio listo — es la dirección arquitectónica objetivo del backend; el resto de los módulos todavía delega su traducción a `_utils/`. `InMemoryLiteraryWorkRepository` almacena y devuelve dominio (`LiteraryWork[]`), no crudo. Implementación revisada en **PR #2002** (Slice 1a).

**Estructura de archivos (puerto / adaptador / doble separados).** Para que el doble no dependa del adaptador concreto —DIP: la interfaz vive con quien la _usa_, no con quien la _implementa_— el trío se reparte en tres archivos del módulo, en vez de alojar la interfaz junto a un implementador:

| Archivo                              | Rol                                                                                                                                                                                                                                     |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `literary-work.repository.ts`        | **Puerto**: la interfaz `LiteraryWorkRepository` (`fetchBySlug`, `fetchTeasers` y `fetchCatalogEntries`), el filtro `LiteraryWorkTeaserFilter` y los resultados `LiteraryWorkTeaserFetchResult` y `LiteraryWorkCatalogEntryFetchResult` |
| `literary-work.repository.sanity.ts` | **Adaptador Sanity**: `SanityLiteraryWorkRepository` + su ACL privada (traducción raw→dominio); deriva un fallback puro de reading time cuando falta, sin persistir ([§5](#5-helper-de-reading-time))                                   |
| `literary-work.repository.mock.ts`   | **Doble**: `InMemoryLiteraryWorkRepository` (almacena dominio; ordena las entradas del catálogo por slug, porque ese orden lo promete el puerto)                                                                                        |

Ambos adaptadores importan del **puerto**, nunca entre sí (ADP: ningún adaptador conoce al otro). Es el patrón de nombres (`<dominio>.repository.ts` / `.repository.sanity.ts` / `.repository.mock.ts`) a reutilizar en los próximos módulos backend que adopten "repository dueño de su ACL".

Firma del módulo backend (service, consume el repository ya en dominio):

```typescript
getLiteraryWorkBySlug(slug: string): Promise<LiteraryWork>;
```

La ACL del repository (ver arriba) es responsable de: validar invariantes contra el shape de typegen, correr el pipeline MD→HTML sobre body, epígrafes y nota editorial, y derivar el reading time como fallback puro cuando falta (la persistencia queda a cargo del script [#1959](https://github.com/cuentoneta/cuentoneta/issues/1959), ver [§5](#5-helper-de-reading-time)). La autoría **no requiere normalización**: la referencia al author "Anónimo" viaja al dominio como cualquier otra ([§10](#10-autoría-y-obra-anónima)).

---

## 7. Contrato del endpoint

### `GET /literary-work/:slug`

| Aspecto         | Contrato                                                                                                                                                                                                                                                                                                                            |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Params          | `{ slug: string }` — validación zod con el `slugParamSchema` de `src/api/schemas/common.schemas.ts`: formato del value object `Slug` (`isSlug`), sin mayúsculas                                                                                                                                                                     |
| Respuesta 200   | `LiteraryWork` **completo** (JSON; forma idéntica a la interfaz de dominio de [§2](#2-modelo-de-dominio-y-vistas-polimórficas)) — `content` transporta **todas** las secciones (`sectionCount === content.length`)                                                                                                                  |
| Respuesta 404   | `{ error: string }` JSON cuando el slug no existe — el controller atrapa `LiteraryWorkNotFoundError` y responde 404 propio, sin degradar al 500 del `onError` global (ver decisión abajo). Un slug sin formato de `Slug` recibe la misma respuesta, vía `slugParamValidator`: las páginas traducen todo error que no sea 404 en 503 |
| Registro        | `apiRoutes.route('/literary-work', literaryWorkController)` en `src/api/routes.ts`                                                                                                                                                                                                                                                  |
| Colección Bruno | `docs/api/bruno/literary-work/get-literary-work-by-slug.bru` — se crea **en el mismo PR** que el endpoint (DoD de Slice 1); este contrato es su fuente                                                                                                                                                                              |

### `GET /literary-work` — el catálogo de obras

| Aspecto          | Contrato                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Query params     | Ninguno. El schema está declarado y es estricto (`literaryWorkCatalogQuerySchema = z.strictObject({})`): cualquier param, `author` incluido, responde 400 en vez de ignorarse, y el 400 no se cachea. Los avances por autor están en `/literary-work/teasers`. Cuando llegue la paginación, `limit` y `offset` se suman como campos de este mismo schema                                                                                                                                                                                                                                       |
| Respuesta 200    | `Catalog<LiteraryWorkCatalogEntry>` = `{ entries, total }` ([§2](#2-modelo-de-dominio-y-vistas-polimórficas)), ordenado por slug con desempate por `_id` en la query; nadie lo reordena después, ni el service ni la página. `total` cuenta las entradas que publica el catálogo después de excluir lo mal formado y antes de paginar (hoy coincide con `entries.length`). Cada entrada transporta `kind` (el discriminante, que no se consulta), `slug`, `title`, `authors{slug, name}`, `totalReadingTime` y `tags{slug, title}`. Un catálogo vacío es `{ entries: [], total: 0 }`, no error |
| Obra mal formada | Se **excluye y se registra en el servidor** como `[LiteraryWork] Obra mal formada excluida del catálogo: "<slug>"`, con la causa, sin afectar a las demás: el repository la reporta en `LiteraryWorkCatalogEntryFetchResult.malformed` y el service aplica la política del consumidor. No cuenta en `total`                                                                                                                                                                                                                                                                                    |
| Registro         | El mismo mount de `/literary-work`, registrado antes que `/teasers` y que `/:slug`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Caché            | Heredada por el comodín de `/literary-work/*`, que cubre también la raíz: TTL + `stale-while-revalidate` de 7 días, con la misma cadencia editorial que la obra                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Colección Bruno  | `docs/api/bruno/literary-work/get-literary-works.bru`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

### `GET /literary-work/teasers` — los avances de las obras de un autor

| Aspecto          | Contrato                                                                                                                                                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Query params     | `{ author: string }` **obligatorio** — slug del autor, mismo formato que `Slug`. Si falta o lo viola, 400. Ningún consumidor pide los avances sin acotar                                                     |
| Respuesta 200    | `LiteraryWorkTeaser[]` ordenado por título. Lo consumen el perfil del autor y las sugerencias de lectura. Un autor sin obras (o inexistente) es `[]`, no 404                                                 |
| Obra mal formada | Se descarta y se registra como `[LiteraryWork] Obra mal formada descartada de los avances: "<slug>"`, con la causa. Todas mal formadas ⇒ `[]`                                                                |
| Registro         | El mismo mount de `/literary-work`, **antes** que `/:slug`: Hono despacha en orden de registro y `teasers` es un slug bien formado. El segmento está reservado en el Studio (`RESERVED_LITERARY_WORK_SLUGS`) |
| Caché            | Heredada por el comodín de `/literary-work/*`: la clave del CDN incluye el query string, una entrada por autor                                                                                               |
| Colección Bruno  | `docs/api/bruno/literary-work/get-literary-work-teasers.bru`                                                                                                                                                 |

El listado por autor vive acá (`/teasers`) y no en el módulo `author` —la bibliografía es una **proyección derivada del Acervo**, una query y no una relación persistida—. `Author` no transporta obras: la asimetría con `Collection` (que sí las transporta) es deliberada, porque una colección es una **selección permanente** con invariante propia y la bibliografía no tiene invariante que custodiar.

`publishedAt` se resuelve en la query con `coalesce(publishedAt, _createdAt)` (`src/api/_queries/literary-work.query.ts`): la fecha de publicación cae al `_createdAt` del documento cuando el campo editorial no está cargado, en vez de quedar `undefined`.

### Lectura de sección puntual — trabajo futuro diferido

La obra se sirve **completa** por slug: no existe hoy ninguna variante de obtención parcial. Se difiere hasta que exista un caso de uso concreto: hoy no hay consumidor que necesite traer una sección suelta, porque todo el corpus es mono-sección. Cada sección ya transporta su **`position`** (0-based, [§3](#3-shape-de-sección)) — identidad numérica estable, independiente del índice del array de la respuesta —, condición que cualquier obtención parcial futura podría reutilizar sin cambiar el shape de sección. La query GROQ de obtención parcial (`literaryWorkSectionBySlugQuery`) ya proyecta `editorialNote` junto al resto de la metadata, aunque el endpoint que la consuma siga sin implementarse.

El SSR de `/literary-work/:slug` (Slice 1) consume la forma completa; la navegación multi-capítulo (Slice 2) también parte de la obra completa ya cargada (ver anclas intra-documento, [§4](#4-value-objects)).

> **Decisión (Slice 1c) — slug inexistente → 404 propio.** Un slug inexistente devuelve **404 con envelope `{ error }`**: el service lanza `LiteraryWorkNotFoundError` (error tipado por operación) y el controller lo traduce a esa respuesta, en vez de dejar que degrade al 500 sin body estructurado del `onError` global. Es el contrato correcto para un recurso ausente.

### Consumo desde el frontend — DTO de wire y rehidratación en el provider

**Decisión.** El body de la respuesta **es** la proyección serializada del agregado (no se introduce un shape distinto tipo `LiteraryWorkHttpResponse` — misma repo, sin versionado ni multi-cliente: una tercera forma solo agregaría riesgo de drift). Pero el **tipo** con el que el frontend recibe ese body no es `LiteraryWork`: la serialización pierde exactamente lo que hace dominio al dominio —

- **Métodos**: `SectionTitle.toAnchor()` no viaja por JSON — tipear la respuesta como `LiteraryWork` produciría un error en runtime al invocarlo.
- **Brands**: `Slug`/`SanitizedHtml`/`ReadingTime` son compile-time; `HttpClient.get<T>` es un cast, no una validación.
- **`Object.freeze`**: la inmutabilidad runtime no cruza el wire.

El contrato del frontend (Slice 1) es entonces:

| Pieza             | Contrato                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Tipo de wire**  | `literaryWorkDtoSchema` (zod) es la **fuente única** del contrato: `LiteraryWorkDto = z.infer<...>` (sin type hand-maintained que driftee). Describe el agregado serializado (`slug: string`, `title?: { value: string }` — el `SectionTitle` `{ value, toAnchor() }` pierde el método al cruzar JSON, `bodyHtml: string`, `editorialNote?: string` — mismo nombre que en el dominio, opcional, presente solo si la obra tiene nota editorial, …). Los elementos de `epigraphs[]` los describe `literaryWorkEpigraphDtoSchema` (`LiteraryWorkEpigraphDto = { text: string; reference?: string }`) — el nombre del schema/tipo de wire **no** se renombró a `AttributedText`: describe los elementos de ese campo de wire, donde el nombre específico es más preciso que el genérico de dominio. Vive en el **kernel** (`@models/literary-work.dto.ts`, framework-neutral) para poder compartirse con el backend. Los tipos de dominio anémicos anidados (`Author`/`Tag`/`Media`/`MediaTeaser`/`Resource`) se validan como **opacos** (es-objeto), no en profundidad — su contrato de wire propio es de sus módulos |
| **Rehidratación** | `HttpLiteraryWorkApi` (el ACL del frontend, simétrico a la ACL del repository de Sanity del backend) valida la respuesta con `literaryWorkDtoSchema.parse(...)` **en la frontera** (el `HttpClient.get<T>` es un cast sin chequear; zod da la garantía de runtime del shape) y luego mapea `dto → createLiteraryWork(...)` reutilizando **las mismas factories** del dominio (`editorialNote` se rehidrata con `createSanitizedHtml` cuando está presente; cada elemento de `epigraphs[]` se rehidrata con `createAttributedText`). **Dos capas complementarias:** zod valida **shape/tipos**; las factories, las **invariantes de dominio** — ambas lanzan en la frontera, no en un template                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Superficie**    | El DTO **no sale del provider**: services, señales públicas y componentes consumen exclusivamente `LiteraryWork` y sus vistas (regla "Binding en componentes: solo dominio" de `domain-model.md`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Catálogo**      | `GET /literary-work` se valida con `literaryWorkCatalogDtoSchema` (zod/mini; autores y etiquetas en profundidad, porque sus dos campos son exactamente el contrato de la entrada) y se rehidrata con `toLiteraryWorkCatalog`, que reutiliza `createLiteraryWorkCatalogEntry` y `createCatalog`: las mismas dos capas, y un campo de más en el wire no llega al dominio. `LiteraryWorkApi.getCatalog()` lo expone a la página                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

**Alternativa evaluada y descartada:** volver el modelo _serialization-transparent_ demoviendo `toAnchor()` a función pura standalone y compartiendo el tipo de dominio como contrato de wire. Se descarta porque renuncia al modelo rico recién construido y porque las factories ya existen y están testeadas — el costo de la rehidratación es marginal frente a recuperar métodos, brands re-validados e inmutabilidad en el cliente.

> **Estado de indexación.** `/literary-work/:slug` es superficie SSR **indexable**: `literary-work.page.ts` declara el combo `LiteraryWorkMetaTags` + `LiteraryWorkStructuredData` —la forma indexable que valida `seo-host-directives.spec.ts`— y emite canonical self-referencial, meta/OG por página y JSON-LD `Article` + `BreadcrumbList`. Las invariantes de la ruta viven en `e2e/seo/literary-work.spec.ts`, y el smoke de indexado (`scripts/seo-smoke.ts`) la ejercita en su baseline.

---

## 8. Estrategia de caché de borde

**Alcance acotado a partir de [#1953](https://github.com/cuentoneta/cuentoneta/issues/1953): esta sección es exclusiva del HTML renderizado** — issue [#1856](https://github.com/cuentoneta/cuentoneta/issues/1856). El reading time (por sección y total) **no depende de esta sección**: se persiste write-once en campos propios del documento fuente, poblados por el **script de backfill** ([#1959](https://github.com/cuentoneta/cuentoneta/issues/1959)) descrito en [§5](#5-helper-de-reading-time) — sin relación con esta caché.

**Decisión actualizada: se descartó materializar un documento derivado.** El plan original de #1856 era un webhook que, ante cada publicación, materializaba un documento derivado con el HTML por sección ya transformado (`{ HTML por sección, stamp de revisión }`, con fallback on-the-fly si el derivado estaba stale). Esa vía queda **superseded**: el origen del HTML sigue siendo, exclusivamente, **transform-on-read** — la ACL del repository transforma MD→HTML en cada lectura (ya en `develop`, Slice 1a, ver [§6](#6-repository-puerto-adaptador-y-doble)) —, y lo que se agrega no es un derivado sino una **caché de la respuesta entera en el borde del CDN**. Un hit de CDN elimina de un saque los tres costos (transformación MD→HTML, fetch a Sanity, render SSR); el contenido de una obra es **inmutable una vez creada** ([§5](#5-helper-de-reading-time)), así que el miss es el caso raro.

**Sin invalidación explícita: la frescura la da `stale-while-revalidate`.** Se evaluó un purge-on-publish (webhook de Sanity → endpoint propio → purga por tag del CDN) y se descartó: pedía un módulo entero, un secreto compartido, verificación de firma HMAC, etiquetado por obra y un alta manual del webhook, todo para acelerar la propagación de un evento —la corrección de una obra ya publicada— que es infrecuente por diseño. La misma propiedad se obtiene sin infraestructura: vencido el TTL, el CDN **sigue sirviendo la respuesta cacheada al instante** y revalida contra el origen en background. El lector nunca espera al origen, el origen recibe una sola request por ventana, y una edición se propaga en la visita siguiente al vencimiento.

### Mecánica implementada

| Elemento          | Diseño                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Qué se cachea     | La **respuesta entera** de las dos superficies de lectura de una obra — la página SSR de `/literary-work/:slug` y el JSON de `GET /api/literary-work/:slug` —, no un derivado intermedio.                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Página SSR        | Middleware `ssrCacheControl` (`src/api/_middleware/ssr-cache-control.middleware.ts`), montado solo en `/literary-work/*`. **Guarda anti-CSR:** bufferiza e inspecciona el body (`c.res.clone().text()`) buscando el marcador `ng-server-context="ssr"` antes de cachear — el fallback CSR degradado responde con el mismo `200 text/html` sin ningún header distintivo, así que cachearlo serviría una página vacía durante todo el TTL. No cachea ante respuestas no-200.                                                                                                                                                                                         |
| Endpoint JSON     | `GET /api/literary-work/:slug` recibe los mismos headers de un segundo middleware, `readCacheHeaders` (`src/api/_middleware/read-cache-headers.middleware.ts`), montado sobre la ruta del módulo. No inspecciona el body: el JSON lo produce el propio controller y es determinístico, sin el fallback CSR que obliga a la guarda. Una misma política, una misma forma — el controller no conoce la caché.                                                                                                                                                                                                                                                         |
| Headers           | `CDN-Cache-Control` (RFC 9213) lleva `max-age` + `stale-while-revalidate=604800` (7 días) — lo honra únicamente el CDN; el browser lo ignora. Va `max-age` y no `s-maxage` porque Cloudflare descarta el `stale-while-revalidate` de una directiva con `s-maxage`, y dentro de un header dirigido al CDN las dos significan lo mismo. `Cache-Control` del browser es `public, max-age=0, must-revalidate`: el TTL vive en un solo lugar, porque con un TTL propio en el navegador una edición ya revalidada por el CDN seguiría sin verse hasta que venciera el del browser. Fuente única de ambos: `applyReadCacheHeaders` (`src/api/_helpers/cache-control.ts`). |
| TTL del CDN       | Interruptor de entorno `READ_CACHE_TTL` (`EnvironmentConfig.readCacheTtl`), con default conservador de **5 minutos** si la variable no está seteada o es inválida. Es la ventana de propagación de una edición, no un límite de disponibilidad: el `stale-while-revalidate` de 7 días cubre el servido mientras se revalida.                                                                                                                                                                                                                                                                                                                                       |
| Corte por entorno | `applyReadCacheHeaders` no emite nada fuera de producción (coherente con `noindexNonProduction`): un preview comparte el CDN y serviría contenido de un dataset que no es el público. La condición vive en el helper, no en cada llamador, para que la política de cacheabilidad tenga un solo dueño.                                                                                                                                                                                                                                                                                                                                                              |

La cache key del CDN incluye el query string, así que si la página llega a tener variantes por query, cada una se cachea por separado (hoy no las tiene: la navegación por sección está diferida, ver [§7](#7-contrato-del-endpoint)).

### El mecanismo dejó de ser exclusivo de la obra

Esta sección describe el origen del mecanismo, que nació para la página de lectura. Hoy la política es **del sitio**: los mismos dos middlewares y el mismo helper cubren las páginas SSR (`/`, `/about`, `/authors`, `/author/:slug`, `/collection`, `/collection/:slug`, `/literary-work` y `/literary-work/:slug`) y las rutas de lectura de los módulos del API. Lo que motivó extenderlo no es el costo de una obra sino el del rastreo: el sitemap publica cerca de mil URLs, y sin esta capa cada visita de un crawler a cualquiera de ellas vuelve a consultar a Sanity.

Tres cosas que la extensión no cambia y una que sí:

- **El TTL es único para todas las rutas, salvo la landing.** `GET /api/content/landing-page` comparte el TTL pero declara un `stale-while-revalidate` propio de 1 día en su handler, que el middleware respeta en vez de pisar: la landing rota cada semana con el mismo path, así que la ventana larga de lectura sobreviviría a la rotación sirviendo la semana anterior como vigente ([#2367](https://github.com/cuentoneta/cuentoneta/issues/2367)).
- **Sigue sin haber invalidación explícita**, con el mismo razonamiento de arriba.
- **El corte por entorno y la guarda anti-CSR son los mismos**, y esta última pesa más que antes: la home es justamente donde el deopt a CSR ya ocurrió en producción.
- **Lo que sí cambia es el alcance del trade-off de frescura.** La ventana de propagación de una edición ahora también aplica al contenido rotativo de la home y a las colecciones, que se editan con más frecuencia que una obra ya publicada — a diferencia del contenido de una obra, que es inmutable una vez creada.

**Invariante de deploy que la extensión vuelve más pesado.** El corte por entorno mira `environment.production`, no qué dataset está sirviendo: da por supuesto que un deploy marcado como producción apunta al dataset público. El supuesto no es nuevo, pero antes cubría una ruta y ahora cubre seis páginas y cinco módulos, así que un deploy de producción apuntando por error a un dataset no público —una migración, una prueba, una variable de entorno mal puesta— se serviría desde un CDN compartido en mucha más superficie. Se verifica fuera de banda, al configurar el entorno; si alguna vez conviene volverlo verificable, la vía es comparar además el dataset efectivo contra el público esperado.

El registro es explícito por módulo y por página, nunca un middleware global: cada módulo decide por sí mismo qué respuestas son cacheables, y un middleware ciego cachearía las que no corresponde. `src/api/routes.spec.ts` afirma el conjunto exacto de módulos cacheados y que su registro precede al de los controllers, para que sumar un módulo nuevo obligue a decidir su cacheabilidad en vez de heredarla por olvido.

---

## 9. Allow-list de sanitización

Constante **compartida** (única fuente de verdad para el pipeline de la ACL de Slice 1). Base: el schema por defecto de `rehype-sanitize` (`hast-util-sanitize`, basado en la sanitización de GitHub), con esta extensión explícita:

| Tag     | Atributos permitidos                                             | Motivo                                                                                                                                                      |
| ------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<img>` | `src`, `srcset`, `width`, `height`, `loading`, `decoding`, `alt` | Las imágenes del contenido son assets de Sanity; `width`/`height` recuperados del `assetId-WxH` de la URL evitan CLS; `loading`/`decoding` para performance |

El **rewrite de imágenes** (`cdn.sanity.io` → `<img srcset width height loading decoding>`) ocurre en un plugin `rehype` custom que corre **antes** de `rehype-sanitize` en el pipeline, de modo que la salida final siempre pasa por la allow-list. Contrato documentado acá; implementación en Slice 1.

Reglas duras del pipeline:

- Todo HTML servido al frontend pasó por `rehype-sanitize` con esta allow-list — **sin excepciones** (body, epígrafes, nota editorial, biografía de autor y descripción de cada recurso multimedia por igual).
- **La biografía de un autor y la descripción de un media source** entran por el mismo pipeline (`mapAuthor` y `mapMediaSources` en el ACL, respectivamente) y llegan al dominio como `SanitizedHtml`. Ambas se pintan con `[innerHTML]` **sin** `bypassSecurityTrustHtml`, a diferencia del cuerpo y la nota editorial de una obra: el bypass solo se justifica donde el sanitizador nativo de Angular recortaría salida legítima del pipeline —las `<img srcset loading decoding>` que inyecta el rewrite—, y ni una biografía ni una descripción de media source reescriben imágenes. Sin bypass, la sanitización de Angular queda como segunda capa gratuita sobre un contenido cuyo brand `SanitizedHtml` no se revalida en la frontera de wire (el DTO transporta `author`/`mediaSources` como objeto de dominio opaco).
- **La página de lectura no hace ningún bypass**: cada binding cuelga del componente dueño de su HTML. El cuerpo lo pinta `LiteraryWorkSectionBody` —de él cuelgan también las reglas tipográficas de los nodos que el pipeline emite, ancladas a su selector de elemento desde `src/assets/css/literary-work-section-body.css`—; el subrayado de los enlaces de ese HTML, y de todo el que el pipeline inyecta, cuelga del atributo `data-markdown` desde `src/assets/css/markdown-links.css`. Tanto el epígrafe de una sección como la nota editorial los pinta `EditorialNote`, en sus variantes `highlight` y `note`.
- El contenedor de ese binding es siempre un `<div>`, nunca un `<p>`: el pipeline emite `<p>…</p>` y anidarlo dentro de otro párrafo hace que el navegador cierre el externo, con lo que el contenido se escapa del elemento y pierde su estilado sin que nada falle. Regla pareja para la biografía del autor y la descripción del media source.
- **Esos dos campos no se rehidratan en el provider**, a diferencia de lo que [§7](#7-contrato-del-endpoint) fija para `HttpLiteraryWorkApi`: su brand cruza el wire sin revalidarse. Se sostiene mientras el binding vaya sin bypass, porque ahí la sanitización de Angular cubre el mismo terreno y `createSanitizedHtml` no sanea —reconoce formas anómalas—, así que agregarlo daría defensa en profundidad y no una garantía nueva. **El disparador para cerrarlo es el bypass:** si alguno de esos dos bindings pasa a `bypassSecurityTrustHtml`, el sanitizador de Angular deja de correr y la rehidratación en el provider pasa a ser obligatoria.
- **Un salto de línea simple del origen se preserva como `<br>`**, en todos los campos que entran al pipeline y no solo en el epígrafe. CommonMark lo serializaría como espacio y solo trataría como salto el marcador de dos espacios finales, que es invisible y que cualquier editor recorta; el contenido lo escriben editores en un campo Markdown del Studio, donde un salto tipeado significa un salto (lo emite `remark-breaks`, entre `remark-parse` y `remark-rehype`). **La allow-list no se extiende por esto**: `br` viene del schema por defecto, y la única extensión sigue siendo la de `<img>`.
- **El extracto del teaser se recorta después de `rehype-sanitize`**: `markdownToExcerptHtml` suma un plugin que poda el árbol ya saneado al largo visible máximo, en límite de palabra y con `…`, y descarta lo que queda después del corte. Solo quita nodos o acorta texto, así que **no extiende la allow-list** ni puede introducir contenido fuera de ella. Es la única función que produce el cuerpo de un extracto: la usan los ACL de obra y de colección y el corpus de mocks.
- Scripts, estilos inline, iframes y handlers de eventos quedan **fuera** (no están en el schema por defecto y no se agregan).
- `srcset` está permitido en `<img>` pero el schema **no filtra su protocolo** (a diferencia de `src`/`href`); hoy solo lo emite el rewrite anclado a `cdn.sanity.io`. Como defensa en profundidad, el guard de frontera `createSanitizedHtml` (`UNSAFE_HTML_PATTERNS`) rechaza un `srcset` con protocolo de script (`javascript:`/`vbscript:`), por si algún día se habilita `rehype-raw`.
- Cambiar la allow-list deja stale a la caché de borde: no hay purga (ver [§8](#8-estrategia-de-caché-de-borde)), así que las respuestas ya cacheadas siguen sirviendo HTML sanitizado con la allow-list vieja hasta que venza el TTL y la revalidación las reemplace. Si el cambio es correctivo (cierra un vector), no alcanza con esperar: bajar el TTL acorta la ventana. Actualizar además los tests de XSS del pipeline.

---

## 10. Autoría y obra anónima

**Decisión: "Anónimo" es un Author real del Acervo.** La obra anónima referencia explícitamente al author de slug `anonimo` — en el CMS y en el dominio por igual. No hay estado "sin autores": una obra tiene **siempre al menos un autor**.

### Schema (CMS)

- `authors: array<reference → author>`, con `Rule.required().min(1).unique()`. El **orden expresa prioridad** (primer autor = principal).
- **Default de alta en Studio:** `initialValue` a nivel documento pre-carga `authors[0]` con la referencia al author de slug `anonimo` (`_id: a9af4fc4-25d4-48c0-8776-5b0a14c758c5`, idéntico en los datasets production/staging/development; name "Anónimo"). El editor arranca con una atribución válida — que ya es la representación correcta de la obra anónima — y la reemplaza cuando la obra tiene autoría real.
- Con `min(1)`, el array vacío **no es un estado válido** en el CMS: existe una única representación del anonimato (la referencia explícita), sin colisión entre `[]` y `[ref(anonimo)]`.

### Dominio — "Anónimo" viaja como `Author`

La ACL **no filtra ni normaliza** la referencia: el dominio recibe `authors: [Author('Anónimo')]` como cualquier otra autoría. La invariante del agregado pasa a ser `authors.length >= 1`.

Policy pura (único punto de verdad de la regla, `literary-work.model.ts`):

```typescript
export const ANONYMOUS_AUTHOR_SLUG = 'anonimo';

export function isAnonymous(authors: ReadonlyArray<{ readonly slug: string }>): boolean;
// authors.length > 0 && authors.every(a => a.slug === ANONYMOUS_AUTHOR_SLUG)
```

- Se compara por **slug** (clave de negocio), nunca por `_id` (infraestructura). El slug `anonimo` es un **valor bien conocido del dominio** — el costo aceptado de esta decisión es que el dominio conoce ese valor especial; a cambio, el mapeo es directo (sin caso especial en la ACL) y la atribución "Anónimo" es visible y navegable como cualquier autor.
- `every` (y no `some`): si una obra referencia a Anónimo **y** a un autor real, tiene autoría real — no es anónima. Con `.unique()` en el schema, el caso esperado de anonimato es exactamente `[Anónimo]`.

Consecuencias:

- **UI:** el byline sale natural del modelo (`authors[0].name === 'Anónimo'`); la página `/author/anonimo` existe y lista las obras anónimas — comportamiento aceptado y deseado.
- **JSON-LD (Slice 3):** la obra anónima emite `author` como `Person` "Anónimo" (representación real del Acervo); multi-autor ⇒ array de `Person`.
- **Carga editorial:** las obras anónimas se consultan por referencia al author `anonimo` (GROQ estándar), sin queries especiales por array vacío.

---

## 11. Corte de #1852 vs. Slice 1 (#1853)

| Pieza                                                                                                                    | #1852 (este issue)                                           | Slice 1 (#1853)                                                    |
| ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ | ------------------------------------------------------------------ |
| Doc de diseño (este archivo)                                                                                             | ✅ Código de contratos cerrados                              | Consume                                                            |
| Schema `literaryWork` definitivo + registro + `markdownSchema()` + typegen                                               | ✅ Implementado                                              | Consume                                                            |
| VOs (`Slug`, `WordCount`, `ReadingTime`, `Markdown`, `SanitizedHtml`, `SectionTitle`) + `createIsoDateTime`              | ✅ Implementados con specs                                   | Consume                                                            |
| Aritmética de reading time (`deriveReadingTime`, `sumReadingTimes`)                                                      | ✅ Implementada con specs                                    | Consume                                                            |
| Agregado `LiteraryWork` + secciones + vistas + `createLiteraryWork` + `isAnonymous`                                      | ✅ Implementados con specs                                   | Consume                                                            |
| `countWords` (markdown → texto plano, `mdast-util-to-string`)                                                            | Contrato ([§5](#5-helper-de-reading-time))                   | ⚙️ Implementa                                                      |
| Pipeline MD→HTML (`unified`/`rehype-sanitize`) + allow-list como constante + rewrite de imágenes                         | Contrato ([§9](#9-allow-list-de-sanitización))               | ⚙️ Implementa                                                      |
| Repository (puerto `fetchBySlug` + `Sanity*` + `InMemory*`, ACL dentro del repository) + módulo backend                  | Contrato ([§6](#6-repository-puerto-adaptador-y-doble))      | ⚙️ Implementa (repository revisado en PR #2002; service pendiente) |
| Reading time: fallback puro en lectura + script de backfill                                                              | Contrato ([§5](#5-helper-de-reading-time))                   | ⚙️ Repository implementa el fallback; script agendado a diario     |
| Endpoint `GET /literary-work/:slug` + `.bru`                                                                             | Contrato ([§7](#7-contrato-del-endpoint))                    | ⚙️ Implementa                                                      |
| Frontend (`LiteraryWorkApi` + `LiteraryWorkDto` + rehidratación en el provider, ruta `/literary-work/:slug`, página SSR) | Contrato ([§7](#7-contrato-del-endpoint))                    | ⚙️ Implementa                                                      |
| Caché de borde `/literary-work` (middleware + endpoint), con SWR y sin purga (#1856)                                     | Contrato ([§8](#8-estrategia-de-caché-de-borde))             | ✅ Implementado                                                    |
| JSON-LD                                                                                                                  | Consecuencia documentada ([§10](#10-autoría-y-obra-anónima)) | Slice 3                                                            |
