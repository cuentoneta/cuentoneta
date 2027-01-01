// El escenario multi-sección existe en las dos capas —el documento y la fixture cruda de borde— y
// ninguna deriva de la otra. Los strings viven acá para que no puedan divergir, la misma convención que
// el corpus ya usa para títulos y epígrafes.
//
// Sus secciones cubren las formas que el render tiene que distinguir: una titulada con varios epígrafes,
// una sin título ni epígrafes, y una titulada con un solo epígrafe.

// El título y el primer epígrafe de la sección de apertura no se declaran acá: son los mismos que los del
// canon, y declararlos dos veces deja al generador eligiendo cuál importar según el orden del sistema de
// archivos.
export const palacioFirstSectionSecondEpigraphText = '*El que cruza no vuelve: vuelve otro con su nombre.*';
export const palacioFirstSectionSecondEpigraphReference = 'Dicho de los aduaneros del Meridien';

export const palacioUntitledSectionBody =
	'Durante años no escribí una línea sobre el palacio. Lo recorría de noche, sin mapa, y cada mañana encontraba una puerta menos.';

export const palacioThirdSectionTitle = 'La novena frontera';
export const palacioThirdSectionEpigraphText = '*Lo que se nombra se pierde, y lo que se calla se queda.*';
export const palacioThirdSectionEpigraphReference = 'François Onoff, carta a M.';
export const palacioThirdSectionBody = 'Le faltaba todavía la voz. Para darle una voz tuve que perder la mía.';

// Los tiempos de lectura también se comparten, no solo la prosa: son lo único del escenario que las dos
// caras declaran en números, y el gate de frescura no las cruza —ninguna de las dos entra a la generación—.
export const palacioFirstSectionReadingTime = 11;
export const palacioUntitledSectionReadingTime = 1;
export const palacioThirdSectionReadingTime = 1;
export const palacioMultiSectionTotalReadingTime = 13;
