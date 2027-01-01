// Formato dos dados e valores iniciais. Tudo que o app sabe cabe neste objeto,
// que é criptografado inteiro antes de ir para a memória do celular (ver cofre.js).

// Categorias que o código usa pelo nome. Não podem ser apagadas.
export const ALUGUEL = 'Aluguel', CARTAO = 'Cartão', DIVIDAS = 'Dívidas', OUTROS = 'Outros',
  RENDA = 'Renda', TRANSFERENCIAS = 'Transferências';
export const ESSENCIAIS = [ALUGUEL, CARTAO, DIVIDAS, OUTROS, RENDA, TRANSFERENCIAS];

// Ponto de partida das regras; tudo pode ser mudado em Ajustes.
const REGRAS = {
  Mercado: 'supermerc*, mercado, mercadinho, atacad*, assai, carrefour, hortifruti, padaria, '
    + 'panificadora, acougue, sacolao, pao de acucar',
  [ALUGUEL]: 'aluguel, imobiliaria, quintoandar, quinto andar',
  Energia: 'enel, cemig, cpfl, light, copel, celesc, coelba, cosern, elektro, energisa, '
    + 'equatorial, neoenergia, edp, energia',
  'Água': 'sabesp, copasa, cedae, sanepar, embasa, caesb, saneago, corsan, cagece, compesa, saneamento',
  'Gás': 'comgas, naturgy, ultragaz, liquigas, supergasbras, gas',
  Internet: 'internet, vivo fibra, oi fibra, claro net, net servicos, brisanet',
  Celular: 'vivo, claro, tim, recarga',
  Transporte: 'uber, 99app, 99pop, 99 tecnologia, cabify, metro, sptrans, bilhete unico, onibus, '
    + 'estacionamento, sem parar, posto, auto posto, combustivel',
  [CARTAO]: 'fatura cartao, fatura do cartao, pagamento fatura, pagamento de fatura, anuidade',
  [DIVIDAS]: 'emprestimo, financiamento',
  Lazer: 'netflix, spotify, ifood, uber eats, cinema, cinemark, steam, prime video, disney*, '
    + 'restaurante, lanchonete, bar',
  [OUTROS]: 'mercado livre, mercadolivre, mercado pago',
  [RENDA]: 'salario',
  [TRANSFERENCIAS]: 'aplicacao, resgate, porquinho, cdb, tesouro direto',
};

export function novosDados() {
  const despesa = (nome, fixa) => ({ nome, tipo: 'despesa', fixa, limite: null });
  return {
    versao: 1,
    // renda em centavos; dia em que a fatura vence (e o de cada banco, quando conhecido);
    // data da última cópia de segurança
    config: { renda: 200000, vencimento: 10, vencimentos: {}, ultimaCopia: null },
    // tipo: 'despesa' entra nos gastos; 'renda' são entradas; 'ignorar' é dinheiro que só
    // mudou de lugar (investimento, conta sua). limite: centavos por mês, ou null.
    categorias: [
      despesa('Mercado', false), despesa(ALUGUEL, true), despesa('Energia', true),
      despesa('Água', true), despesa('Gás', true), despesa('Internet', true),
      despesa('Celular', true), despesa('Transporte', false), despesa(CARTAO, false),
      despesa(DIVIDAS, true), despesa('Lazer', false), despesa(OUTROS, false),
      { nome: RENDA, tipo: 'renda', fixa: false, limite: null },
      { nome: TRANSFERENCIAS, tipo: 'ignorar', fixa: false, limite: null },
    ],
    regras: Object.entries(REGRAS).flatMap(([categoria, textos]) =>
      textos.split(', ').map(texto => ({ texto, categoria }))),
    lotes: [],       // {id, data, origem}: cada importação, para poder desfazer
    // {chave, lote, banco, conta, data, competencia, descricao, valor, categoria, manual}
    // vindas do banco: idBanco, pendente. Entre contas suas: interna (categoria), par, paga.
    transacoes: [],
    contas: [],      // {id, nome, categoria, valor, dia}: contas fixas do mês
    dividas: [],     // {id, nome, noCartao, parcela, total, pagas, dia}
    conexao: null,   // {clientId, clientSecret, itens, inicio, ultima, bancos}: ver pluggy.js
  };
}

/** Completa dados gravados por versões antigas, que só conheciam o Inter. */
export function atualizarDados(dados) {
  dados.config.vencimentos ??= {};
  dados.conexao ??= null;
  for (const t of dados.transacoes) {
    if (t.banco !== undefined) continue;
    const origem = dados.lotes.find(l => l.id === t.lote)?.origem ?? '';
    t.banco = origem === 'Digitado' ? '' : /nubank|^nu_/i.test(origem) ? 'Nubank' : 'Inter';
  }
  return dados;
}

/** Confere se um objeto tem o formato esperado (ao restaurar uma cópia). */
export function dadosValidos(d) {
  return d?.versao === 1 && typeof d.config?.renda === 'number'
    && ['categorias', 'regras', 'lotes', 'transacoes', 'contas', 'dividas']
      .every(nome => Array.isArray(d[nome]));
}
