import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../js/calculos.js';

const base = (...itens) => ({ config: { dizimo: 10, aviso: { dia: true, vespera: true, hora: '09:00' } },
  itens: itens.map((i, k) => ({ id: k + 1, tipo: 'saida', nome: 'Conta', cat: 'Casa', valor: 10000, data: '2027-01-10', repete: 'nao', feitos: {}, ...i })) });

test('conta do mês repete e respeita o fim do mês', () => {
  const d = base({ data: '2027-01-31', repete: 'mes' });
  assert.equal(c.ocorrencia(d.itens[0], '2027-02').data, '2027-02-28');
  assert.equal(c.ocorrencia(d.itens[0], '2027-03').data, '2027-03-31');
  assert.equal(c.ocorrencia(d.itens[0], '2026-12'), null);
});
test('o que não repete só aparece uma vez', () => assert.equal(c.ocorrencia(base({}).itens[0], '2027-02'), null));
test('parcelas contam as já pagas e acabam na última', () => {
  const d = base({ repete: 'parcelas', vezes: 10, pagas: 3 }), i = d.itens[0];
  assert.equal(c.ocorrencia(i, '2027-01').parcela, 4);
  assert.equal(c.ocorrencia(i, '2027-07').parcela, 10);
  assert.equal(c.ocorrencia(i, '2027-08'), null);
  c.marcar(d, 1, '2027-01', '2027-01-09');
  const [p] = c.parcelados(d);
  assert.deepEqual([p.pagas, p.falta, p.ultimo, p.proxima.mes], [4, 60000, '2027-07', '2027-02']);
});
test('resumo soma o dízimo uma vez só, antes e depois de entregar', () => {
  const d = base({ tipo: 'entrada', valor: 200000, dizimo: true, feitos: { '2027-01': '2027-01-01' } },
    { tipo: 'entrada', valor: 150000, dizimo: true }, { valor: 191000 });
  let r = c.resumo(d, '2027-01');
  assert.deepEqual([r.receber, r.recebeu, r.pagar, r.pagou, r.sobra], [350000, 200000, 226000, 0, 124000]);
  assert.deepEqual(r.dizimo, { total: 35000, agora: 20000, entregue: 0, falta: 35000, faltaAgora: 20000 });
  d.itens.push({ id: 9, tipo: 'dizimo', nome: 'Dízimo', valor: 20000, data: '2027-01-03', repete: 'nao', feitos: { '2027-01': '2027-01-03' } });
  r = c.resumo(d, '2027-01');
  assert.deepEqual([r.pagar, r.pagou, r.sobra, r.dizimo.falta, r.dizimo.faltaAgora], [226000, 20000, 124000, 15000, 0]);
});
test('dízimo entregue a mais entra como saída', () => {
  const d = base({ tipo: 'entrada', valor: 100000, dizimo: true }, { tipo: 'dizimo', valor: 15000 });
  assert.equal(c.resumo(d, '2027-01').sobra, 85000);
});
test('entrada sem dízimo marcado não conta', () =>
  assert.equal(c.resumo(base({ tipo: 'entrada', valor: 100000, dizimo: false }), '2027-01').dizimo.total, 0));
test('atrasados pega meses anteriores e some quando paga', () => {
  const d = base({ data: '2026-11-05', repete: 'mes', feitos: { '2026-11': '2026-11-05' } });
  assert.deepEqual(c.atrasados(d, '2027-01-06').map(o => o.mes), ['2026-12', '2027-01']);
  assert.deepEqual(c.atrasados(d, '2027-01-05').map(o => o.mes), ['2026-12'], 'no dia ainda não está atrasada');
  c.marcar(d, 1, '2026-12', '2027-01-06');
  assert.deepEqual(c.atrasados(d, '2027-01-06').map(o => o.mes), ['2027-01']);
});
test('avisos: véspera e dia, sem repetir o que já foi pago', () => {
  const d = base({ nome: 'Luz', data: '2027-01-25', repete: 'mes' });
  assert.deepEqual(c.avisos(d, '2027-01-02').map(a => [a.quando, a.texto]),
    [['2027-01-24', 'Luz vence amanhã'], ['2027-01-25', 'Luz vence hoje']]);
  c.marcar(d, 1, '2027-01', '2027-01-02');
  assert.equal(c.avisos(d, '2027-01-02').length, 0);
  assert.equal(c.avisos(d, '2027-02-20').length, 2, 'volta no mês seguinte');
});
test('aviso próprio da conta vale mais que o padrão, e véspera cruza o mês', () => {
  const d = base({ data: '2027-02-01', aviso: { dia: false, vespera: true } });
  assert.deepEqual(c.avisos(d, '2027-01-10').map(a => a.quando), ['2027-01-31']);
  d.itens[0].aviso = { dia: false, vespera: false };
  assert.equal(c.avisos(d, '2027-01-10').length, 0);
});
test('mudar só este mês não mexe nos outros', () => {
  const d = base({ repete: 'mes' });
  c.mudarSoEste(d, 1, '2027-02', { valor: 12000, data: '2027-02-12' });
  assert.equal(c.ocorrencia(d.itens[0], '2027-02').valor, 12000);
  assert.equal(c.ocorrencia(d.itens[0], '2027-02').data, '2027-02-12');
  assert.equal(c.ocorrencia(d.itens[0], '2027-03').valor, 10000);
});
test('mudar daqui pra frente preserva o passado', () => {
  const d = base({ repete: 'mes', feitos: { '2027-01': '2027-01-10', '2027-03': '2027-03-10' } });
  c.mudarDaqui(d, 1, '2027-03', { valor: 20000, data: '2027-03-15' });
  const v = m => c.doMes(d, m).map(o => [o.valor, o.data, Boolean(o.feito)]);
  assert.deepEqual(v('2027-01'), [[10000, '2027-01-10', true]]);
  assert.deepEqual(v('2027-02'), [[10000, '2027-02-10', false]]);
  assert.deepEqual(v('2027-03'), [[20000, '2027-03-15', true]]);
  assert.deepEqual(v('2027-04'), [[20000, '2027-04-15', false]]);
});
test('apagar: só este, daqui pra frente e tudo', () => {
  const novo = () => base({ repete: 'mes' });
  let d = novo(); c.apagar(d, 1, '2027-02', 'este');
  assert.deepEqual(['2027-01', '2027-02', '2027-03'].map(m => c.doMes(d, m).length), [1, 0, 1]);
  d = novo(); c.apagar(d, 1, '2027-02', 'daqui');
  assert.deepEqual(['2027-01', '2027-02', '2027-03'].map(m => c.doMes(d, m).length), [1, 0, 0]);
  d = novo(); c.apagar(d, 1, '2027-02', 'tudo'); assert.equal(d.itens.length, 0);
});
test('planilha: totais, separador e nome que parece fórmula', () => {
  const t = c.planilha(c.resumo(base({ nome: '=1+1' }, { tipo: 'entrada', valor: 123456, dizimo: true }), '2027-01'));
  assert.match(t, /"'=1\+1"/);
  assert.match(t, /;Total;;1234,56;223,46;/);
  assert.match(t, /Dízimo que falta entregar/);
});
