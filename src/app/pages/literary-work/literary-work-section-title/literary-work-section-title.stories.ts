import type { Meta, StoryObj } from '@storybook/angular-vite';
import { argsToTemplate } from '@storybook/angular-vite';

import { LiteraryWorkSectionTitle } from './literary-work-section-title';
import { onoffLiteraryWorksWithSectionTitles } from '@mocks/onoff-literary-works.mock';
import { literaryWorkSectionTitleDocs } from './literary-work-section-title.docs';
import { literaryWorkSectionDocs } from '../literary-work-section/literary-work-section.docs';
import { docsMention, docsRef } from '@testing/storybook-docs';
import type { LiteraryWork } from '../../../../sanity/types';

export type DocsSymbols = [LiteraryWork];

const sectionTitles = onoffLiteraryWorksWithSectionTitles.flatMap((literaryWork) =>
	literaryWork.content.flatMap((section) => (section.title ? [section.title.value] : [])),
);
const [anySectionTitle] = sectionTitles;

const meta: Meta<LiteraryWorkSectionTitle> = {
	component: LiteraryWorkSectionTitle,
	title: 'Páginas/LiteraryWorkPage/LiteraryWorkSectionTitle',
	parameters: {
		docs: {
			canvas: { sourceState: 'shown' },
			description: {
				component: `<div><p>Título de una sección de obra (<strong>LiteraryWork</strong>) del Design System v3, ${docsMention(literaryWorkSectionTitleDocs)}: marca dónde empieza cada sección en las obras que las nombran o las numeran. Pinta un <code>&lt;h2&gt;</code> en Source Serif Pro 34/40 semibold sobre <code>brand-500</code>.</p><p>El texto llega tal como lo define la obra —«I.», «1.», «Capítulo 1» o un título propio— y el componente no lo numera ni le da formato. Una sección sin título no lleva este componente.</p><p>Lo monta ${docsRef(literaryWorkSectionDocs)}, debajo de los epígrafes de la sección y sobre su cuerpo. El ancla a la que apuntan los enlaces es de la sección, así que el título no la lleva.</p></div>`,
			},
		},
		layout: 'padded',
	},
	argTypes: {
		text: {
			control: { type: 'text' },
			table: { type: { summary: 'string' }, defaultValue: { summary: 'required' } },
		},
	},
};

export default meta;
type Story = StoryObj<LiteraryWorkSectionTitle>;

export const Default: Story = {
	render: (args) => ({ props: args, template: `<cuentoneta-literary-work-section-title ${argsToTemplate(args)} />` }),
	args: { text: anySectionTitle },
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
			@for (sectionTitle of sectionTitles; track $index) {
				<cuentoneta-literary-work-section-title [text]="sectionTitle" />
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
