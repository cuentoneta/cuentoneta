# Despliegue en Cloudflare Workers

La app (SSR de Angular + API Hono) corre en **Cloudflare Workers**. Este documento separa lo que
obligatoriamente es de Cloudflare de lo que se resolvió de forma agnóstica, lista lo que el despliegue
necesita configurado fuera del repo y describe cómo operarlo.

El criterio que lo ordena: **se usa una pieza nativa de Cloudflare solo cuando no existe un sustituto
agnóstico**. Todo lo demás funciona igual en Node y en Workers, y por eso lo cubren los tests y el e2e,
que corren sobre Node.

## Arquitectura

| Archivo                         | Rol                                                                                                                                                                                   |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/create-http-app.ts`        | Arma la app HTTP del sitio —API, sitemap, redirecciones, caché de las páginas SSR, estáticos y catch-all de Angular—. Agnóstica: cada entry aporta solo cómo se sirven los estáticos. |
| `src/server.ts`                 | Entry de **Node**: `pnpm dev`, `pnpm build`, e2e y smoke SEO. Sirve los estáticos desde disco.                                                                                        |
| `src/worker.ts`                 | Entry de **Workers**: `pnpm build:cloudflare`. Sirve los estáticos desde el binding `ASSETS`.                                                                                         |
| `src/cloudflare/`               | Adaptadores que solo usa el entry de Workers.                                                                                                                                         |
| `wrangler.jsonc`                | Configuración del Worker.                                                                                                                                                             |
| `.github/workflows/deploy.yml`  | Despliega `develop` → staging y `master` → producción.                                                                                                                                |
| `.github/workflows/preview.yml` | Publica cada PR como un Preview, anuncia su URL en un comentario único del PR y lo borra al cerrarlo. En los checks del PR figura como `Cloudflare preview`.                          |

## Ambientes

| Ambiente   | Disparador       | Dónde corre                                          | URL                                   | Dataset       | `APP_ENV`     | Caché de borde |
| ---------- | ---------------- | ---------------------------------------------------- | ------------------------------------- | ------------- | ------------- | -------------- |
| Desarrollo | Local            | Node (`pnpm dev`), o `workerd` con `wrangler dev`    | `localhost`                           | `development` | `development` | No             |
| Preview    | Cada PR          | Una versión del Worker `cuentoneta-staging`          | Propia por PR, en `workers.dev`       | `development` | `preview`     | No             |
| Staging    | Push a `develop` | Worker `cuentoneta-staging` (`env.staging`)          | `staging.cuentoneta.ar`               | `staging`     | `staging`     | No             |
| Producción | Push a `master`  | Worker `cuentoneta` (nivel raíz de `wrangler.jsonc`) | `www.cuentoneta.ar` y `cuentoneta.ar` | `production`  | `production`  | Sí             |

Los tres ambientes desplegados se construyen igual, con `pnpm build:cloudflare`. Solo difieren en
`APP_ENV`, el dataset y el `--env` de wrangler, que el workflow deriva de la rama, y en el token de Sanity,
que lleva solo producción (ver más abajo). El dominio pelado responde 308 a `www`.

Solo hay dos Workers, y no se crean a mano: el primer `wrangler deploy` de cada ambiente crea el suyo
con el nombre que sale de `wrangler.jsonc`, o el primer preview, en el caso de staging. Los previews son versiones del Worker de staging, no Workers
propios. No hay que conectar el repo desde el dashboard ("Import a repository"): eso activa Workers
Builds, que desplegaría cada push en paralelo con `deploy.yml` y sin sus variables (ver
[Por qué no Workers Builds](#por-qué-no-workers-builds)).

## Elementos nativos de Cloudflare (obligatorios)

| Elemento                                                      | Dónde                                                   | Por qué no hay alternativa agnóstica                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `wrangler` (CLI)                                              | `package.json`, workflows                               | Es la única vía para construir el bundle del Worker, desplegarlo, publicar previews y correrlo localmente en `workerd` (`wrangler dev`). Va fijo como devDependency, y `workerd` está habilitado en `allowBuilds` porque su `postinstall` instala el binario de la plataforma.                                                     |
| `wrangler.jsonc`: `name`, `main`, `compatibility_date`        | `wrangler.jsonc`                                        | Identifican el Worker, su bundle de entrada y la versión del runtime.                                                                                                                                                                                                                                                              |
| `compatibility_flags: ["nodejs_compat"]`                      | `wrangler.jsonc`                                        | Puebla `process.env` con las variables y los secrets del Worker, incluso al evaluar los módulos. Gracias a eso el código lee la configuración como en Node, sin un puente propio.                                                                                                                                                  |
| Binding `ASSETS` (Workers Static Assets)                      | `wrangler.jsonc`, `src/cloudflare/assets.middleware.ts` | Un Worker no tiene sistema de archivos: el build del browser se publica como assets y se lee por este binding.                                                                                                                                                                                                                     |
| `assets.run_worker_first: true`                               | `wrangler.jsonc`                                        | Por defecto los assets se sirven antes del Worker y salteándolo. Con esto toda request pasa por la app, así los headers de seguridad, el `noindex` fuera de producción y el `Cache-Control` de los estáticos son los mismos que en Node.                                                                                           |
| `assets.html_handling: "none"`                                | `wrangler.jsonc`                                        | Las páginas prerenderizadas las sirve el engine de Angular. Con el valor por defecto, el binding redirigiría `/dmca` a `/dmca/` y chocaría con la canónica. A diferencia de Node, donde las sirve `serveStatic` con `max-age=3600`, en Workers salen sin ese `Cache-Control`.                                                      |
| `alias` de `xhr2`                                             | `wrangler.jsonc`, `src/cloudflare/xhr2.stub.ts`         | Con `platform: neutral` el builder de Angular deja el import de `xhr2` sin resolver y wrangler no lo encuentra al empaquetar. La app nunca lo ejecuta: `HttpClient` usa `fetch`.                                                                                                                                                   |
| Configuración `cloudflare` de `angular.json`                  | `angular.json`                                          | Compila `src/worker.ts` con `ssr.platform: "neutral"`: el bundle del server no puede depender de módulos de Node que Workers no provee.                                                                                                                                                                                            |
| Workers Cache (`cache.enabled`, `cross_version_cache: false`) | `wrangler.jsonc`                                        | Cloudflare no cachea en su CDN la respuesta que **genera** un Worker. Workers Cache es lo que hace efectivo el `CDN-Cache-Control` que emite la app. Sin compartir copias entre versiones, porque un HTML cacheado por una versión anterior referencia chunks con hash que el deploy nuevo ya no sirve. Solo producción lo activa. |
| `routes` con `custom_domain`                                  | `wrangler.jsonc`                                        | Asocian el Worker a `www.cuentoneta.ar`, `cuentoneta.ar` y `staging.cuentoneta.ar`. Exigen que la zona `cuentoneta.ar` esté activa en Cloudflare.                                                                                                                                                                                  |
| `env.staging`, `workers_dev`, `preview_urls`, `previews`      | `wrangler.jsonc`                                        | Staging es un Worker aparte (`cuentoneta-staging`), y sus versiones alimentan los previews por PR, que necesitan URL de `workers.dev`. Producción no expone esas URLs. `wrangler preview` exige el bloque `previews` aunque esté vacío.                                                                                            |
| Always Use HTTPS y Redirect Rule del dominio pelado           | Dashboard de la zona `cuentoneta.ar`                    | La clave de Workers Cache no distingue host ni esquema: una página cacheada para `https://www` se sirve también para `https://cuentoneta.ar` y para `http://`, antes de que corra la redirección de la app. Las reglas de zona se evalúan antes que el Worker y su caché. No viven en el repo: ver los prerrequisitos.             |
| `observability`                                               | `wrangler.jsonc`                                        | Activa los logs del Worker en el dashboard.                                                                                                                                                                                                                                                                                        |
| Previews (`wrangler preview`, open beta)                      | `.github/workflows/preview.yml`                         | Publica una versión del Worker de staging bajo una URL propia por PR. Si el comando beta deja de servir, la alternativa es `wrangler versions upload --preview-alias pr-<n>`, que no tiene borrado al cerrar el PR.                                                                                                                |

