// Primeira tela: instalar, criar a senha, entrar ou restaurar uma cópia de segurança.
import * as cofre from '../cofre.js';
import { html } from '../html.js';
import { atualizarDados, dadosValidos, novosDados } from '../modelo.js';

const instalado = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let convite = null; // o Android avisa quando o app pode ser instalado com um toque
let app;

addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  convite = e;
  if (app?.estado.passo === 'instalar') app.desenhar();
});

const senha = (nome, rotulo, uso) => html`<label>${rotulo}
  <input type="password" name="${nome}" autocomplete="${uso}" required ${uso === 'new-password' ? html`minlength="8"` : ''}></label>`;
// Ajuda o gerenciador de senhas do celular (com digital ou rosto) a reconhecer o app.
const usuario = html`<input class="oculto" name="usuario" autocomplete="username" value="milt Finance" readonly tabindex="-1" aria-hidden="true">`;

const PASSOS = {
  instalar: () => html`<h1>Instale no seu celular</h1>
    <p>Instale antes de começar, para seus dados ficarem guardados dentro do app.</p>
    ${convite ? html`<button class="principal" data-acao="instalar">Instalar</button>`
      : iphone ? html`<ol><li>No Safari, toque em <strong>Compartilhar</strong>.</li>
          <li>Escolha <strong>Adicionar à Tela de Início</strong>.</li>
          <li>Abra o milt Finance pelo novo ícone.</li></ol>`
      : html`<ol><li>No Chrome, abra o menu <strong>⋮</strong>.</li>
          <li>Escolha <strong>Instalar app</strong> ou <strong>Adicionar à tela inicial</strong>.</li>
          <li>Abra o milt Finance pelo novo ícone.</li></ol>`}
    <button class="discreto" data-acao="passo" data-passo="criar">Continuar no navegador</button>`,

  criar: () => html`<h1>Crie sua senha</h1>
    <p>Ela protege seus dados neste celular. Se você esquecer, <strong>não há como recuperar</strong>. Não use a senha do banco.</p>
    <form data-form="criar">${usuario}${senha('senha', 'Senha (8 caracteres ou mais)', 'new-password')}
      ${senha('repetida', 'Repita a senha', 'new-password')}
      <button class="principal" type="submit">Criar</button></form>
    <label class="discreto arquivo">Já uso o app: restaurar cópia de segurança
      <input type="file" data-muda="copia"></label>`,

  entrar: () => html`<h1>Que bom te ver</h1>
    <form data-form="entrar">${usuario}${senha('senha', 'Senha do app', 'current-password')}
      <button class="principal" type="submit">Entrar</button></form>
    <button class="discreto" data-acao="esqueci">Esqueci a senha</button>`,

  restaurar: () => html`<h1>Restaurar cópia</h1>
    <p>Digite a senha que você usava quando salvou esta cópia.</p>
    <form data-form="restaurar">${usuario}${senha('senha', 'Senha da cópia', 'current-password')}
      <button class="principal" type="submit">Restaurar</button></form>
    <button class="discreto" data-acao="passo" data-passo="criar">Voltar</button>`,
};

/** Lê e confere um arquivo de cópia de segurança. */
export async function lerCopia(arquivo) {
  let registro = null;
  try { registro = JSON.parse(await arquivo.text()); } catch { /* tratado abaixo */ }
  if (!cofre.registroValido(registro)) throw new Error('Este arquivo não é uma cópia do milt Finance.');
  return registro;
}

export async function restaurarCopia(registro, senhaDigitada) {
  const { dados } = await cofre.decifrar(registro, senhaDigitada); // falha se a senha não servir
  if (!dadosValidos(dados)) throw new Error('A cópia está incompleta e não foi restaurada.');
  await cofre.restaurar(registro);
  return cofre.abrir(senhaDigitada);
}

const senhaErrada = erro => {
  throw erro instanceof cofre.SenhaIncorreta ? new Error('Senha incorreta.') : erro;
};

function entrarCom(dados) {
  app.dados = atualizarDados(dados);
  navigator.storage?.persist?.(); // pede ao celular para não apagar os dados sozinho
  app.ir('mes', { recemAberto: true });
  // O banco manda novidades cerca de uma vez por dia; a cada 6 horas é suficiente.
  const ultima = dados.conexao && Date.parse(dados.conexao.ultima ?? 0);
  if (dados.conexao && Date.now() - ultima > 6 * 3600 * 1000) app.sincronizar(true);
}

export default {
  async iniciar(aplicativo) {
    app = aplicativo;
    if (!crypto.subtle) throw new Error('Abra o app por um endereço seguro (https).');
    const existe = await cofre.lerRegistro();
    app.ir('entrada', { passo: existe ? 'entrar' : instalado ? 'criar' : 'instalar' });
  },
  desenhar: ({ estado }) => html`<div class="entrada">
    <header><img class="simbolo" src="marca/simbolo.png" alt=""><img class="nome" src="marca/nome-branco.png" alt="milt Finance"></header>
    <section>${PASSOS[estado.passo]()}</section></div>`,

  acoes: {
    passo: ({ passo }) => app.ir('entrada', { passo }),
    async instalar() {
      convite.prompt();
      const { outcome } = await convite.userChoice;
      convite = null;
      if (outcome === 'accepted') app.avisar('Instalado. Abra pelo ícone na tela inicial.');
      app.desenhar();
    },
    esqueci: () => app.abrirFolha('Esqueci a senha', html`
      <p>Sem a senha, ninguém consegue abrir os dados, nem você. Se ela estiver salva no gerenciador de senhas do celular, procure por "milt Finance".</p>
      <p>Para recomeçar do zero, digite APAGAR. Isso apaga tudo o que está no app.</p>
      <form data-form="apagar"><label>Confirmação<input name="palavra" autocomplete="off" autocapitalize="characters"></label>
        <button class="perigo" type="submit">Apagar tudo</button></form>`),
  },
  formularios: {
    async criar({ senha, repetida }) {
      if (senha !== repetida) throw new Error('As senhas não são iguais.');
      const dados = novosDados();
      await cofre.criar(senha, dados);
      entrarCom(dados);
    },
    entrar: async ({ senha }) => entrarCom(await cofre.abrir(senha).catch(senhaErrada)),
    restaurar: async ({ senha }) => entrarCom(await restaurarCopia(app.estado.registro, senha).catch(senhaErrada)),
    async apagar({ palavra }) {
      if (palavra.trim().toUpperCase() !== 'APAGAR') throw new Error('Digite APAGAR para confirmar.');
      await cofre.apagar();
      location.reload();
    },
  },
  mudancas: {
    async copia(campo) {
      if (campo.files[0]) app.ir('entrada', { passo: 'restaurar', registro: await lerCopia(campo.files[0]) });
    },
  },
};
