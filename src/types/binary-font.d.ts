// Una fuente importada llega como sus bytes: el build la carga con el `loader` binario de esbuild
// (`angular.json`) y Vitest con el plugin equivalente de `vitest.config.ts`.
declare module '*.ttf' {
	const bytes: Uint8Array;
	export default bytes;
}