## Resuelto de forma agnóstica

| Necesidad                                    | Solución                                                                                                                                                                                                                                | Alternativa nativa descartada           |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| TTL de la caché de borde                     | Header `CDN-Cache-Control` (RFC 9213) con `max-age` + `stale-while-revalidate` (ver [API.md → Caché de borde](API.md#caché-de-borde)).                                                                                                  | `Cloudflare-CDN-Cache-Control`          |
| Ambiente de despliegue                       | Variable `APP_ENV` (`development`, `preview`, `staging`, `production`), leída por el build, el server y el Studio.                                                                                                                      | Variables propias de la plataforma      |
| El SSR pide `/api` a su propio dominio       | `installInProcessApiFetch`: los `fetch` a `/api/*` de un host propio los atiende la app en el mismo proceso. En Workers es obligatorio —un Worker no puede hacerse una subrequest a su propio dominio— y en Node ahorra la vuelta HTTP. | Service bindings                        |
| Dominio sin `www` y `http` → origen canónico | Middleware `canonicalHostRedirect` (308, solo en producción). En Workers no alcanza solo: lo cubren las reglas de zona de la tabla anterior, y el middleware queda para Node y para las respuestas que no salen de la caché.            | —                                       |
| Fuente del endpoint de OG                    | Import binario del `.ttf` (`loader` de esbuild en `angular.json`), en lugar de leerla del disco.                                                                                                                                        | —                                       |
| CI/CD                                        | GitHub Actions + `pnpm exec wrangler`, versionado en el repo.                                                                                                                                                                           | Workers Builds (integración Git nativa) |
| Secrets del Worker                           | Se suben en cada deploy desde los secrets de GitHub (`--secrets-file`).                                                                                                                                                                 | Cargarlos a mano en el dashboard        |
| Jobs programados                             | GitHub Actions (`schedule`), como antes.                                                                                                                                                                                                | Cron Triggers                           |

`process.env.NODE_ENV` lo fija wrangler al empaquetar: `production` en un deploy y `development` en
`wrangler dev`. Por eso el `onError` de la app oculta el mensaje de error en un Worker desplegado sin
configurar nada.

### Por qué no Workers Builds

Workers Builds, la integración Git nativa, publicaría su propio check en los PRs, pero conectarla rompe
el despliegue tal como está armado:

- **Deploy doble.** Despliega en cada push a la rama asignada, igual que `deploy.yml`: los dos publicarían
  sobre el mismo Worker y quedaría el último en terminar.
- **Variables borradas.** Corre `wrangler deploy` sin los `--var` de `deploy.yml`, y `wrangler.jsonc` no
  declara variables: el Worker quedaría sin `APP_ENV`, `SANITY_STUDIO_PROJECT_ID`, `SANITY_STUDIO_DATASET`
  ni `READ_CACHE_TTL`: la API no podría leer Sanity y producción respondería con `X-Robots-Tag: noindex`.
- **Configuración fuera del repo.** Las variables de build (`APP_ENV`, Clarity) y los secrets tendrían que
  cargarse en el dashboard, en vez de salir versionados del workflow. Sin `APP_ENV` en el build, el HTML
  sale además con `noindex` y canónica relativa.
- **Sin la verificación del token.** Se pierde el paso de `deploy.yml` que, antes de buildear producción,
  comprueba que `SANITY_READ_TOKEN` lea el dataset privado.

Por eso el pipeline sigue en GitHub Actions y la identidad de Cloudflare va por nombre: el job del preview
figura como `Cloudflare preview` en los checks del PR, y su URL queda en un comentario del PR que se
actualiza en cada deploy exitoso. Conectarla solo como check, sin desplegar, tampoco conviene: duplicaría
el build de CI únicamente para cambiarle el nombre al check, y sumaría configuración en el dashboard fuera
del repo.

## Limitación conocida: el endpoint de OG en Workers

`/api/og/og` responde 500 en Workers. `satori` embebe HarfBuzz como wasm en base64: al cargarlo en
`workerd` falla la detección de entorno de Emscripten, y aunque se sorteara, Workers no permite compilar
wasm desde bytes en tiempo de ejecución. `satori/standalone` solo externaliza el wasm del layout, no el
de HarfBuzz, y no expone un hook para proveerlo precompilado. En Node el endpoint funciona.

Ninguna página del sitio usa hoy ese endpoint. Generar imágenes OG en Workers requiere un renderer que
acepte sus wasm como módulos precompilados.

## Prerrequisitos fuera del repo

En Cloudflare:

1. **Plan Workers Paid.** El plan gratuito limita el tiempo de CPU a 10 ms por request, y un render SSR
   puede superarlo.
2. **Zona `cuentoneta.ar` activa en Cloudflare** (nameservers apuntando a Cloudflare), con todos los
   registros DNS existentes importados: correo (MX y los TXT asociados) y `storybook`. Los custom domains
   de Workers no se pueden adjuntar a un hostname que ya tiene un registro DNS: el de `www`, el del
   dominio pelado y el de `staging` se borran justo antes del deploy que los toma.
3. **API token** con permisos de edición de Workers Scripts, de Workers Routes de la zona y de
   Previews, más el **Account ID**.
4. **Reglas de redirección de la zona:**
   - **SSL/TLS → Edge Certificates → Always Use HTTPS**, encendido.
   - **Rules → Redirect Rules**, una regla:
     - condición `(http.host eq "cuentoneta.ar")`;
     - URL dinámica `concat("https://www.cuentoneta.ar", http.request.uri.path)`;
     - código 308;
     - **Preserve query string** activado.
   - No sirve la plantilla "Redirect from WWW to root": redirige al revés y, combinada con la app, arma un loop.

En GitHub, tres **environments** con sus credenciales de Cloudflare (`CLOUDFLARE_API_TOKEN` y
`CLOUDFLARE_ACCOUNT_ID` como secrets **del environment**, no del repo):

| Environment  | Deployment branches | Lo usa                       |
| ------------ | ------------------- | ---------------------------- |
| `production` | solo `master`       | `deploy.yml` sobre `master`  |
| `staging`    | solo `develop`      | `deploy.yml` sobre `develop` |
| `preview`    | todas               | `preview.yml`                |

Hay que crearlos a mano con esas reglas antes del primer deploy. Si un workflow los crea solo, quedan sin
restricción de rama.

El preview corre el código del PR, incluido el install y el build, con las credenciales del environment
`preview` cargadas. Un API token de Cloudflare no se puede acotar a un solo Worker: con permiso de edición
de Workers Scripts, un PR de una rama del repo podría publicar sobre el Worker de producción. Los PRs de
forks no reciben secrets. El aislamiento completo requiere publicar los previews en una cuenta de
Cloudflare aparte. Mientras tanto, solo pueden abrir PRs desde ramas del repo quienes tienen permiso de
escritura, y esas personas ya pueden mergear a `develop`.

Secrets del repo, compartidos por los tres:

| Secret                                | Uso                                                                                                                           |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `CLARITY_PROJECT_ID`, `CLARITY_TOKEN` | Secrets del Worker: API de Clarity.                                                                                           |
| `SANITY_STUDIO_PROJECT_ID`            | Opcional; si falta se usa el proyecto público.                                                                                |
| `SANITY_READ_TOKEN`                   | Token de Sanity de solo lectura (rol Viewer); en el deploy solo lo usa producción. Ver [Tokens de Sanity](#tokens-de-sanity). |

El deploy de producción sube `SANITY_READ_TOKEN` al Worker con ese mismo nombre, que es la variable que
lee el código. El dataset `production` es **privado**: sin token, el Worker lo lee vacío y el sitio se queda
sin contenido. `staging` y `development` son públicos, así que staging y los previews no llevan token.
Por eso un preview o staging en verde no prueban que producción lea sus datos. Antes de buildear, el
deploy de producción consulta `production` con el secret y falla si no obtiene autores: así cubre tanto
el secret ausente como el inválido.

Con token, el cliente de Sanity (perspectiva `raw`) también devuelve los borradores que una query no
excluya, y solo producción lo expone: una query que no filtre `drafts.**` publica borradores en
producción sin que staging ni los previews lo muestren.

Variable del repo, opcional: `READ_CACHE_TTL`, el TTL de la caché de borde en segundos (ver
[API.md → Caché de borde](API.md#caché-de-borde)). Cada deploy
reemplaza las variables del Worker por las que pasa el workflow, así que un valor cargado en el dashboard
no sobrevive. Los secrets, en cambio, se conservan: el deploy agrega o pisa los del archivo, y un secret que
se borra en GitHub sigue cargado en el Worker hasta quitarlo con `wrangler secret delete`.

El dataset sale del ambiente: `production` para producción, `staging` para staging y `development` para
los previews.

### Tokens de Sanity

Cada token se lee de una variable con el mismo nombre que su secret, y el código toma la del rol que
necesita: `src/api/_helpers/sanity-connector.ts` arma un cliente de lectura con `SANITY_READ_TOKEN` y
uno de escritura con `SANITY_WRITE_TOKEN`. Cada workflow mapea en su bloque `env:` solo el secret del
rol que su tarea necesita.

| Secret               | Rol en Sanity | Quién lo lee                                                                                                                                                                        | Workflows                                                                                      |
| -------------------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `SANITY_READ_TOKEN`  | Viewer        | `readClient`: los repositories del backend (Worker) y los barridos                                                                                                                  | `deploy.yml` (Worker de producción), `required-fields-sweep.yml`, `field-shape-sweep.yml`      |
| `SANITY_WRITE_TOKEN` | Editor        | `writeClient`: los scripts que escriben, que antes de tocar Sanity validan el token con `assertSanityWriteToken()` (`scripts/ops/sanity-write-token.ts`). El Worker nunca lo recibe | `update-most-read.yml`, `add-next-weeks-landing-page-content.yml`, `backfill-reading-time.yml` |
| `SANITY_AUTH_TOKEN`  | Administrator | Ningún código propio: lo lee directo el CLI de Sanity                                                                                                                               | `release.yml` (deploy del Studio), `sync-datasets.yml`                                         |

- **El nombre dice el rol, no el dataset.** Salvo con roles personalizados, un token de Sanity alcanza
  todos los datasets del proyecto.
- **Cada workflow usa el de menor rol que le alcanza.** Lo que solo lee `production` usa Viewer, el mínimo
  que lo lee porque es privado; lo que escribe documentos usa Editor; solo lo que crea y borra datasets
  usa Administrator. `release.yml` comparte ese token para el deploy del Studio.
- **Lo que lee un dataset público no lleva token.** `staging` y `development` son públicos: CI, los
  previews y staging corren sin credencial de Sanity.
- **Un token sin alcance no falla: devuelve cero documentos.** Por eso el paso `Check Sanity token` de
  `deploy.yml` exige autores, y los barridos abortan ante un dataset vacío.

`scripts/workflow-sanity-tokens.spec.ts` fija la tabla sobre los workflows y las acciones locales de
`.github/actions/`: falla si uno lee un secret de Sanity distinto del de su rol, si uno que no figura en
ella lee alguno, o si alguno expone todos los secrets a la vez (`secrets: inherit`, `toJSON(secrets)`). El
único secret `SANITY_*` exento de la tabla es `SANITY_STUDIO_PROJECT_ID`, que no da acceso a nada. Además,
toda línea que lee un secret de Sanity tiene que mapearlo a una variable con su mismo nombre: falla un
mapeo con otro nombre y un secret interpolado dentro de un `run:`. Un workflow nuevo
que necesite Sanity se suma a la tabla del spec y a la de arriba.

## Operación

| Tarea                                   | Cómo                                                                                                                                                                                   |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Probar el bundle de Workers en local    | `pnpm build:cloudflare` y `pnpm exec wrangler dev --var APP_ENV:development`. Toma las variables de `.env`.                                                                            |
| Probar el modo producción en local      | Igual, con `--var APP_ENV:production --local-protocol https`. Sin `https`, el redirect canónico manda todo a `https` porque `wrangler dev` presenta las requests como `http`.          |
| Desplegar a mano                        | Disparar `deploy.yml` con `workflow_dispatch` sobre `develop` o `master`.                                                                                                              |
| Volver a la versión anterior            | `pnpm exec wrangler rollback` (o `--env staging`), o elegir la versión en el dashboard. Cada versión lleva sus secrets: volver a una sin el token de Sanity deja producción sin datos. |
| Verificar la caché de borde             | En producción, dos `GET` seguidos a una página SSR: el segundo trae `cf-cache-status: HIT`.                                                                                            |
| Usar `GET` al verificar rutas dinámicas | Responden 405 a `HEAD`; `curl -I` da un falso negativo.                                                                                                                                |

## Cutover

Orden para pasar el tráfico a Cloudflare sin cortes:

1. Configurar los prerrequisitos de arriba: plan, token, environments de GitHub con sus reglas, secrets y la zona importada con todos
   sus registros, todavía sin cambiar los nameservers.
2. Confirmar con un preview de PR que el sitio funciona en Workers. Si el Worker `cuentoneta-staging`
   todavía no existe, el primer preview lo crea, sin custom domain: el dominio lo agrega el deploy de
   staging del paso 4.
3. Cambiar los nameservers de `cuentoneta.ar` a los de Cloudflare y esperar a que la zona quede activa.
4. Mergear a `develop`: `deploy.yml` despliega staging. Borrar antes el registro DNS de `staging`.
   Verificar `https://staging.cuentoneta.ar` con el checklist de abajo.
5. Mergear el release a `master`: `deploy.yml` despliega producción. Borrar antes los registros de
   `www` y del dominio pelado. Verificar con el checklist.
6. Si algo falla, el tráfico se revierte en dos pasos:
   1. quitar los custom domains del Worker (Settings → Domains & Routes), porque mientras existan Cloudflare
      no deja crear registros con esos nombres;
   2. volver a crear los registros DNS con sus valores anteriores.

Checklist de verificación, siempre con `GET`:

- `/api/author` devuelve JSON **con autores**: un `[]` significa que el Worker no alcanza su dataset.
- `/` y una obra (`/literary-work/<slug>`) responden 200 y traen `ng-server-context="ssr"`, título y canónica.
- `/sitemap.xml` responde 200.
- Un asset del build trae su `Cache-Control`.
- `/dmca` responde 200, `/story/<slug>` responde 301 y una ruta inexistente responde 404.
- En producción: sin `X-Robots-Tag`, con `CDN-Cache-Control`, y `https://cuentoneta.ar/` y
  `http://www.cuentoneta.ar/` redirigen a `https://www.cuentoneta.ar/` **después** de haber pedido esa
  home, ya cacheada. `http://cuentoneta.ar/` también termina en `https://www.cuentoneta.ar/`, y
  `https://cuentoneta.ar/literary-work/<slug>?utm_source=x` redirige a la misma ruta y query en `www`.
