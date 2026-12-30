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

/**
 * Para los scripts con modo seco: con `apply` exige el token como `assertSanityWriteToken`; en seco no lo
 * exige, para que la corrida funcione contra un dataset público, pero avisa si falta, porque contra uno
 * privado el reporte saldría vacío.
 */
export function checkSanityWriteToken(apply: boolean): void {
	if (apply) {
		assertSanityWriteToken();
		return;
	}
	if (!environment.sanity.writeToken) {
		console.warn(
			'Sin SANITY_WRITE_TOKEN la corrida en seco lee como anónimo: contra un dataset privado no ve ningún candidato.',
		);
	}
}
