// Leitura de extratos (OFX, CSV e texto de PDF) e gravação sem duplicar.
//
// O caminho é: lerTexto() ou lerLinhasPdf() -> preparar() -> você confere -> gravar().
//
// Como as duplicadas são evitadas: cada transação ganha uma CHAVE com conta + data + valor +
// descrição + nº de ordem. O nº de ordem separa compras idênticas no mesmo dia (dois cafés de
// R$ 5,00 viram 1 e 2). Importar de novo o mesmo período gera as mesmas chaves.
// O mesmo gasto pode vir com outro texto em outro formato de arquivo. Aí a chave muda, mas data
// e valor coincidem: ele aparece como "possível duplicada", desmarcado, para você decidir.
import { categorizar, reconhecerProprias } from './categorizador.js';
import { hoje, lerData, lerValor, normalizar } from './formato.js';

/** Erro com mensagem pronta para mostrar na tela. */
export class ArquivoInvalido extends Error {}

// Todas as leituras devolvem {transacoes, conta, ignoradas}:
//   conta: palpite de 'conta' ou 'cartao'; ignoradas: linhas que não deu para ler.

/** Palpite do banco pelo nome do arquivo ou pelo conteúdo. Você confere na tela. */
export const adivinharBanco = (nome, texto = '') => /nubank|^nu[_-]/i.test(nome) || /nu pagamentos|<BANKID>0?260|date,(category,)?title/i.test(texto)
  ? 'Nubank' : 'Inter';

/** Arquivos antigos do banco não usam UTF-8; tenta os dois jeitos. */
export function decodificar(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return new TextDecoder('windows-1252').decode(bytes); }
}

export function lerTexto(texto) {
  const leitura = /<OFX>/i.test(texto) ? lerOfx(texto) : lerCsv(texto);
  if (!leitura.transacoes.length) throw new ArquivoInvalido('Nenhuma transação encontrada no arquivo.');
  return leitura;
}

// --- OFX -----------------------------------------------------------------------

function lerOfx(texto) {
  const campo = (bloco, nome) => {
    // No OFX antigo as tags não fecham: o valor vai até a próxima tag ou fim da linha.
    const achado = bloco.match(new RegExp(`<${nome}>([^<\\r\\n]*)`, 'i'));
    return (achado?.[1] ?? '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&').trim();
  };
  const transacoes = [], ignoradas = [];
  for (let bloco of texto.split(/<STMTTRN>/i).slice(1)) {
    bloco = bloco.split(/<\/STMTTRN>|<\/BANKTRANLIST>/i)[0];
    const dia = campo(bloco, 'DTPOSTED');
    const data = lerData(`${dia.slice(0, 4)}-${dia.slice(4, 6)}-${dia.slice(6, 8)}`);
    const valor = lerValor(campo(bloco, 'TRNAMT'));
    const descricao = juntar(campo(bloco, 'NAME'), campo(bloco, 'MEMO'));
    if (data && valor) transacoes.push({ data, descricao, valor });
    else ignoradas.push(bloco.replace(/\s+/g, ' ').trim());
  }
  return { transacoes, ignoradas, conta: /<CCSTMTRS>/i.test(texto) ? 'cartao' : 'conta' };
}

const juntar = (...partes) =>
  [...new Set(partes.map(p => (p ?? '').trim()).filter(Boolean))].join(' - ') || 'Sem descrição';

// --- CSV -----------------------------------------------------------------------

/** Divide o CSV em linhas e colunas, respeitando textos entre aspas. */
export function separarCsv(texto, separador) {
  const linhas = [];
  let linha = [], celula = '', aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c !== '"') celula += c;
      else if (texto[i + 1] === '"') { celula += '"'; i++; }
      else aspas = false;
    } else if (c === '"' && celula === '') aspas = true;
    else if (c === separador) { linha.push(celula); celula = ''; }
    else if (c === '\n') { linha.push(celula); linhas.push(linha); linha = []; celula = ''; }
    else if (c !== '\r') celula += c;
  }
  linha.push(celula);
  linhas.push(linha);
  return linhas;
}

const COLUNAS_DESCRICAO = ['historico', 'descricao', 'lancamento', 'estabelecimento', 'titulo', 'title'];

