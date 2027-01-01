// Todas as contas do Jence. Nada aqui mexe na tela, para poder ser testado.
//
// Um item é uma coisa que ela anotou: {id, tipo, nome, cat, valor, data, repete, vezes, pagas,
// dizimo, aviso, feitos, ajustes, fim}
//   tipo     'saida' | 'entrada' | 'dizimo' | 'oferta'
//   data     quando vence, cai ou aconteceu; se repete, é a primeira vez
//   repete   'nao' | 'mes' | 'parcelas'
//   vezes    total de parcelas; pagas: quantas já tinham sido pagas antes de anotar
//   feitos   {'2027-01': '2027-01-05'}: em que dia pagou ou recebeu a vez de cada mês
//   ajustes  {'2027-01': {valor, data} ou {pular: true}}: o que é diferente só naquele mês
//   fim      último mês em que repete, ou null
// A vez de um item em um mês é chamada de ocorrência.
import { diaPorExtenso, somarDias, somarMeses } from './formato.js';

const soma = (lista, f = o => o.valor) => lista.reduce((s, x) => s + f(x), 0);
const diferenca = (de, ate) => (ate.slice(0, 4) - de.slice(0, 4)) * 12 + (ate.slice(5) - de.slice(5));

export function diasDoMes(mes) {
  const [ano, m] = mes.split('-').map(Number);
  return new Date(ano, m, 0).getDate();
}
/** Data de um dia no mês. Dia 31 em fevereiro vira 28. */
export const dataNoMes = (mes, dia) => `${mes}-${String(Math.min(dia, diasDoMes(mes))).padStart(2, '0')}`;

export function ocorrencia(item, mes) {
  const n = diferenca(item.data.slice(0, 7), mes);
  if (n < 0 || (item.fim && mes > item.fim)) return null;
  if (item.repete === 'nao' && n > 0) return null;
  if (item.repete === 'parcelas' && n >= item.vezes - item.pagas) return null;
  const ajuste = item.ajustes?.[mes];
  if (ajuste?.pular) return null;
  return {
    id: item.id, mes, tipo: item.tipo, nome: item.nome, cat: item.cat, repete: item.repete,
    dizimo: Boolean(item.dizimo), aviso: item.aviso ?? null,
    valor: ajuste?.valor ?? item.valor, data: ajuste?.data ?? dataNoMes(mes, Number(item.data.slice(8))),
    feito: item.feitos?.[mes] ?? null,
    parcela: item.repete === 'parcelas' ? item.pagas + n + 1 : null, vezes: item.vezes ?? null,
  };
}

export const doMes = (dados, mes) => dados.itens.map(i => ocorrencia(i, mes)).filter(Boolean)
  .sort((a, b) => a.data.localeCompare(b.data) || a.id - b.id);

/** Dízimo do mês: quanto separar do que já caiu, do mês todo, quanto entregou e quanto falta. */
export function dizimoDoMes(dados, mes, lista = doMes(dados, mes)) {
  const parte = itens => Math.round(soma(itens) * dados.config.dizimo / 100);
  const contam = lista.filter(o => o.tipo === 'entrada' && o.dizimo);
  const total = parte(contam), agora = parte(contam.filter(o => o.feito));
  const entregue = soma(lista.filter(o => o.tipo === 'dizimo'));
  return { total, agora, entregue, falta: Math.max(0, total - entregue), faltaAgora: Math.max(0, agora - entregue) };
}

/** Quanto vai receber, quanto vai pagar (dízimo e ofertas incluídos) e quanto vai sobrar. */
export function resumo(dados, mes) {
  const lista = doMes(dados, mes);
  const de = (...tipos) => lista.filter(o => tipos.includes(o.tipo));
  const dizimo = dizimoDoMes(dados, mes, lista);
  const receber = soma(de('entrada')), recebeu = soma(de('entrada').filter(o => o.feito));
  const pagar = soma(de('saida', 'oferta')) + Math.max(dizimo.total, dizimo.entregue);
  const pagou = soma(de('saida', 'oferta').filter(o => o.feito)) + dizimo.entregue;
  return { mes, lista, dizimo, receber, recebeu, pagar, pagou, sobra: receber - pagar,
    ofertas: soma(de('oferta')) };
}

/** O que passou do dia e continua em aberto, de qualquer mês até hoje. */
export function atrasados(dados, hoje) {
  const saida = [];
  for (const item of dados.itens) {
    for (let m = item.data.slice(0, 7); m <= hoje.slice(0, 7); m = somarMeses(m, 1)) {
      const o = ocorrencia(item, m);
      if (o && !o.feito && o.data < hoje) saida.push(o);
      if (item.repete === 'nao') break;
    }
  }
  return saida.sort((a, b) => a.data.localeCompare(b.data));
}

/** O que mostrar no início: primeiro o atrasado, depois o que vem pela frente. */
export function proximos(dados, hoje) {
  const mes = hoje.slice(0, 7);
  const aFrente = [mes, somarMeses(mes, 1)].flatMap(m => doMes(dados, m))
    .filter(o => !o.feito && o.data >= hoje && o.data <= somarDias(hoje, 31));
  return [...atrasados(dados, hoje), ...aFrente];
}

