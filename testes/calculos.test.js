import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aindaAPagar, alertas, baseSimulacao, cadaReal, calendario, intensidade, compromissos, resumoMes, sobraComAluguel } from '../js/calculos.js';
import { categorizar, limparRegra, reaplicar, salvarRegra } from '../js/categorizador.js';
import { preparado } from './apoio.js';

const totais = r => Object.fromEntries(r.porCategoria.map(c => [c.nome, c.total]));
const fixa = (dados, nome, categoria, valor, dia) => dados.contas.push({ nome, categoria, valor, dia });
const divida = (dados, noCartao, parcela, total, pagas) =>
  dados.dividas.push({ nome: 'd', noCartao, parcela, total, pagas, dia: 15 });

test('categorias automáticas', () => {
  const { dados } = preparado();
  for (const [descricao, valor, conta, esperada] of [
    ['Compra no débito - SUPERMERCADOS XYZ', -1, 'conta', 'Mercado'],
    ['UBER *TRIP', -1, 'cartao', 'Transporte'], ['UBER *EATS', -1, 'cartao', 'Lazer'],
    ['MERCADO LIVRE*LOJA', -1, 'cartao', 'Outros'],
    ['Pagamento efetuado: Fatura cartão Inter', -1, 'conta', 'Cartão'],
    ['Pagamento - Imposto Municipal', -1, 'conta', 'Outros'], // 'posto' não casa
    ['Vivo Fibra', -1, 'conta', 'Internet'], ['VIVO MOVEL', -1, 'conta', 'Celular'],
    ['Pix recebido - João Mercado', 1, 'conta', 'Renda'], ['Estorno UBER', 1, 'conta', 'Transporte'],
    ['Pix enviado - salario diarista', -1, 'conta', 'Outros'],
    ['PAGAMENTO ON LINE', 1, 'cartao', 'Transferências'], ['Aplicação - CDB', -1, 'conta', 'Transferências'],
  ]) assert.equal(categorizar(dados, { descricao, valor, conta }), esperada, descricao);
});

test('regras novas respeitam a escolha manual', () => {
  const { dados, lancar } = preparado();
  lancar('2026-12-01', 'Loja Azul', -100);
  lancar('2026-12-02', 'Loja Azul', -100);
  dados.transacoes[1].manual = true;
  assert.equal(limparRegra(' Açaí* '), 'acai*');
  assert.equal(salvarRegra(dados, '***', 'Lazer'), false);
  assert.ok(salvarRegra(dados, 'LOJA azul', 'Lazer'));
  assert.equal(reaplicar(dados), 1);
  assert.deepEqual(dados.transacoes.map(t => t.categoria), ['Lazer', 'Outros']);
});

test('resumo separa fixo, variável e sobra', () => {
  const { dados, lancar } = preparado();
  lancar('2026-12-01', 'Salario', 200000);
  lancar('2026-12-05', 'Aluguel', -80000);
  lancar('2026-12-06', 'Supermercado', -30000);
  lancar('2026-12-07', 'Estorno supermercado', 5000);
  lancar('2026-12-08', 'Aplicacao CDB', -10000); // investimento não é gasto
  lancar('2026-11-08', 'Supermercado', -99900);  // outro mês
  const r = resumoMes(dados, '2026-12');
  assert.deepEqual(totais(r), { Aluguel: 80000, Mercado: 25000 });
  assert.deepEqual([r.fixo, r.variavel, r.total, r.sobra, r.entradas], [80000, 25000, 105000, 95000, 200000]);
});

test('fatura não conta duas vezes', () => {
  const { dados, lancar } = preparado();
  lancar('2026-12-10', 'Pagamento fatura cartao', -31090);
  assert.deepEqual(totais(resumoMes(dados, '2026-12')), { 'Cartão': 31090 });
  lancar('2026-11-14', 'Atacadao', -31090, 'cartao', '2026-12');
  const r = resumoMes(dados, '2026-12');
  assert.deepEqual(totais(r), { Mercado: 31090 });
  assert.deepEqual([r.faturaIgnorada, r.comprasCartao], [31090, 31090]);
});

test('alertas de limite', () => {
  const { dados, lancar } = preparado();
  for (const c of dados.categorias) if (['Mercado', 'Lazer', 'Gás'].includes(c.nome)) c.limite = 10000;
  lancar('2026-12-01', 'Supermercado', -10001);
  lancar('2026-12-01', 'Netflix', -8000);
  assert.deepEqual(alertas(resumoMes(dados, '2026-12')).map(a => [a.nome, a.estourou]), [['Mercado', true], ['Lazer', false]]);
});

test('os 100 centavos de cada real', () => {
  const { dados, lancar } = preparado();
  assert.deepEqual(cadaReal(resumoMes(dados, '2026-12')).map(p => [p.grupo, p.centavos]), [['sobra', 100]]);
  lancar('2026-12-05', 'Aluguel', -66667);
  lancar('2026-12-06', 'Supermercado', -66667);
  let partes = cadaReal(resumoMes(dados, '2026-12'));
  assert.deepEqual(partes.map(p => p.grupo), ['fixo', 'variavel', 'sobra']);
  assert.equal(partes.reduce((s, p) => s + p.centavos, 0), 100);
  lancar('2026-12-07', 'Supermercado', -266666); // gastou mais do que a renda
  partes = cadaReal(resumoMes(dados, '2026-12'));
  assert.deepEqual(partes.map(p => p.centavos), [17, 83]);
});