function lerCsv(texto) {
  // O extrato do Inter traz linhas de apresentação antes da tabela, em quantidade que varia.
  // Por isso procuramos o cabeçalho pelo nome das colunas.
  for (const separador of [';', ',', '\t']) {
    const linhas = separarCsv(texto, separador);
    for (const [i, linha] of linhas.entries()) {
      const nomes = linha.map(normalizar);
      const colData = nomes.findIndex(n => n.startsWith('data') || n === 'date');
      const colValor = nomes.findIndex(n => n.startsWith('valor') || n === 'amount');
      const colsDesc = nomes.flatMap((n, k) => COLUNAS_DESCRICAO.includes(n) ? [k] : []);
      if (colData < 0 || colValor < 0 || !colsDesc.length) continue;

      const colTipo = nomes.indexOf('tipo');
      const transacoes = [], ignoradas = [];
      for (const l of linhas.slice(i + 1)) {
        if (!l.some(c => c.trim())) continue;
        const data = lerData(l[colData]), valor = lerValor(l[colValor]);
        if (!data || !valor) { ignoradas.push(l.join(separador)); continue; }
        // Na fatura, o "Parcela 2/10" vem na coluna Tipo e precisa aparecer na descrição.
        const parcela = /parcela/i.test(l[colTipo] ?? '') ? l[colTipo] : '';
        transacoes.push({ data, valor, descricao: juntar(...colsDesc.map(k => l[k]), parcela) });
      }
      // Extrato de conta tem saldo; fatura de cartão tem categoria ou tipo e não tem saldo.
      // A fatura do Nubank vem com as colunas em inglês: date,title,amount.
      const temSaldo = nomes.some(n => n.startsWith('saldo'));
      const fatura = !temSaldo && (nomes.includes('categoria') || nomes.includes('tipo') || nomes.includes('title'));
      return { transacoes, ignoradas, conta: fatura ? 'cartao' : 'conta' };
    }
  }
  throw new ArquivoInvalido('Não encontrei neste arquivo uma tabela com data, descrição e valor.');
}

// --- PDF do Inter ----------------------------------------------------------------

const DINHEIRO = String.raw`[+-]?\s?R\$\s?-?[\d.]*\d,\d{2}`;
const DIA = String.raw`\d{1,2} de [A-Za-zç]+\.?(?: de)? \d{4}`;
// Extrato: 'Pix recebido: "Fulano" R$ 10,00 R$ 58,75' (valor e saldo)
const LINHA_EXTRATO = new RegExp(`^(.+?)\\s*(${DINHEIRO})\\s+(${DINHEIRO})$`);
// Fatura: '13 de jun. 2026 LOJA X - R$ 25,00' ('+' antes do valor = pagamento ou estorno)
const LINHA_FATURA = new RegExp(`^(${DIA})\\s+(.+?)\\s+(?:-\\s+)?(\\+\\s*)?(R\\$\\s?[\\d.]*\\d,\\d{2})$`);

/** Recebe as linhas de texto do PDF (ver leitorPdf.js). */
export function lerLinhasPdf(linhas) {
  linhas = linhas.map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const texto = linhas.join('\n');
  const fatura = /despesas da fatura/i.test(texto);
  const leitura = fatura ? lerFaturaPdf(linhas) : lerExtratoPdf(linhas);
  const vence = texto.match(/vencimento\D{0,30}(\d{2}\/\d{2}\/\d{4})/i);
  return { ...leitura, conta: fatura ? 'cartao' : 'conta',
    mesFatura: fatura && vence ? lerData(vence[1])?.slice(0, 7) : null };
}

