import { html } from 'satori-html';
import satori from 'satori';
import { Hono } from 'hono';

import type { ReactNode } from 'react';

import { resolveOgText } from './_helpers/og-text';
import Logo from './_utils/Logo';
import interMedium from './_utils/Inter-Medium.ttf';

const ogController = new Hono();

// satori pide un `ArrayBuffer` del tamaño exacto de la fuente; el `Uint8Array` importado puede ser una
// vista sobre un buffer mayor.
const interMediumData = interMedium.buffer.slice(
	interMedium.byteOffset,
	interMedium.byteOffset + interMedium.byteLength,
) as ArrayBuffer;

// Route
ogController.get('/og', async (c) => {
	const rrss = c.req.query('rrss');

	const text = resolveOgText((name) => c.req.query(name));

	let width: number;
	let height: number;

	if (rrss === 'twitter') {
		width = 1000;
		height = 523;
	} else if (rrss === 'facebook' || rrss === 'whatsapp') {
		width = 1000;
		height = 1000;
	} else {
		width = 1200;
		height = 630;
	}

	const markup = html(`
      <div
          style="height: 100%; width: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; background-color: #e17d6b;"
      >
          ${Logo(String(rrss))}
          <p style="margin-top: 40px; font-size: 60px; text-align: center; color: #fff;">${text}</p>
      </div>
  `);

	const svg: string = await satori(markup as ReactNode, {
		width,
		height,
		fonts: [
			{
				name: 'Inter',
				data: interMediumData,
				style: 'normal',
			},
		],
	});

	return c.body(svg, 200, {
		'Content-Type': 'image/svg+xml',
	});
});

export default ogController;
