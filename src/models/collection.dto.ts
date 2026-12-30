import * as z from 'zod/mini';
import { collectionTeaserDtoSchema } from './collection-teaser.dto';
import { literaryWorkTeaserDtoSchema } from './literary-work.dto';

export const collectionDtoSchema = z.extend(collectionTeaserDtoSchema, {
	literaryWorks: z.array(literaryWorkTeaserDtoSchema),
});

export type CollectionDto = z.infer<typeof collectionDtoSchema>;
