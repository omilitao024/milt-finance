import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { calendario, resumoMes } from '../js/calculos.js';
import { adivinharBanco, gravar, lancar as digitar, preparar } from '../js/importador.js';
import { atualizarDados, novosDados } from '../js/modelo.js';
import { buscar, dataLocal, FalhaConexao, nomeBanco } from '../js/pluggy.js';
import { juntar, mesDaFatura } from '../js/sincronizador.js';
import { exemplo } from './apoio.js';

const fetchOriginal = globalThis.fetch;
afterEach(() => { globalThis.fetch = fetchOriginal; });

const t = (id, date, description, amount, extra = {}) =>
  ({ id: `p-${id}`, providerId: id, date: `${date}T00:00:00.000Z`, description, amount, type: amount < 0 ? 'DEBIT' : 'CREDIT', status: 'POSTED', ...extra });
const conta = (transacoes, extra = {}) => ({ id: 'c', type: 'BANK', name: 'Conta', balance: 10.5, faturas: [], transacoes, ...extra });
const cartao = (transacoes, extra = {}) => conta(transacoes, { type: 'CREDIT', name: 'Cartão', ...extra });
const conexao = (nome, ...contas) => ({ item: { connector: { name: nome }, status: 'UPDATED', lastUpdatedAt: '2026-12-20T10:00:00Z' }, contas });
function conectado() {
  const dados = novosDados();
  dados.conexao = { clientId: 'a', clientSecret: 'b', itens: [], inicio: '2026-09', bancos: [] };
  return dados;
}
const totais = (dados, mes) => Object.fromEntries(resumoMes(dados, mes).porCategoria.map(c => [c.nome, c.total]));

test('busca autentica, segue as páginas e explica erros', async () => {
  const chamadas = [];
  globalThis.fetch = async (url, opcoes = {}) => {
    chamadas.push(url);
    const { pathname, searchParams } = new URL(url);
    if (pathname === '/auth') return Response.json(JSON.parse(opcoes.body).clientSecret === 'certo' ? { apiKey: 'k' } : {}, { status: JSON.parse(opcoes.body).clientSecret === 'certo' ? 200 : 401 });
    assert.equal(opcoes.headers['X-API-KEY'], 'k');
    if (pathname === '/items/x') return Response.json({ id: 'x', status: 'UPDATED' });
    if (pathname === '/accounts') return Response.json({ results: [{ id: 'c1', type: 'BANK' }, { id: 'k1', type: 'CREDIT' }] });
    if (pathname === '/bills') return Response.json({}, { status: 404 }); // banco que não informa faturas
    return Response.json(searchParams.get('after') ? { results: [2], next: null } : { results: [1], next: '?accountId=c1&after=abc' });
  };
  const [{ contas }] = await buscar({ clientId: 'i', clientSecret: 'certo', itens: ['x'] }, '2026-09');
  assert.deepEqual(contas.map(c => [c.transacoes, c.faturas]), [[[1, 2], []], [[1, 2], []]]);
  assert.ok(chamadas.some(u => u.includes('accountId=c1&dateFrom=2026-09-01')));
  await assert.rejects(buscar({ clientId: 'i', clientSecret: 'errado', itens: ['x'] }, '2026-09'),
    e => e instanceof FalhaConexao && /incorretos/.test(e.message));
  globalThis.fetch = async () => { throw new TypeError(); };
  await assert.rejects(buscar({ itens: [] }, '2026-09'), /Sem conexão/);
});

