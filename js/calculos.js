// As contas do mês e do simulador. Tudo em centavos.
import { hoje, mesAtual } from './formato.js';
import { ALUGUEL, CARTAO, DIVIDAS } from './modelo.js';

const soma = (lista, f) => lista.reduce((total, item) => total + f(item), 0);

/**
 * Diz se um gasto é o pagamento de uma fatura cujas compras já foram importadas.
 * Cada banco é olhado separado: ter as compras do Inter não esconde o pagamento do Nubank.
 */
function pagamentoRepetido(compras) {
  const bancos = new Set(compras.map(t => t.banco ?? ''));
  return t => {
    const banco = t.paga ?? t.banco ?? '';
    return t.conta === 'conta' && t.categoria === CARTAO && (bancos.has(banco) || (!banco && bancos.size > 0));
  };
}

/** Dia em que vence a fatura de um banco. */
export const diaVencimento = (dados, banco) => dados.config.vencimentos?.[banco] ?? dados.config.vencimento;

/**
 * Soma o mês sem contar o cartão duas vezes.
 *
 * O cartão aparece em dois lugares: nas compras da fatura e no pagamento da fatura (extrato da
 * conta). Se as compras do mês foram importadas, elas contam em suas categorias e o pagamento é
 * ignorado. Se não foram, o pagamento conta inteiro na categoria Cartão.
 */
export function resumoMes(dados, mes) {
  const categorias = Object.fromEntries(dados.categorias.map(c => [c.nome, c]));
  const doMes = dados.transacoes.filter(t => t.competencia === mes);
  const comprasCartao = doMes.filter(t => t.conta === 'cartao' && categorias[t.categoria].tipo === 'despesa');

  const repetido = pagamentoRepetido(comprasCartao);

  const totais = {};
  let entradas = 0, faturaIgnorada = 0;
  for (const t of doMes) {
    const { tipo } = categorias[t.categoria];
    if (tipo === 'renda') entradas += t.valor;
    if (tipo !== 'despesa') continue;
    if (repetido(t)) faturaIgnorada -= t.valor;
    else totais[t.categoria] = (totais[t.categoria] ?? 0) - t.valor; // estornos abatem o gasto
  }
  const porCategoria = Object.entries(totais)
    .map(([nome, total]) => ({ nome, total, fixa: categorias[nome].fixa, limite: categorias[nome].limite }))
    .sort((a, b) => b.total - a.total);
  const fixo = soma(porCategoria.filter(c => c.fixa), c => c.total);
  const total = soma(porCategoria, c => c.total);
  const { renda } = dados.config;
  return { mes, renda, entradas, porCategoria, fixo, variavel: total - fixo, total,
    sobra: renda - total, faturaIgnorada, comprasCartao: -soma(comprasCartao, t => t.valor) };
}

/** Categorias acima do limite ou que já usaram 80% dele, da pior para a melhor. */
export const alertas = resumo => resumo.porCategoria
  .filter(c => c.limite && c.total >= c.limite * 0.8)
  .map(c => ({ ...c, estourou: c.total > c.limite }))
  .sort((a, b) => (a.limite - a.total) - (b.limite - b.total));

/**
 * Divide R$ 1,00 da renda em 100 centavos: gastos fixos, variáveis e o que sobra.
 * Devolve [{nome, grupo, centavos}] somando sempre 100. Se o gasto passou da renda, os 100
 * centavos representam o gasto total.
 */
export function cadaReal(resumo) {
  const gastos = resumo.porCategoria.filter(c => c.total > 0);
  const partes = [
    ...gastos.filter(c => c.fixa).map(c => ({ nome: c.nome, grupo: 'fixo', valor: c.total })),
    ...gastos.filter(c => !c.fixa).map(c => ({ nome: c.nome, grupo: 'variavel', valor: c.total })),
  ];
  const gasto = soma(partes, p => p.valor);
  if (resumo.renda > gasto) partes.push({ nome: 'Sobra', grupo: 'sobra', valor: resumo.renda - gasto });
  const base = soma(partes, p => p.valor);
  if (!base) return [];
  for (const p of partes) p.centavos = Math.floor(100 * p.valor / base);
  // Os centavos que faltam vão para quem ficou com a maior fração cortada.
  const resto = p => (100 * p.valor / base) % 1;
  let faltam = 100 - soma(partes, p => p.centavos);
  for (const p of [...partes].sort((a, b) => resto(b) - resto(a))) if (faltam-- > 0) p.centavos++;
  return partes;
}