test('situação das contas do mês', () => {
  const { dados, lancar } = preparado();
  fixa(dados, 'Aluguel', 'Aluguel', 80000, 5);
  fixa(dados, 'Luz', 'Energia', 12000, 10);
  fixa(dados, 'Chip 1', 'Celular', 3000, 12);
  fixa(dados, 'Chip 2', 'Celular', 4000, 31);
  divida(dados, false, 15000, 10, 4);
  divida(dados, false, 99999, 10, 10); // quitada: não aparece
  lancar('2026-12-05', 'Aluguel', -80000);
  lancar('2026-12-12', 'Claro', -3000);
  const itens = compromissos(dados, '2026-12', '2026-12-14');
  assert.deepEqual(Object.fromEntries(itens.map(i => [i.nome, i.situacao])),
    { Aluguel: 'Paga', Luz: 'Atrasada', 'Chip 1': 'Paga', d: 'A vencer', 'Chip 2': 'A vencer' });
  assert.equal(aindaAPagar(itens), 31000);
  // Dia 31 em fevereiro vence no dia 28.
  const chip = compromissos(dados, '2027-02', '2027-02-28').find(i => i.nome === 'Chip 2');
  assert.equal(chip.situacao, 'A vencer');
});

test('parcelas do cartão somem quando a fatura chega', () => {
  const { dados, lancar } = preparado();
  divida(dados, true, 8990, 10, 2);
  assert.equal(aindaAPagar(compromissos(dados, '2026-12')), 8990);
  lancar('2026-12-10', 'Pagamento fatura cartao', -20000);
  assert.equal(aindaAPagar(compromissos(dados, '2026-12')), 0);
});

test('simulação de aluguel', () => {
  const { dados, lancar } = preparado();
  fixa(dados, 'Aluguel', 'Aluguel', 80000, 5);
  fixa(dados, 'Internet', 'Internet', 10000, 5);
  divida(dados, false, 15000, 10, 4);
  divida(dados, true, 5000, 10, 4); // já está dentro da média do cartão
  assert.equal(baseSimulacao(dados, '2026-12').variaveis, 5000); // sem histórico, usa o cadastro
  lancar('2026-10-08', 'Supermercado', -30000);
  lancar('2026-11-08', 'Supermercado', -50000);
  lancar('2026-11-09', 'Enel', -12000);    // fixa não cadastrada: entra pela média
  lancar('2026-12-08', 'Supermercado', -1); // mês em andamento fica fora da média
  const base = baseSimulacao(dados, '2026-12');
  assert.deepEqual([base.outrasFixas, base.variaveis, base.aluguel], [31000, 40000, 80000]);
  assert.equal(sobraComAluguel(base, 70000), 59000);
  assert.equal(sobraComAluguel(base, 90000), 39000);
});

test('calendário soma o mesmo que o mês e prevê a sobra', () => {
  const { dados, lancar } = preparado();
  fixa(dados, 'Aluguel', 'Aluguel', 80000, 5);
  fixa(dados, 'Luz', 'Energia', 12000, 10);
  fixa(dados, 'Internet', 'Internet', 10000, 31);
  lancar('2026-12-01', 'Salario', 200000);
  lancar('2026-12-05', 'Aluguel', -80000);
  lancar('2026-12-06', 'Aplicacao CDB', -10000); // aparece no dia, mas não é gasto
  lancar('2026-12-08', 'Supermercado', -30000);
  const dias = calendario(dados, '2026-12', '2026-12-15');
  const dia = n => dias[n - 1];
  assert.equal(dias.length, 31);
  assert.deepEqual([dia(1).entrada, dia(5).gasto, dia(6).gasto, dia(6).itens.length], [200000, 80000, 0, 1]);
  assert.deepEqual([dia(4).sobra, dia(8).sobra, dia(14).sobra], [200000, 90000, 90000]);
  assert.equal(dia(10).contas[0].situacao, 'Atrasada'); // a luz aparece no dia em que venceu...
  assert.equal(dia(15).sobra, 78000);                   // ...e pesa na previsão a partir de hoje
  assert.equal(dia(31).sobra, 68000);
  const r = resumoMes(dados, '2026-12');
  assert.equal(dias.reduce((s, d) => s + d.gasto, 0), r.total);
  assert.equal(dia(31).sobra, r.sobra - aindaAPagar(compromissos(dados, '2026-12', '2026-12-15')));
});

test('calendário põe a fatura no dia do pagamento, sem contar duas vezes', () => {
  const { dados, lancar } = preparado();
  lancar('2026-11-14', 'Atacadao', -20000, 'cartao', '2026-12');
  lancar('2026-11-20', 'Netflix', -5000, 'cartao', '2026-12');
  const noDia = () => calendario(dados, '2026-12', '2027-01-05').filter(d => d.gasto).map(d => [d.data, d.gasto, d.itens.length]);
  assert.deepEqual(noDia(), [['2026-12-10', 25000, 1]]); // ainda sem pagamento: dia do vencimento
  lancar('2026-12-09', 'Pagamento fatura cartao', -25000);
  assert.deepEqual(noDia(), [['2026-12-09', 25000, 1]]);
});

test('mês encerrado não prevê contas, e fevereiro tem 28 dias', () => {
  const { dados } = preparado();
  fixa(dados, 'Aluguel', 'Aluguel', 80000, 31);
  const passado = calendario(dados, '2026-11', '2026-12-15');
  assert.ok(passado.every(d => d.sobra === 200000 && !d.contas.length));
  const fevereiro = calendario(dados, '2027-02', '2026-12-15');
  assert.deepEqual([fevereiro.length, fevereiro[27].contas.length, fevereiro[27].sobra], [28, 1, 120000]);
});

test('intensidade da cor pelo peso na renda', () => {
  assert.deepEqual([0, -5, 1, 4000, 10000, 30000].map(g => intensidade(g, 200000)), [0, 0, 1, 2, 3, 4]);
  assert.equal(intensidade(1, 0), 4);
});