test('datas, nome do banco e mês da fatura', () => {
  assert.equal(dataLocal('2026-12-05T00:00:00.000Z'), '2026-12-05');
  assert.equal(dataLocal('2026-12-05T01:30:00.000Z'), '2026-12-04'); // ainda é dia 4 no Brasil
  assert.equal(nomeBanco({ connector: { name: 'MeuPluggy' } }, { name: 'Gold' }, [{ bankData: { transferNumber: '077/0001/123-4' } }]), 'Inter');
  assert.equal(nomeBanco({ connector: { name: 'Nubank' } }, { name: 'Ultravioleta' }), 'Nubank');
  assert.equal(nomeBanco({ connector: { name: 'Outro' } }, { name: 'Internacional' }), 'Outro');
  assert.equal(mesDaFatura('2026-12-02', 10), '2026-12');
  assert.equal(mesDaFatura('2026-12-03', 10), '2027-01'); // fecha 7 dias antes
  assert.equal(mesDaFatura('2026-11-27', 5, 28), '2026-12');
  assert.equal(mesDaFatura('2026-11-28', 5, 28), '2027-01');
});

test('sincronizar de novo não duplica, e o que já estava no app é aproveitado', () => {
  const dados = conectado();
  gravar(dados, preparar(dados, [{ banco: 'Inter', conta: 'conta', data: '2026-12-01', descricao: 'Mercado A', valor: -5000 }]), 'extrato.ofx');
  dados.transacoes[0].categoria = 'Lazer'; dados.transacoes[0].manual = true;
  digitar(dados, { data: '2026-12-02', descricao: 'Padaria', valor: -1250 });
  const vindas = [conexao('Inter', conta([t('1', '2026-12-01', 'COMPRA MERCADO A', -50), t('2', '2026-12-02', 'PADARIA SA', -12.5),
    t('3', '2026-12-03', 'Farmácia', 20, { type: 'DEBIT' }), t('4', '2026-08-01', 'Antiga', -1)]))];
  assert.deepEqual(juntar(dados, vindas), { novas: 1, reconhecidas: 2 });
  assert.deepEqual(juntar(dados, vindas), { novas: 0, reconhecidas: 0 });
  assert.equal(dados.transacoes.length, 3);
  assert.equal(dados.transacoes[0].categoria, 'Lazer');
  assert.ok(!dados.lotes.some(l => l.origem === 'Digitado'));
  assert.equal(dados.transacoes[2].valor, -2000); // a direção vem do tipo, não do sinal
  assert.equal(dados.conexao.bancos[0].saldo, 1050);
  const repetido = preparar(dados, [{ banco: 'Inter', conta: 'conta', data: '2026-12-03', descricao: 'FARMACIA', valor: -2000 }]);
  assert.equal(repetido[0].situacao, 'duvidosa');
});

test('compra pendente que muda ou some não sobra; lista vazia não apaga nada', () => {
  const dados = conectado();
  const pendente = t('1', '2026-12-04', 'Loja', 30, { status: 'PENDING' });
  juntar(dados, [conexao('Nubank', cartao([pendente, t('2', '2026-12-04', 'Café', 8)]))]);
  juntar(dados, [conexao('Nubank', cartao([]))]);
  assert.equal(dados.transacoes.length, 2);
  juntar(dados, [conexao('Nubank', cartao([t('2', '2026-12-04', 'Café', 8)]))]);
  assert.deepEqual(dados.transacoes.map(x => x.idBanco), ['2']);
});

test('dois cartões no mesmo banco não se misturam', () => {
  const dados = conectado();
  const dois = [conexao('Nubank', cartao([t('1', '2026-12-04', 'A', 30, { status: 'PENDING' })]), cartao([t('2', '2026-12-04', 'B', 30, { status: 'PENDING' })], { id: 'k2' }))];
  juntar(dados, dois); juntar(dados, dois);
  assert.deepEqual(dados.transacoes.map(x => x.descricao), ['A', 'B']);
});

test('parcela importada pela fatura é reconhecida mesmo com outra data', () => {
  const dados = conectado();
  gravar(dados, preparar(dados, [{ banco: 'Inter', conta: 'cartao', competencia: '2026-12', data: '2026-10-10', descricao: 'Tênis Parcela 2 de 5', valor: -7998 }]), 'f.pdf');
  const r = juntar(dados, [conexao('Inter', cartao([t('1', '2026-12-10', 'Tenis', 79.98,
    { creditCardMetadata: { installmentNumber: 2, totalInstallments: 5, billId: 'f1' } })], { faturas: [{ id: 'f1', dueDate: '2026-12-15T00:00:00.000Z' }] }))]);
  assert.deepEqual(r, { novas: 0, reconhecidas: 1 });
  assert.equal(dados.config.vencimentos.Inter, 15);
});

