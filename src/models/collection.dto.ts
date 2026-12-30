import * as z from 'zod/mini';
import { collectionBaseDtoSchema } from './collection-teaser.dto';
import { literaryWorkTeaserDtoSchema } from './literary-work.dto';

export const collectionDtoSchema = z.extend(collectionBaseDtoSchema, {
	literaryWorks: z.array(literaryWorkTeaserDtoSchema),
});

export type CollectionDto = z.infer<typeof collectionDtoSchema>;
