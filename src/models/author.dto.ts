import * as z from 'zod/mini';
import type { AuthorProfile } from './author.model';
import { opaqueDomainObject } from './opaque-domain-object.dto';
import type { Resource } from './resource.model';
import { createSanitizedHtml } from './sanitized-html.model';
import type { Tag } from './tag.model';
import { createIsoDateTime, type DateString } from '@utils/date.utils';

// Las fechas de vida son opcionales y no anulables: el backend emite `undefined` cuando no se
// conocen, así que la clave no llega en el JSON.
export const authorProfileDtoSchema = z.object({
	_id: z.string(),
	slug: z.string(),
	name: z.string(),
	imageUrl: z.string(),
	nationality: z.object({ country: z.string(), flag: z.string() }),
	tags: z.array(opaqueDomainObject<Tag>()),
	resources: z.array(opaqueDomainObject<Resource>()),
	biography: z.string(),
	bornOn: z.optional(z.string()),
	diedOn: z.optional(z.string()),
	bornOnYear: z.optional(z.number()),
	diedOnYear: z.optional(z.number()),
	createdAt: z.string(),
	updatedAt: z.string(),
});

export type AuthorProfileDto = z.infer<typeof authorProfileDtoSchema>;

// `DateString` no tiene factory que lo valide, así que las fechas de vida pasan con el mismo cast
// que les aplica el mapper del backend.
export function toAuthorProfile(dto: AuthorProfileDto): AuthorProfile {
	return {
		...dto,
		biography: createSanitizedHtml(dto.biography),
		bornOn: dto.bornOn as DateString | undefined,
		diedOn: dto.diedOn as DateString | undefined,
		createdAt: createIsoDateTime(dto.createdAt),
		updatedAt: createIsoDateTime(dto.updatedAt),
	};
}
