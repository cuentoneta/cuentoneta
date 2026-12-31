# Rutas viejas: redirecciones

Las URLs indexadas de la plataforma anterior (`/story`, `/storylist`) responden con un 301 a las rutas vigentes (`/literary-work`, `/collection`). Este documento describe cómo se arma el destino.

## Redirecciones permanentes

Viven en `src/api/_middleware/legacy-route-redirects.middleware.ts` y se montan en `src/create-http-app.ts`, antes de los estáticos y del catch-all SSR.

| Ruta vieja         | Destino                 |
| ------------------ | ----------------------- |
| `/story`           | `/literary-work`        |
| `/storylist`       | `/collection`           |
| `/story/:slug`     | `/literary-work/<slug>` |
| `/storylist/:slug` | `/collection/<slug>`    |

El slug se traslada tal cual, sin excepciones: una ruta vieja cuya obra cambió de slug termina en 404. La query string se preserva, porque es donde viajan los parámetros de campaña.
