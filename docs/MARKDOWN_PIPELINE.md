<div align="center" width="100%">
    <h2>La Cuentoneta</h2>
    <img width="33%" alt="" src="../.github/assets/cuentoneta-logo.png">
</div>

# Pipeline de Markdown a HTML saneado

El contenido que escriben los editores en el Studio es Markdown, y todo el HTML que el sitio pinta sale de un único pipeline `unified`, que corre en el servidor. Este documento fija qué garantiza, qué variantes ofrece y qué reglas de render lo acompañan en el frontend. El código está en `src/utils/markdown-pipeline.utils.ts`.

## Contrato del pipeline

La cadena, en este orden:

```
remark-parse → remark-breaks → remark-rehype → rehypeSanityImages → rehype-sanitize → rehypeTruncate → rehype-stringify
```

`rehypeTruncate` solo recorta en la variante de extracto: con las demás no hace nada.

- **Ningún Markdown crudo cruza al frontend.** El cliente recibe HTML y lo pinta con `[innerHTML]`.
- **Todo HTML servido pasó por `rehype-sanitize` con la allow-list de este documento, sin excepciones.** Rige para todos los campos de la tabla de abajo por igual.
- **El HTML crudo del Markdown no se interpreta.** El pipeline no usa `rehype-raw` ni `allowDangerousHtml`: `remark-rehype` descarta el HTML embebido, así que un `<script>` escrito en el origen no llega a la salida.
- **`SanitizedHtml` brandea, no sanea.** `createSanitizedHtml` (`src/models/sanitized-html.model.ts`) rechaza el contenido vacío y aplica una alarma de frontera, pero la garantía de que el string es seguro la da el pipeline. Ver [Allow-list de sanitización](#allow-list-de-sanitización).

Los campos que entran al pipeline:

| Campo                                 | Quién lo mapea                                                           | Variante                          |
| ------------------------------------- | ------------------------------------------------------------------------ | --------------------------------- |
| Cuerpo de una sección                 | `literary-work.repository.sanity.ts`                                     | `markdownToSanitizedHtml`         |
| Epígrafes (texto y referencia)        | `literary-work.repository.sanity.ts`                                     | `markdownToSanitizedHtml`         |
| Nota editorial                        | `literary-work.repository.sanity.ts`                                     | `markdownToSanitizedHtml`         |
| Biografía de un autor                 | `mapAuthor` (`src/api/_utils/functions.ts`)                              | `markdownToSanitizedHtml`         |
| Descripción de un medio               | `mapMediaSources` (`src/api/_utils/media-sources.functions.ts`)          | `markdownToSanitizedHtml`         |
| Descripción de una colección          | `collection.repository.sanity.ts` (vista completa)                       | `markdownToSanitizedHtml`         |
| Descripción de un teaser de colección | `collection-teaser.acl.ts`                                               | `markdownToLinklessSanitizedHtml` |
| Extracto de una obra                  | `literary-work.repository.sanity.ts` y `collection.repository.sanity.ts` | `markdownToExcerptHtml`           |

Un campo nuevo que lleve prosa de editor entra por una de las tres funciones: nunca se arma HTML a mano en el ACL.

## Variantes

Las tres funciones públicas comparten la cadena, y su allow-list es la general o su derivación sin enlaces. Cada una está construida una sola vez a nivel de módulo, porque armar el procesador `unified` es costoso y el pipeline no cambia.

| Función                           | Para qué                                                                                                                |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `markdownToSanitizedHtml`         | El caso general: el HTML completo de un campo, enlaces incluidos.                                                       |
| `markdownToExcerptHtml`           | El arranque de una obra para una tarjeta, sin enlaces y recortado a un largo visible máximo. Ver [Extracto](#extracto). |
| `markdownToLinklessSanitizedHtml` | La prosa que se pinta dentro de algo que ya es un destino. Ver [Variante sin enlaces](#variante-sin-enlaces).           |

### Variante sin enlaces

`markdownToLinklessSanitizedHtml` produce lo mismo que `markdownToSanitizedHtml`, pero sin enlaces: el texto del enlace sobrevive, la navegación no. Es para la prosa que se pinta **dentro** de algo que ya es un destino, como la tarjeta de un listado. Ahí un enlace propio anidaría anclas, que es marcación inválida, y competiría con el destino de la tarjeta.

Se implementa sacando `a` de los tags de la allow-list. Eso no descarta el contenido del enlace: el sanitizador desanida el elemento y conserva sus hijos, incluido el énfasis que lleve adentro (`[**énfasis**](…)` queda como `<strong>énfasis</strong>`). Los autolinks (`<https://…>` y direcciones sueltas) quedan como texto sin enlace. Todo lo demás sale idéntico al pipeline general.

Hoy la usan el ACL del teaser de colección y, a través de `markdownToExcerptHtml`, el extracto de obra. La vista completa de la colección conserva los enlaces: ahí la prosa no se pinta dentro de nada.

## Allow-list de sanitización

Es una constante única (`literaryWorkSanitizationSchema`), privada del módulo hasta que exista otro consumidor real. Parte del schema por defecto de `rehype-sanitize` (`hast-util-sanitize`, basado en la sanitización de GitHub) con una sola extensión:

| Tag     | Atributos que suma              | Motivo                                                                                                                                                                 |
| ------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<img>` | `srcset`, `loading`, `decoding` | Las imágenes del contenido son assets de Sanity. `width` y `height`, recuperados del `assetId-WxH` de la URL, evitan CLS; `loading` y `decoding` son para performance. |

`src`, `alt`, `width` y `height` ya están permitidos por el schema por defecto, así que la extensión no los repite.

Quedan **fuera** scripts, estilos inline, iframes y handlers de eventos: no están en el schema por defecto y no se agregan.

`srcset` está permitido en `<img>`, pero el schema **no filtra su protocolo**, a diferencia de `src` y `href`. Hoy solo lo emite la [reescritura de imágenes](#reescritura-de-imágenes), anclada a `cdn.sanity.io`. Por eso `createSanitizedHtml` suma una alarma de frontera que rechaza lo que la allow-list nunca emite:

| Qué rechaza                                                                                                                  | Qué detecta                                                                 |
| ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `<script>`, `<iframe>`, `<object>`, `<embed>`, `<form>`, `<base>`, `<style>`, `<link>`, `<meta>`, `<svg>`, `<math>` y afines | Tags que el pipeline no emite                                               |
| Atributos `on…`                                                                                                              | Handlers de eventos                                                         |
| `href`, `src`, `xlink:href`, `action` o `formaction` con `javascript:`, `vbscript:` o `data:`                                | Enlaces con protocolo de script                                             |
| Un candidato de `srcset` con esos protocolos                                                                                 | El hueco de protocolo del schema, por si algún día se habilita `rehype-raw` |

No es una sanitización: es una alarma en el único punto por el que se entra al tipo. Si el backend regresara y sirviera HTML sin procesar, esto lo detiene en la frontera en vez de dejarlo llegar a un `[innerHTML]` con bypass. Lee la marcación en una sola pasada con las reglas del tokenizador HTML —comillas, valores sin comillas, atributos pegados entre sí—, y decodifica las referencias de carácter de las URLs antes de mirar el protocolo: ve los tags y atributos que vería el navegador, no una forma canónica que un payload puede esquivar. Reconoce tags y atributos, no texto: una obra puede mencionar `javascript:` o `<script>` en su prosa, y ahí llegan escapados.

## Reescritura de imágenes

`rehypeSanityImages` reproduce la optimización que `ngSrc` haría en una plantilla: como el cuerpo se pinta por `[innerHTML]`, las dimensiones y los hints de carga se inyectan en el HTML. Corre después de `remark-rehype` y **antes** de `rehype-sanitize`, de modo que la salida final siempre pasa por la allow-list.

| Condición                                                                            | Resultado                                                                                     |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| `src` es una URL `https://cdn.sanity.io/…-<ancho>x<alto>.<ext>` (con query opcional) | `width` y `height` numéricos, `srcset="<src> <ancho>w"`, `loading="lazy"`, `decoding="async"` |
| Cualquier otra imagen, incluida una URL ajena que imite el patrón `WxH`              | Queda como vino, y la allow-list la sanea igual                                               |

El anclaje al host importa por seguridad: `srcset` se construye desde `src` antes de que el sanitizador valide protocolos, y el schema no filtra el protocolo de `srcset`, así que anclar el host cierra ese hueco. Esta es también la única parte del pipeline acoplada a Sanity: con otro CDN, cambia la expresión regular y nada más.

## Saltos de línea

Un salto de línea simple del origen se preserva como `<br>`, en todos los campos que entran al pipeline. CommonMark lo serializaría como un espacio y solo trataría como salto el marcador de dos espacios finales, que es invisible y que cualquier editor recorta. El contenido lo escriben editores en un campo Markdown del Studio, donde un salto tipeado significa un salto, y en el verso y el epígrafe aplanarlo rompe el texto.

Lo emite `remark-breaks`, entre `remark-parse` y `remark-rehype`, porque opera sobre el árbol de Markdown. Tres cosas quedan fijas por tests:

- El salto simple dentro de un párrafo sobrevive como `<br>`.
- La separación entre párrafos no se convierte en salto.
- El salto duro clásico de dos espacios sigue rindiendo un solo `<br>`.

**La allow-list no se extiende por esto:** `br` ya viene del schema por defecto.

## Extracto

`markdownToExcerptHtml` produce el arranque de una obra para una tarjeta. Es la única función que produce el cuerpo de un extracto: la usan el ACL de obra, el de colección y el corpus de mocks.

`rehypeTruncate` corre **después** de `rehype-sanitize` y poda el árbol ya saneado. Solo quita nodos o acorta texto, así que no extiende la allow-list ni puede introducir contenido fuera de ella.

| Regla                | Detalle                                                                                                                                   |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Tope                 | `LITERARY_WORK_EXCERPT_MAX_LENGTH` caracteres visibles, en unidades UTF-16. El `…` no cuenta; las etiquetas y las imágenes cuentan cero.  |
| Salto de verso       | Cuenta como un carácter. Un poema que llega justo al tope así contado entra entero.                                                       |
| Corte                | En límite de palabra. Una palabra más larga que el tope se corta en el tope.                                                              |
| Cierre               | El `…` va dentro del último texto que quedó, no en un nodo suelto, y nunca después de un `<br>`.                                          |
| Lo que queda después | Se descarta entero, imágenes incluidas. Una imagen anterior al corte se conserva.                                                         |
| Marcación            | El resultado sigue bien formado: el recorte cierra los elementos anidados. Las entidades cuentan como un carácter y se vuelven a escapar. |
| Texto que ya cabe    | Sale idéntico a `markdownToLinklessSanitizedHtml`.                                                                                        |

Es la [variante sin enlaces](#variante-sin-enlaces), acotada en largo: `LiteraryWorkTeaserCard` pinta el extracto dentro del enlace de la tarjeta, así que un enlace propio anidaría anclas. El saneado corre antes del recorte, de modo que el texto del enlace cuenta para el tope igual que cualquier otro. La query del repository ya acota el origen al primer bloque de la sección de apertura; el pipeline pone el tope de largo.

El tipo `LiteraryWorkExcerpt` no verifica el tope ni la ausencia de enlaces: los garantiza esta función.

## Render en el frontend

El frontend pinta el HTML con `[innerHTML]`. Cada binding cuelga del componente dueño de su HTML, y **la página de lectura no hace ningún bypass**.

| Qué se pinta                            | Componente dueño                                       | Contenedor                          | `bypassSecurityTrustHtml` |
| --------------------------------------- | ------------------------------------------------------ | ----------------------------------- | ------------------------- |
| Cuerpo de una sección                   | `LiteraryWorkSectionBody`                              | `<div>`                             | Sí                        |
| Epígrafe de una sección, nota editorial | `EditorialNote` (variantes `highlight` y `note`)       | `<blockquote>`, `<aside>`, `<cite>` | Sí                        |
| Biografía de un autor                   | `AuthorInfoPanel`                                      | `<div>`                             | Sí                        |
| Descripción de una colección            | `CollectionInfoPanel`, `CollectionTeaserCard`          | `<div>`                             | Sí                        |
| Extracto de una obra                    | `LiteraryWorkTeaserCard`                               | `<div>`                             | No                        |
| Descripción de un medio                 | Los widgets de medios (audio, video, espacio, podcast) | `<figcaption>`                      | No                        |

El bypass solo se justifica donde el sanitizador nativo de Angular recortaría salida legítima del pipeline: los atributos `loading` y `decoding` que la reescritura agrega a las `<img>` (Angular conserva `srcset`, el énfasis y los enlaces, pero descarta esos dos). Donde no hay bypass, la sanitización de Angular queda como segunda capa gratuita sobre un contenido que ya viene saneado. Donde lo hay, la garantía es el pipeline del backend, y la rehidratación del provider solo agrega la alarma que detecta una regresión suya.

- **El contenedor no es un `<p>`.** El pipeline emite `<p>…</p>`, y anidarlo dentro de otro párrafo hace que el navegador cierre el externo: el contenido se escapa del elemento y pierde su estilado sin que nada falle.
- **Las reglas tipográficas de los nodos que el pipeline emite** no llevan clases, así que ninguna utilidad las alcanza. Para el cuerpo, se anclan al selector de elemento de `LiteraryWorkSectionBody` desde `src/assets/css/literary-work-section-body.css` y viajan con el componente.
- **La rehidratación.** `HttpLiteraryWorkApi`, `HttpCollectionApi`, `HttpAuthorApi` (el perfil, `getBySlug`) y `HttpContentApi` (los teasers de colección de la landing) vuelven a brandear con `createSanitizedHtml` el HTML que cruza el wire: la alarma de frontera lo detiene ahí y no en una plantilla. La rehidratación es del provider, no del componente: un componente que recibe datos por más de un provider queda cubierto solo por los que rehidratan, así que todo provider que alimente un binding con bypass tiene que rehidratar. Ver [API.md → Consumo desde el frontend](API.md#consumo-desde-el-frontend).
- **El disparador del bypass.** Dar un binding por válido sin rehidratar solo se sostiene mientras vaya sin bypass, porque ahí la sanitización de Angular cubre el mismo terreno, y `createSanitizedHtml` no sanea. Si un campo pasa a `bypassSecurityTrustHtml`, el sanitizador de Angular deja de correr y la rehidratación en el provider pasa a ser obligatoria.

### Enlaces del HTML inyectado

Los `<a>` que emite el pipeline salen sin clases, así que ninguna utilidad los alcanza. El preflight de Tailwind, además, quita el subrayado de todo enlace, y por accesibilidad el color solo no alcanza como indicador de que un fragmento es interactivo.

Por eso el subrayado vive en `src/assets/css/markdown-links.css` y cuelga del atributo `data-markdown` (`[data-markdown] a`), anclado al atributo y no a los componentes que poseen el HTML: una misma regla cubre todas las superficies. Todo contenedor de un `[innerHTML]` del pipeline lleva `data-markdown`, y una superficie nueva suma el atributo sin tocar CSS.

## Cambiar la allow-list

La allow-list tiene una sola fuente de verdad, y cambiarla exige dos cosas:

- **Actualizar los tests de XSS** de `src/utils/markdown-pipeline.utils.spec.ts`, la batería que prueba que cada payload peligroso no atraviesa la allow-list sin que el pipeline colapse la salida benigna.
- **Contar con que la caché de borde queda stale.** No hay purga: las respuestas ya cacheadas siguen sirviendo HTML saneado con la allow-list vieja hasta que venza el TTL y la revalidación las reemplace. Ver [API.md → Caché de borde](API.md#caché-de-borde). Si el cambio es correctivo y cierra un vector, esperar no alcanza: bajar el TTL (`READ_CACHE_TTL`) acorta la ventana.
