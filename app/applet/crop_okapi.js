import { Jimp } from 'jimp';

async function processImage() {
  const image = await Jimp.read('public/assets/aistudio/apercu-fond-okapi__1__eda48576.png');
  const width = image.bitmap.width;
  const height = image.bitmap.height;
  const halfWidth = Math.floor(width / 2);

  // Left half: clair
  const clair = image.clone().crop({ x: 0, y: 0, w: halfWidth, h: height });
  await clair.write('public/fond-okapi-sunga-clair.png');
  await clair.write('public/assets/aistudio/fond-okapi-sunga-clair.png');

  // Right half: sombre
  const sombre = image.clone().crop({ x: halfWidth, y: 0, w: width - halfWidth, h: height });
  await sombre.write('public/fond-okapi-sunga-sombre.png');
  await sombre.write('public/assets/aistudio/fond-okapi-sunga-sombre.png');

  console.log('Images cropped successfully: width =', width, 'height =', height);
}

processImage().catch(console.error);
