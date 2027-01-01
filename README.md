# milt Finance

Controle financeiro pessoal para o celular. Mostra para onde vai cada real do mês, a partir do
extrato do Banco Inter. Instala na tela inicial, funciona sem internet e não tem mensalidade.

## Colocar no celular

O app é só um conjunto de arquivos, mas precisa ser aberto por um endereço `https` para o celular
deixar instalar e criptografar. O GitHub Pages faz isso de graça.

1. Crie uma conta em github.com e um repositório **público** chamado `milt-finance`.
2. No repositório, toque em **Add file > Upload files** e envie todo o conteúdo desta pasta.
   Isso é mais fácil em um computador, porque há subpastas.
3. Em **Settings > Pages**, escolha **Deploy from a branch**, a branch `main`, pasta `/ (root)`, e salve.
4. Depois de alguns minutos, abra `https://SEU-USUARIO.github.io/milt-finance/` no celular:
   - **iPhone (Safari):** Compartilhar > Adicionar à Tela de Início.
   - **Android (Chrome):** toque em Instalar, ou menu ⋮ > Instalar app.
5. Abra pelo ícone e crie sua senha.

O repositório público contém só o código. Nenhum dado seu vai para lá.
**Nunca envie extratos nem cópias de segurança para o repositório.**

## Importar o primeiro extrato

1. No app do Inter, abra o extrato, escolha o período e exporte (OFX, CSV ou PDF; prefira OFX).
2. Salve em Arquivos. Se vier por e-mail, salve o anexo.
3. No milt Finance, toque em **Importar > Escolher arquivo**.
4. Confira as categorias e toque em **Importar**.
5. Se quiser detalhar o cartão, importe também a fatura e confirme o mês em que ela vence.

Para treinar, use os arquivos fictícios da pasta `exemplos/`. Depois, desfaça em **Ajustes > Importações**.

## Segurança

- Os dados ficam só no celular, criptografados com AES-256. A chave vem da sua senha, que não é gravada.
- O app não pede senha do banco e não se conecta a ele.
- Uma regra no `index.html` (Content-Security-Policy) impede o app de falar com qualquer outro endereço.
- O app se bloqueia depois de 5 minutos em segundo plano.
- **Se você esquecer a senha, não há como recuperar os dados.**
- **Faça cópias:** Ajustes > Salvar cópia. Desinstalar o app ou limpar os dados do navegador apaga tudo.
  A cópia é criptografada e pode ficar no seu e-mail ou na nuvem.

## Como as contas são feitas

- **Sem duplicar:** cada transação tem uma chave (conta, data, valor, descrição e ordem). Importar o
  mesmo período de novo não repete nada. Mesma data e valor com outro texto aparece como "possível duplicada".
- **Cartão:** as compras contam no mês em que a fatura vence. Se elas foram importadas, o pagamento da
  fatura não é somado de novo.
- **Calendário:** a fatura aparece no dia em que é paga ou vence, porque é quando o dinheiro sai. A sobra
  prevista desconta da renda o que já foi gasto e as contas cadastradas que ainda faltam.
- **Lançar na mão:** toque em um dia do calendário. Se o mesmo gasto vier depois no extrato, ele aparece
  como "possível duplicada".
- **Limites:** o alerta aparece a partir de 80% do limite da categoria.
- **Simulador:** usa as contas cadastradas e a média de até 3 meses encerrados.

## Pastas

```
index.html, estilo.css      página e aparência
manifest.webmanifest, sw.js instalação e uso sem internet
marca/                      logo, ícones e nome, recortados do arquivo original da milt
js/
  app.js                    liga as telas, os toques e a gravação
  modelo.js                 formato dos dados, categorias e regras iniciais
  importador.js             lê OFX, CSV e PDF; evita duplicadas
  leitorPdf.js              tira o texto do PDF
  categorizador.js          escolhe a categoria pelas regras
  calculos.js               resumo, calendário, limites, contas do mês e simulador
  cofre.js                  criptografia e gravação no celular
  formato.js, html.js, tema.js   dinheiro e datas; HTML seguro; claro e escuro
  telas/                    uma tela por arquivo
exemplos/                   arquivos fictícios
testes/                     testes automáticos
bibliotecas/pdfjs/          leitor de PDF da Mozilla (Apache 2.0)
fontes/                     fonte Outfit (OFL)
```

## Mexer no código

Não há etapa de montagem: edite e recarregue. No computador:

```
python3 -m http.server 8000     # abra http://localhost:8000
npm test                        # precisa do Node 22
```

Depois de publicar uma mudança, abra o app duas vezes: a primeira baixa a versão nova, a segunda usa.
Se criar um arquivo novo, inclua-o na lista do `sw.js`.

## Limites conhecidos

- Os leitores foram testados com arquivos fictícios no formato do Inter. Confira os totais na primeira vez.
- Não há Open Finance: ele exige uma chave secreta guardada em um servidor, o que não combina com um app
  que vive só no celular.
