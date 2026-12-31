<div align="center" width="100%">
    <h2>La Cuentoneta</h2>
    <img width="33%" alt="" src="../.github/assets/cuentoneta-logo.png">
</div>

---

# Guía de Desarrollo

¡Te damos la bienvenida! Ya que estás leyendo esta sección, te agradecemos querer involucrarte para contribuir en el
proyecto y conocer en profundidad cómo nos organizamos para su desarrollo.

En este documento encontrarás disponible información de naturaleza técnica y de gestión para saber cómo organizamos
el proyecto La Cuentoneta y cómo puedes contribuir al desarrollo del mismo.

Las prácticas de nuestro proceso de desarrollo, más las herramientas utilizadas para el desarrollo y la gestión del
mismo, están
abiertas a propuestas para mejoras, cambios y reemplazos. En caso de que desees aportar sugerencias o propuestas de mejorar el proceso de desarrollo, puedes hacerla el canal **[**#🚐 | la-cuentoneta**][dc-channel]** en Discord o en sumar un issue de tipo **[💼 Proponer mejoras en la Gestión o el Proceso de Desarrollo del Proyecto][crear-issue-cuentoneta]**.

---

## Consideraciones Generales

La Cuentoneta es un proyecto abierto tanto en el código como en su gestión, siendo pública y de libre acceso toda la
información relacionada a su desarrollo y encontrándose la misma en línea con el [Código de Conducta][doc-code_of_conduct] y la declaración de [Misión, Visión y Valores][doc-mvv].

Dada la naturaleza del proyecto, es importante que tengas en consideración que:

- Procuramos simplicidad en la organización del proyecto y en la gestión del desarrollo, intentando incorporar
  herramientas y prácticas que permitan una experiencia de desarrollo (DX) óptima.
- El proyecto tiene objetivos claros, definidos y de largo plazo, por lo que es importante que las propuestas de mejoras o cambios en el proceso de desarrollo estén alineadas con los objetivos del proyecto.
- Existen herramientas más o menos arraigadas al proyecto, algunas de las cuales es complejo reemplazar. Para aquellas que revistan un cambio significativo, se deberá evaluar su impacto y viabilidad.
- Antes de proponer mejoras te familiarices con el proceso de desarrollo en su estado actual y en las herramientas que utilizamos.
- Tengas en cuenta que la disponibilidad de tiempo y recursos de quienes contribuyen al proyecto puede variar, sin
  dedicación a tiempo completo por parte de ninguno de los contribuyentes. Volveremos sobre este punto luego.

---

## Despliegues

El proyecto posee ambientes de despliegue para la aplicación web principal, más ambientes para el despliegue de
Storybook, donde se encuentran documentados los componentes web utilizados en el proyecto, y Sanity Studio, nuestro
gestor de contenido.

Los ambientes de despliegue son los siguientes:

- **Web | Producción:** [https://cuentoneta.ar/](https://cuentoneta.ar/)
- **Web | Staging:** [https://staging.cuentoneta.ar](https://staging.cuentoneta.ar)
- **Storybook:** [https://storybook.cuentoneta.ar](https://storybook.cuentoneta.ar)
- **Sanity Studio:** https://cuentoneta.sanity.studio/

La web corre en Cloudflare Workers: `develop` se despliega a staging, `master` a producción y cada PR a un
preview propio. Detalle y operación en [CLOUDFLARE.md](CLOUDFLARE.md).

---

## Tech Stack

El tech stack actualmente utilizado para el desarrollo de La Cuentoneta es:

### Para la gestión de la base de código del proyecto

- **<a href="https://git-scm.com/">Git</a>** como herramienta de control de versiones
- **<a href="https://github.com">GitHub</a>** como host de la base de código
- **<a href="https://pnpm.io/es/">pnpm</a>** como gestor de paquetes

El proyecto cuenta además con ESLint, Prettier y Stylelint ya configuradas como dependencias.

### Para el desarrollo de la plataforma web

- **<a href="https://angular.dev">Angular 22</a>** con **<a href="https://angular.dev/guide/ssr">Server-Side rendering</a>** como framework de frontend
- **<a href="https://www.typescriptlang.org/">TypeScript</a>**
- **<a href="https://tailwindcss.com/docs/installation">Tailwind CSS v4</a>**
- **<a href="https://storybook.js.org/docs/get-started/frameworks/angular">Storybook</a>** como herramienta de desarrollo de componentes.

### Para el desarrollo de la API

- **<a href="https://hono.dev/">Hono</a>** como framework del backend, cuyos endpoints viven en `src/api/`.
- **<a href="https://zod.dev/">Zod</a>**, a través de <a href="https://hono.dev/docs/guides/validation">`@hono/zod-validator`</a>, para la validación de los parámetros de entrada.

### Para la gestión del contenido

- **<a href="https://www.sanity.io/docs">Sanity</a>** para persistencia de la información de obras literarias, colecciones, autores, etiquetas y el contenido de la página de inicio.

### Para pruebas unitarias y de integración

- **<a href="https://vitest.dev/">Vitest</a>** como framework de testing unitario, utilizando <a href="https://testing-library.com/docs/angular-testing-library/intro">Angular Testing Library</a> para la escritura de tests de componentes.
- **<a href="https://playwright.dev/">Playwright</a>** como framework de testing de integración y end-to-end

### Para generación y visualización de diagramas

- **<a href="https://mermaid.js.org/">Mermaid</a>** como herramienta para la generación y visualización de diagramas dentro de archivos Markdown.

Para poder hacer uso de las funcionalidades de Mermaid dentro del entorno de trabajo local, es necesario contar con una extensión para el IDE o editor de texto que se esté utilizando.

- En el caso de Visual Studio Code, se recomienda la extensión [Markdown Preview Mermaid Support](https://marketplace.visualstudio.com/items?itemName=bierner.markdown-mermaid).
- En el caso de WebStorm, se recomienda la extensión [Markdown Mermaid](https://plugins.jetbrains.com/plugin/20146-mermaid/), la cual requiere la instalación previa de la extensión [Markdown](https://plugins.jetbrains.com/plugin/7793-markdown). Para el caso de WebStorm, se detalla que ambos plugins son oficiales de Jetbrains.

Para la edición y visualización online de los diagramas también puede optarse por utilizar el [Mermaid Live Editor](https://mermaid-js.github.io/mermaid-live-editor/), en el cual pueden copiarse y pegarse los diagramas disponibles en nuestro repositorio para su visualización y modificación.

---

## Modelo de Dominio

Para una comprensión profunda de la arquitectura y el diseño del modelo de dominio de La Cuentoneta, puede consultarse la documentación del [Modelo de Dominio](./DOMAIN_MODEL.md).

En este documento pueden encontrarse:

- Descripción de los cinco contextos acotados (Bounded Contexts)
- Definición detallada de agregados y raíces de agregado
- Especificación de objetos de valor (Value Objects)
- Lenguaje ubicuo del dominio
- Patrones arquitectónicos implementados
- Mejoras recomendadas para evolución futura

Para comprender **la estrategia de actualización de contenido** a través de procesos automáticos, incluyendo la generación de landing pages y actualización de contenido rotativo mediante cron jobs, consulta la documentación sobre [Estrategias de Actualización de Contenido](./CONTENT_UPDATE_STRATEGIES.md).

---

## Instalación y configuración del entorno local

En esta sección se detallan los pasos necesarios para instalar y configurar el entorno de desarrollo local del
proyecto. En caso de que tengas alguna duda o inconveniente durante la instalación, recuerda que puedes escribir
en el canal **[#🚐 | la-cuentoneta][dc-channel]** en Discord.

### Requerimientos

- Tener instalada una versión de [Node](https://nodejs.org/es/) **24** (Active LTS "Krypton") igual o superior a `v24.18.0` e **inferior a 25** (`pnpm-workspace.yaml` declara `engineStrict`, así que una versión fuera de ese rango **falla la instalación** en vez de solo advertir).
  El repo trae un `.nvmrc` (`nvm use` / `fnm use`). El proyecto no soporta Node 22 ni anteriores, ni Node 25+.
- Instalar [pnpm](https://pnpm.io/es/installation) **12**: `npm install -g pnpm@12`, o el script de instalación de pnpm.io. El repo fija la versión exacta en el campo `packageManager` de `package.json`, y pnpm cambia solo a esa versión al correr en el proyecto. No uses Corepack: pnpm 12 es un ejecutable nativo y lo desaconseja.
  Después de instalarlo, corré `pnpm setup` una vez, para que los binarios globales de pnpm queden en el `PATH`.
- Los settings de pnpm viven en `pnpm-workspace.yaml` (uno en la raíz y otro en `cms/`): los `overrides` de dependencias, `engineStrict` y `allowBuilds`. pnpm ya no los lee del campo `pnpm` de `package.json` ni de `.npmrc`, que solo admite registro y autenticación. Dos consecuencias para el día a día:
  - Una dependencia nueva que trae scripts de instalación **hace fallar el install** hasta declararla en `allowBuilds`: `true` si necesita correr su script, `false` si funciona sin él.
  - pnpm no instala versiones publicadas hace menos de 24 horas (`minimumReleaseAge`), y la regla también aplica a las que ya están en el lockfile. Después de un `git pull` que trajo un bump reciente, `pnpm install` falla, y cada `pnpm <script>` muestra el mismo error, porque antes de correr verifica las dependencias. Lo normal es esperar a que el paquete cumpla el plazo. Si no podés esperar, `pnpm_config_minimum_release_age=0 pnpm install` saltea la regla para ese comando.
- Tener un editor de texto o IDE ([Visual Studio Code](https://code.visualstudio.com/), [Vim](https://www.vim.org/), [WebStorm](https://www.jetbrains.com/es-es/webstorm/), etc).
- Tener una cuenta en [GitHub](https://docs.github.com/es/get-started/signing-up-for-github/signing-up-for-a-new-github-account).
- Leer y seguir el [código de conducta][doc-code_of_conduct].
- Unirte a [FrontendCafé][dc-fec] en Discord.

---

### Clonar el repositorio

#### Paso 1: Generar un _fork_ del repositorio

Para poder trabajar localmente en el proyecto, y luego contribuir tus cambios, deberás realizar un fork del repositorio desde GitHub y clonarlo en tu computadora.

El fork del repositorio se realiza desde el botón `Fork` en la esquina superior derecha de la página del repositorio en GitHub. Una vez clickeado el botón, podrás visualizar la siguiente pantalla.

![image](https://github.com/cuentoneta/cuentoneta/assets/32349705/3f7ff9cf-6b06-4265-a940-a455f6cd753a)

Luego de pulsar el botón `Create fork`, se creará una copia del repositorio en tu cuenta de GitHub, desde la que podrás trabajar localmente en el proyecto, generar tus commits y posteriormente crear pull requests al repositorio original.

#### Paso 2: Clonar el repositorio

Luego de hacer fork del repositorio, debes clonar el repositorio en tu computadora:

```bash
git clone https://github.com/<tu_nombre_de_usuario_en_github>/cuentoneta.git
cd cuentoneta
```

Posteriormente ejecuta el siguiente comando para instalar todas las dependencias listadas en el archivo [`package.json`](../package.json). La ejecución de este comando también procederá a crear un archivo `.env`, el cual contiene las variables de entorno necesarias para el correcto funcionamiento del proyecto en el ambiente de desarrollo.

```bash
pnpm install
```

O bien, su versión corta.

```bash
pnpm i
```

#### Paso 3: Correr el entorno de desarrollo localmente

Una vez hechos los pasos de instalación ejecutá el siguiente comando para correr localmente el entorno de desarrollo del proyecto:

```bash
pnpm run dev
```

Se iniciara el servidor de desarrollo, visitá [http://localhost:4200](http://localhost:4200) en tu navegador para ver la aplicación.

Para ejecutar el entorno de desarrollo de Sanity Studio, ejecutá el siguiente comando, posándote en el directorio `cms`:

```bash
pnpm run dev
```

#### Paso 4: Ejecución de tests

El proyecto cuenta con tests unitarios y de integración/e2e, los cuales pueden ser ejecutados localmente para validar el correcto funcionamiento de la aplicación.

Estos tests son ejecutados en la etapa de CI/CD, por lo cual se recomienda verificar el correcto funcionamiento de los tests localmente antes de enviar un pull request.

##### Tests unitarios

Para ejecutar una corrida de tests unitarios, ejecutá el siguiente comando.

```bash
pnpm run test
```

Esto iniciará una corrida de tests unitarios utilizando Vitest, el cual se encargará de correr los tests unitarios de toda la aplicación —componentes de Angular, endpoints y servicios del backend, modelos de dominio y utilidades—, mostrando los resultados en la consola. El script corre `vitest run`; con `CI=true` o `COVERAGE=true` genera además la cobertura en `coverage/cuentoneta`.

Para trabajar con los tests en modo _watch_ están disponibles estas dos variantes, que invocan Vitest directamente:

```bash
pnpm run test:watch
pnpm run test:ui
```

La segunda levanta además la interfaz web de Vitest.

##### Tests de integración y e2e

Los tests de e2e corren contra el build SSR de producción (el `webServer` de Playwright levanta `dist/cuentoneta/server/server.mjs`, no el dev-server), para tener la fidelidad del HTML que ve el crawler. Por eso necesitás un build previo:

```bash
pnpm build && pnpm run test:e2e
```

El script corre `playwright test`, sin instalar los browsers. La primera vez, o después de un bump de `@playwright/test`, instalalos con:

```bash
pnpm exec playwright install chromium firefox
```

Esto iniciará una corrida de tests de integración y end-to-end utilizando Playwright, mostrando los resultados en consola y generando un reporte, el cual se encontrará en la carpeta `dist/.playwright/playwright-report` al final de la corrida.

---

### Correr localmente Sanity Studio

Para gestionar el contenido de La Cuentoneta utilizamos [Sanity Studio](https://www.sanity.io/docs/sanity-studio). Puedes ejecutar localmente en tu computadora el entorno de desarrollo de Sanity Studio, en modo sólo lectura, siguiendo los siguientes pasos:

#### Paso 1: Instalar dependencias

Ejecutá el siguiente comando, posándote en el directorio `/cms`. Este comando se encargará también de crear el archivo `.env` con las variables de entorno necesarias para el correcto funcionamiento de Sanity Studio.:

```bash
pnpm install
```

#### Paso 2: Ejecutar el entorno de desarrollo

En el mismo directorio, ejecutá el siguiente comando:

```bash
pnpm sanity dev
```

#### Paso 3: Credenciales

La primera vez que ejecutes el entorno de desarrollo de Sanity Studio, se te pedirá que ingreses tus credenciales de acceso. Deberás elegir la opción `Email` y luego ingresar las siguientes credenciales:

```
Usuario: dev@cuentoneta.ar
Password: CuentonetaFec2023#
```

#### Paso 4: ¡Listo!

Luego de ingresar las credenciales, se abrirá una pestaña en tu navegador con el entorno de desarrollo de Sanity Studio en la URL: https://localhost:3333

Acceder con este usuario te permitirá crear y editar documentos en el entorno de desarrollo de Sanity Studio con el rol de _Contributor_, el cual tiene permisos para crear y editar documentos, pero no para publicarlos. De esta manera podrás introducir modificaciones locales en los schemas de Sanity y agregar documentos en formato draft para evaluar tus cambios.

---

## Documentación de la API

El contrato de la API —convenciones, endpoints y caché de borde— está en [`API.md`](./API.md). Para ejercitarlo a mano usamos Bruno, un cliente de API de código abierto y Git-friendly. Los archivos de la colección se encuentran en `/docs/api/bruno/`.

### ¿Por qué Bruno?

Bruno almacena las colecciones como archivos de texto plano (formato `.bru`) en lugar de JSON, lo que facilita:

- Control de versiones con Git
- Revisión de cambios en pull requests
- Colaboración entre desarrolladores
- No requiere cuenta ni login
- Funciona completamente offline

### Usando Bruno

#### Paso 1: Instalar Bruno

Descarga Bruno desde [https://www.usebruno.com/downloads](https://www.usebruno.com/downloads) e instala la aplicación de escritorio.

#### Paso 2: Abrir la colección

1. Abre Bruno
2. Ve a File → Open Collection
3. Selecciona la carpeta `/docs/api/bruno/`
4. La colección se cargará automáticamente

#### Paso 3: Seleccionar el ambiente

En Bruno, selecciona el ambiente "development" desde el selector de ambientes en la esquina superior derecha.

#### Paso 4: Iniciar el servidor

Asegúrate de que el servidor de desarrollo esté corriendo:

```bash
pnpm run dev
```

#### Paso 5: Ejecutar requests

Navega por la colección y ejecuta los endpoints que necesites probar. Todos los endpoints están organizados por recurso:

- `/literary-work` - Endpoints de obras literarias
- `/author` - Endpoints de autores
- `/collection` - Endpoints de colecciones de obras literarias
- `/content` - Contenido de landing page
- `/contributor` - Información de contribuyentes
- `/og` - Generación de imágenes Open Graph
- `/utilities` - Endpoints de utilidad

### Ejecutar requests desde CLI

También puedes ejecutar los requests desde la línea de comandos usando Bruno CLI:

```bash
pnpm exec bru run --env development docs/api/bruno
```

### Estructura de la colección

Cada endpoint está documentado en un archivo `.bru` independiente que incluye:

- URL y método HTTP
- Parámetros de ruta y query
- Documentación del endpoint

### Convenciones en Bruno

#### Parámetros Opcionales

Bruno utiliza el prefijo `~` para indicar parámetros opcionales en las solicitudes. Esto es útil para documentar parámetros que no son requeridos:

```
params:query {
  ~author: jorge-luis-borges    # El ~ indica parámetro opcional
  ~collection: Cuentos de terror
  rrss: twitter                 # Parámetro requerido (sin ~)
  title: Example Title
}
```

En el ejemplo anterior, `author` y `collection` son opcionales, mientras que `rrss` y `title` son requeridos. Este es el ejemplo real del endpoint `/og` (`docs/api/bruno/og/generate-og-image.bru`): `collection` ahí es un parámetro de texto libre para el OG de compartir.

---

## Pautas de Desarrollo

### Control de versiones

El proyecto utiliza [git](https://git-scm.com) como herramienta de control de versiones y Github para alojar el código fuente y gestionar el versionado y las contribuciones de código. Dentro del repositorio se hace uso de dos ramas particulares para el desarrollo del proyecto:`master` y `develop`, agregando ramas de trabajo adicionales para la implementación de nuevas funcionalidades y corrección de errores, generándose nuevas ramas por cada incidencia trabajada, sea esta incidencia de naturaleza de mejora, corrección de errores, documentación u otra naturaleza.

### Organización del repositorio

- El proyecto posee una [organización en Github](https://github.com/cuentoneta) donde se encuentran los repositorios del proyecto, siendo todos estos
  repositorios públicos y de libre acceso.
- La rama `master` es la rama principal del proyecto. En ella se integran los cambios que hacen a las versiones estables del proyecto y a partir de la cual se despliega el ambiente de producción.
- La rama `develop` es la rama de desarrollo, donde se integran los cambios de las ramas de trabajo y a partir de la
  cual se despliega el ambiente de _staging_.
- Las contribuciones de código al proyecto se realizan mediante **pull requests** enviadas por medio de Github, las cuales permiten las _code reviews_ por parte de los mantenedores del proyecto y la posterior integración de estos cambios en la rama `develop`.

### Consideraciones al contribuir al repositorio

- En caso de que seas un colaborador externo, debes dejar un mensaje en el issue que quieras tomar para que te lo
  puedan asignar. Después es necesario que realices un _fork_ del repositorio y envíes tus cambios mediante un
  _pull request_ desde tu _fork_ al repositorio principal, generando el fork tal como se detalla en la sección
  [Clonar el repositorio](#clonar-el-repositorio).
- Las ramas de trabajo se nomenclan de la siguiente manera: `feat/<numero-de-incidencia>-<nombre-de-la-funcionalidad>`,
  con el nombre en _kebab-case_. Por ejemplo: `feat/469-implementar-nuevo-componente-literary-work-teaser-card`. Si generás
  la rama desde la incidencia en la interfaz de Github, tené en cuenta que el nombre que propone viene sin el prefijo
  `feat/`: hay que agregárselo antes de empezar a trabajar.
- Todos los commits deben ser nomenclados de la siguiente manera, referenciando el commit de manera navegable desde
  la interfaz de Github: `[#numero-de-incidencia] - <mensaje-del-commit>`. Por ejemplo: `[#469] - Crear componente PublicationCard`.
- Las ramas de trabajo se crean a partir de la rama `develop` y se eliminan una vez integrados los cambios en la rama `develop`.
- Las ramas de trabajo deben ser actualizadas con la rama `develop` antes de solicitar la integración de los cambios en la rama `develop`.
- El código escrito en en el proyecto sigue las convenciones de [Angular](https://runebook.dev/es/docs/angular/guide/styleguide), [TypeScript](https://ts.dev/style/) y [RxJS](https://v10.angular.io/guide/rx-library#naming-conventions-for-observables) correspondientes para la escritura de código.

### Gestión de versiones

Se desplegarán nuevas versiones de producción del proyecto siguiendo el [versionado semántico](https://semver.org/), donde se incrementará la versión de acuerdo a los siguientes criterios:

- **Parche**: Incremento de la versión cuando se realizan correcciones de errores, agregados de documentación o modificaciones que alteran sólo la experiencia de desarrollo (DX) del proyecto.
- **Menor**: Incremento de la versión cuando se agregan nuevas funcionalidades de forma retrocompatible.
- **Mayor**: Incremento de la versión cuando se realizan cambios que no son retrocompatibles.

El lanzamiento de una nueva versión viene acompañado de la actualización de la documentación y la generación de un _tag_ en un commit específico del repositorio de Github, el cual señala el punto de lanzamiento de la nueva versión.

Para la generación de los _tags_ de versionado se utilizará la siguiente nomenclatura: `vX.Y.Z`, donde `X` es el número de versión mayor, `Y` el número de versión menor y `Z` el número de versión de parche.

El trabajo asociado a una versión particular se encuentra agrupado en un _[hito (milestone)](https://github.com/cuentoneta/cuentoneta/milestones)_ de Github, el cual contiene las incidencias y las ramas de trabajo que se encuentran en desarrollo asociadas a la versión.

Para dar por cerrado un _hito_ debe cumplirse con los siguientes criterios:

- Todas las incidencias asociadas al _hito_ deben encontrarse cerradas.
- Todas las ramas de trabajo asociadas al _hito_ deben haber sido integradas en la rama `develop`.
- La documentación asociada al _hito_ debe encontrarse actualizada.
- La versión debe haber sido lanzada y el _tag_ correspondiente creado.
- El _hito_ debe encontrarse marcado como cerrado en Github.
- Debe crearse un último issue de tipo `💼 Preparar lanzamiento de una nueva versión`, el cual oficia de checklist para el lanzamiento de la nueva versión y detalla todos estos pasos.

### Gestión de incidencias

La gestión de incidencias, también referidas como issues, tickets o ítems de trabajo, se realiza a través de Github,
utilizando la sección _Issues_ del repositorio del proyecto. Cualquier persona, miembro del equipo o externa al
mismo, puede abrir una incidencia en el proyecto, teniendo que obligadamente elegir un tipo de incidencia y
completar un formulario con la información necesaria para completar la carga.

Luego de creada la incidencia, el equipo de desarrollo procederá a realizar un análisis y _triaging_ de la misma.
Luego se procederá a evaluar la prioridad y la complejidad de la incidencia, siendo ésta luego asignada a un
colaborador, interno o externo, para su resolución.

Aquellas incidencias que requieran trabajo de desarrollo estarán asociadas a una o más ramas de trabajo, las cuales se
recomienda sean creadas a partir de la incidencia en la interfaz de Github, siguiendo los lineamientos de la sección
[Gestión de versiones](#gestión-de-versiones). Dentro de las ramas creadas se realizará el trabajo de desarrollo,
solicitando posteriormente la integración de los cambios en la rama `develop` mediante un _pull request_.

#### Etiquetas

Las incidencias se clasifican utilizando etiquetas, las cuales permiten identificar rápidamente el tipo de
incidencia según su naturaleza, área de interés, complejidad y prioridad. Algunas etiquetas son asignadas a las
incidencias en
base a
la plantilla seleccionada al momento de su creación, mientras que otras son asignadas por los gestores del proyecto
a la hora de realizar el _triaging_ y análisis de la incidencia.

#### Planes de prueba

Para características que requieran pruebas de integración, sean estas manuales o implementadas mediante Playwright, se
encuentra disponible una guía y plantilla de cómo confeccionar un plan de pruebas para una funcionalidad determinada del
proyecto. La guía vive en [`docs/qa/TESTPLAN_GUIDE.md`](./qa/TESTPLAN_GUIDE.md) y la plantilla, en [`docs/qa/TEST_PLAN_TEMPLATE.md`](./qa/TEST_PLAN_TEMPLATE.md).

---

[dc-channel]: https://discord.com/channels/594363964499165194/1109220285841944586
[crear-issue-cuentoneta]: https://github.com/cuentoneta/cuentoneta/issues/new/choose

<!-- Enlaces a otros documentos -->

[doc-mvv]: https://github.com/cuentoneta/cuentoneta/blob/develop/MVV.md
[doc-code_of_conduct]: https://github.com/cuentoneta/cuentoneta/blob/develop/CODE_OF_CONDUCT.md
[dc-fec]: https://discord.com/invite/frontendcafe
