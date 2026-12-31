import type { Meta, StoryObj } from '@storybook/angular-vite';
import { argsToTemplate } from '@storybook/angular-vite';

import { LiteraryWorkSectionTitle } from './literary-work-section-title';
import { onoffLiteraryWorksWithSectionTitles } from '@mocks/onoff-literary-works.mock';
import { literaryWorkSectionTitleDocs } from './literary-work-section-title.docs';
import { literaryWorkSectionBodyDocs } from '@components/literary-work-section-body/literary-work-section-body.docs';
import { docsMention, docsRef } from '@testing/storybook-docs';
import type { LiteraryWork } from '../../../../sanity/types';

export type DocsSymbols = [LiteraryWork];

const sectionTitles = onoffLiteraryWorksWithSectionTitles.flatMap((literaryWork) =>
	literaryWork.content.flatMap((section) => {
		const anchor = section.title?.toAnchor();
		return section.title && anchor ? [{ text: section.title.value, anchor }] : [];
	}),
);
const [anySectionTitle] = sectionTitles;

const meta: Meta<LiteraryWorkSectionTitle> = {
	component: LiteraryWorkSectionTitle,
	title: 'Páginas/LiteraryWorkPage/LiteraryWorkSectionTitle',
	parameters: {
		docs: {
			canvas: { sourceState: 'shown' },
			description: {
				component: `<div><p>Título de una sección de obra (<strong>LiteraryWork</strong>) del Design System v3, ${docsMention(literaryWorkSectionTitleDocs)}: marca dónde empieza cada sección en las obras que las nombran o las numeran. Pinta un <code>&lt;h2&gt;</code> en Source Serif Pro 34/40 semibold sobre <code>brand-500</code>.</p><p>El texto llega tal como lo define la obra —«I.», «1.», «Capítulo 1» o un título propio— y el componente no lo numera ni le da formato. Una sección sin título no lleva este componente.</p><p>El input <code>anchor</code> es el <code>id</code> del encabezado, al que apuntan los enlaces a la sección. Lo resuelve la página, que conoce todas las secciones y puede garantizar que no se repita. Va sobre el cuerpo de la sección, que pinta ${docsRef(literaryWorkSectionBodyDocs)}.</p></div>`,
			},
		},
		layout: 'padded',
	},
	argTypes: {
		text: {
			control: { type: 'text' },
			table: { type: { summary: 'string' }, defaultValue: { summary: 'required' } },
		},
		anchor: {
			control: { type: 'text' },
			table: { type: { summary: 'Slug' }, defaultValue: { summary: 'required' } },
		},
	},
};

export default meta;
type Story = StoryObj<LiteraryWorkSectionTitle>;

export const Default: Story = {
	render: (args) => ({ props: args, template: `<cuentoneta-literary-work-section-title ${argsToTemplate(args)} />` }),
	args: anySectionTitle,
	parameters: {
		docs: {
			description: {
				story: `<p>El título de una sección del canon. El texto se puede editar desde los controles para probar numeraciones y títulos largos.</p><p><strong>Usos:</strong> la página de lectura, sobre el cuerpo de cada sección que tiene título.</p>`,
			},
		},
	},
};

export const TitulosDelCanon: Story = {
	render: () => ({
		props: { sectionTitles },
		template: `<div class="flex flex-col gap-4">
			@for (sectionTitle of sectionTitles; track sectionTitle.anchor) {
				<cuentoneta-literary-work-section-title [text]="sectionTitle.text" [anchor]="sectionTitle.anchor" />
			}
		</div>`,
	}),
	parameters: {
		docs: {
			description: {
				story: `<p>Todos los títulos de sección del canon, uno debajo del otro, para comparar cómo se leen títulos de distinto largo con la misma tipografía.</p>`,
			},
		},
	},
};
