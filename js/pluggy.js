// Conversa com a Pluggy, empresa que lê suas contas pelo Open Finance com a sua autorização.
//
// Você conecta os bancos no site dela (passport.pluggy.ai), que é quem fala com o Inter e o Nubank.
// A senha do banco nunca passa por aqui. O app guarda no cofre criptografado só as chaves de
// LEITURA que o Passport gera, e com elas busca as transações. Nenhuma chamada daqui move dinheiro.
import { lerData } from './formato.js';

const API = 'https://api.pluggy.ai';

/** Erro com mensagem pronta para mostrar na tela. */
export class FalhaConexao extends Error {}

async function pedir(caminho, opcoes, oQue) {
  let resposta;
  try { resposta = await fetch(`${API}/${caminho}`, opcoes); }
  catch { throw new FalhaConexao('Sem conexão com a Pluggy. Verifique a internet.'); }
  if (resposta.ok) return resposta.json();
  if (resposta.status === 429) throw new FalhaConexao('Muitas atualizações seguidas. Tente daqui a pouco.');
  if (caminho === 'auth') throw new FalhaConexao(resposta.status < 500
    ? 'Client ID ou Client Secret incorretos.' : 'A Pluggy está fora do ar. Tente mais tarde.');
  throw new FalhaConexao([400, 403, 404].includes(resposta.status)
    ? `Não consegui ler ${oQue}. Confira no Passport se ela está liberada em Acesso via API.`
    : 'A Pluggy não respondeu direito. Tente mais tarde.');
}

/**
 * Busca tudo de cada conexão: [{item, contas: [{...conta, faturas, transacoes}]}].
 * inicio: primeiro mês que interessa, 'AAAA-MM'.
 */
export async function buscar({ clientId, clientSecret, itens }, inicio) {
  const { apiKey } = await pedir('auth', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientId, clientSecret }) });
  const ler = (caminho, parametros, oQue) => pedir(
    `${caminho}${parametros ? `?${new URLSearchParams(parametros)}` : ''}`, { headers: { 'X-API-KEY': apiKey } }, oQue);

  const conexoes = [];
  for (const id of itens) {
    const nome = `a conexão ${id.slice(0, 8)}`;
    const item = await ler(`items/${id}`, null, nome);
    const contas = [];
    for (const conta of (await ler('accounts', { itemId: id }, nome)).results) {
      const cartao = conta.type === 'CREDIT';
      // Uma parcela pode ter a data da compra original, então no cartão lemos tudo o que houver.
      const filtro = { accountId: conta.id, ...(cartao ? {} : { dateFrom: `${inicio}-01` }) };
      const transacoes = [];
      let depois = null;
      do { // vêm em páginas de 500
        const pagina = await ler('v2/transactions', { ...filtro, ...(depois && { after: depois }) }, nome);
        transacoes.push(...pagina.results);
        depois = pagina.next ? new URL(pagina.next, API).searchParams.get('after') : null;
      } while (depois);
      // Nem todo banco informa as faturas; sem elas o mês é calculado pelo vencimento.
      const faturas = cartao ? (await ler('bills', { accountId: conta.id }, nome).catch(() => ({ results: [] }))).results : [];
      contas.push({ ...conta, faturas, transacoes });
    }
    conexoes.push({ item, contas });
  }
  return conexoes;
}

/** As datas vêm no horário de Londres. Meia-noite exata é uma data sem hora: não converte. */
export function dataLocal(iso) {
  if (!iso) return null;
  if (/T00:00:00(\.0+)?Z$/.test(iso) || !iso.includes('T')) return lerData(iso);
  return new Date(new Date(iso).getTime() - 3 * 3600 * 1000).toISOString().slice(0, 10); // Brasília
}

/** 'Inter', 'Nubank' ou o nome que a Pluggy informar. O cartão é do mesmo banco da conta ao lado. */
export function nomeBanco(item, conta, irmas = []) {
  const nomes = [conta, ...irmas].map(c => reconhecerBanco(item, c));
  return nomes.find(Boolean) ?? item.connector?.name ?? 'Banco';
}

function reconhecerBanco(item, conta) {
  const numero = conta.bankData?.transferNumber ?? '';
  if (/^0?77\b/.test(numero)) return 'Inter';
  if (/^0?260\b/.test(numero)) return 'Nubank';
  for (const nome of [item.connector?.name, conta.marketingName, conta.name]) {
    if (/\binter\b/i.test(nome ?? '')) return 'Inter';
    if (/nubank|\bnu\b/i.test(nome ?? '')) return 'Nubank';
  }
  return null;
}
