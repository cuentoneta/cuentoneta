<div align="center" width="100%">
    <h2>La Cuentoneta</h2>
    <img width="33%" alt="" src="../.github/assets/cuentoneta-logo.png">
</div>

# Tipado automático de consultas de Sanity (GROQ)

Para generar los tipos de las consultas de Sanity debemos seguir [esta guía](https://www.sanity.io/learn/course/typescripted-content/generating-type-for-groq-query-results). Solo en caso de que agreguemos nuevas entidades o se agreguen modificaciones en los schemas de entidades existentes necesitaremos actualizar el archivo `schema.json`. En este proyecto este archivo se encuentra en el directorio `cms/schema.json`.

De acuerdo a lo definido en `cms/sanity.cli.ts` los tipos generados mediante `sanity typegen generate` pueden encontrarse en `src/sanity/types.ts` (kernel compartido, importable por ambas capas vía el alias `@sanity-types`), con los tipos generados para campos en la parte superior, sucedidos luego por los tipos generados para las queries de GROQ. Este archivo oficia como interfaz entre las consultas de Sanity y el código que dispara consultas mediante el conector a Sanity. Nota: `typegen.path` sigue escaneando las queries de GROQ en `src/api`; solo cambia el `generates` (output) al kernel.

Se pueden ver ejemplos de consultas definidas con tipos generados en `src/api/_queries`. En `src/api/modules/author/author.service.ts` o `src/api/modules/literary-work/literary-work.repository.sanity.ts` se pueden ver ejemplos de cómo utilizar estos mismos tipos, para referencia del equipo de desarrollo.

> ⚠️Importante: No olvidar usar `defineQuery` antes de cada consulta para que la misma sea detectada por la herramienta de tipado automático de Sanity.

## Valores nulos

Debe tenerse en cuenta que los tipos generados pueden incluir casos donde los campos serán nulos o no definidos. Por ejemplo `slug?: string | null`. Hasta ahora recurrimos a la correción manual en casos donde tenemos completa seguridad de que el valor siempre estará definido (ni `null` ni `undefined`), buscando evitar estos casos mediante la especificación de la regla de validación `required` en los schemas de Sanity.

Las queries de GROQ pueden ser nulas en caso de que no se encuentre el documento en la base de datos, lo cual debe ser validado mediante una cláusula `if` en el código de la aplicación a nivel del servicio que dispara la consulta y, para su posterior procesamiento por funciones de mapeo, puede utilizarse el operador `NonNullable` para definir un tipo derivado. Pueden observarse ejemplos de esto en los servicios de `author` y `literary-work`, en consultas que devuelven un valor único en base a una búsqueda por `slug`. En el caso de que las consultas devuelvan un array, el array será vacío -- lo cual es un comportamiento esperado y no debe ser tratado como un error o problema.

Para aquellos casos en los que los campos sean de tipo array debe hacerse uso de la función `coalesce` en las consultas GROQ para evitar que el campo sea `null` y devolver, en cambio, un array vacío que pueda ser tipado mediante `Array<never>`. Puede observarse un ejemplo en la consulta `src/api/_queries/author.query.ts`.

El script `extract-schema` del Studio (`cms/package.json`) extrae el schema con `--enforce-required-fields`, así que un campo con `Rule.required()` se tipa como no opcional en `src/sanity/types.ts`. El flag garantiza el **tipo**, no el **dato**: un documento anterior a la regla, un borrador o uno escrito por un script pueden violar el schema, y las proyecciones GROQ parciales tienen sus propios shapes. Por eso el ACL hace cumplir las invariantes igual, sin confiar en el tipo (ver [`sanity-acl.md`](../.claude/references/sanity-acl.md)).

---

## Anti-Corruption Layer y Mapeo de Dominio

Los tipos generados por Sanity representan la estructura del CMS externo. Sin embargo, la aplicación define su propio modelo de dominio en `src/models/` que es independiente del CMS.

Para comprender cómo se relacionan estos modelos y cómo se mapean los datos del CMS al modelo de dominio, consulta la sección sobre **Capa Anti-Corrupción** en el documento de [Modelo de Dominio - DDD](./DOMAIN_MODEL.md#patrón-capa-anti-corrupción-anti-corruption-layer).

Este patrón asegura que los cambios en el esquema de Sanity no afecten directamente el dominio de la aplicación, manteniendo una separación clara entre la infraestructura (Sanity) y el modelo de negocio.

El HTML del contenido lo produce el pipeline de Markdown, y su reescritura de imágenes asume el CDN de Sanity: ver [MARKDOWN_PIPELINE.md → Reescritura de imágenes](MARKDOWN_PIPELINE.md#reescritura-de-imágenes).

## Shape de sección de LiteraryWork

Una obra es un array de **secciones** (`content`). La interfaz de dominio de la sección y de la obra está en [DOMAIN_MODEL.md](DOMAIN_MODEL.md#agregado-literarywork-obra-literaria); acá se documenta cómo se traduce desde el CMS.

El shape en el schema `literaryWork` (`cms/schemas/literaryWork.ts`), campo `content`:

```
section {
	title?: string
	epigraphs?: Array<{ text: markdown, reference: markdown }>
	body: markdown (required)
	readingTime?: number (derivado, de solo lectura)
}
```

A nivel de documento, y no de sección, viven `editorialNote?: markdown` y `totalReadingTime?: number`.

- **El tipo `markdown` se almacena como `string` crudo.** El typegen lo tipa como `string`: en la frontera el ACL lo valida como `Markdown` (`createMarkdown`, que rechaza el contenido vacío) y produce el `SanitizedHtml` del dominio.
- **`epigraphs` conserva su nombre en todas las capas**: schema de Sanity, GROQ, DTO de wire y dominio. Lo que cambia es el tipo de sus elementos, que en el dominio son `AttributedText`: la forma de un bloque de texto con atribución opcional, que comparten el epígrafe y la nota editorial.
- **El corpus es mono-sección.** El título de sección es opcional a propósito, y la vista de lectura lo consume con optional chaining.

El mapeo campo a campo, que es responsabilidad del [repository](#repository-de-literarywork):

| CMS                                     | Dominio                                 | Transformación                                                                                                                                                                                                                                                                             |
| --------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `title?: string`                        | `title?: SectionTitle`                  | `createSectionTitle`, si hay título.                                                                                                                                                                                                                                                       |
| `epigraphs[].text: markdown`            | `epigraphs[].text: SanitizedHtml`       | Pasa por el [pipeline](MARKDOWN_PIPELINE.md#contrato-del-pipeline), igual que el cuerpo. Un epígrafe sin texto lanza: `createMarkdown` rechaza el vacío y no se silencia.                                                                                                                  |
| `epigraphs[].reference: markdown`       | `epigraphs[].reference?: SanitizedHtml` | Mismo [pipeline](MARKDOWN_PIPELINE.md#contrato-del-pipeline). Ausente o vacío en el CMS, `undefined` en el dominio.                                                                                                                                                                        |
| `body: markdown`                        | `bodyHtml: SanitizedHtml`               | [Pipeline](MARKDOWN_PIPELINE.md#contrato-del-pipeline), con la reescritura de imágenes.                                                                                                                                                                                                    |
| `readingTime?: number`                  | `readingTime: ReadingTime`              | Si está persistido, se usa. Si falta, se deriva del cuerpo (`deriveSectionReadingTime`) sin escribirlo.                                                                                                                                                                                    |
| —                                       | `position: number`                      | El índice en el array de secciones, 0-based, sin transformación: el orden del array en Sanity es la fuente de verdad. Es una identidad numérica estable de la sección. La numeración humana ("Sección 1 de N") es de presentación (`position + 1`), nunca del transporte.                  |
| `totalReadingTime?: number` (documento) | `totalReadingTime: ReadingTime`         | Si está persistido, manda: es editable, y en una obra recitada o audiovisual es la duración del medio. Si falta, la factory lo deriva sumando las secciones.                                                                                                                               |
| `editorialNote?: markdown` (documento)  | `editorialNote?: SanitizedHtml`         | Mismo [pipeline](MARKDOWN_PIPELINE.md#contrato-del-pipeline). Ausente o vacío en el CMS, `undefined` en el dominio, **nunca** un string vacío: las factories de `Markdown` y de `SanitizedHtml` rechazan el vacío, y por eso la query la trae sin `coalesce`. Es un `SanitizedHtml` plano. |

`editorialNote` es el campo que no es de sección: la página de lectura lo envuelve en un `AttributedText` recién al construir el binding de la nota.

## Repository de LiteraryWork

`LiteraryWork` es el módulo que adoptó por completo la dirección que describe [`sanity-acl.md`](../.claude/references/sanity-acl.md): un puerto, un adaptador de Sanity y un doble en memoria, con el repository como dueño de su propia ACL. El patrón genérico (flujo GROQ → repository → mapper → dominio, naming de capas) está en esa referencia y en [`clean-architecture.md`](../.claude/references/clean-architecture.md); acá queda lo específico de este módulo.

### El puerto

`LiteraryWorkRepository` (`literary-work.repository.ts`) devuelve **dominio ya mapeado**, no el resultado crudo de Sanity: es una desviación intencional del patrón `fetch*()` crudo del resto de los módulos.

| Método                  | Devuelve                        | Contrato                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `fetchBySlug(slug)`     | `LiteraryWork \| null`          | `null` si no existe. Una obra que no se puede traducir lanza `MalformedLiteraryWorkError`, con su slug y la causa.                                                                                                                                                                                                                                                                                                                   |
| `fetchTeasers(filter)`  | `{ teasers, malformed }`        | **Reporta y no decide.** La misma obra intraducible debe tumbar el agregado que la transporta (una colección), pero no puede tumbar un bloque accesorio, así que la política la define el service, que conoce el caso de uso. El filtro es un registro (`author`, `slugs`): un criterio nuevo suma un campo opcional, no una firma. Un avance sin sección de apertura, o sin `totalReadingTime` persistido, es una obra mal formada. |
| `fetchCatalogEntries()` | `{ catalogEntries, malformed }` | Entrega las entradas ordenadas por slug, sin paginar, y la ACL no reordena: entre slugs iguales el orden es estable, pero cuál va primero no forma parte del contrato. Reporta y no decide, igual que los avances. **Una obra sin `totalReadingTime` persistido es mal formada**: la proyección no trae los cuerpos de los que derivarlo.                                                                                            |

La lectura de una sección puntual no está en el puerto: ver [API.md → Lectura de una sección puntual](API.md#lectura-de-una-sección-puntual).

### Archivos

El puerto, el adaptador y el doble se reparten en tres archivos del módulo (`src/api/modules/literary-work/`). La interfaz vive con quien la **usa** y no con quien la implementa, para que el doble no dependa del adaptador de Sanity: ambos importan del puerto y nunca entre sí.

| Archivo                              | Rol                                                                                                                                                                                |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `literary-work.repository.ts`        | **Puerto**: la interfaz `LiteraryWorkRepository`, el filtro `LiteraryWorkTeaserFilter` y los resultados `LiteraryWorkTeaserFetchResult` y `LiteraryWorkCatalogEntryFetchResult`.   |
| `literary-work.repository.sanity.ts` | **Adaptador de Sanity**: `SanityLiteraryWorkRepository`, con su ACL en métodos privados. El cliente de Sanity y el resolver de imágenes entran por el constructor, con un default. |
| `literary-work.repository.mock.ts`   | **Doble**: `InMemoryLiteraryWorkRepository`. Se califica `InMemory*` porque sustituye almacenamiento; es un `Fake*` según la taxonomía, nunca `Mock*`.                             |

Los errores tipados del módulo están en `literary-work.errors.ts`.

### La ACL vive en el repository

`SanityLiteraryWorkRepository` no delega el ensamblado del agregado a funciones de `src/api/_utils/`: traduce el resultado crudo con métodos privados propios, y reutiliza de `_utils/` las primitivas transversales que no son de ningún agregado (autores, recursos, etiquetas, medios e imágenes). Es la divergencia intencional: el repository es la única frontera que conoce el shape de Sanity y entrega `LiteraryWork` listo, y el service recibe dominio sin una capa de mappers intermedia.

Lo que la ACL del repository hace:

- **Hace cumplir las invariantes** contra el shape del typegen. Lo que la factory del agregado rechaza (título vacío, ninguna sección, ningún autor, …) sale como `MalformedLiteraryWorkError` con el slug de la obra culpable, porque sobre un lote saber que "algo" está mal no alcanza para corregirlo.
- **Corre el pipeline de Markdown** sobre el cuerpo, los epígrafes y la nota editorial. Ver [MARKDOWN_PIPELINE.md](MARKDOWN_PIPELINE.md#contrato-del-pipeline).
- **Deriva el reading time faltante como fallback puro**, sin persistir: la sección desde su cuerpo y el total sumando las secciones. Solo la obra completa puede hacerlo. El catálogo y los avances no traen los cuerpos, así que sin el valor persistido la obra queda mal formada.
- **Acota el extracto.** La query de avances recorta el arranque al primer bloque de la sección de apertura, y el pipeline pone el tope de largo. Ver [MARKDOWN_PIPELINE.md → Extracto](MARKDOWN_PIPELINE.md#extracto).
- **No normaliza la autoría.** La referencia al autor "Anónimo" viaja al dominio como cualquier otra.

### El doble

`InMemoryLiteraryWorkRepository` guarda y devuelve **dominio**, no crudo: las obras, los avances y las entradas de catálogo ya construidos. Por eso nunca reporta obras mal formadas y no ejercita la ACL, que se prueba contra el adaptador de Sanity. Sí respeta lo que el puerto promete: las entradas del catálogo las entrega ordenadas por slug, porque entregarlas en orden de almacenamiento dejaría a un consumidor probando contra un orden que producción no tiene.

### El service

Las funciones del service (`literary-work.service.ts`) reciben el repository por parámetro, con el de Sanity como default, que es lo que permite probarlas con el doble sin un contenedor de DI.

- `getLiteraryWorkBySlug` resuelve el caso "no encontrado": si el repository devuelve `null`, lanza `LiteraryWorkNotFoundError`.
- `getLiteraryWorkTeasers` y `getLiteraryWorkCatalog` aplican la política que el repository dejó abierta: descartan o excluyen las obras mal formadas y las registran en el servidor. Ver [API.md → Convenciones](API.md#convenciones).

## Actualización y generación automática de contenido

Para más detalles sobre las **consultas GROQ** y **funciones de repositorio** utilizadas para actualizar contenido automáticamente en Sanity, así como la estructura y mantenimiento de documentos clave como `landingPage` y `rotatingContent`, consulta la documentación sobre [Estrategias de Actualización de Contenido](./CONTENT_UPDATE_STRATEGIES.md).

## Scripts de auditoría y diagnóstico

Para tareas puntuales de **auditoría, diagnóstico o migración** sobre los datos de Sanity, el proyecto incluye scripts one-off en la raíz de `scripts/`, sin comando en `package.json`: se ejecutan explícitamente con `pnpm exec tsx`. Consulta la convención de qué vive en `scripts/` y bajo qué forma en [`scripts.md`](../.claude/references/scripts.md).
