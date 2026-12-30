import * as z from 'zod/mini';
import type { AuthorProfile } from './author.model';
import { opaqueDomainObject } from './opaque-domain-object.dto';
import type { Resource } from './resource.model';
import { createSanitizedHtml } from './sanitized-html.model';
import type { Tag } from './tag.model';
import { createIsoDateTime, type DateString } from '@utils/date.utils';
import { parseHistoricalDate } from '@utils/historical-date.utils';

// Una fecha de vida en el formato que acepta el Studio, incluidas las de antes de Cristo.
const historicalDateDtoSchema = z.string().check(z.refine((value) => parseHistoricalDate(value) !== undefined));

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
	bornOn: z.optional(historicalDateDtoSchema),
	diedOn: z.optional(historicalDateDtoSchema),
	bornOnYear: z.optional(z.number()),
	diedOnYear: z.optional(z.number()),
	createdAt: z.string(),
	updatedAt: z.string(),
});

export type AuthorProfileDto = z.infer<typeof authorProfileDtoSchema>;

// `DateString` no tiene factory: el schema ya validó el formato de las fechas de vida, y el tipo se
// les asigna con un cast.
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