/** Quantos dias tem o mês 'AAAA-MM'. */
export function diasDoMes(mes) {
  const [ano, m] = mes.split('-').map(Number);
  return new Date(ano, m, 0).getDate();
}

/** Data de um dia no mês. Dia 31 em fevereiro vira 28. */
export const dataNoMes = (mes, dia) => `${mes}-${String(Math.min(dia, diasDoMes(mes))).padStart(2, '0')}`;

export const dividasAtivas = dados => dados.dividas.filter(d => d.pagas < d.total);
export const saldoDivida = d => d.parcela * (d.total - d.pagas);

/**
 * Contas fixas e parcelas do mês, com a situação: 'Paga', 'A vencer' ou 'Atrasada'.
 *
 * Uma conta é considerada paga quando existe um gasto na categoria dela no mês. Se duas contas
 * dividem a categoria, são necessários dois gastos (a de vencimento menor primeiro).
 */
export function compromissos(dados, mes, dia = hoje()) {
  const itens = dados.contas.map(({ nome, categoria, valor, dia }) => ({ nome, categoria, valor, dia }));
  const ativas = dividasAtivas(dados);
  for (const d of ativas.filter(d => !d.noCartao)) {
    itens.push({ nome: d.nome, categoria: DIVIDAS, valor: d.parcela, dia: d.dia });
  }

  const saidas = dados.transacoes.filter(t => t.competencia === mes && t.valor < 0);
  const pagamentos = {};
  for (const t of saidas) pagamentos[t.categoria] = (pagamentos[t.categoria] ?? 0) + 1;

  const noCartao = soma(ativas.filter(d => d.noCartao), d => d.parcela);
  if (noCartao) {
    itens.push({ nome: 'Parcelas no cartão', categoria: CARTAO, valor: noCartao, dia: dados.config.vencimento });
    // As parcelas vêm dentro da fatura: se ela já foi importada, não somar de novo.
    pagamentos[CARTAO] = saidas.some(t => t.conta === 'cartao' || t.categoria === CARTAO) ? 1 : 0;
  }

  return itens.sort((a, b) => a.dia - b.dia).map(item => {
    if (pagamentos[item.categoria] > 0) {
      pagamentos[item.categoria]--;
      return { ...item, situacao: 'Paga' };
    }
    const vence = dataNoMes(mes, item.dia);
    return { ...item, vence, situacao: vence < dia ? 'Atrasada' : 'A vencer' };
  });
}

export const aindaAPagar = itens => soma(itens.filter(i => i.situacao !== 'Paga'), i => i.valor);

/**
 * O mês dia a dia: [{data, gasto, entrada, itens, contas, sobra}].
 *
 * As compras do cartão aparecem juntas no dia em que a fatura é paga (ou vence), porque é quando
 * o dinheiro sai. Assim a soma dos dias é igual ao gasto total do mês.
 * sobra: o que resta da renda no fim daquele dia. De hoje em diante ela também desconta as contas
 * que ainda faltam pagar; as atrasadas contam a partir de hoje.
 */
