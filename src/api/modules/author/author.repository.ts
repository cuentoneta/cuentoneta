// Sanity
import { readClient } from '../../_helpers/sanity-connector';

// Queries
import { authorBySlugQuery, authorsQuery } from '@queries/author.query';

export async function fetchAuthorBySlug(slug: string) {
	return readClient.fetch(authorBySlugQuery, { slug });
}

export async function fetchAllAuthors() {
	return readClient.fetch(authorsQuery);
}
