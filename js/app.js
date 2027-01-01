// Liga tudo: guarda o estado na memória, desenha a tela atual e encaminha os toques.
//
// Cada tela (pasta telas/) exporta um objeto com:
//   desenhar(app)   -> html da tela
//   acoes           -> funções chamadas por data-acao="nome" (toques)
//   formularios     -> funções chamadas por <form data-form="nome"> (recebem os campos)
//   mudancas        -> funções chamadas por data-muda="nome" (campo alterado)
import * as cofre from './cofre.js';
import { alertas, resumoMes } from './calculos.js';
import { brl, mesAtual } from './formato.js';
import { html, icone } from './html.js';
import { juntar, resumoDaSincronizacao } from './sincronizador.js';
import { buscar } from './pluggy.js';
import ajustes from './telas/ajustes.js';
import bancos from './telas/bancos.js';
import contas from './telas/contas.js';
import entrada from './telas/entrada.js';
import importar from './telas/importar.js';
import mes from './telas/mes.js';
import simular from './telas/simular.js';
import transacoes from './telas/transacoes.js';

const TELAS = { entrada, mes, transacoes, importar, contas, simular, ajustes, bancos };
const MENU = [['mes', 'casa', 'Mês'], ['transacoes', 'barras', 'Transações'], ['importar', null, 'Importar'],
  ['contas', 'carteira', 'Contas'], ['ajustes', 'engrenagem', 'Ajustes']];
const BLOQUEAR_APOS = 5 * 60 * 1000; // tempo fora do app até pedir a senha de novo

const raiz = document.getElementById('app');
const folha = document.getElementById('folha');
const caixaAviso = document.getElementById('aviso');

export const app = {
  dados: null,        // só existe com o cofre aberto
  tela: 'entrada',
  mes: mesAtual(),
  estado: {},         // o que a tela atual quiser lembrar; zera ao trocar de tela

  ir(tela, estado = {}) {
    Object.assign(app, { tela, estado });
    caixaAviso.className = '';
    app.desenhar();
    scrollTo(0, 0);
  },
  desenhar() {
    const conteudo = TELAS[app.tela].desenhar(app);
    raiz.innerHTML = app.dados ? moldura(conteudo) : conteudo;
  },
  /** Grava no cofre, redesenha e mostra a mensagem. */
  async salvar(mensagem) {
    await cofre.salvar(app.dados);
    app.fecharFolha();
    app.desenhar();
    if (mensagem) app.avisar(mensagem);
  },
  /** Traz as novidades dos bancos conectados. automatico: ao abrir o app, sem incomodar se falhar. */
  async sincronizar(automatico = false) {
    if (app.sincronizando) {
      if (automatico) return;
      throw new Error('Já estou buscando. Aguarde um instante.');
    }
    app.sincronizando = true;
    const { dados } = app;
    try {
      const conexoes = await buscar(dados.conexao, dados.conexao.inicio);
      if (app.dados !== dados || !dados.conexao) return; // trocou de cofre ou desconectou no meio
      const contagem = juntar(dados, conexoes);
      await cofre.salvar(dados);
      // Não redesenha por cima de algo que você está preenchendo.
      if (!automatico || (app.tela === 'mes' && !folha.open)) app.desenhar();
      if (!automatico || contagem.novas) app.avisar(resumoDaSincronizacao(contagem));
    } catch (erro) {
      if (!automatico) throw erro;
      if (navigator.onLine && app.dados === dados) app.avisar(erro.message, true);
    } finally { app.sincronizando = false; }
  },
  avisar(mensagem, erro = false) {
    caixaAviso.textContent = mensagem;
    caixaAviso.className = erro ? 'visivel erro' : 'visivel';
    clearTimeout(app.relogioAviso);
    app.relogioAviso = setTimeout(() => { caixaAviso.className = ''; }, erro ? 6000 : 3000);
    // Um diálogo aberto cobre o resto da página; o aviso precisa estar dentro dele.
    (folha.open ? folha : document.body).append(caixaAviso);
  },
  /** Painel que sobe de baixo, para detalhes e edição. */
  abrirFolha(titulo, conteudo) {
    document.body.append(caixaAviso);
    folha.innerHTML = html`<header><h2>${titulo}</h2>
      <button class="fechar" data-acao="fecharFolha" aria-label="Fechar">×</button></header>${conteudo}`;
    if (!folha.open) folha.showModal();
  },
  fecharFolha() { document.body.append(caixaAviso); folha.close(); },
  confirmar(titulo, texto, botao, aoConfirmar) {
    app.aoConfirmar = aoConfirmar;
    app.abrirFolha(titulo, html`<p>${texto}</p><div class="botoes">
      <button class="perigo" data-acao="confirmado">${botao}</button>
      <button data-acao="fecharFolha">Cancelar</button></div>`);
  },
};

