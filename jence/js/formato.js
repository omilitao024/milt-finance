// Conversões de dinheiro, datas e textos.
//
// Todo valor é guardado em CENTAVOS inteiros (R$ 12,34 -> 1234), para não ter erro de
// arredondamento. O tipo do item diz se o dinheiro entra ou sai; o valor é sempre positivo.

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho',
  'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** 123456 -> 'R$ 1.234,56' */
export function brl(centavos) {
  const [reais, cents] = (Math.abs(centavos) / 100).toFixed(2).split('.');
  // \u00a0 é um espaço que não quebra a linha.
  return `${centavos < 0 ? '-' : ''}R$\u00a0${reais.replace(/\B(?=(\d{3})+$)/g, '.')},${cents}`;
}

/** 80000 -> '800,00' (para preencher campos) */
export const paraCampo = centavos => centavos ? brl(centavos).replace('R$\u00a0', '') : '';

/** '-1.234,56', 'R$ 10,00' ou '-10.50' -> centavos. null se não for um valor. */
export function lerValor(texto) {
  let t = String(texto ?? '').replace(/\u2212/g, '-').replace('R$', '').replace(/\s/g, '');
  if (!/^[+-]?[\d.,]*\d[\d.,]*$/.test(t)) return null;
  if (t.includes(',') && t.includes('.')) {
    // O último separador é o decimal; o outro é de milhar.
    t = t.lastIndexOf(',') > t.lastIndexOf('.')
      ? t.replaceAll('.', '').replace(',', '.') : t.replaceAll(',', '');
  } else if (t.includes(',')) {
    t = t.replace(',', '.');
  } else if (/^[+-]?\d{1,3}(\.\d{3})+$/.test(t)) {
    t = t.replaceAll('.', ''); // '1.234' é mil duzentos e trinta e quatro
  }
  const numero = Number(t);
  return Number.isFinite(numero) ? Math.round(numero * 100) : null;
}

// --- Datas do aparelho e meses 'AAAA-MM' --------------------------------------

const dois = n => String(n).padStart(2, '0');

/** Dia de hoje no horário do celular, 'AAAA-MM-DD'. */
export function hoje() {
  const d = new Date();
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

export const mesAtual = () => hoje().slice(0, 7);

export function somarMeses(mes, quantos) {
  const [ano, m] = mes.split('-').map(Number);
  const total = ano * 12 + (m - 1) + quantos;
  return `${Math.floor(total / 12)}-${dois(total % 12 + 1)}`;
}

/** '2026-12' -> 'dezembro de 2026' */
export function nomeMes(mes) {
  const [ano, m] = mes.split('-');
  return `${MESES[m - 1]} de ${ano}`;
}

/** '2026-12-28' -> '28 de dezembro' */
export const diaPorExtenso = data => `${Number(data.slice(8))} de ${MESES[data.slice(5, 7) - 1]}`;

/** '2026-12-28' -> '28/12' */
export const diaMes = data => `${data.slice(8)}/${data.slice(5, 7)}`;
export const dataCompleta = data => `${diaMes(data)}/${data.slice(0, 4)}`;

/** 'janeiro' no ano atual; 'janeiro de 2026' em outro ano. */
export const mesCurto = (mes, atual = mesAtual()) =>
  mes.slice(0, 4) === atual.slice(0, 4) ? MESES[mes.slice(5) - 1] : nomeMes(mes);
export const inicial = t => t[0].toUpperCase() + t.slice(1);

export function somarDias(data, n) {
  const [a, m, d] = data.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}
