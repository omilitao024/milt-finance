// Junta o que veio dos bancos com o que já está no app, sem duplicar.
//
// Cada transação do banco tem um identificador (idBanco). Na primeira vez ele não existe no app,
// então procuramos uma gravada com mesma conta, data e valor (importada de arquivo ou digitada) e
// passamos a usá-la, mantendo a categoria que você escolheu. Só o que sobra entra como novo.
import { dataNoMes, diaVencimento } from './calculos.js';
import { categorizar, reconhecerProprias } from './categorizador.js';
import { hoje, mesAtual, somarMeses } from './formato.js';
import { foiDigitada } from './importador.js';
import { TRANSFERENCIAS } from './modelo.js';
import { dataLocal, nomeBanco } from './pluggy.js';

export const mesInicial = () => somarMeses(mesAtual(), -3);

/** Mês em que vence a fatura de uma compra que o banco ainda não ligou a uma fatura. */
export function mesDaFatura(data, vencimento, fechamento = null) {
  for (let mes = data.slice(0, 7); ; mes = somarMeses(mes, 1)) {
    const vence = dataNoMes(mes, vencimento);
    // Sem o dia de fechamento, usamos 7 dias antes do vencimento, o mais comum.
    const fecha = fechamento
      ? dataNoMes(fechamento < vencimento ? mes : somarMeses(mes, -1), fechamento)
      : new Date(Date.parse(vence) - 7 * 86400 * 1000).toISOString().slice(0, 10);
    if (data < fecha) return mes;
  }
}

function descrever(t) {
  const c = t.creditCardMetadata, p = t.paymentData;
  let texto = (t.description || t.descriptionRaw || 'Sem descrição').replace(/\|/g, ' - ').replace(/\s+/g, ' ').trim();
  const outro = (t.type === 'DEBIT' ? p?.receiver : p?.payer)?.name;
  if (outro && !texto.toLowerCase().includes(outro.toLowerCase())) texto += ` - ${outro}`;
  if (c?.totalInstallments > 1 && !/parcela|\d\/\d/i.test(texto)) texto += ` (Parcela ${c.installmentNumber} de ${c.totalInstallments})`;
  return texto;
}

/** Transações de uma conta da Pluggy no formato do app. */
function converter(dados, conta, banco) {
  const cartao = conta.type === 'CREDIT';
  const faturas = Object.fromEntries(conta.faturas.map(f => [f.id, dataLocal(f.dueDate)]));
  const ultima = Object.values(faturas).sort().at(-1) ?? dataLocal(conta.creditData?.balanceDueDate);
  if (cartao && ultima) dados.config.vencimentos[banco] = Number(ultima.slice(8));
  const vencimento = diaVencimento(dados, banco);
  const fechamento = Number(dataLocal(conta.creditData?.balanceCloseDate)?.slice(8)) || null;

  return conta.transacoes.flatMap(t => {
    const data = dataLocal(t.date);
    const bruto = Math.round(100 * (t.amountInAccountCurrency ?? t.amount));
    // Pagamento agendado ainda não aconteceu; ele volta quando for feito.
    if (!data || !bruto || (!cartao && data > hoje())) return [];
    // No cartão, positivo é compra. Na conta, quem diz a direção é o tipo.
    const valor = cartao ? -bruto : Math.abs(bruto) * (t.type === 'DEBIT' ? -1 : 1);
    const parcelaFutura = t.creditCardMetadata?.installmentNumber > 1 && data > hoje();
    const competencia = !cartao || parcelaFutura ? data.slice(0, 7)
      : faturas[t.creditCardMetadata?.billId]?.slice(0, 7) ?? mesDaFatura(data, vencimento, fechamento);
    const [de, para] = [t.paymentData?.payer, t.paymentData?.receiver].map(p => p?.documentNumber?.value?.replace(/\D/g, ''));
    const propria = (de && de === para) || (cartao && valor > 0 && /^PAGAMENTO/.test(t.operationType ?? ''));
    return [{ idBanco: t.providerId ?? t.id, banco, conta: cartao ? 'cartao' : 'conta', data, competencia,
      descricao: descrever(t), valor, parcela: t.creditCardMetadata?.totalInstallments > 1, pendente: t.status === 'PENDING', ...(propria && { interna: TRANSFERENCIAS }) }];
  });
}

