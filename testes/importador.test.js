import assert from 'node:assert/strict';
import { test } from 'node:test';
import { brl, lerData, lerValor, normalizar, paraCampo, somarMeses } from '../js/formato.js';
import { ArquivoInvalido, decodificar, desfazerLote, foiDigitada, gravar, lancar, lerLinhasPdf, lotesDeArquivo, lerTexto, preparar,
  separarCsv, sinaisInvertidos } from '../js/importador.js';
import { novosDados } from '../js/modelo.js';
import { exemplo, preparado } from './apoio.js';

test('valores', () => {
  const casos = { '-1.234,56': -123456, 'R$ 10,00': 1000, '-R$ 5,5': -550, '- 7,00': -700, '1,234.56': 123456,
    '-10.50': -1050, '1.234': 123400, '\u2212 3,00': -300, '+3,00': 300, 'R$\u00a09,90': 990, '800': 80000,
    '1.234.567,89': 123456789, '0,29': 29, '': null, abc: null, '-': null, '1,2,3': null };
  for (const [texto, centavos] of Object.entries(casos)) assert.equal(lerValor(texto), centavos, texto);
  assert.equal(brl(-123456), '-R$\u00a01.234,56');
  assert.equal(brl(5), 'R$\u00a00,05');
  assert.equal(lerValor(paraCampo(123456)), 123456);
});

test('datas e textos', () => {
  const casos = { '28/12/2026': '2026-12-28', '2026-12-28': '2026-12-28', '1/2/26': '2026-02-01',
    '28/12/2026 10:22': '2026-12-28', '19 de Julho de 2025 Saldo': '2025-07-19',
    '13 de jun. 2026 X': '2026-06-13', '1 de Março de 2026': '2026-03-01',
    '31/02/2026': null, 'x': null, '5 de foo 2026': null };
  for (const [texto, data] of Object.entries(casos)) assert.equal(lerData(texto), data, texto);
  assert.equal(normalizar('Pão de Açúcar*Loja 3'), 'pao de acucar loja 3');
  assert.equal(somarMeses('2026-12', 1), '2027-01');
  assert.equal(somarMeses('2026-01', -1), '2025-12');
});

test('CSV do Inter com linhas de apresentação', () => {
  const l = exemplo('extrato_inter_exemplo.csv');
  assert.equal(l.conta, 'conta');
  assert.equal(l.transacoes.length, 12);
  assert.deepEqual(l.ignoradas, []);
  assert.deepEqual(l.transacoes[0],
    { data: '2026-12-01', valor: 200000, descricao: 'Pix recebido - Empresa Exemplo Salario' });
});

test('CSV em codificação antiga, e nada some em silêncio', () => {
  const bytes = Buffer.from('Data Lançamento;Histórico;Valor;Saldo\n01/12/2026;Débito;-1,00;0\nsem data;x;1,00;0\n', 'latin1');
  const l = lerTexto(decodificar(bytes));
  assert.equal(l.transacoes[0].descricao, 'Débito');
  assert.deepEqual(l.ignoradas, ['sem data;x;1,00;0']);
});

test('CSV com aspas', () => {
  assert.deepEqual(separarCsv('a,"b, ""c""\nd",e\r\nf', ','), [['a', 'b, "c"\nd', 'e'], ['f']]);
});

test('OFX com e sem tags fechadas', () => {
  const l = exemplo('extrato_inter_exemplo.ofx');
  assert.deepEqual(l.transacoes.map(t => [t.data, t.valor]), [['2026-12-23', -5290], ['2026-12-26', -3999]]);
  const x = lerTexto('<OFX><CCSTMTRS><STMTTRN><DTPOSTED>20261201</DTPOSTED><TRNAMT>-9,90</TRNAMT>'
    + '<NAME>A &amp; B</NAME></STMTTRN></CCSTMTRS></OFX>');
  assert.equal(x.conta, 'cartao');
  assert.deepEqual(x.transacoes, [{ data: '2026-12-01', valor: -990, descricao: 'A & B' }]);
});

test('fatura em CSV', () => {
  const l = exemplo('fatura_cartao_exemplo.csv');
  assert.equal(l.conta, 'cartao');
  assert.ok(sinaisInvertidos(l.transacoes));
  assert.equal(l.transacoes[1].descricao, 'LOJA ELETRO EXEMPLO - Parcela 2/10');
});

test('extrato em PDF', () => {
  const l = lerLinhasPdf(['Valor Saldo por transação', '19 de Julho de 2025 Saldo do dia: R$ 8,75',
    'Pix recebido: "Cp :1-Fulano" R$ 0,10 R$ 8,75', 'Est Boleto: "Estorno" -R$ 660,22 R$ 8,75',
    '1 de Agosto de 2025 Saldo do dia: R$ 1.503,49', 'Imposto IOF Adicional -R$ 3,44 -R$ 500,05',
    'Credito B3 Btb: "* PROV * Tx.', '2025" R$ 1.000,02 R$ 500,07', 'Fale com a gente', 'Saldo disponível:',
    'R$ 10.001,05', 'Linha estranha R$ 1,00']);
  assert.equal(l.conta, 'conta');
  assert.deepEqual(l.transacoes.map(t => [t.data, t.valor]), [['2025-07-19', 10], ['2025-07-19', -66022],
    ['2025-08-01', -344], ['2025-08-01', 100002]]);
  assert.equal(l.transacoes[3].descricao, 'Credito B3 Btb: * PROV * Tx. 2025');
  assert.deepEqual(l.ignoradas, ['Linha estranha R$ 1,00']);
});