export function calendario(dados, mes, hojeData = hoje()) {
  const resumo = resumoMes(dados, mes);
  const tipos = Object.fromEntries(dados.categorias.map(c => [c.nome, c.tipo]));
  const dias = Array.from({ length: diasDoMes(mes) }, (_, i) =>
    ({ data: dataNoMes(mes, i + 1), gasto: 0, entrada: 0, itens: [], contas: [] }));
  const noDia = data => dias[Number(data.slice(8)) - 1];

  const doMes = dados.transacoes.filter(t => t.competencia === mes);
  const compras = doMes.filter(t => t.conta === 'cartao' && tipos[t.categoria] === 'despesa');
  const pagamentos = doMes.filter(pagamentoRepetido(compras));

  for (const t of doMes) {
    if (t.conta === 'cartao' || pagamentos.includes(t)) continue;
    const dia = noDia(t.data);
    dia.itens.push(t);
    if (tipos[t.categoria] === 'renda') dia.entrada += t.valor;
    if (tipos[t.categoria] === 'despesa') dia.gasto -= t.valor;
  }
  for (const banco of new Set(compras.map(t => t.banco ?? ''))) { // uma fatura por banco
    const daFatura = compras.filter(t => (t.banco ?? '') === banco);
    const total = -soma(daFatura, t => t.valor);
    const pagamento = pagamentos.find(t => t.valor < 0 && [banco, ''].includes(t.paga ?? t.banco ?? ''));
    const dia = noDia(pagamento?.data ?? dataNoMes(mes, diaVencimento(dados, banco)));
    dia.itens.push({ descricao: `Fatura do cartão ${banco}`.trim(), valor: -total, compras: daFatura });
    dia.gasto += total;
  }

  // Em mês encerrado não há o que prever.
  const pendentes = mes < hojeData.slice(0, 7) ? []
    : compromissos(dados, mes, hojeData).filter(c => c.situacao !== 'Paga');
  for (const c of pendentes) noDia(c.vence).contas.push(c);

  let gasto = 0;
  for (const dia of dias) {
    gasto += dia.gasto;
    const previsto = dia.data < hojeData ? 0
      : soma(pendentes.filter(c => c.vence <= dia.data), c => c.valor);
    dia.sobra = resumo.renda - gasto - previsto;
  }
  return dias;
}

/** Cor do dia no calendário, de 0 a 4, pelo tamanho do gasto em relação à renda. */
export function intensidade(gasto, renda) {
  if (gasto <= 0) return 0;
  const parte = renda > 0 ? gasto / renda : 1;
  return 1 + [0.02, 0.05, 0.15].filter(limite => parte >= limite).length;
}

/**
 * Monta um "mês típico" para o simulador: contas cadastradas + média dos gastos variáveis.
 * A média usa até 3 meses já encerrados. Sem nenhum, usa o mês atual.
 */
export function baseSimulacao(dados, atual = mesAtual()) {
  const comDados = [...new Set(dados.transacoes.map(t => t.competencia))].sort().reverse();
  let meses = comDados.filter(m => m < atual).slice(0, 3);
  if (!meses.length && comDados.includes(atual)) meses = [atual];
  const resumos = meses.map(m => resumoMes(dados, m));
  const media = nome => resumos.length
    ? Math.round(soma(resumos, r => r.porCategoria.find(c => c.nome === nome)?.total ?? 0) / resumos.length) : 0;

  // O valor cadastrado tem preferência; sem cadastro, vale a média do que foi gasto.
  const ativas = dividasAtivas(dados);
  const cadastrado = nome => soma(dados.contas.filter(c => c.categoria === nome), c => c.valor)
    + (nome === DIVIDAS ? soma(ativas.filter(d => !d.noCartao), d => d.parcela) : 0);
  const valorDe = nome => cadastrado(nome) || media(nome);

  const outras = dados.categorias.filter(c => c.tipo === 'despesa' && c.nome !== ALUGUEL);
  let variaveis = soma(outras.filter(c => !c.fixa), c => valorDe(c.nome));
  // Com histórico, as parcelas do cartão já estão na média; sem histórico, somamos aqui.
  if (!meses.length) variaveis += soma(ativas.filter(d => d.noCartao), d => d.parcela);
  return { renda: dados.config.renda, aluguel: valorDe(ALUGUEL), meses,
    outrasFixas: soma(outras.filter(c => c.fixa), c => valorDe(c.nome)), variaveis };
}

export const sobraComAluguel = (base, aluguel) =>
  base.renda - base.outrasFixas - base.variaveis - aluguel;
