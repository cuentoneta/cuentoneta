// Carga el archivo .env en el contexto de prerendering, donde las variables
// de entorno no son inyectadas automáticamente por Angular.
try {
	process.loadEnvFile();
} catch {
	console.info(
		'process.loadEnvFile() no disponible o .env no encontrado. Se asume entorno de producción donde las variables son inyectadas por la plataforma.',
	);
}

// Los tokens faltan donde el dataset es público (staging, development, CI, previews). Cada uno sale de
// la variable con el nombre de su secret y su rol en Sanity; ver docs/CLOUDFLARE.md#tokens-de-sanity.
export interface SanityConfig {
	projectId: string;
	dataset: string;
	readToken: string | undefined;
	writeToken: string | undefined;
}

export interface EnvironmentConfig {
	production: boolean;
	basePath: string;
	// Interruptor del TTL (en segundos) de la caché de borde de la página de lectura: es la ventana de
	// propagación de una edición, no un límite de disponibilidad — el `stale-while-revalidate`
	// cubre el servido mientras el borde revalida.
	readCacheTtl: number;
	sanity: SanityConfig;
	clarity: {
		projectId: string;
		token: string;
	};
}

// Default conservador (5 minutos) del TTL de borde de la página de lectura: acota la staleness sin depender de
// que el interruptor esté seteado. Se sube por entorno con `READ_CACHE_TTL`.
export const CONSERVATIVE_READ_CACHE_TTL = 300;

// Exportada para test: parsea el valor crudo del interruptor, con fallback al default conservador
// ante un valor ausente, no numérico, no entero o no positivo. El entero no es cosmético: RFC 9111
// define `max-age` como delta-seconds entero, así que un `300.7` invalida la directiva y el borde
// deja de cachear en silencio.
export function parseReadCacheTtl(raw: string | undefined): number {
	const parsed = Number(raw);
	return Number.isInteger(parsed) && parsed > 0 ? parsed : CONSERVATIVE_READ_CACHE_TTL;
}

export function isProductionAppEnv(env: NodeJS.ProcessEnv): boolean {
	return env['APP_ENV'] === 'production';
}

export function sanityConfigFrom(env: NodeJS.ProcessEnv): SanityConfig {
	return {
		projectId: env['SANITY_STUDIO_PROJECT_ID'] as string,
		dataset: env['SANITY_STUDIO_DATASET'] as string,
		readToken: env['SANITY_READ_TOKEN'],
		writeToken: env['SANITY_WRITE_TOKEN'],
	};
}

export const environment: EnvironmentConfig = {
	production: isProductionAppEnv(process.env),
	// TODO: Mover obtención de la URL base a las variables de entorno
	basePath: 'https://www.cuentoneta.ar',
	readCacheTtl: parseReadCacheTtl(process.env['READ_CACHE_TTL']),
	sanity: sanityConfigFrom(process.env),
	clarity: {
		projectId: process.env['CLARITY_PROJECT_ID'] as string,
		token: process.env['CLARITY_TOKEN'] as string,
	},
};

/**
 * Hosts propios del sitio. Angular SSR (desde la 21.1) solo responde requests dirigidas a ellos, e
 * `installInProcessApiFetch` atiende en el mismo proceso los `fetch` a `/api` de cualquiera de ellos.
 * Fuera de producción suma el dominio de los previews de Cloudflare Workers.
 */
export function getAllowedHosts(): string[] {
	const hosts = ['localhost', 'cuentoneta.ar', '*.cuentoneta.ar'];
	if (!environment.production) {
		hosts.push('*.workers.dev');
	}
	return hosts;
}
