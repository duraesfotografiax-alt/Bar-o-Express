// =====================================================================
//  CONFIGURAÇÃO — Painel Financeiro
// =====================================================================

// LIGAÇÃO COM O EXCEL (OneDrive), pelo login da Microsoft.
// Enquanto MS_CLIENT_ID estiver vazio, o app funciona só neste aparelho
// (modo demonstração). Veja o README.md para criar o seu (grátis, ~10 min).
export const MS_CLIENT_ID = "68f4fb91-3de1-4342-aae2-34b87310fc42";

// Nome da aba e da tabela que o app cria dentro do seu Excel.
export const ABA_EXCEL = "App Contas";
export const TABELA_EXCEL = "Contas";

// Os grupos (colunas) do painel, na ordem em que aparecem, e a cor de cada um.
export const GRUPOS = [
  { nome: "Vanessa", cor: "#e0457b" },
  { nome: "Thiago", cor: "#2f6fe4" },
  { nome: "Vanessa e Thiago", cor: "#8a5cf6" },
  { nome: "Durães Fotografia e Elite MKT", cor: "#0e9f8e" },
];

// De quanto em quanto tempo o app confere se algo mudou no Excel (segundos).
export const ATUALIZAR_A_CADA = 30;
