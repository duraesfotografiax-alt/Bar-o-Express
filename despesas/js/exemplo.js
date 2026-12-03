// Contas de EXEMPLO (inventadas), usadas no modo demonstração.
// As contas de verdade entram pelo botão "Importar CSV" ou direto no Excel.
// Formato: [grupo, descrição, valor, dia, tipo, início, fim, parcelas, meses pagos, observação, cartão, fechamento]
// Cartão: valor = limite, dia = vencimento. Compra: valor = total da compra, início = fatura da 1ª parcela.
import { GRUPOS } from "./config.js";
import { mesAtual, somarMes } from "./modelo.js";

const [A, B, AB, EMP] = GRUPOS.map((g) => g.nome);
const M = mesAtual();
const ant = (n) => somarMes(M, -n);

export const CONTAS_PLANILHA = [
  [A, "Cartão loja (acordo)", 89.9, 13, "fixa", "", somarMes(M, 2), "", "", "Acordo até daqui a 2 meses"],
  [A, "Celular parcelado", 149.9, 10, "parcelada", ant(3), "", 12, ant(0), ""],
  [A, "Curso online", 97, 15, "parcelada", ant(1), "", 6, "", ""],
  [A, "Dentista", 250, "", "unica", M, "", "", "", ""],
  [A, "Cheque especial", 640, "", "divida", "", "", "", "", ""],
  [B, "Financiamento do carro", 1350, 25, "fixa", "", "", "", "", ""],
  [B, "Seguro do carro", 210.5, 8, "parcelada", ant(4), "", 10, ant(0), ""],
  [B, "Academia", 99.9, 5, "fixa", "", "", "", ant(0), ""],
  [B, "Empréstimo banco", 2400, "", "divida", "", "", "", "", "Negociar parcelas"],
  [B, "Presente aniversário", 180, "", "unica", M, "", "", "", ""],
  [AB, "Aluguel", 1500, 10, "fixa", "", "", "", ant(0), ""],
  [AB, "Energia", 210.35, 18, "fixa", "", "", "", "", ""],
  [AB, "Água", 95.4, 18, "fixa", "", "", "", "", ""],
  [AB, "Mercado", 400, "", "fixa", "", "", "", "", "R$ 100,00 por semana"],
  [AB, "Geladeira", 320, 20, "parcelada", ant(2), "", 8, "", ""],
  [AB, "Conserto da máquina", 180, "", "unica", M, "", "", "", ""],
  [AB, "Salário A", 3200, 5, "entrada", "", "", "", "", ""],
  [AB, "Salário B", 2900, 5, "entrada", "", "", "", "", ""],
  [EMP, "Internet", 150, 25, "fixa", "", "", "", "", ""],
  [EMP, "Editor de design", 55, 26, "fixa", "", "", "", "", ""],
  [EMP, "Armazenamento na nuvem", 40, 12, "fixa", "", "", "", ant(0), ""],
  [EMP, "Tráfego pago", 500, "", "fixa", "", "", "", "", ""],
  [EMP, "DAS MEI", 76, 20, "fixa", "", "", "", "", ""],
  [EMP, "MEI atrasado", 304, "", "divida", "", "", "", "", "4 meses"],
  [EMP, "Impressão de fotos", 0, "", "unica", M, "", "", "", "Falta o valor"],
  [EMP, "Venda de ensaios", 1800, "", "entrada", M, M, "", "", ""],
  [AB, "Cartão principal", 3000, 14, "cartao", "", "", "", ant(1), "", "", 7],
  [A, "Cartão reserva", 800, 14, "cartao", "", "", "", "", "", "", 7],
  [AB, "Televisão", 1800, "", "compra", ant(2), "", 10, "", "", "Cartão principal"],
  [B, "Passagens", 900, "", "compra", ant(1), "", 3, "", "", "Cartão principal"],
  [AB, "Mercado", 452.3, "", "compra", M, "", 1, "", "", "Cartão principal"],
  [A, "Farmácia", 120, "", "compra", M, "", 1, "", "", "Cartão reserva"],
  [A, "Roupa", 560, "", "compra", M, "", 2, "", "", "Cartão reserva"],
];
