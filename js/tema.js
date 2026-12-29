// Modo claro ou escuro. Roda antes de a tela aparecer, para ela não piscar na cor errada.
// A escolha ('auto', 'claro' ou 'escuro') não é sensível e fica fora do cofre.
window.tema = {
  ler() { try { return localStorage.getItem('tema') ?? 'auto'; } catch { return 'auto'; } },
  aplicar(escolha) {
    try { localStorage.setItem('tema', escolha); } catch { /* navegação privada */ }
    document.documentElement.dataset.tema = escolha;
  },
};
document.documentElement.dataset.tema = window.tema.ler();
