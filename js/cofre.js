// Guarda os dados no próprio celular, sempre criptografados.
//
// - A chave nasce da sua senha (PBKDF2, 600 mil repetições) e só existe na memória enquanto o
//   app está aberto. A senha não é gravada: se for esquecida, não há recuperação.
// - Os dados são cifrados com AES-256-GCM, que também detecta senha errada e arquivo alterado.
// - Nada do cofre é enviado para a internet.

const REPETICOES = 600_000;

export class SenhaIncorreta extends Error {}

// --- Criptografia -----------------------------------------------------------------

const paraTexto = bytes => {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s);
};
const paraBytes = texto => Uint8Array.from(atob(texto), c => c.charCodeAt(0));

export async function derivarChave(senha, sal, repeticoes = REPETICOES) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha.normalize('NFC')),
    'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: repeticoes },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Dados -> registro que pode ser guardado ou exportado. */
export async function cifrar(dados, chave, sal, repeticoes = REPETICOES) {
  const iv = crypto.getRandomValues(new Uint8Array(12)); // um novo a cada gravação
  const cifrado = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, chave,
    new TextEncoder().encode(JSON.stringify(dados)));
  return { app: 'milt-finance', formato: 1, repeticoes, sal: paraTexto(sal), iv: paraTexto(iv),
    cifrado: paraTexto(cifrado) };
}

export async function decifrar(registro, senha) {
  const chave = await derivarChave(senha, paraBytes(registro.sal), registro.repeticoes);
  try {
    const aberto = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: paraBytes(registro.iv) }, chave,
      paraBytes(registro.cifrado));
    return { chave, dados: JSON.parse(new TextDecoder().decode(aberto)) };
  } catch { throw new SenhaIncorreta(); }
}

/** Confere se um arquivo é mesmo uma cópia de segurança do app. */
export function registroValido(r) {
  return r?.app === 'milt-finance' && r.formato === 1
    && Number.isInteger(r.repeticoes) && r.repeticoes >= 100_000 && r.repeticoes <= 5_000_000
    && [r.sal, r.iv, r.cifrado].every(t => typeof t === 'string' && /^[A-Za-z0-9+/]+=*$/.test(t));
}

// --- Gravação no celular (IndexedDB) -------------------------------------------------

function abrirBanco() {
  return new Promise((ok, erro) => {
    const pedido = indexedDB.open('milt-finance', 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore('cofre');
    pedido.onsuccess = () => ok(pedido.result);
    pedido.onerror = () => erro(pedido.error);
  });
}

export async function lerRegistro() {
  const banco = await abrirBanco();
  return new Promise((ok, erro) => {
    const pedido = banco.transaction('cofre').objectStore('cofre').get('dados');
    pedido.onsuccess = () => ok(pedido.result);
    pedido.onerror = () => erro(pedido.error);
  }).finally(() => banco.close());
}

/**
 * Grava só se ninguém gravou desde a última leitura. Isso impede que o app aberto em duas
 * janelas apague o que a outra salvou.
 */
async function gravarRegistro(registro, ivEsperado) {
  const banco = await abrirBanco();
  return new Promise((ok, erro) => {
    const tr = banco.transaction('cofre', 'readwrite');
    const cofre = tr.objectStore('cofre');
    let conflito = false;
    cofre.get('dados').onsuccess = ({ target }) => {
      conflito = ivEsperado !== undefined && target.result?.iv !== ivEsperado;
      if (!conflito) cofre.put(registro, 'dados');
    };
    tr.oncomplete = () => conflito
      ? erro(new Error('O app foi usado em outra janela. Bloqueie e entre de novo.')) : ok();
    tr.onerror = tr.onabort = () => erro(new Error('Não consegui salvar. Verifique o espaço livre no celular.'));
  }).finally(() => banco.close());
}

// --- O cofre aberto ------------------------------------------------------------------

let aberto = null; // {chave, sal, repeticoes, iv}

export async function criar(senha, dados) {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const chave = await derivarChave(senha, sal);
  const registro = await cifrar(dados, chave, sal);
  await gravarRegistro(registro);
  aberto = { chave, sal, repeticoes: REPETICOES, iv: registro.iv };
}

export async function abrir(senha) {
  const registro = await lerRegistro();
  const { chave, dados } = await decifrar(registro, senha);
  aberto = { chave, sal: paraBytes(registro.sal), repeticoes: registro.repeticoes, iv: registro.iv };
  return dados;
}

let fila = Promise.resolve();

/** Grava uma vez de cada vez: a atualização dos bancos pode terminar junto com algo que você salvou. */
export function salvar(dados) {
  const gravacao = fila.then(() => gravar(dados));
  fila = gravacao.catch(() => {});
  return gravacao;
}

async function gravar(dados) {
  const registro = await cifrar(dados, aberto.chave, aberto.sal, aberto.repeticoes);
  await gravarRegistro(registro, aberto.iv);
  aberto.iv = registro.iv;
}

/** Substitui tudo por uma cópia de segurança já conferida com a senha dela. */
export const restaurar = registro => gravarRegistro(registro);

/** Apaga tudo deste celular. Sem volta. */
export const apagar = () => gravarRegistro(null);
