// Onde os dados ficam. Nesta versão de teste, só neste aparelho. Quando o login por e-mail entrar,
// só este arquivo muda: ler() e gravar() passam a falar com a conta dela.
const CHAVE = 'jence-v1';

export async function ler() {
  try {
    const d = JSON.parse(localStorage.getItem(CHAVE));
    return d?.v === 1 && Array.isArray(d.itens) ? d : null;
  } catch { return null; }
}
/** Devolve false se o aparelho não deixou guardar. */
export async function gravar(dados) {
  try { localStorage.setItem(CHAVE, JSON.stringify(dados)); return true; } catch { return false; }
}