/** Compras parceladas, com quanto já foi e quanto falta. */
export const parcelados = dados => dados.itens.filter(i => i.repete === 'parcelas').map(i => {
  const primeiro = i.data.slice(0, 7), n = i.vezes - i.pagas;
  const vezes = Array.from({ length: n }, (_, k) => ocorrencia(i, somarMeses(primeiro, k))).filter(Boolean);
  return { id: i.id, nome: i.nome, valor: i.valor, vezes: i.vezes, pagas: i.pagas + vezes.filter(o => o.feito).length,
    falta: soma(vezes.filter(o => !o.feito)), ultimo: somarMeses(primeiro, n - 1),
    proxima: vezes.find(o => !o.feito) ?? null };
}).sort((a, b) => b.falta - a.falta);

/** Avisos dos próximos dias: [{quando: 'AAAA-MM-DD', hora, texto, id, mes}]. Só de contas a pagar. */
export function avisos(dados, hoje, dias = 31) {
  const ate = somarDias(hoje, dias), padrao = dados.config.aviso, mes = hoje.slice(0, 7);
  return [mes, somarMeses(mes, 1), somarMeses(mes, 2)].flatMap(m => doMes(dados, m))
    .filter(o => o.tipo === 'saida' && !o.feito).flatMap(o => {
      const regra = o.aviso ?? padrao;
      return [regra.vespera && { quando: somarDias(o.data, -1), texto: 'vence amanhã' },
        regra.dia && { quando: o.data, texto: 'vence hoje' }].filter(Boolean)
        .map(a => ({ ...a, texto: `${o.nome} ${a.texto}`, valor: o.valor, hora: padrao.hora, id: o.id, mes: o.mes }));
    }).filter(a => a.quando >= hoje && a.quando <= ate)
    .sort((a, b) => a.quando.localeCompare(b.quando) || a.id - b.id);
}

/** Saídas do mês por categoria, da maior para a menor. */
export function porCategoria(lista) {
  const total = {};
  for (const o of lista) if (o.tipo !== 'entrada') {
    const nome = o.tipo === 'saida' ? o.cat : 'Dízimo e ofertas';
    total[nome] = (total[nome] ?? 0) + o.valor;
  }
  return Object.entries(total).map(([nome, valor]) => ({ nome, valor })).sort((a, b) => b.valor - a.valor);
}

// --- Mudanças --------------------------------------------------------------------------

export const proximoId = dados => Math.max(0, ...dados.itens.map(i => i.id)) + 1;
const achar = (dados, id) => dados.itens.find(i => i.id === id);

export function marcar(dados, id, mes, dia) {
  const item = achar(dados, id);
  item.feitos ??= {};
  if (dia) item.feitos[mes] = dia; else delete item.feitos[mes];
}

/** Muda só a vez de um mês. */
export function mudarSoEste(dados, id, mes, { valor, data }) {
  const item = achar(dados, id);
  item.ajustes = { ...item.ajustes, [mes]: { valor, data } };
}

/** Muda de um mês em diante: o passado fica como estava, em um item que termina no mês anterior. */
export function mudarDaqui(dados, id, mes, campos) {
  const item = achar(dados, id);
  if (item.repete !== 'mes' || mes === item.data.slice(0, 7)) { Object.assign(item, campos); return item; }
  const corte = (obj, fica) => Object.fromEntries(Object.entries(obj ?? {}).filter(([m]) => fica(m)));
  const novo = { ...item, ...campos, id: proximoId(dados), feitos: corte(item.feitos, m => m >= mes),
    ajustes: corte(item.ajustes, m => m > mes) };
  item.fim = somarMeses(mes, -1);
  item.feitos = corte(item.feitos, m => m < mes);
  item.ajustes = corte(item.ajustes, m => m < mes);
  dados.itens.push(novo);
  return novo;
}

export function apagar(dados, id, mes, quanto) {
  const item = achar(dados, id);
  if (quanto === 'este') { item.ajustes = { ...item.ajustes, [mes]: { pular: true } }; delete item.feitos?.[mes]; }
  else if (quanto === 'daqui' && mes > item.data.slice(0, 7)) item.fim = somarMeses(mes, -1);
  else dados.itens = dados.itens.filter(i => i !== item);
}

// --- Planilha --------------------------------------------------------------------------

/** Texto CSV que o Excel e o Numbers brasileiros abrem direto em colunas. */
export function planilha(r) {
  const n = c => (c / 100).toFixed(2).replace('.', ',');
  // Um nome que começa com = + - @ viraria fórmula no Excel.
  const t = s => `"${String(s).replace(/^([=+\-@\t])/, "'$1").replaceAll('"', '""')}"`;
  const linhas = r.lista.map(o => [o.data.split('-').reverse().join('/'),
    t(o.nome + (o.parcela ? ` (${o.parcela} de ${o.vezes})` : '')), t(o.cat ?? ''),
    o.tipo === 'entrada' ? n(o.valor) : '', o.tipo === 'entrada' ? '' : n(o.valor),
    o.feito ? 'Sim' : 'Não']);
  if (r.dizimo.falta) linhas.push(['', t('Dízimo que falta entregar'), t('Dízimo'), '', n(r.dizimo.falta), 'Não']);
  return '\ufeff' + [['Data', 'O que é', 'Categoria', 'Entra', 'Sai', 'Feito'], ...linhas,
    ['', 'Total', '', n(r.receber), n(r.pagar), ''], ['', 'Vai sobrar', '', n(r.sobra), '', '']]
    .map(l => l.join(';')).join('\r\n');
}

export const quando = (data, hoje) => data === hoje ? 'hoje' : data === somarDias(hoje, 1) ? 'amanhã'
  : data === somarDias(hoje, -1) ? 'ontem' : data.slice(0, 7) === hoje.slice(0, 7) ? `dia ${Number(data.slice(8))}` : diaPorExtenso(data);
