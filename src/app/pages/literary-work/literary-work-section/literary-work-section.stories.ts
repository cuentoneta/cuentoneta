import type { Meta, StoryObj } from '@storybook/angular-vite';
import { argsToTemplate } from '@storybook/angular-vite';

import { LiteraryWorkSection } from './literary-work-section';
import { multiSectionLiteraryWork } from '@mocks/onoff-literary-works.mock';
import { createLiteraryWorkSection } from '@models/literary-work-section.model';
import { literaryWorkSectionDocs } from './literary-work-section.docs';
import { literaryWorkSectionTitleDocs } from '../literary-work-section-title/literary-work-section-title.docs';
import { literaryWorkSectionBodyDocs } from '@components/literary-work-section-body/literary-work-section-body.docs';
import { editorialNoteDocs } from '@components/editorial-note/editorial-note.docs';
import { docsMention, docsRef } from '@testing/storybook-docs';
import type { LiteraryWork } from '../../../../sanity/types';

export type DocsSymbols = [LiteraryWork];

const [titledWithSeveralEpigraphs, untitled, titledWithOneEpigraph] = multiSectionLiteraryWork.content;

// Las secciones tituladas del corpus traen todas epígrafes, así que la titulada sin ellos se deriva de una.
const titledWithoutEpigraphs = createLiteraryWorkSection({
	position: titledWithOneEpigraph.position,
	title: titledWithOneEpigraph.title,
	bodyHtml: titledWithOneEpigraph.bodyHtml,
	readingTime: titledWithOneEpigraph.readingTime,
});

const meta: Meta<LiteraryWorkSection> = {
	component: LiteraryWorkSection,
	title: 'Páginas/LiteraryWorkPage/LiteraryWorkSection',
	parameters: {
		docs: {
			canvas: { sourceState: 'shown' },
			description: {
				component: `<div><p>Una sección de obra (<strong>LiteraryWork</strong>) en la página de lectura, ${docsMention(literaryWorkSectionDocs)}: pinta sus epígrafes con ${docsRef(editorialNoteDocs)}, su título con ${docsRef(literaryWorkSectionTitleDocs)} si lo tiene, y su cuerpo con ${docsRef(literaryWorkSectionBodyDocs)}, siempre en ese orden. Los epígrafes abren la sección, por encima del título cuando lo hay.</p><p>El elemento lleva el ancla de la sección, <code>section-{n}</code> con <code>n</code> su orden de aparición: es de la sección y no del título, así que la tienen también las secciones sin título. La línea divisoria entre secciones es de la página, no de este componente.</p></div>`,
			},
		},
		layout: 'padded',
	},
	argTypes: {
		section: {
			control: { type: 'object' },
			table: { type: { summary: 'LiteraryWorkSection' }, defaultValue: { summary: 'required' } },
		},
	},
};

export default meta;
type Story = StoryObj<LiteraryWorkSection>;

export const ConTituloYVariosEpigrafes: Story = {
	render: (args) => ({ props: args, template: `<cuentoneta-literary-work-section ${argsToTemplate(args)} />` }),
	args: { section: titledWithSeveralEpigraphs },
	parameters: {
		docs: {
			description: {
				story: `<p>Una sección con título y varios epígrafes: los epígrafes se apilan arriba, en el orden de la obra, y el título queda entre ellos y el cuerpo.</p><p><strong>Usos:</strong> la apertura de una parte o un capítulo que cita a más de una fuente.</p>`,
			},
		},
	},
};

export const SinTitulo: Story = {
	render: (args) => ({ props: args, template: `<cuentoneta-literary-work-section ${argsToTemplate(args)} />` }),
	args: { section: untitled },
	parameters: {
		docs: {
			description: {
				story: `<p>Una sección sin título ni epígrafes: solo el cuerpo, que continúa la lectura sin encabezado.</p><p><strong>Usos:</strong> las obras que separan partes sin nombrarlas.</p>`,
			},
		},
	},
};

export const ConTituloYUnEpigrafe: Story = {
	render: (args) => ({ props: args, template: `<cuentoneta-literary-work-section ${argsToTemplate(args)} />` }),
	args: { section: titledWithOneEpigraph },
	parameters: {
		docs: {
			description: {
				story: `<p>Una sección con título y un solo epígrafe.</p><p><strong>Usos:</strong> el caso más común entre las obras que nombran sus secciones.</p>`,
			},
		},
	},
};

export const SinEpigrafes: Story = {
	render: (args) => ({ props: args, template: `<cuentoneta-literary-work-section ${argsToTemplate(args)} />` }),
	args: { section: titledWithoutEpigraphs },
	parameters: {
		docs: {
			description: {
				story: `<p>Una sección con título y sin epígrafes: el título abre la sección y el cuerpo sigue directo debajo.</p><p><strong>Usos:</strong> las obras que nombran o numeran sus secciones sin citar a nadie al abrirlas.</p>`,
			},
		},
	},
};