function moldura(conteudo) {
  const avisos = alertas(resumoMes(app.dados, mesAtual()));
  return html`<header class="topo">
      <img class="simbolo" src="marca/simbolo.png" alt=""><img class="nome" src="marca/nome-branco.png" alt="milt Finance">
      <button data-acao="alertas" aria-label="Alertas: ${avisos.length}">${icone('sino')}
        ${avisos.length > 0 && html`<b>${avisos.length}</b>`}</button>
    </header>
    <main class="tela-${app.tela}">${conteudo}</main>
    <nav aria-label="Menu">${MENU.map(([tela, forma, nome]) => html`
      <button data-acao="menu" data-tela="${tela}" ${app.tela === tela ? html`aria-current="page"` : ''}>
        <span class="${forma ? 'peca' : 'peca mais'}">${forma ? icone(forma) : '+'}</span>${nome}</button>`)}
    </nav>`;
}

const acoesGerais = {
  menu: ({ tela }) => app.ir(tela),
  fecharFolha: () => app.fecharFolha(),
  confirmado: () => app.aoConfirmar(),
  alertas() {
    const lista = alertas(resumoMes(app.dados, mesAtual()));
    const temLimite = app.dados.categorias.some(c => c.limite);
    app.abrirFolha('Alertas deste mês', lista.length ? html`<ul class="lista">${lista.map(a => html`
        <li><span><strong>${a.nome}</strong>
          <small class="${a.estourou ? 'ruim' : ''}">${a.estourou
            ? `Passou ${brl(a.total - a.limite)} do limite` : `Restam ${brl(a.limite - a.total)}`}</small></span>
          <span>${brl(a.total)}<small>de ${brl(a.limite)}</small></span></li>`)}</ul>`
      : html`<p>${temLimite ? 'Tudo dentro dos limites.'
        : 'Você ainda não definiu limites. Faça isso em Ajustes, tocando em uma categoria.'}</p>`);
  },
};

// --- Toques, formulários e campos ------------------------------------------------------

async function executar(tarefa) {
  try { await tarefa(); }
  catch (erro) { console.error(erro); app.avisar(erro.message || 'Algo deu errado.', true); }
}

document.addEventListener('click', e => {
  if (e.target === folha) return app.fecharFolha(); // tocou fora do painel
  const alvo = e.target.closest('[data-acao]');
  if (!alvo) return;
  const acao = TELAS[app.tela].acoes?.[alvo.dataset.acao] ?? acoesGerais[alvo.dataset.acao];
  executar(() => acao(alvo.dataset, alvo));
});

document.addEventListener('submit', e => {
  e.preventDefault();
  const botao = e.target.querySelector('[type=submit]');
  if (botao?.disabled) return;
  if (botao) botao.disabled = true; // evita enviar duas vezes com toque duplo
  executar(() => TELAS[app.tela].formularios[e.target.dataset.form](
    Object.fromEntries(new FormData(e.target)), e.target)).finally(() => { if (botao) botao.disabled = false; });
});

for (const [evento, atributo] of [['change', 'muda'], ['input', 'digita']]) {
  document.addEventListener(evento, e => {
    const nome = e.target.dataset?.[atributo];
    if (nome) executar(() => TELAS[app.tela].mudancas[nome](e.target));
  });
}

// Bloqueia sozinho depois de um tempo em segundo plano. Recarregar apaga tudo da memória.
let saiu = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) saiu = Date.now();
  else if (app.dados && Date.now() - saiu > BLOQUEAR_APOS) location.reload();
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
executar(() => entrada.iniciar(app));
