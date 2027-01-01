// Conexão com os bancos pelo Open Finance, por meio da Pluggy (ver pluggy.js).
import { app } from '../app.js';
import { brl } from '../formato.js';
import { html } from '../html.js';
import { mesInicial } from '../sincronizador.js';

const PASSPORT = 'https://passport.pluggy.ai';
const ID = /[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi;
const lerIds = texto => [...new Set((texto.match(ID) ?? []).map(id => id.toLowerCase()))];

const quando = iso => iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'ainda não';
const abrirPassport = texto => html`<a class="botao" href="${PASSPORT}" target="_blank" rel="noopener noreferrer">${texto}</a>`;

const conectar = () => html`<h1>Conectar bancos</h1>
  <p>As transações do Inter e do Nubank chegam sozinhas, cerca de uma vez por dia, pelo Open Finance. É grátis para uso pessoal.</p>
  <section><h2>Antes, saiba</h2><ul class="pontos">
    <li>Quem lê suas contas é a <strong>Pluggy</strong>, com a sua autorização dada no app de cada banco. Seus dados passam por ela.</li>
    <li>O acesso é só de leitura. Ninguém consegue mover dinheiro por aqui.</li>
    <li>As chaves ficam criptografadas neste celular. Você pode cancelar quando quiser, no app do banco.</li></ul></section>
  <section><h2>1. Autorize os bancos</h2>
    <p>Crie sua conta no Pluggy Passport e conecte o Inter e o Nubank. Você confirma dentro do app de cada banco.</p>
    ${abrirPassport('Abrir o Pluggy Passport')}</section>
  <section><h2>2. Copie as chaves</h2>
    <p>No Passport, abra <strong>Acesso via API</strong>, ative e selecione as duas conexões. Copie o Client ID, o Client Secret e o itemId de cada banco.</p></section>
  <section><h2>3. Cole aqui</h2><form data-form="conectar">
    <label>Client ID<input name="clientId" autocomplete="off" autocapitalize="off" spellcheck="false" required></label>
    <label>Client Secret<input name="clientSecret" type="password" autocomplete="off" required></label>
    <label>itemId de cada banco<textarea name="itens" autocapitalize="off" spellcheck="false" placeholder="Um por linha" required></textarea></label>
    <p class="nota">Não mande essas chaves para ninguém, nem em conversas.</p>
    <button class="principal" type="submit">Conectar</button></form></section>`;

const conectados = ({ conexao }) => html`<h1>Bancos conectados</h1>
  <p class="nota">Última busca: ${quando(conexao.ultima)}. Ao abrir o app, ele busca novidades sozinho.</p>
  <ul class="lista">${conexao.bancos.map(b => html`<li><span><strong>${b.tipo === 'cartao' ? `Cartão ${b.banco}` : b.banco}</strong>
    <small class="${b.problema ? 'ruim' : ''}">${b.problema ? 'Precisa ser reconectado no Passport' : `Banco enviou dados em ${quando(b.atualizado)}`}</small></span>
    <span>${brl(b.saldo)}<small>${b.tipo === 'cartao' ? 'em aberto' : 'saldo'}</small></span></li>`)}</ul>
  <button class="principal" data-acao="sincronizar">Atualizar agora</button>
  <button data-acao="adicionar">Adicionar outra conexão</button>
  ${abrirPassport('Abrir o Pluggy Passport')}
  <button class="perigo" data-acao="desconectar">Desconectar</button>
  <p class="nota">Pix entre o Inter e o Nubank e pagamentos de fatura são reconhecidos e não contam como gasto. Se algum escapar, toque nele em Transações e escolha Transferências.</p>`;

/** Tenta a conexão nova; se falhar, volta para a anterior. */
async function tentar(nova) {
  const anterior = app.dados.conexao;
  app.dados.conexao = nova;
  app.avisar('Buscando suas transações...');
  try { await app.sincronizar(); }
  catch (erro) { app.dados.conexao = anterior; throw erro; }
}

export default {
  desenhar: ({ dados }) => dados.conexao ? conectados(dados) : conectar(),
  acoes: {
    async sincronizar() { app.avisar('Buscando...'); await app.sincronizar(); },
    adicionar: () => app.abrirFolha('Adicionar conexão', html`<form data-form="adicionar">
      <p>No Passport, libere a conexão em Acesso via API e copie o itemId dela.</p>
      <label>itemId<textarea name="itens" autocapitalize="off" spellcheck="false" required></textarea></label>
      <button class="principal" type="submit">Adicionar</button></form>`),
    desconectar: () => app.confirmar('Desconectar os bancos?',
      'As chaves saem deste celular e as transações que já chegaram ficam. Para cancelar a autorização de vez, remova também no Passport ou no app de cada banco.',
      'Desconectar', () => { app.dados.conexao = null; return app.salvar('Bancos desconectados.'); }),
  },
  formularios: {
    async conectar({ clientId, clientSecret, itens }) {
      const ids = lerIds(itens);
      if (!ids.length) throw new Error('Cole o itemId de cada banco, como aparece no Passport.');
      await tentar({ clientId: clientId.trim(), clientSecret: clientSecret.trim(), itens: ids, inicio: mesInicial(), bancos: [] });
      scrollTo(0, 0);
    },
    async adicionar({ itens }) {
      const ids = lerIds(itens);
      if (!ids.length) throw new Error('Cole o itemId como aparece no Passport.');
      const atual = app.dados.conexao;
      await tentar({ ...atual, itens: [...new Set([...atual.itens, ...ids])] });
      app.fecharFolha();
    },
  },
};