/** Aplica o resultado de buscar() aos dados. Devolve quantas entraram e quantas já estavam. */
export function juntar(dados, conexoes) {
  const contagem = { novas: 0, reconhecidas: 0 };
  const bancos = [], grupos = new Map(); // um banco pode ter dois cartões: são juntados de uma vez
  for (const { item, contas } of conexoes) {
    for (const conta of contas) {
      const tipo = conta.type === 'CREDIT' ? 'cartao' : 'conta';
      const banco = nomeBanco(item, conta, contas);
      const recebidas = converter(dados, conta, banco).filter(t => t.competencia >= dados.conexao.inicio);
      const grupo = grupos.get(`${banco}|${tipo}`) ?? { banco, tipo, recebidas: [] };
      grupo.recebidas.push(...recebidas);
      grupos.set(`${banco}|${tipo}`, grupo);
      bancos.push({ banco, tipo, saldo: Math.round(100 * (conta.balance ?? 0)),
        atualizado: item.lastUpdatedAt ?? null, problema: !['UPDATED', 'UPDATING'].includes(item.status) });
    }
  }
  for (const g of grupos.values()) juntarConta(dados, g.recebidas, g.tipo, g.banco, contagem);
  reconhecerProprias(dados);
  Object.assign(dados.conexao, { bancos, ultima: new Date().toISOString() });
  return contagem;
}

function juntarConta(dados, recebidas, tipo, banco, contagem) {
  if (!recebidas.length) return; // autorização vencida devolve lista vazia: não mexe em nada
  const ids = new Set(recebidas.map(t => t.idBanco));
  const daConta = dados.transacoes.filter(t => t.conta === tipo && (t.banco === banco || !t.banco));
  const porId = new Map(daConta.filter(t => t.idBanco).map(t => [t.idBanco, t]));
  // Gravadas que este banco não reconhece pelo identificador: podem ser a mesma transação.
  const soltas = daConta.filter(t => !ids.has(t.idBanco));

  for (const { parcela, ...nova } of recebidas) {
    let t = porId.get(nova.idBanco);
    if (!t) {
      let i = soltas.findIndex(s => s.data === nova.data && s.valor === nova.valor);
      // No arquivo da fatura, a parcela pode ter a data da compra, e no banco a data da fatura.
      if (i < 0 && parcela) i = soltas.findIndex(s => !s.idBanco && s.competencia === nova.competencia && s.valor === nova.valor);
      if (i >= 0) {
        [t] = soltas.splice(i, 1);
        contagem.reconhecidas++;
        if (foiDigitada(dados, t)) { // agora pertence ao banco, não pode mais ser apagada à mão
          dados.lotes = dados.lotes.filter(l => l.id !== t.lote);
          t.lote = 0;
        }
      }
    }
    if (t) {
      // O banco pode corrigir data, valor e fatura. Descrição e categoria ficam como estavam.
      const { idBanco, data, competencia, valor, pendente, interna } = nova;
      Object.assign(t, { idBanco, banco, data, competencia, valor, pendente }, interna && { interna });
      if (interna && !t.manual) t.categoria = interna;
    } else {
      t = { chave: `of|${banco}|${tipo}|${nova.idBanco}`, lote: 0, manual: false, ...nova };
      t.categoria = categorizar(dados, t);
      dados.transacoes.push(t);
      contagem.novas++;
    }
  }
  // Uma compra pendente que sumiu do banco foi cancelada ou voltou com outros dados.
  const sumiram = new Set(soltas.filter(t => t.idBanco && t.pendente));
  dados.transacoes = dados.transacoes.filter(t => !sumiram.has(t));
}

export const resumoDaSincronizacao = ({ novas, reconhecidas }) =>
  `${novas} ${novas === 1 ? 'transação nova' : 'transações novas'}${reconhecidas ? `, ${reconhecidas} já estavam no app` : ''}.`;

export const saldoNosBancos = dados => (dados.conexao?.bancos ?? []).filter(b => b.tipo === 'conta');
