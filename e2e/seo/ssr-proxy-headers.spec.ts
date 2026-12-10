/**
 * Test e2e de regresión del deopt-a-CSR por proxy headers.
 *
 * El hardening SSR de Angular (`AngularAppEngine`) descarta a client-side rendering
 * (`serveClientSidePage()` → `index.csr.html`, sin contenido ni meta por página) cuando llega
 * un header `x-forwarded-*` no declarado como confiable. El CDN que termina TLS delante del server agrega
 * `x-forwarded-for`, así que sin `trustProxyHeaders` en `src/create-http-app.ts` toda request de producción
 * deoptearía a CSR y los crawlers recibirían el shell genérico → desindexación.
 *
 * Este test simula ese header y verifica que el SSR igual sirve el HTML por página (título y
 * canónica de la obra, no el shell genérico de home). Si alguien quita `trustProxyHeaders: true`,
 * el server deoptea y este test falla.
 */
import { expect } from '@playwright/test';

import { test } from '../_utils/test';

import { getTitleText, getCanonicalHref } from '../_utils/seo';
import { STABLE_SLUGS } from '../_utils/seo-fixtures';

const literaryWorkPath = `/literary-work/${STABLE_SLUGS.literaryWork}`;

// `x-forwarded-for` es el header de proxy que llega con las requests de producción y que dispara el deopt si no se
// confía (no está en el set confiable por default de Angular). Se omite `x-forwarded-proto: https`
// a propósito: en el dev server (http) forzaría el self-fetch del SSR a `https://localhost` y
// fallaría por TLS — un artefacto de dev ajeno a lo que este test verifica (el deopt por proxy).
const proxyHeaders = { 'x-forwarded-for': '66.249.66.1' };

test('SSR con x-forwarded-for sirve el HTML por página, no el shell CSR genérico', async ({ request }) => {
	const html = await (await request.get(literaryWorkPath, { headers: proxyHeaders })).text();

	// Afirma sobre el mecanismo: el deopt sirve el shell CSR (`ng-server-context="ssg"`); el SSR
	// real lo marca como `"ssr"`.
	expect(html).toContain('ng-server-context="ssr"');
	// Y sobre el efecto observable: título y canónica de la obra, no el genérico de home.
	expect(getTitleText(html)).toMatch(/el fin/i);
	expect(getCanonicalHref(html)).toContain(literaryWorkPath);
});
