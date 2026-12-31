import type { Meta, StoryObj } from '@storybook/angular-vite';
import { AudioRecordingWidget } from './audio-recording-widget';
import { onoffAudioRecordingsMock } from '@mocks/onoff-media.mock';
import { createMarkdown } from '@models/markdown.model';
import { markdownToSanitizedHtml } from '@utils/markdown-pipeline.utils';
import { mediaWidgetSelectorDocs } from '@components/media-widget-selector/media-widget-selector.docs';
import { docsRef } from '@testing/storybook-docs';

export type DocsSymbols = [AudioRecordingWidget];

const meta: Meta<AudioRecordingWidget> = {
	title: 'Widgets/AudioRecording',
	component: AudioRecordingWidget,
	parameters: {
		docs: {
			canvas: {
				sourceState: 'shown',
			},
			description: {
				component: `<div><p>El componente <strong>AudioRecordingWidget</strong> muestra una grabación de audio de una obra: el reproductor nativo y la descripción del recurso.</p><p>La descripción llega desde el backend como HTML ya saneado (<code>SanitizedHtml</code>, derivado del Markdown que carga el CMS) y se pinta con <code>[innerHTML]</code> dentro de un <code>&lt;div&gt;</code>, porque el HTML que produce el pipeline ya trae su propio <code>&lt;p&gt;</code>.</p><p>Quien monta este widget es ${docsRef(mediaWidgetSelectorDocs)}, que lo resuelve contra el registry de medios según el tipo de media y le delega toda la vista.</p></div>`,
			},
		},
	},
	argTypes: {
		media: {
			description:
				'Grabación de audio: título, URL del audio y la descripción como HTML saneado a partir del Markdown del CMS.',
			control: { type: 'object' },
		},
	},
};

export default meta;
type Story = StoryObj<AudioRecordingWidget>;

export const Widget: Story = {
	args: {
		media: onoffAudioRecordingsMock[0],
	},
};

export const DescripcionConEnlace: Story = {
	args: {
		media: {
			...onoffAudioRecordingsMock[0],
			description: markdownToSanitizedHtml(
				createMarkdown('Más sobre la grabación en [el archivo sonoro](https://example.com).'),
			),
		},
	},
	parameters: {
		docs: {
			description: {
				story: `<p>Una descripción con un enlace en su texto. El enlace se ve subrayado: el color solo no alcanza para señalar que un fragmento es interactivo.</p>`,
			},
		},
	},
};
