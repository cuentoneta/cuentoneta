import { createSanityClients } from './sanity-connector';

const sanity = { projectId: 'project', dataset: 'dataset', readToken: 'read', writeToken: 'write' };

describe('createSanityClients', () => {
	it.each([true, false])('should give each client its own role token (production: %s)', (production) => {
		const { readClient, writeClient } = createSanityClients({ sanity, production });

		expect(readClient.config().token).toBe('read');
		expect(writeClient.config().token).toBe('write');
	});

	it.each([true, false])('should serve reads from the CDN only in production (production: %s)', (production) => {
		const { readClient } = createSanityClients({ sanity, production });

		expect(readClient.config().useCdn).toBe(production);
	});

	it.each([true, false])('should never serve the write client from the CDN (production: %s)', (production) => {
		const { writeClient } = createSanityClients({ sanity, production });

		expect(writeClient.config().useCdn).toBe(false);
	});
});
