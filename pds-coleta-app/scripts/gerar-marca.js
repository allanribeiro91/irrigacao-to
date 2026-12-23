/**
 * Gera ícone, abertura e favicon a partir de assets/brand/simbolo-pds*.svg.
 * Uso: npm run marca
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const ASSETS = path.join(__dirname, '..', 'assets');
const FUNDO = '#0A1C6E';
const ler = (nome) => fs.readFileSync(path.join(ASSETS, 'brand', nome), 'utf8');
const SIMBOLO = ler('simbolo-pds.svg');
const MONO = ler('simbolo-pds-mono.svg');

/** Talhões ao fundo do ícone, inclinados como na cena do login. */
function talhoes(lado) {
  const tons = ['#0C2280', '#0E2890', '#0A1C6E', '#0B2A78'];
  const t = lado / 3.2;
  let r = '';
  for (let l = -1; l < 5; l++) {
    for (let c = -1; c < 5; c++) {
      r += `<rect x="${c * t + (l % 2) * t * 0.3}" y="${l * t}" width="${t - lado / 90}" height="${t - lado / 90}" fill="${tons[(l * 3 + c * 2 + 20) % 4]}"/>`;
    }
  }
  return `<g transform="rotate(-13 ${lado / 2} ${lado / 2})">${r}</g>`;
}

/** Símbolo centralizado em um quadrado; `ocupa` é a fração da largura. */
function quadrado({ lado, ocupa, svg = SIMBOLO, fundo, canto = 0 }) {
  const t = lado * ocupa;
  const x = (lado - t) / 2;
  const simbolo = svg.replace('<svg ', `<svg x="${x}" y="${x}" width="${t}" height="${t}" `);
  const base = fundo
    ? `<clipPath id="q"><rect width="${lado}" height="${lado}" rx="${canto}"/></clipPath>
       <g clip-path="url(#q)"><rect width="${lado}" height="${lado}" fill="${FUNDO}"/>${talhoes(lado)}</g>`
    : '';
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}">${base}${simbolo}</svg>`,
  );
}

async function gerar() {
  const salvar = (img, nome) => img.png({ compressionLevel: 9 }).toFile(path.join(ASSETS, nome));

  // iOS: quadrado cheio e sem transparência; o sistema arredonda os cantos.
  await salvar(sharp(quadrado({ lado: 1024, ocupa: 0.74, fundo: true })).removeAlpha(), 'icon.png');
  // Android: só o símbolo, dentro da área que nenhum formato de ícone corta.
  await salvar(sharp(quadrado({ lado: 1024, ocupa: 0.5 })), 'adaptive-icon.png');
  await salvar(sharp(quadrado({ lado: 1024, ocupa: 0.44, svg: MONO })), 'adaptive-icon-mono.png');
  // Abertura: só o símbolo; tamanho e fundo ficam no app.json.
  await salvar(sharp(quadrado({ lado: 1024, ocupa: 0.6 })), 'splash.png');
  // Favicon: desenhado grande e reduzido, para o traço sair limpo.
  await salvar(
    sharp(quadrado({ lado: 384, ocupa: 0.86, fundo: true, canto: 80 })).resize(48, 48),
    'favicon.png',
  );
}

gerar().catch((e) => {
  console.error(e);
  process.exit(1);
});
