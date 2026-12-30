import type { SanityClient } from '@sanity/client';
import { createClient } from '@sanity/client';
import type { EnvironmentConfig } from './environment';
import { environment } from './environment';

export interface SanityClients {
	readClient: SanityClient;
	// Solo para `scripts/`: el Worker nunca recibe el token de escritura.
	writeClient: SanityClient;
}

export function createSanityClients({
	sanity,
	production,
}: Pick<EnvironmentConfig, 'sanity' | 'production'>): SanityClients {
	const shared = {
		projectId: sanity.projectId,
		dataset: sanity.dataset,
		apiVersion: '2021-10-21',
	};
	return {
		readClient: createClient({ ...shared, token: sanity.readToken, useCdn: production }),
		// Sin CDN: las lecturas de un flujo que escribe deciden qué escribir, y una respuesta cacheada
		// puede no reflejar todavía lo que el propio flujo acaba de persistir.
		writeClient: createClient({ ...shared, token: sanity.writeToken, useCdn: false }),
	};
}

export const { readClient, writeClient } = createSanityClients(environment);