function lerExtratoPdf(linhas) {
  const transacoes = [], ignoradas = [];
  let data = null, inicio = ''; // inicio: descrição que continua na linha de baixo
  for (const linha of linhas) {
    if (/saldo do dia/i.test(linha)) { // título de cada dia: '19 de Julho de 2025 Saldo do dia: ...'
      data = lerData(linha);
      inicio = '';
      continue;
    }
    const completa = inicio ? `${inicio} ${linha}` : linha;
    const m = completa.match(LINHA_EXTRATO);
    if (m && data) {
      const valor = lerValor(m[2]);
      if (valor) transacoes.push({ data, valor, descricao: m[1].replace(/"/g, '').trim() });
      inicio = '';
    } else {
      // Aspas abertas e não fechadas: o resto da descrição está na próxima linha.
      inicio = (completa.match(/"/g)?.length ?? 0) % 2 ? completa : '';
      if (!inicio && data && /R\$/.test(linha) && !/^(total|saldo|R\$)/i.test(linha)) ignoradas.push(linha);
    }
  }
  return { transacoes, ignoradas };
}

function lerFaturaPdf(linhas) {
  // Uma compra pode ocupar várias linhas ("10 de nov." / "2026" / "LOJA - R$ 10,00").
  // Juntamos tudo que vem depois de uma data até aparecer o valor.
  const inteiras = [];
  let compra = null;
  for (const linha of linhas) {
    if (/^\d{1,2} de [A-Za-zç]{3,}/.test(linha)) compra = [linha];
    else if (compra) compra.push(linha);
    if (!compra) continue;
    const pronta = compra.at(-1).match(/R\$\s?[\d.]*\d,\d{2}/);
    if (pronta) inteiras.push(compra.join(' '));
    if (pronta || compra.length === 5) compra = null;
  }

  const transacoes = [], ignoradas = [];
  for (const linha of inteiras) {
    const m = linha.match(LINHA_FATURA);
    const data = m && lerData(m[1]);
    if (!data) { ignoradas.push(linha); continue; }
    const valor = lerValor(m[4]);
    if (valor) transacoes.push({ data, descricao: m[2].replace(/\s+-$/, ''), valor: m[3] ? valor : -valor });
  }
  return { transacoes, ignoradas };
}

// --- Duplicadas e gravação --------------------------------------------------------

/** Faturas em CSV costumam trazer compras como valor positivo; aqui saída é negativa. */
export const sinaisInvertidos = transacoes =>
  transacoes.filter(t => t.valor > 0).length > transacoes.length / 2;

/** Completa cada transação com chave, situação e categoria sugerida. Não grava nada. */
export function preparar(dados, transacoes) {
  const chaves = new Set(dados.transacoes.map(t => t.chave));
  const vezes = {};
  const prontas = transacoes.map(original => {
    const t = { conta: 'conta', banco: '', ...original };
    t.competencia ||= t.data.slice(0, 7);
    t.categoria = categorizar(dados, t);
    t.manual = false;
    // No cartão o mês da fatura faz parte da chave: a mesma parcela volta todo mês com a
    // data da compra original.
    const mes = t.conta === 'cartao' ? t.competencia : '';
    // O Inter foi o primeiro banco do app, e as chaves antigas não têm o nome dele.
    const conta = ['', 'Inter'].includes(t.banco) ? t.conta : `${t.banco}/${t.conta}`;
    const base = [conta, mes, t.data, t.valor, normalizar(t.descricao)].join('|');
    vezes[base] = (vezes[base] ?? 0) + 1;
    t.chave = `${base}|${vezes[base]}`;
    t.situacao = chaves.has(t.chave) ? 'importada' : 'nova';
    return t;
  });

  // Das gravadas, descarta as que já casaram pela chave. O que sobra com mesma data e valor
  // de uma transação "nova" pode ser o mesmo gasto com outro texto.
  const casadas = new Set(prontas.filter(t => t.situacao === 'importada').map(t => t.chave));
  const resumo = t => [t.conta, t.conta === 'cartao' ? t.competencia : '', t.data, t.valor].join('|');
  const sobras = new Map();
  for (const t of dados.transacoes) {
    if (!casadas.has(t.chave)) sobras.set(resumo(t), [...(sobras.get(resumo(t)) ?? []), t]);
  }
  for (const t of prontas.filter(t => t.situacao === 'nova')) {
    const parecidas = sobras.get(resumo(t)) ?? [];
    // Lançamentos digitados não têm banco: servem para qualquer um.
    const i = parecidas.findIndex(s => !t.banco || !s.banco || s.banco === t.banco);
    if (i >= 0) { parecidas.splice(i, 1); t.situacao = 'duvidosa'; }
  }
  return prontas;
}

/** Grava as escolhidas como um lote. Devolve quantas entraram. */
export function gravar(dados, escolhidas, origem) {
  const chaves = new Set(dados.transacoes.map(t => t.chave));
  const novas = escolhidas.filter(t => !chaves.has(t.chave));
  if (!novas.length) return 0;
  const lote = Math.max(0, ...dados.lotes.map(l => l.id)) + 1;
  dados.lotes.push({ id: lote, data: hoje(), origem });
  for (const { chave, banco, conta, data, competencia, descricao, valor, categoria, manual } of novas) {
    dados.transacoes.push({ chave, lote, banco, conta, data, competencia, descricao, valor, categoria, manual });
  }
  reconhecerProprias(dados);
  return novas.length;
}

export function desfazerLote(dados, id) {
  dados.lotes = dados.lotes.filter(l => l.id !== id);
  dados.transacoes = dados.transacoes.filter(t => t.lote !== id);
  reconhecerProprias(dados);
}

// --- Lançamentos feitos na mão -----------------------------------------------------

// Cada um vira um lote próprio, para poder ser apagado sozinho. Se o mesmo gasto vier depois no
// extrato, ele aparece como "possível duplicada".
const DIGITADO = 'Digitado';

export function lancar(dados, { data, descricao, valor, categoria }) {
  const [t] = preparar(dados, [{ data, descricao, valor }]);
  // Dois lançamentos iguais no mesmo dia são compras diferentes: avança o nº de ordem da chave.
  const base = t.chave.replace(/\|\d+$/, '');
  for (let n = 2; dados.transacoes.some(x => x.chave === t.chave); n++) t.chave = `${base}|${n}`;
  if (categoria) Object.assign(t, { categoria, manual: true });
  return gravar(dados, [t], DIGITADO);
}

export const foiDigitada = (dados, t) => dados.lotes.find(l => l.id === t.lote)?.origem === DIGITADO;
export const lotesDeArquivo = dados => dados.lotes.filter(l => l.origem !== DIGITADO);
