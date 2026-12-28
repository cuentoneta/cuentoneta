import { render, screen } from '@testing-library/angular';

import { AuthorsByline } from './authors-byline';
import { embeddedAuthorTeaserMock, secondAuthorTeaserMock } from '@mocks/author.mock';

describe('AuthorsByline', () => {
	const author = embeddedAuthorTeaserMock;

	it('should link a single author to their profile, exposing just the author name', async () => {
		await render(AuthorsByline, { inputs: { authors: [author] } });
		// El avatar es decorativo (alt vacío): el único nombre accesible del enlace es el del autor.
		const link = screen.getByRole('link', { name: author.name });
		expect(link).toHaveAttribute('href', expect.stringContaining(`/author/${author.slug}`));
	});

	it('should render one chip per author, each with its own avatar and link', async () => {
		await render(AuthorsByline, { inputs: { authors: [author, secondAuthorTeaserMock] } });

		// El avatar es decorativo (alt vacío): su role accesible es "presentation", no "img".
		expect(screen.getAllByRole('presentation')).toHaveLength(2);
		expect(screen.getByRole('link', { name: author.name })).toHaveAttribute(
			'href',
			expect.stringContaining(`/author/${author.slug}`),
		);
		expect(screen.getByRole('link', { name: secondAuthorTeaserMock.name })).toHaveAttribute(
			'href',
			expect.stringContaining(`/author/${secondAuthorTeaserMock.slug}`),
		);
	});

	it('should render a chip per author regardless of how many there are, without joining their names', async () => {
		const thirdAuthor = { ...secondAuthorTeaserMock, slug: 'tercer-autor', name: 'Tercer Autor' };
		await render(AuthorsByline, { inputs: { authors: [author, secondAuthorTeaserMock, thirdAuthor] } });

		expect(screen.getAllByRole('presentation')).toHaveLength(3);
		for (const current of [author, secondAuthorTeaserMock, thirdAuthor]) {
			expect(screen.getByRole('link', { name: current.name })).toHaveAttribute(
				'href',
				expect.stringContaining(`/author/${current.slug}`),
			);
		}
	});
});
