import { stubImageUrlResolver } from '@testing/image-url-resolver.stub';
import { mapContentCampaigns } from '../api/_utils/functions';
import { contentCampaignMock } from './content-campaign.mock';
import { onoffRawContentCampaignsMock } from './onoff-raw-landing-page.mock';

// Cierra la cadena entera del corpus de campañas: el documento alimenta la query, la query genera el raw
// y el raw pasa por el ACL. Sin este cruce, el corpus de dominio —que es lo que consumen las stories y el
// carrusel— podría afirmar una forma que la API no devuelve.
describe('el corpus de dominio de ContentCampaign coincide con el mapeo del ACL', () => {
	it('maps the raw campaigns into their domain mock', () => {
		// `toStrictEqual` y no `toEqual`: acá no hay campos opcionales que una capa pase explícitamente en
		// `undefined` y la otra omita, así que comparar también las claves de más sale gratis.
		expect(mapContentCampaigns(onoffRawContentCampaignsMock, stubImageUrlResolver)).toStrictEqual(contentCampaignMock);
	});

	// Misma condición que la validación del Studio sobre el campo, que este proyecto no puede importar: el
	// canon no debe afirmar una forma de URL que el CMS rechaza y que producción ya no tiene.
	it('links every campaign to a root-relative site path', () => {
		const urls = onoffRawContentCampaignsMock.map((campaign) => campaign.url);

		expect(urls.length).toBeGreaterThan(0);
		expect(urls.filter((url) => !url.startsWith('/') || url.startsWith('//'))).toEqual([]);
	});
});