test('fatura em PDF', () => {
  const l = lerLinhasPdf(['Data de Vencimento 10/07/2026', 'Despesas da fatura', 'CARTÃO 5364****0848',
    '13 de jun. 2026 ZIG* *ZIGPAY - R$ 25,00', '16 de jun. 2026 LOJA (Parcela 02 de 06) - R$ 1.069,99',
    '23 de jun. 2026 PAGAMENTO ON LINE - + R$ 99,68', 'Total CARTÃO 5364****0848 R$ 94,99',
    '1 + 2 de R$ 667,65 R$ 2.002,95']);
  assert.equal(l.conta, 'cartao');
  assert.equal(l.mesFatura, '2026-07');
  assert.deepEqual(l.transacoes, [
    { data: '2026-06-13', descricao: 'ZIG* *ZIGPAY', valor: -2500 },
    { data: '2026-06-16', descricao: 'LOJA (Parcela 02 de 06)', valor: -106999 },
    { data: '2026-06-23', descricao: 'PAGAMENTO ON LINE', valor: 9968 }]);
});

test('fatura em PDF com a compra quebrada em linhas', () => {
  const l = lerLinhasPdf(['Despesas da fatura', '10 de nov.', '2026', 'LOJA X', '- R$ 10,00', '11 de nov.', '2026', 'LOJA Y - R$ 1,50',
    '12 de nov. 2026 sem sinal R$ 1,00 por mês', 'Total R$ 11,50']);
  assert.deepEqual(l.transacoes.map(t => [t.data, t.descricao, t.valor]),
    [['2026-11-10', 'LOJA X', -1000], ['2026-11-11', 'LOJA Y', -150]]);
  assert.equal(l.ignoradas.length, 1);
});

test('arquivos inválidos', () => {
  for (const t of ['', 'a;b\n1;2', '<OFX></OFX>']) assert.throws(() => lerTexto(t), ArquivoInvalido);
});

test('reimportar não duplica e mantém compras iguais no mesmo dia', () => {
  const dados = novosDados();
  const { transacoes } = exemplo('extrato_inter_exemplo.csv');
  assert.equal(gravar(dados, preparar(dados, transacoes), 'a'), 12); // as duas padarias entram
  const denovo = preparar(dados, transacoes);
  assert.ok(denovo.every(t => t.situacao === 'importada'));
  assert.equal(gravar(dados, denovo, 'b'), 0);
  assert.equal(dados.lotes.length, 1);
  desfazerLote(dados, 1);
  assert.equal(dados.transacoes.length + dados.lotes.length, 0);
});

test('mesma transação com outro texto é duvidosa', () => {
  const { dados, lancar } = preparado();
  lancar('2026-12-05', 'Pix enviado - Fulano', -5000);
  const [t] = preparar(dados, [{ data: '2026-12-05', descricao: 'Pix enviado: FULANO DE TAL', valor: -5000 }]);
  assert.equal(t.situacao, 'duvidosa');
});

test('nova compra de mesmo valor não é confundida', () => {
  const { dados, lancar } = preparado();
  lancar('2026-12-05', 'Metro', -500);
  const novas = ['Metro', 'Padaria'].map(descricao => ({ data: '2026-12-05', descricao, valor: -500 }));
  assert.deepEqual(preparar(dados, novas).map(t => t.situacao), ['importada', 'nova']);
});

test('parcela do mês seguinte não é duplicada', () => {
  const { dados, lancar } = preparado();
  lancar('2026-10-15', 'LOJA', -8990, 'cartao', '2026-11');
  const [t] = preparar(dados, [{ data: '2026-10-15', descricao: 'LOJA', valor: -8990, conta: 'cartao', competencia: '2026-12' }]);
  assert.equal(t.situacao, 'nova');
});

test('lançamento na mão: iguais entram, somem sozinhos e avisam na importação', () => {
  const dados = novosDados();
  const cafe = { data: '2026-12-05', descricao: 'Café', valor: -500 };
  for (let i = 0; i < 3; i++) assert.equal(lancar(dados, { ...cafe, categoria: i ? 'Lazer' : '' }), 1);
  assert.deepEqual(dados.transacoes.map(t => [t.categoria, t.manual]), [['Outros', false], ['Lazer', true], ['Lazer', true]]);
  assert.ok(foiDigitada(dados, dados.transacoes[0]));
  assert.equal(lotesDeArquivo(dados).length, 0);
  desfazerLote(dados, dados.transacoes[1].lote);
  assert.equal(dados.transacoes.length, 2);
  lancar(dados, cafe); // depois de apagar um, a chave livre pode ser usada de novo
  assert.equal(new Set(dados.transacoes.map(t => t.chave)).size, 3);
  const [t] = preparar(dados, [{ ...cafe, descricao: 'Compra no débito - CAFETERIA' }]);
  assert.equal(t.situacao, 'duvidosa');
});
