// Regras das contas. Valores em CENTAVOS; meses no formato "AAAA-MM".
const pad = (n) => String(n).padStart(2, "0");
export const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const mesAtual = () => hojeISO().slice(0, 7);
const idx = (m) => { const [a, b] = m.split("-").map(Number); return a * 12 + b - 1; };
export const somarMes = (m, n) => { const t = idx(m) + n; return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`; };
export const difMes = (de, ate) => idx(ate) - idx(de);
export const diasNoMes = (m) => { const [a, b] = m.split("-").map(Number); return new Date(a, b, 0).getDate(); };
const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
export const nomeMes = (m, curto) => { const [a, b] = m.split("-").map(Number); return curto ? `${MESES[b - 1].slice(0, 3).toLowerCase()}/${String(a).slice(2)}` : `${MESES[b - 1]} de ${a}`; };
export const mesBR = (m) => (m ? `${m.slice(5)}/${m.slice(0, 4)}` : "");

// Aceita "2026-11", "11/2026", "11/26", "nov/26" ou número de data do Excel.
export function lerMes(v) {
  if (v === null || v === undefined || v === "") return "";
  if (typeof v === "number" && v > 20000) {
    const d = new Date(Math.round((v - 25569) * 86400000));
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
  }
  const s = String(v).trim().toLowerCase().replace(/^'/, "");
  let m = s.match(/^(\d{4})-(\d{1,2})/);
  if (m) return `${m[1]}-${pad(m[2])}`;
  m = s.match(/^(?:\d{1,2}\/)?(\d{1,2})\/(\d{2}|\d{4})$/);
  if (m) return `${m[2].length === 2 ? "20" + m[2] : m[2]}-${pad(m[1])}`;
  const curto = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  m = s.match(/^([a-zç]{3})[a-zç]*[\/\s-]*(\d{2}|\d{4})$/);
  if (m && curto.includes(m[1])) return `${m[2].length === 2 ? "20" + m[2] : m[2]}-${pad(curto.indexOf(m[1]) + 1)}`;
  return "";
}
export const lerMeses = (v) => String(v ?? "").split(/[,;\s]+/).map(lerMes).filter(Boolean);

// Valor digitado ("1.234,56", "1234.56", 1234.56) → centavos.
export function lerValor(v) {
  if (typeof v === "number") return Math.round(v * 100);
  let s = String(v ?? "").replace(/[R$\s]/g, "");
  if (!s) return 0;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? Math.max(0, Math.round(n * 100)) : 0;
}

export const TIPOS = {
  fixa: { nome: "Todo mês", curto: "Fixa" },
  parcelada: { nome: "Parcelada", curto: "Parcelada" },
  unica: { nome: "Só um mês", curto: "Única" },
  divida: { nome: "Dívida em aberto", curto: "Dívida" },
  entrada: { nome: "Entrada (dinheiro que entra)", curto: "Entrada" },
  cartao: { nome: "Cartão de crédito", curto: "Cartão" },
  compra: { nome: "Compra no cartão", curto: "Compra" },
};
export function lerTipo(v) {
  const s = String(v ?? "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  if (s.startsWith("parc")) return "parcelada";
  if (s.startsWith("uni") || s.includes("so este") || s.includes("so um")) return "unica";
  if (s.startsWith("div")) return "divida";
  if (s.startsWith("ent") || s.startsWith("rece")) return "entrada";
  if (s.startsWith("cart")) return "cartao";
  if (s.startsWith("comp")) return "compra";
  return "fixa";
}

// ----- Cartão de crédito -----
// Em qual fatura (mês do vencimento) cai uma compra feita nesta data.
export function mesDaFatura(dataISO, cartao) {
  const [a, m, d] = dataISO.split("-").map(Number);
  let mes = `${a}-${pad(m)}`;
  const fecha = Number(cartao.fechamento) || 0;
  const vence = Number(cartao.dia) || 0;
  if (fecha && d >= fecha) mes = somarMes(mes, 1); // passou do fechamento: próxima fatura
  if (fecha && vence && vence <= fecha) mes = somarMes(mes, 1); // vence no mês seguinte ao fechamento
  return mes;
}
// Divide o total em parcelas sem perder centavos (as primeiras ficam com o resto).
export const valorParcela = (total, n, i) => { const base = Math.floor(total / n); return base + (i < total - base * n ? 1 : 0); };
export const comprasDo = (cartao, contas) => contas.filter((c) => c.tipo === "compra" && c.cartao === cartao.descricao);
// Parcelas das compras que caem na fatura deste mês.
export function fatura(cartao, contas, mes) {
  const itens = [];
  for (const p of comprasDo(cartao, contas)) {
    const n = p.parcelas || 1;
    const k = p.inicio ? difMes(p.inicio, mes) : -1;
    if (k >= 0 && k < n) itens.push({ compra: p, n: k + 1, de: n, valor: valorParcela(p.valor, n, k) });
  }
  return { itens, total: itens.reduce((t, x) => t + x.valor, 0) };
}
// Quanto do limite está preso: parcelas deste mês em diante e faturas antigas não pagas.
export function limiteUsado(cartao, contas, mes) {
  let usado = 0;
  for (const p of comprasDo(cartao, contas)) {
    const n = p.parcelas || 1;
    for (let k = 0; k < n; k++) {
      const m = somarMes(p.inicio || mes, k);
      if (m >= mes || !cartao.pagos.includes(m)) usado += valorParcela(p.valor, n, k);
    }
  }
  return usado;
}

// A conta aparece neste mês? Devolve null ou os detalhes do mês.
export function noMes(c, mes, contas = []) {
  const pago = c.pagos.includes(mes);
  switch (c.tipo) {
    case "cartao": {
      const f = fatura(c, contas, mes);
      if (!f.total) return null;
      return { pago, rotulo: "fatura", limite: c.valor, valor: f.total, compras: f.itens };
    }
    case "fixa":
    case "entrada":
      if ((c.inicio && c.inicio > mes) || (c.fim && c.fim < mes)) return null;
      return { pago, rotulo: c.fim ? `até ${nomeMes(c.fim, true)}` : "todo mês" };
    case "parcelada": {
      if (!c.inicio || !c.parcelas) return null;
      const k = difMes(c.inicio, mes);
      if (k < 0 || k >= c.parcelas) return null;
      return { pago, rotulo: `${k + 1} de ${c.parcelas}`, n: k + 1 };
    }
    case "unica":
      return (c.inicio || "") === mes ? { pago, rotulo: "só este mês" } : null;
    default:
      return null;
  }
}

export const diaReal = (c, mes) => (c.dia ? Math.min(c.dia, diasNoMes(mes)) : null);

export function resumo(contas, grupos, mes) {
  const hoje = hojeISO();
  const doMes = [];
  for (const c of contas) {
    const r = noMes(c, mes, contas);
    if (!r) continue;
    const dia = diaReal(c, mes);
    let status = r.pago ? "pago" : "aberto";
    if (!r.pago && c.tipo !== "entrada") {
      if (mes < hoje.slice(0, 7)) status = "atrasado";
      else if (mes === hoje.slice(0, 7) && dia && dia < Number(hoje.slice(8))) status = "atrasado";
      else if (mes === hoje.slice(0, 7) && dia && dia - Number(hoje.slice(8)) <= 3) status = "breve";
    }
    doMes.push({ ...c, ...r, diaMes: dia, status });
  }
  const soma = (l) => l.reduce((t, c) => t + c.valor, 0);
  const despesas = doMes.filter((c) => c.tipo !== "entrada");
  const entradas = doMes.filter((c) => c.tipo === "entrada");
  const porGrupo = grupos.map((g) => {
    const d = despesas.filter((c) => c.grupo === g.nome).sort((a, b) => (a.diaMes || 99) - (b.diaMes || 99) || a.descricao.localeCompare(b.descricao));
    const e = entradas.filter((c) => c.grupo === g.nome);
    return { ...g, contas: d, entradas: e, total: soma(d), pago: soma(d.filter((c) => c.pago)), entrou: soma(e) };
  });
  const cartoes = contas.filter((c) => c.tipo === "cartao").map((c) => {
    const f = fatura(c, contas, mes);
    const usado = limiteUsado(c, contas, mes);
    return { ...c, limite: c.valor, faturaMes: f.total, compras: f.itens, pago: c.pagos.includes(mes), usado, livre: c.valor - usado };
  });
  const dividas = contas.filter((c) => c.tipo === "divida");
  const abertas = dividas.filter((c) => !c.pagos.length);
  return {
    mes, doMes, despesas, entradas, porGrupo,
    total: soma(despesas),
    pago: soma(despesas.filter((c) => c.pago)),
    falta: soma(despesas.filter((c) => !c.pago)),
    entrou: soma(entradas),
    atrasadas: despesas.filter((c) => c.status === "atrasado"),
    semValor: despesas.filter((c) => !c.valor).length,
    dividas, dividasAbertas: abertas, totalDividas: soma(abertas),
    cartoes, alertasCartao: cartoes.filter((c) => c.limite && c.usado / c.limite >= 0.8),
  };
}
