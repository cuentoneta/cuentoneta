import type { Meta, StoryObj } from '@storybook/angular-vite';
import { argsToTemplate } from '@storybook/angular-vite';

import { LiteraryWorkSection } from './literary-work-section';
import { multiSectionLiteraryWork } from '@mocks/onoff-literary-works.mock';
import { createLiteraryWorkSection, resolveSectionAnchors } from '@models/literary-work-section.model';
import { literaryWorkSectionDocs } from './literary-work-section.docs';
import { literaryWorkSectionTitleDocs } from '../literary-work-section-title/literary-work-section-title.docs';
import { literaryWorkSectionBodyDocs } from '@components/literary-work-section-body/literary-work-section-body.docs';
import { editorialNoteDocs } from '@components/editorial-note/editorial-note.docs';
import { docsMention, docsRef } from '@testing/storybook-docs';
import type { LiteraryWork } from '../../../../sanity/types';

export type DocsSymbols = [LiteraryWork];

const anchors = resolveSectionAnchors(multiSectionLiteraryWork.content);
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
				component: `<div><p>Una sección de obra (<strong>LiteraryWork</strong>) en la página de lectura, ${docsMention(literaryWorkSectionDocs)}: pinta sus epígrafes con ${docsRef(editorialNoteDocs)}, su título con ${docsRef(literaryWorkSectionTitleDocs)} si lo tiene, y su cuerpo con ${docsRef(literaryWorkSectionBodyDocs)}, siempre en ese orden. El epígrafe abre la sección por encima del título.</p><p>El input <code>anchor</code> es el <code>id</code> del título. Lo resuelve la página, que conoce todas las secciones y puede garantizar que no se repita; sin ancla el título no se pinta. La línea divisoria entre secciones también es de la página, no de este componente.</p></div>`,
			},
		},
		layout: 'padded',
	},
	argTypes: {
		section: {
			control: { type: 'object' },
			table: { type: { summary: 'LiteraryWorkSection' }, defaultValue: { summary: 'required' } },
		},
		anchor: {
			control: { type: 'text' },
			table: { type: { summary: 'Slug' }, defaultValue: { summary: 'undefined — sin ancla no se pinta el título' } },
		},
	},
};

export default meta;
type Story = StoryObj<LiteraryWorkSection>;

export const ConTituloYVariosEpigrafes: Story = {
	render: (args) => ({ props: args, template: `<cuentoneta-literary-work-section ${argsToTemplate(args)} />` }),
	args: { section: titledWithSeveralEpigraphs, anchor: anchors[titledWithSeveralEpigraphs.position] },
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
	args: { section: titledWithOneEpigraph, anchor: anchors[titledWithOneEpigraph.position] },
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
	args: { section: titledWithoutEpigraphs, anchor: anchors[titledWithoutEpigraphs.position] },
	parameters: {
		docs: {
			description: {
				story: `<p>Una sección con título y sin epígrafes: el título abre la sección y el cuerpo sigue directo debajo.</p><p><strong>Usos:</strong> las obras que nombran o numeran sus secciones sin citar a nadie al abrirlas.</p>`,
			},
		},
	},
};
