// Conversões de dinheiro, datas e textos.
//
// Todo valor é guardado em CENTAVOS inteiros (R$ 12,34 -> 1234), para não ter erro de
// arredondamento. Saída de dinheiro é negativa; entrada é positiva.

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

function montarData(ano, mes, dia) {
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  const valida = d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
  return valida ? d.toISOString().slice(0, 10) : null;
}

/** '28/12/2026', '2026-12-28', '19 de Julho de 2025' ou '13 de jun. 2026' -> 'AAAA-MM-DD' */
export function lerData(texto) {
  const t = String(texto ?? '').trim();
  let m = t.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})(?!\d)/);
  if (m) return montarData(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return montarData(+m[1], +m[2], +m[3]);
  m = t.match(/(\d{1,2}) de ([a-zç]{3,})\.?(?: de)? (\d{4})/i);
  if (m) {
    const mes = MESES.findIndex(n => normalizar(n).startsWith(normalizar(m[2]).slice(0, 3)));
    return mes < 0 ? null : montarData(+m[3], mes + 1, +m[1]);
  }
  return null;
}

/** 'Pão de Açúcar*Loja 3' -> 'pao de acucar loja 3' (para comparar textos) */
export function normalizar(texto) {
  return String(texto ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim();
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
