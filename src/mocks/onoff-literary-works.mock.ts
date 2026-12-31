import { createLiteraryWork, type LiteraryWork } from '@models/literary-work.model';
import { createAttributedText, type AttributedText } from '@models/attributed-text.model';
import { createLiteraryWorkSection } from '@models/literary-work-section.model';
import { createSectionTitle } from '@models/section-title.model';
import { createMarkdown } from '@models/markdown.model';
import { createReadingTime } from '@models/reading-time.model';
import { markdownToSanitizedHtml } from '@utils/markdown-pipeline.utils';
import {
	palacioFirstSectionReadingTime,
	palacioFirstSectionSecondEpigraphReference,
	palacioFirstSectionSecondEpigraphText,
	palacioThirdSectionBody,
	palacioThirdSectionEpigraphReference,
	palacioThirdSectionEpigraphText,
	palacioThirdSectionReadingTime,
	palacioThirdSectionTitle,
	palacioUntitledSectionBody,
	palacioUntitledSectionReadingTime,
} from './onoff/literary-work/el-palacio-de-las-nueve-fronteras.multi-section';
import { elOdioLiteraryWorkMock } from './onoff/literary-work/el-odio.literary-work.mock';
import { elTratadoDeLosPlaceresLiteraryWorkMock } from './onoff/literary-work/el-tratado-de-los-placeres.literary-work.mock';
import { geometriaLiteraryWorkMock } from './onoff/literary-work/geometria.literary-work.mock';
import { lasDosAntorchasLiteraryWorkMock } from './onoff/literary-work/las-dos-antorchas.literary-work.mock';
import { lasEscalerasLiteraryWorkMock } from './onoff/literary-work/las-escaleras.literary-work.mock';
import { losPeldanosLiteraryWorkMock } from './onoff/literary-work/los-peldanos.literary-work.mock';
import { neronLiteraryWorkMock } from './onoff/literary-work/neron.literary-work.mock';
import { palacioNueveFronterasLiteraryWorkMock } from './onoff/literary-work/el-palacio-de-las-nueve-fronteras.literary-work.mock';

// Corpus LiteraryWork de las obras (ficticias) de François Onoff, con el cuerpo en Markdown
// (./onoff/literary-work/<slug>.md) materializado a bodyHtml por el pipeline del dominio.
export const onoffLiteraryWorksMock: LiteraryWork[] = [
	palacioNueveFronterasLiteraryWorkMock,
	geometriaLiteraryWorkMock,
	losPeldanosLiteraryWorkMock,
	lasEscalerasLiteraryWorkMock,
	elOdioLiteraryWorkMock,
	elTratadoDeLosPlaceresLiteraryWorkMock,
	lasDosAntorchasLiteraryWorkMock,
	neronLiteraryWorkMock,
];

// Selectores por capacidad, derivados por predicado: un spec declara el shape que necesita (obras con
// título de sección / con epígrafes) en vez de conocer un slug concreto. Se auto-mantienen al crecer el
// corpus o al enriquecer más obras, sin tocar los specs.
// Obras de una sola sección: el shape que los tests de lectura mono-sección necesitan. Hoy todo
// el corpus es mono-sección; el predicado se auto-mantiene si más adelante se incorpora una obra multi-sección.
export const onoffLiteraryWorksSingleSection: LiteraryWork[] = onoffLiteraryWorksMock.filter(
	(literaryWork) => literaryWork.content.length === 1,
);

export const onoffLiteraryWorksWithSectionTitles: LiteraryWork[] = onoffLiteraryWorksMock.filter((literaryWork) =>
	literaryWork.content.some((section) => section.title !== undefined),
);

export const onoffLiteraryWorksWithEpigraphs: LiteraryWork[] = onoffLiteraryWorksMock.filter((literaryWork) =>
	literaryWork.content.some((section) => (section.epigraphs?.length ?? 0) > 0),
);

export const onoffLiteraryWorksWithEditorialNote: LiteraryWork[] = onoffLiteraryWorksMock.filter(
	(literaryWork) => literaryWork.editorialNote !== undefined,
);

export const onoffLiteraryWorksWithoutEditorialNote: LiteraryWork[] = onoffLiteraryWorksMock.filter(
	(literaryWork) => literaryWork.editorialNote === undefined,
);

export const onoffLiteraryWorksWithMediaSources: LiteraryWork[] = onoffLiteraryWorksMock.filter(
	(literaryWork) => literaryWork.mediaSources.length > 0,
);

