import * as z from 'zod/mini';
import { collectionTeaserListDtoSchema, toCollectionTeaser } from './collection-teaser.dto';
import type { ContentCampaign } from './content-campaign.model';
import type { HighlightedAuthor, LandingPageContent } from './landing-page-content.model';
import type { LiteraryWorkNavigationTeaserWithAuthors } from './literary-work.model';
import { opaqueDomainObject } from './opaque-domain-object.dto';

// Solo `collections` se valida en profundidad: es la única sección que transporta HTML que la página
// pinta con bypass del sanitizador. El resto se valida como opaco.
export const landingPageContentDtoSchema = z.object({
	_id: z.string(),
	config: z.string(),
	collections: collectionTeaserListDtoSchema,
	campaigns: z.array(opaqueDomainObject<ContentCampaign>()),
	mostRead: z.array(opaqueDomainObject<LiteraryWorkNavigationTeaserWithAuthors>()),
	latestReads: z.array(opaqueDomainObject<LiteraryWorkNavigationTeaserWithAuthors>()),
	highlightedAuthors: z.array(opaqueDomainObject<HighlightedAuthor>()),
});

export type LandingPageContentDto = z.infer<typeof landingPageContentDtoSchema>;

export function toLandingPageContent(dto: LandingPageContentDto): LandingPageContent {
	return { ...dto, collections: dto.collections.map(toCollectionTeaser) };
}