test('dinheiro entre contas suas não vira gasto nem renda', () => {
  const dados = conectado();
  juntar(dados, [
    conexao('Inter', conta([t('1', '2026-12-05', 'Salário', 2000), t('2', '2026-12-06', 'Pix enviado - Voce', -400),
      t('3', '2026-12-08', 'Pix enviado - NU PAGAMENTOS', -310), t('4', '2026-12-09', 'Pix enviado - Amigo', -50)])),
    conexao('Nubank', conta([t('5', '2026-12-06', 'Transferência recebida pelo Pix', 400)]),
      cartao([t('6', '2026-11-20', 'Mercado Bom', 310), t('7', '2026-12-08', 'Pagamento recebido', -310)], { creditData: { balanceDueDate: '2026-12-08T00:00:00.000Z' } })),
  ]);
  const r = resumoMes(dados, '2026-12');
  assert.equal(r.entradas, 200000);
  assert.deepEqual(totais(dados, '2026-12'), { Mercado: 31000, Outros: 5000 });
  const dia8 = calendario(dados, '2026-12', '2026-12-20').find(d => d.data === '2026-12-08');
  assert.deepEqual(dia8.itens.map(i => [i.descricao, i.valor]), [['Fatura do cartão Nubank', -31000]]);
});

test('a fatura de um banco não esconde o pagamento do outro', () => {
  const dados = novosDados();
  const por = (banco, c, data, descricao, valor) => gravar(dados, preparar(dados, [{ banco, conta: c, competencia: '2026-12', data, descricao, valor }]), 'x');
  por('Inter', 'cartao', '2026-11-20', 'Mercado', -10000);
  por('Inter', 'conta', '2026-12-10', 'Pagamento fatura', -10000);
  por('Nubank', 'conta', '2026-12-10', 'Pagamento de fatura', -7000);
  assert.deepEqual(totais(dados, '2026-12'), { Mercado: 10000, 'Cartão': 7000 });
});

test('arquivos do Nubank', () => {
  const fatura = exemplo('fatura_nubank_exemplo.csv');
  assert.equal(fatura.conta, 'cartao');
  // No arquivo, compra é positiva; a tela de importar inverte.
  assert.deepEqual(fatura.transacoes.map(x => x.valor), [2390, 4135, 7998, -31000]);
  const extrato = exemplo('extrato_nubank_exemplo.csv');
  assert.equal(extrato.conta, 'conta');
  assert.deepEqual(extrato.transacoes.map(x => x.valor), [40000, -3250]);
  assert.equal(adivinharBanco('NU_123_01DEZ2026.ofx'), 'Nubank');
  assert.equal(adivinharBanco('a.csv', 'date,title,amount\n'), 'Nubank');
  assert.equal(adivinharBanco('Extrato.ofx', '<BANKID>077'), 'Inter');
});

test('dados de versões antigas continuam valendo, sem reimportar em dobro', () => {
  const dados = novosDados();
  const linha = { conta: 'conta', data: '2026-12-01', descricao: 'Mercado', valor: -100 };
  gravar(dados, preparar(dados, [{ ...linha }]), 'inter.ofx');
  digitar(dados, { data: '2026-12-02', descricao: 'Pão', valor: -200 });
  for (const x of dados.transacoes) delete x.banco;
  delete dados.conexao; delete dados.config.vencimentos;
  atualizarDados(dados);
  assert.deepEqual(dados.transacoes.map(x => x.banco), ['Inter', '']);
  assert.equal(preparar(dados, [{ ...linha, banco: 'Inter' }])[0].situacao, 'importada');
  assert.equal(preparar(dados, [{ ...linha, banco: 'Nubank' }])[0].situacao, 'nova');
});
