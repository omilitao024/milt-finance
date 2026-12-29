// Extrai as linhas de texto de um PDF, dentro do celular, com a biblioteca pdf.js (Mozilla).
import { ArquivoInvalido, lerLinhasPdf } from './importador.js';

const PASTA = new URL('../bibliotecas/pdfjs/', import.meta.url).href;

export async function lerPdf(bytes) {
  // A biblioteca é grande; só é carregada quando alguém importa um PDF.
  const pdfjs = await import(`${PASTA}pdf.min.mjs`);
  pdfjs.GlobalWorkerOptions.workerSrc = `${PASTA}pdf.worker.min.mjs`;
  const tarefa = pdfjs.getDocument({ data: bytes, isEvalSupported: false });
  let documento;
  try { documento = await tarefa.promise; }
  catch (erro) {
    throw new ArquivoInvalido(erro?.name === 'PasswordException'
      ? 'Este PDF tem senha. Baixe o extrato sem senha ou em OFX.'
      : 'Não consegui abrir este PDF. Tente baixar de novo.');
  }
  const naOrdem = [], porPosicao = [];
  for (let n = 1; n <= documento.numPages; n++) {
    const { items } = await (await documento.getPage(n)).getTextContent();
    naOrdem.push(...linhasNaOrdem(items));
    porPosicao.push(...linhasPorPosicao(items));
  }
  await tarefa.destroy();

  // Cada PDF guarda o texto de um jeito. Lemos dos dois modos e ficamos com o que rendeu mais.
  const [a, b] = [naOrdem, porPosicao].map(lerLinhasPdf);
  const melhor = b.transacoes.length > a.transacoes.length ? b : a;
  if (!melhor.transacoes.length) {
    throw new ArquivoInvalido('Não reconheci transações neste PDF. Se puder, exporte em OFX ou CSV.');
  }
  return melhor;
}

/** Linhas na ordem em que o PDF guarda o texto. */
function linhasNaOrdem(itens) {
  const linhas = [''];
  let y = null;
  for (const i of itens) {
    if (y !== null && Math.abs(i.transform[5] - y) > 3 && linhas.at(-1)) linhas.push('');
    if (i.str) { linhas[linhas.length - 1] += `${i.str} `; y = i.transform[5]; }
    if (i.hasEOL) { linhas.push(''); y = null; }
  }
  return linhas;
}

/** Linhas montadas pela posição na página: mesma altura, da esquerda para a direita. */
function linhasPorPosicao(itens) {
  const linhas = [];
  for (const i of itens.filter(i => i.str.trim()).sort((a, b) => b.transform[5] - a.transform[5])) {
    const ultima = linhas.at(-1);
    if (ultima && Math.abs(ultima.y - i.transform[5]) <= 3) ultima.itens.push(i);
    else linhas.push({ y: i.transform[5], itens: [i] });
  }
  return linhas.map(l => l.itens.sort((a, b) => a.transform[4] - b.transform[4]).map(i => i.str).join(' '));
}
