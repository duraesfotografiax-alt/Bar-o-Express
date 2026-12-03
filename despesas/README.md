# Painel Financeiro (Vanessa, Thiago e a empresa)

Painel das contas do mês, separado em 4 colunas, como a aba "Despesas MENSAIS":
**Vanessa · Thiago · Vanessa e Thiago · Durães Fotografia e Elite MKT**.
O **Excel no OneDrive é a base**: o app lê e grava numa aba organizada dentro do próprio Excel.

## O que ele faz

- **Soma automática**: total do mês, quanto já foi pago, quanto falta, total de cada coluna e (se cadastrar entradas) quanto sobra ou falta.
- **Tipos de conta**:
  - **Todo mês**: aluguel, internet, assinaturas. Pode ter data para acabar ("até 12/2026").
  - **Parcelada**: você diz o total e em qual parcela está ("4 de 15"); o app sabe quando termina.
  - **Só um mês**: aparece naquele mês e no outro some.
  - **Dívida em aberto**: Serasa, empréstimo, limite. Ficam numa aba própria com o total devido e o botão "Quitei", e não entram na soma do mês.
  - **Entrada**: salário e o que entra, para o painel mostrar a sobra.
- **Cartões de crédito** (aba Cartões):
  - cada cartão com **limite**, **dia do vencimento** e **dia do fechamento**;
  - **compras** à vista ou parceladas; o app coloca cada parcela na fatura certa pelo dia do fechamento;
  - **fatura do mês** com botão "Paguei", que entra sozinha na soma do mês, na coluna do dono do cartão e no calendário, no dia do vencimento;
  - **limite usado e disponível**, contando as parcelas que ainda vão cair. Avisa em laranja a partir de 80% e em vermelho quando passa do limite, inclusive enquanto você digita a compra;
  - gráfico das **próximas 6 faturas**.
- **Pago / não pago** em cada mês, com um toque. Atrasadas ficam em vermelho, as que vencem em até 3 dias em laranja.
- **Calendário** do mês com as contas de cada dia, a soma do dia e as cores de cada coluna.
- **Setas do mês** para ver meses passados e planejar os próximos.
- **Procurar** e **mostrar só o que falta pagar**.
- **Importar e baixar CSV** com as contas (em ⚙️ Ajustes).
- Funciona no computador e no celular (dá para instalar como app).

## Ligação com o Excel: como funciona

Ao conectar, o app cria no seu Excel uma aba **"App Contas"** com uma tabela **"Contas"** e estas colunas:

| ID | Grupo | Descrição | Valor | Dia | Tipo | Início | Fim | Parcelas | Pago em | Observação | Cartão | Fechamento |
|---|---|---|---|---|---|---|---|---|---|---|---|---|

- O que mudar **no app** vai para essa tabela na hora.
- O que mudar **no Excel**, nessa tabela, aparece no app em até 30 segundos (ou na hora, no botão ↻).
- Dá para digitar linhas novas direto no Excel: deixe o **ID** em branco que o app preenche.
- **Tipo**: `Fixa`, `Parcelada`, `Única`, `Dívida`, `Entrada`, `Cartão` ou `Compra`.
- **Cartão**: Valor = limite, Dia = vencimento, Fechamento = dia do fechamento, Pago em = meses em que a fatura foi paga.
- **Compra**: Valor = total da compra, Parcelas, Início = mês da fatura da 1ª parcela e, na coluna **Cartão**, o nome do cartão. **Início/Fim**: mês no formato `11/2026`. **Pago em**: os meses pagos separados por vírgula (`10/2026, 11/2026`).
- As outras abas da planilha **não são alteradas**. A aba "Despesas MENSAIS" continua lá como está; a partir de agora, a base passa a ser a "App Contas".

## Configurar (uma vez, uns 15 minutos)

### 1. Criar o acesso na Microsoft (grátis)

1. Entre em <https://entra.microsoft.com> (ou <https://portal.azure.com>) com a **mesma conta Microsoft do OneDrive**. Se ele pedir para criar uma conta do Azure, a conta gratuita serve: este acesso não tem custo.
2. Vá em **Aplicativos → Registros de aplicativo → Novo registro**.
   - Nome: `Painel Financeiro`.
   - Tipos de conta: **"Contas em qualquer diretório organizacional e contas pessoais da Microsoft"**.
   - URI de redirecionamento: escolha **"Aplicativo de página única (SPA)"** e coloque o endereço exato onde o painel vai ficar, com a barra no final (ex.: `https://painel-financeiro.web.app/`).
3. Copie o **"ID do aplicativo (cliente)"** e cole em `MS_CLIENT_ID` no arquivo [`js/config.js`](js/config.js).
4. Em **Permissões de API → Adicionar permissão → Microsoft Graph → Permissões delegadas**, adicione `Files.ReadWrite.All` e `User.Read`.

> O ID do aplicativo pode ficar no código: ele não é senha. Só entra quem faz login com uma conta Microsoft que tenha acesso ao Excel.

### 2. Publicar o site

Precisa ser um endereço **https**. Atenção: este repositório é **público**, então não coloque contas reais nos arquivos do código. Os dados ficam só no Excel de vocês.

Exemplo com o Firebase Hosting (grátis):

```bash
npm install -g firebase-tools
firebase login
cd despesas
firebase init hosting   # pasta pública: .   (responda "não" para single-page app)
firebase deploy
```

Use esse endereço no passo 1.2 (URI de redirecionamento).

### 3. Primeira vez no app

1. **Entrar com a Microsoft**.
2. **Escolher a planilha** de vocês, pela busca ou colando o link de compartilhamento.
3. O app cria a aba "App Contas". Clique em **Importar CSV** e escolha o arquivo `contas-vanessa-thiago.csv` (as contas da aba "Despesas MENSAIS" já organizadas). Ou comece vazio.

### A Vanessa também usar

No Excel, **Compartilhar** o arquivo com a conta Microsoft dela, com permissão de **edição**. Ela entra no painel com a conta dela e escolhe a planilha (aparece como "Compartilhada com você"), ou cola o link.

## Testar sem o Excel

Com `MS_CLIENT_ID` vazio, o painel funciona em **modo demonstração**: salva só no navegador e começa com contas inventadas. Dá para importar o CSV de vocês em ⚙️ Ajustes.

```bash
cd despesas
python3 -m http.server 8000
# abra http://localhost:8000
```

## Personalizar

- Nomes e cores das colunas, nome da aba no Excel e tempo de atualização: [`js/config.js`](js/config.js). Se trocar o nome de uma coluna, troque também a coluna **Grupo** no Excel.
- Depois de mudar arquivos, aumente a versão em `sw.js` (`painel-financeiro-vN`).

## Estrutura

```
index.html          página
css/app.css         visual (claro/escuro automático)
js/config.js        Microsoft, colunas/grupos e cores
js/app.js           telas: contas do mês, calendário, dívidas, formulário
js/modelo.js        regras: em que mês cada conta aparece, somas, atrasos
js/dados.js         leitura e gravação: Excel (Microsoft Graph) ou só no navegador
js/exemplo.js       contas inventadas do modo demonstração
```
