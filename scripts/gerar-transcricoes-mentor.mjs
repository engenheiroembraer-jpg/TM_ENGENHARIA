/* Gera transcrição + manifesto de áudio Antonio para cada card.
   Usa a MESMA análise do Cockpit (mentor-varredura.js), com os textos
   extraídos dos documentos PNCP daquele edital. Vale para 7, 10 ou mais. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

globalThis.window = globalThis;
globalThis.document = {
  getElementById: () => null,
  createElement: () => ({ style: {}, set textContent(v) {}, appendChild() {} }),
  head: { appendChild() {} },
  querySelectorAll: () => [],
  addEventListener() {},
  documentElement: {}
};
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };

eval(fs.readFileSync(path.join(root, 'mentor-varredura.js'), 'utf8'));
const mentor = globalThis.TM_MENTOR;
if (!mentor) throw new Error('TM_MENTOR não exportado por mentor-varredura.js');

function hashTexto(s) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16) + (h1 >>> 0).toString(16);
}

const dados = JSON.parse(fs.readFileSync(path.join(root, 'licitacoes.json'), 'utf8'));
const cards = Array.isArray(dados) ? dados : (dados.licitacoes || []);
const textosPorCard = JSON.parse(fs.readFileSync(path.join(root, 'audio/textos-mentor.json'), 'utf8'));
const manifest = {};
fs.mkdirSync(path.join(root, 'audio'), { recursive: true });

for (const card of cards) {
  const id = String(card.id || '');
  if (!id) continue;
  const analise = mentor.analisarEdital(card, textosPorCard[id] || []);
  const transcricao = analise.transcricaoVoz;
  fs.writeFileSync(path.join(root, 'audio', id + '.txt'), transcricao + '\n', 'utf8');
  manifest[id] = {
    arquivo: 'audio/' + id + '.mp3',
    voz: 'pt-BR-AntonioNeural',
    rate: '-8%',
    pitch: '-2Hz',
    versaoCache: 'tm-mentor-voz-antonio-v3-20261218',
    hash: hashTexto(transcricao),
    veredito: analise.veredito,
    cidade: analise.cidade,
    documentosLidos: analise.documentosLidos
  };
  console.log(id, analise.veredito, analise.cidade, transcricao.length, 'caracteres');
}
fs.writeFileSync(path.join(root, 'audio/manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log('Manifesto com', Object.keys(manifest).length, 'card(s).');