// El contracaso: una obra sin multimedia, para afirmar que quien ofrece los formatos no dibuja nada
// cuando no hay ninguno.
export const onoffLiteraryWorksWithoutMediaSources: LiteraryWork[] = onoffLiteraryWorksMock.filter(
	(literaryWork) => literaryWork.mediaSources.length === 0,
);

// Las dos caras que separa el umbral de "hay entre qué elegir": una obra con un solo medio y una con
// varios. Un consumidor que ofrece la elección se comporta distinto a cada lado, y el predicado deja que
// lo afirme sin nombrar la obra que hoy cae de ese lado.
export const onoffLiteraryWorksWithSingleMediaSource: LiteraryWork[] = onoffLiteraryWorksMock.filter(
	(literaryWork) => literaryWork.mediaSources.length === 1,
);

export const onoffLiteraryWorksWithMultipleMediaSources: LiteraryWork[] = onoffLiteraryWorksMock.filter(
	(literaryWork) => literaryWork.mediaSources.length > 1,
);

// Obras cuyo cuerpo cita un texto ajeno al relato: es la construcción que el original marcaba con
// alineación y que Markdown resuelve como cita, así que su tratamiento tipográfico necesita un caso
// del canon donde afirmarse.
export const onoffLiteraryWorksWithBlockquotes: LiteraryWork[] = onoffLiteraryWorksMock.filter((literaryWork) =>
	// Sin el `>` de cierre: el día que el pipeline emita el tag con un atributo, el selector no se vacía
	// en silencio (y un selector vacío revienta al importar, no falla suave).
	literaryWork.content.some((section) => section.bodyHtml.includes('<blockquote')),
);

const canonLiteraryWork = palacioNueveFronterasLiteraryWorkMock;

const toSanitizedHtml = (markdown: string) => markdownToSanitizedHtml(createMarkdown(markdown));

const toEpigraph = (text: string, reference: string) =>
	createAttributedText({ text: toSanitizedHtml(text), reference: toSanitizedHtml(reference) });

// Escenario de borde, gemelo de dominio de `multiSectionRawLiteraryWork`: una obra de varias secciones
// con las formas que el render distingue. No entra a `onoffLiteraryWorksMock` porque comparte slug con
// la obra canónica, y toda resolución por slug pasaría a depender del orden del array.
export const multiSectionLiteraryWork: LiteraryWork = createLiteraryWork({
	_id: 'onoff-literary-work-el-palacio-de-las-nueve-fronteras-multi',
	slug: canonLiteraryWork.slug,
	title: canonLiteraryWork.title,
	authors: canonLiteraryWork.authors,
	coverImage: canonLiteraryWork.coverImage,
	content: [
		createLiteraryWorkSection({
			position: 0,
			title: canonLiteraryWork.content[0].title,
			epigraphs: [
				...(canonLiteraryWork.content[0].epigraphs ?? []),
				toEpigraph(palacioFirstSectionSecondEpigraphText, palacioFirstSectionSecondEpigraphReference),
			],
			bodyHtml: canonLiteraryWork.content[0].bodyHtml,
			readingTime: createReadingTime(palacioFirstSectionReadingTime),
		}),
		createLiteraryWorkSection({
			position: 1,
			epigraphs: [],
			bodyHtml: toSanitizedHtml(palacioUntitledSectionBody),
			readingTime: createReadingTime(palacioUntitledSectionReadingTime),
		}),
		createLiteraryWorkSection({
			position: 2,
			title: createSectionTitle(palacioThirdSectionTitle),
			epigraphs: [toEpigraph(palacioThirdSectionEpigraphText, palacioThirdSectionEpigraphReference)],
			bodyHtml: toSanitizedHtml(palacioThirdSectionBody),
			readingTime: createReadingTime(palacioThirdSectionReadingTime),
		}),
	],
	mediaSources: canonLiteraryWork.mediaSources,
	resources: canonLiteraryWork.resources,
	badLanguage: canonLiteraryWork.badLanguage,
	tags: canonLiteraryWork.tags,
	originalPublication: canonLiteraryWork.originalPublication,
	editorialNote: canonLiteraryWork.editorialNote,
	publishedAt: canonLiteraryWork.publishedAt,
});

// Los epígrafes sueltos, para quien necesita el shape { text, reference? } y no la obra que lo
// contiene — los componentes que pintan HTML saneado en sus specs y stories. Se deriva del corpus
// para no mantener una lista en paralelo que se desactualice al enriquecer otra obra.
export const onoffLiteraryWorkEpigraphsMock: AttributedText[] = onoffLiteraryWorksMock.flatMap((literaryWork) =>
	literaryWork.content.flatMap((section) => section.epigraphs ?? []),
);
