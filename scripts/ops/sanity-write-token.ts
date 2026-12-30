import { environment } from '@api/_helpers/environment';

/**
 * Lanza si falta `SANITY_WRITE_TOKEN`. En una corrida que escribe va antes de la primera lectura, no solo
 * de la primera escritura: sin token, un dataset privado responde vacío sin error y el script terminaría
 * en verde sin haber hecho nada.
 */
export function assertSanityWriteToken(): void {
	if (!environment.sanity.writeToken) {
		throw new Error('Falta el token de escritura de Sanity (SANITY_WRITE_TOKEN): no se intenta escribir.');
	}
}
