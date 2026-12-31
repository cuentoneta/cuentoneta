import { render, screen } from '@testing-library/angular';

import { LiteraryWorkSectionTitle } from './literary-work-section-title';
import { onoffLiteraryWorksWithSectionTitles } from '@mocks/onoff-literary-works.mock';

const [anySectionTitle] = onoffLiteraryWorksWithSectionTitles.flatMap((literaryWork) =>
	literaryWork.content.flatMap((section) => (section.title ? [section.title] : [])),
);

async function setup() {
	return render(LiteraryWorkSectionTitle, {
		inputs: { text: anySectionTitle.value, anchor: anySectionTitle.toAnchor() },
	});
}

describe('LiteraryWorkSectionTitle', () => {
	it('pinta el título como encabezado de segundo nivel, bajo el título de la obra', async () => {
		await setup();

		expect(screen.getByRole('heading', { level: 2, name: anySectionTitle.value })).toBeTruthy();
	});

	it('lleva el ancla de la sección como id del encabezado', async () => {
		await setup();

		expect(screen.getByRole('heading', { level: 2 }).getAttribute('id')).toBe(anySectionTitle.toAnchor());
	});

	it('usa la tipografía serif del cuerpo de lectura, en semibold y color de marca', async () => {
		await setup();

		expect(screen.getByRole('heading', { level: 2 })).toHaveClass(
			'source-serif-2-5xl',
			'font-semibold',
			'text-brand-500',
		);
	});
});
