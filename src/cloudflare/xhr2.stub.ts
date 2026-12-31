// Destino del `alias` de `xhr2` en `wrangler.jsonc`. Con `platform: neutral`, el builder de Angular deja
// el import de `xhr2` sin resolver en el bundle del server, y wrangler no lo encuentra al empaquetar.
// La app nunca lo ejecuta: `HttpClient` usa el backend de `fetch`.
export default {};
