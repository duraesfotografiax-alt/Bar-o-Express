import { GRUPOS, ATUALIZAR_A_CADA, ABA_EXCEL } from "./config.js";
import { hojeISO, mesAtual, somarMes, difMes, nomeMes, mesBR, diasNoMes, lerValor, TIPOS, noMes, resumo, mesDaFatura, fatura, comprasDo } from "./modelo.js";
import { criarLocal, criarExcel, excelConfigurado, linhaDaConta, lerCSV, COLUNAS } from "./dados.js";

const $app = document.getElementById("app");
const $modal = document.getElementById("modal");
const $toast = document.getElementById("toast");

const estado = {
  tela: "carregando", // carregando | conectar | app
  passo: "login", // conectar: login | arquivo | importar
  arquivos: null,
  contas: [],
  mes: mesAtual(),
  aba: "geral", // geral | calendario | dividas
  busca: "",
  soPendentes: false,
  diaSel: null,
  sync: { estado: "ok", em: Date.now(), msg: "" },
};
let dados = null; // camada de dados em uso
let fila = Promise.resolve(); // gravações uma de cada vez

// ---------------------------------------------------------------------------
//  Utilidades
// ---------------------------------------------------------------------------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const brl = (c) => ((Number(c) || 0) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const brlCurto = (c) => "R$ " + Math.round((Number(c) || 0) / 100).toLocaleString("pt-BR");
const valorCampo = (c) => (c ? (c / 100).toFixed(2).replace(".", ",") : "");
const pct = (a, b) => (b > 0 ? Math.max(0, Math.min(100, Math.round((a / b) * 100))) : 0);
const conta = (id) => estado.contas.find((c) => c.id === id);
const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function grupos() {
  const lista = GRUPOS.map((g) => ({ ...g }));
  for (const c of estado.contas) if (!lista.some((g) => g.nome === c.grupo)) lista.push({ nome: c.grupo, cor: "#64748b" });
  return lista;
}
const corDe = (nome) => grupos().find((g) => g.nome === nome)?.cor || "#64748b";
const iniciais = (nome) => nome.split(/\s+/).filter((p) => p.length > 1 && !["de", "da", "do", "e"].includes(p.toLowerCase())).slice(0, 2).map((p) => p[0]).join("").toUpperCase();

let tempoToast;
function toast(msg, tipo = "") {
  $toast.textContent = msg;
  $toast.className = `ver ${tipo}`;
  clearTimeout(tempoToast);
  tempoToast = setTimeout(() => ($toast.className = ""), 3000);
}

const svg = (d, w = 2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  mais: svg('<path d="M12 5v14M5 12h14"/>', 2.4),
  esq: svg('<path d="m15 18-6-6 6-6"/>'),
  dir: svg('<path d="m9 18 6-6-6-6"/>'),
  check: svg('<path d="m5 12 5 5L20 7"/>', 3),
  x: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  ajustes: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  grade: svg('<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>'),
  calendario: svg('<rect x="3" y="4.5" width="18" height="17" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/><path d="M7.5 13.5h.01M12 13.5h.01M16.5 13.5h.01M7.5 17.5h.01M12 17.5h.01"/>', 2.2),
  cartao: svg('<rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="M2 10h20M6 15h4"/>'),
  divida: svg('<path d="M3 7h18v12H3z"/><path d="M3 11h18M7 15h3"/><path d="M16 3 12 7 8 3"/>'),
  excel: svg('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8 8 8 8M16 8l-8 8"/>'),
  nuvem: svg('<path d="M17.5 19a4.5 4.5 0 1 0-1.4-8.8A6 6 0 0 0 4.3 12 3.5 3.5 0 0 0 6.5 19z"/>'),
  alerta: svg('<path d="M12 3 2 21h20z"/><path d="M12 10v4M12 17.5h.01"/>'),
  busca: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  baixar: svg('<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>'),
  sair: svg('<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l-5-5 5-5M5 12h11"/>'),
  atualizar: svg('<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>'),
  entrada: svg('<path d="M12 19V5M5 12l7-7 7 7"/>'),
  ms: '<svg viewBox="0 0 21 21" aria-hidden="true"><path fill="#f25022" d="M1 1h9v9H1z"/><path fill="#7fba00" d="M11 1h9v9h-9z"/><path fill="#00a4ef" d="M1 11h9v9H1z"/><path fill="#ffb900" d="M11 11h9v9h-9z"/></svg>',
};
const LOGO = `<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="14" fill="url(#lg)"/><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#2f6fe4"/><stop offset="1" stop-color="#8a5cf6"/></linearGradient></defs><path d="M13 33V22M20 33V15M27 33v-8M34 33V18" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg>`;

// ---------------------------------------------------------------------------
//  Início
// ---------------------------------------------------------------------------
async function iniciar() {
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
  const querLocal = localStorage.getItem("pf_modo") === "local";
  if (excelConfigurado() && !querLocal) {
    dados = criarExcel();
    try {
      await dados.iniciar();
    } catch (e) {
      $app.innerHTML = `<div class="centro-tela"><p>${esc(e.message)}</p><button class="btn" onclick="location.reload()">Tentar de novo</button></div>`;
      return;
    }
    if (!dados.usuario) return irConectar("login");
    if (!dados.arquivo) return irConectar("arquivo");
    try {
      if (await dados.prepararTabela()) return irConectar("importar");
    } catch (e) {
      toast(e.message, "erro");
      return irConectar("arquivo");
    }
  } else {
    dados = criarLocal();
  }
  await abrirApp();
}

async function abrirApp() {
  estado.tela = "app";
  render();
  await recarregar();
  setInterval(() => { if (document.visibilityState === "visible") recarregar(true); }, ATUALIZAR_A_CADA * 1000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") recarregar(true); });
}

async function recarregar(silencioso = false) {
  if (estado.sync.estado === "salvando") return;
  if (!silencioso) { estado.sync = { ...estado.sync, estado: "lendo" }; renderSync(); }
  try {
    const contas = await dados.listar();
    const mudou = JSON.stringify(contas) !== JSON.stringify(estado.contas);
    estado.contas = contas;
    estado.sync = { estado: "ok", em: Date.now() };
    if (mudou || !silencioso) render(); else renderSync();
  } catch (e) {
    estado.sync = { estado: "erro", em: Date.now(), msg: e.message };
    renderSync();
    if (!silencioso) toast(e.message, "erro");
  }
}

// Grava uma mudança: aparece na hora na tela e vai para o Excel logo em seguida.
function gravar(fazer, msg) {
  estado.sync = { estado: "salvando", em: Date.now() };
  render();
  fila = fila.then(async () => {
    try {
      await fazer();
      estado.sync = { estado: "salvando", em: Date.now() };
      const contas = await dados.listar();
      estado.contas = contas;
      estado.sync = { estado: "ok", em: Date.now() };
      if (msg) toast(msg);
    } catch (e) {
      estado.sync = { estado: "erro", em: Date.now(), msg: e.message };
      toast(e.message, "erro");
      estado.sync.estado = "ok";
      await recarregar(true);
      estado.sync = { estado: "erro", em: Date.now(), msg: e.message };
    }
    render();
  });
  return fila;
}
function salvarConta(c, msg) {
  const i = estado.contas.findIndex((x) => x.id === c.id);
  if (i >= 0) estado.contas[i] = c; else if (c.id) estado.contas.push(c);
  return gravar(() => dados.salvar(c), msg);
}
function apagarConta(id, msg) {
  estado.contas = estado.contas.filter((c) => c.id !== id);
  return gravar(() => dados.apagar(id), msg);
}

// ---------------------------------------------------------------------------
//  Telas
// ---------------------------------------------------------------------------
function render() {
  if (estado.tela === "carregando") { $app.innerHTML = `<div class="centro-tela"><div class="logo-pulsa">${LOGO}</div></div>`; return; }
  if (estado.tela === "conectar") { $app.innerHTML = telaConectar(); return; }
  const rolagem = window.scrollY;
  $app.innerHTML = telaApp();
  window.scrollTo(0, rolagem);
}

function textoSync() {
  const s = estado.sync;
  const local = dados?.modo === "local";
  if (s.estado === "salvando") return { cls: "salvando", txt: local ? "Salvando…" : "Salvando no Excel…" };
  if (s.estado === "lendo") return { cls: "salvando", txt: "Atualizando…" };
  if (s.estado === "erro") return { cls: "erro", txt: "Erro ao sincronizar" };
  if (local) return { cls: "local", txt: "Só neste aparelho" };
  const seg = Math.round((Date.now() - s.em) / 1000);
  return { cls: "ok", txt: `Excel sincronizado · ${seg < 10 ? "agora" : seg < 60 ? `há ${seg}s` : `há ${Math.round(seg / 60)} min`}` };
}
function renderSync() {
  const el = document.getElementById("sync");
  if (!el) return;
  const t = textoSync();
  el.className = `sync ${t.cls}`;
  el.title = estado.sync.msg || "";
  el.querySelector("span").textContent = t.txt;
}
setInterval(renderSync, 10000);

function telaConectar() {
  const p = estado.passo;
  const passo = (n, nome, ativo, feito) => `<li class="${ativo ? "ativo" : ""} ${feito ? "feito" : ""}"><b>${feito ? I.check : n}</b>${nome}</li>`;
  let corpo = "";
  if (p === "login") {
    corpo = `
      <h2>Entre com a sua conta Microsoft</h2>
      <p class="dica">A mesma conta em que está o Excel no OneDrive (Hotmail, Outlook ou a do trabalho).</p>
      <button class="btn btn-ms" data-a="entrar-ms">${I.ms} Entrar com a Microsoft</button>`;
  } else if (p === "arquivo") {
    const lista = estado.arquivos;
    corpo = `
      <h2>Qual é a planilha de vocês?</h2>
      <p class="dica">Escolha o Excel. O app cria nele uma aba nova chamada <b>${esc(ABA_EXCEL)}</b>, organizada, e não mexe nas outras abas.</p>
      <form class="busca-arquivo" data-form="buscar-arquivo">
        <div class="campo-busca">${I.busca}<input name="texto" placeholder="Procurar pelo nome (ex.: Administração)" autocomplete="off"></div>
        <button class="btn" type="submit">Procurar</button>
      </form>
      <div class="arquivos">
        ${lista === null ? `<p class="dica centro">Procurando planilhas…</p>` : lista.length ? lista.map((f, i) => `
          <button class="arquivo" data-a="escolher-arquivo" data-i="${i}">
            <span class="ic-excel">X</span>
            <span><b>${esc(f.nome)}</b><small>${f.compartilhado ? "Compartilhada com você · " : ""}${f.quando ? new Date(f.quando).toLocaleDateString("pt-BR") : ""}</small></span>
          </button>`).join("") : `<p class="dica centro">Nenhuma planilha encontrada. Tente outro nome ou cole o link abaixo.</p>`}
      </div>
      <form class="link-arquivo" data-form="link-arquivo">
        <label class="campo"><span>Ou cole o link de compartilhamento do Excel</span><input name="link" placeholder="https://1drv.ms/x/..." autocomplete="off"></label>
        <button class="btn btn-secundario" type="submit">Usar este link</button>
      </form>`;
  } else {
    corpo = `
      <h2>Pronto! A aba “${esc(ABA_EXCEL)}” foi criada</h2>
      <p class="dica">Agora coloque as contas de vocês. Se você tem o arquivo <b>CSV</b> com as contas organizadas, importe aqui e elas vão direto para o Excel. Também dá para começar vazio e ir adicionando, no app ou digitando na tabela do Excel.</p>
      <div class="acoes-linha">
        <label class="btn btn-principal">${I.baixar} Importar CSV<input type="file" accept=".csv,text/csv" data-input="csv" hidden></label>
        <button class="btn btn-secundario" data-a="comecar-vazio">Começar vazio</button>
      </div>`;
  }
  return `
  <div class="conectar">
    <div class="conectar-topo">${LOGO}<div><h1>Painel Financeiro</h1><p>Vanessa, Thiago e a empresa, tudo num lugar só, ligado ao Excel.</p></div></div>
    <ol class="passos">
      ${passo(1, "Entrar", p === "login", p !== "login")}
      ${passo(2, "Escolher o Excel", p === "arquivo", p === "importar")}
      ${passo(3, "Preencher", p === "importar", false)}
    </ol>
    <div class="cartao">${corpo}</div>
    ${dados?.usuario ? `<p class="dica centro">Conectado como ${esc(dados.usuario.email)} · <button class="link" data-a="sair">trocar conta</button></p>` : ""}
    <button class="link" data-a="usar-local">Usar sem o Excel (salva só neste aparelho)</button>
  </div>`;
}

function telaApp() {
  const gs = grupos();
  const r = resumo(estado.contas, gs, estado.mes);
  const t = textoSync();
  const conteudo = { geral: abaGeral, calendario: abaCalendario, cartoes: abaCartoes, dividas: abaDividas }[estado.aba](r, gs);
  const aba = (id, icone, nome, extra = "") => `<button data-a="aba" data-aba="${id}" class="${estado.aba === id ? "ativo" : ""}">${icone}<span>${nome}</span>${extra}</button>`;
  return `
  <header class="topo">
    <div class="marca">${LOGO}<div><b>Painel Financeiro</b><small id="sync" class="sync ${t.cls}" title="${esc(estado.sync.msg || "")}"><i></i><span>${t.txt}</span></small></div></div>
    <div class="mes">
      <button class="icone-btn" data-a="mes" data-n="-1" aria-label="Mês anterior">${I.esq}</button>
      <button class="mes-nome" data-a="mes-hoje" title="Voltar para este mês"><b>${nomeMes(estado.mes)}</b>${estado.mes !== mesAtual() ? "<small>voltar para hoje</small>" : "<small>este mês</small>"}</button>
      <button class="icone-btn" data-a="mes" data-n="1" aria-label="Próximo mês">${I.dir}</button>
    </div>
    <div class="topo-acoes">
      <button class="icone-btn" data-a="atualizar" title="Atualizar agora" aria-label="Atualizar">${I.atualizar}</button>
      <button class="icone-btn" data-a="ajustes" title="Ajustes" aria-label="Ajustes">${I.ajustes}</button>
      <button class="btn btn-principal so-largo" data-a="nova">${I.mais} Nova conta</button>
    </div>
  </header>

  <section class="resumo">
    <div class="card-num destaque"><small>Total de contas do mês</small><b>${brl(r.total)}</b><em>${r.despesas.length} contas${r.semValor ? ` · ${r.semValor} sem valor` : ""}</em></div>
    <div class="card-num"><small>Já pago</small><b class="verde">${brl(r.pago)}</b><div class="barra"><i style="width:${pct(r.pago, r.total)}%"></i></div><em>${pct(r.pago, r.total)}% do mês</em></div>
    <div class="card-num"><small>Falta pagar</small><b class="vermelho">${brl(r.falta)}</b><em>${r.atrasadas.length ? `<span class="tag-atraso">${r.atrasadas.length} atrasada${r.atrasadas.length > 1 ? "s" : ""}</span>` : "nenhuma atrasada"}</em></div>
    <div class="card-num">${r.entrou
      ? `<small>${r.entrou - r.total >= 0 ? "Vai sobrar" : "Vai faltar"}</small><b class="${r.entrou - r.total >= 0 ? "verde" : "vermelho"}">${brl(Math.abs(r.entrou - r.total))}</b><em>Entradas: ${brl(r.entrou)}</em>`
      : `<small>Entradas do mês</small><b>—</b><em><button class="link mini" data-a="nova" data-tipo="entrada">+ cadastrar o que entra</button></em>`}</div>
    <div class="card-num clicavel" data-a="aba" data-aba="dividas"><small>Dívidas em aberto</small><b class="roxo">${brl(r.totalDividas)}</b><em>${r.dividasAbertas.length} dívida${r.dividasAbertas.length === 1 ? "" : "s"} · ver todas</em></div>
  </section>

  <section class="grupos-resumo">
    ${r.porGrupo.filter((g) => g.contas.length || GRUPOS.some((x) => x.nome === g.nome)).map((g) => `
      <div class="grupo-mini" style="--cor:${g.cor}">
        <span class="bola">${esc(iniciais(g.nome))}</span>
        <div><small>${esc(g.nome)}</small><b>${brl(g.total)}</b><div class="barra"><i style="width:${pct(g.pago, g.total)}%"></i></div></div>
      </div>`).join("")}
  </section>

  <nav class="abas">
    ${aba("geral", I.grade, "Contas do mês")}
    ${aba("calendario", I.calendario, "Calendário")}
    ${aba("cartoes", I.cartao, "Cartões", r.alertasCartao.length ? `<em class="alerta-aba">!</em>` : "")}
    ${aba("dividas", I.divida, "Dívidas", r.dividasAbertas.length ? `<em>${r.dividasAbertas.length}</em>` : "")}
  </nav>

  <main class="conteudo">${conteudo}</main>
  <button class="fab" data-a="nova" aria-label="Nova conta">${I.mais}</button>`;
}

// ----- Contas do mês (as colunas, como no Excel) -----
function cartaoConta(c, mostrarGrupo = false) {
  const tipo = c.tipo === "parcelada" ? c.rotulo : c.tipo === "cartao" ? `fatura · ${c.compras.length} compra${c.compras.length === 1 ? "" : "s"}` : TIPOS[c.tipo].curto;
  const quando = c.diaMes ? `dia ${c.diaMes}` : "sem dia";
  const status = c.pago ? "Pago" : c.status === "atrasado" ? "Atrasada" : c.status === "breve" ? "Vence logo" : "";
  return `
  <div class="conta ${c.pago ? "pago" : c.status}" style="--cor:${corDe(c.grupo)}">
    <button class="marcar" data-a="pagar" data-id="${c.id}" aria-label="${c.pago ? "Desmarcar pago" : "Marcar como pago"}" title="${c.pago ? "Desmarcar" : "Marcar como pago"}">${I.check}</button>
    <button class="conta-meio" data-a="editar" data-id="${c.id}">
      <b>${esc(c.descricao)}</b>
      <small>${mostrarGrupo ? `<i class="ponto"></i>${esc(c.grupo)} · ` : ""}${quando} · <span class="tipo">${esc(tipo)}</span>${status ? ` · <span class="st">${status}</span>` : ""}</small>
      ${c.obs ? `<small class="obs">${esc(c.obs)}</small>` : ""}
    </button>
    <span class="valor ${c.valor ? "" : "sem"}">${c.valor ? brl(c.valor) : "sem valor"}</span>
  </div>`;
}

function filtrar(lista) {
  const t = estado.busca.trim().toLowerCase();
  return lista.filter((c) => (!estado.soPendentes || !c.pago) && (!t || `${c.descricao} ${c.obs} ${c.grupo}`.toLowerCase().includes(t)));
}

function abaGeral(r) {
  const atrasadas = r.atrasadas;
  return `
  ${atrasadas.length ? `<div class="aviso">${I.alerta}<div><b>${atrasadas.length} conta${atrasadas.length > 1 ? "s" : ""} atrasada${atrasadas.length > 1 ? "s" : ""}:</b> ${atrasadas.slice(0, 4).map((c) => esc(c.descricao)).join(", ")}${atrasadas.length > 4 ? "…" : ""} (${brl(atrasadas.reduce((s, c) => s + c.valor, 0))})</div></div>` : ""}
  <div class="ferramentas">
    <div class="campo-busca">${I.busca}<input data-input="busca" value="${esc(estado.busca)}" placeholder="Procurar conta…" autocomplete="off"></div>
    <label class="interruptor"><input type="checkbox" data-input="pendentes" ${estado.soPendentes ? "checked" : ""}><span></span>Só o que falta pagar</label>
  </div>
  <div class="quadro">
    ${r.porGrupo.map((g) => {
      const lista = filtrar(g.contas);
      return `
      <section class="coluna" style="--cor:${g.cor}">
        <header>
          <div><h3>${esc(g.nome)}</h3><small>${g.contas.filter((c) => c.pago).length} de ${g.contas.length} pagas</small></div>
          <b>${brl(g.total)}</b>
        </header>
        <div class="barra fina"><i style="width:${pct(g.pago, g.total)}%"></i></div>
        <div class="lista">
          ${lista.length ? lista.map((c) => cartaoConta(c)).join("") : `<p class="vazio">${g.contas.length ? "Nada com esse filtro." : "Nenhuma conta neste mês."}</p>`}
        </div>
        ${g.entradas.length ? `<div class="entradas"><small>Entradas</small>${g.entradas.map((c) => `
          <button class="entrada" data-a="editar" data-id="${c.id}">${I.entrada}<span>${esc(c.descricao)}</span><b>${brl(c.valor)}</b></button>`).join("")}</div>` : ""}
        <button class="add" data-a="nova" data-grupo="${esc(g.nome)}">${I.mais} Adicionar</button>
      </section>`;
    }).join("")}
  </div>`;
}

// ----- Calendário -----
function abaCalendario(r) {
  const mes = estado.mes;
  const [a, m] = mes.split("-").map(Number);
  const primeiroDia = new Date(a, m - 1, 1).getDay();
  const total = diasNoMes(mes);
  const hoje = hojeISO();
  const porDia = {};
  for (const c of r.despesas) if (c.diaMes) (porDia[c.diaMes] ||= []).push(c);
  const semDia = r.despesas.filter((c) => !c.diaMes);
  const sel = estado.diaSel && estado.diaSel <= total ? estado.diaSel : (hoje.slice(0, 7) === mes ? Number(hoje.slice(8)) : null);
  const celulas = [];
  for (let i = 0; i < primeiroDia; i++) celulas.push(`<div class="dia fora"></div>`);
  for (let d = 1; d <= total; d++) {
    const lista = porDia[d] || [];
    const soma = lista.reduce((s, c) => s + c.valor, 0);
    const pend = lista.filter((c) => !c.pago);
    const ehHoje = `${mes}-${String(d).padStart(2, "0")}` === hoje;
    const classe = !lista.length ? "" : !pend.length ? "tudo-pago" : pend.some((c) => c.status === "atrasado") ? "tem-atraso" : "tem-conta";
    celulas.push(`
      <button class="dia ${classe} ${ehHoje ? "hoje" : ""} ${sel === d ? "sel" : ""}" data-a="dia" data-dia="${d}">
        <span class="num">${d}</span>
        ${lista.length ? `<span class="soma">${brlCurto(soma)}</span>` : ""}
        <span class="chips">${lista.slice(0, 3).map((c) => `<i class="chip ${c.pago ? "pago" : ""}" style="--cor:${corDe(c.grupo)}">${esc(c.descricao)}</i>`).join("")}${lista.length > 3 ? `<i class="chip mais">+${lista.length - 3}</i>` : ""}</span>
        <span class="pontos">${lista.slice(0, 5).map((c) => `<i style="background:${corDe(c.grupo)}" class="${c.pago ? "pago" : ""}"></i>`).join("")}</span>
      </button>`);
  }
  const doDia = sel ? porDia[sel] || [] : [];
  return `
  <div class="cal-layout">
    <section class="calendario">
      <div class="semana">${DIAS_SEMANA.map((d) => `<span>${d}</span>`).join("")}</div>
      <div class="dias">${celulas.join("")}</div>
      <div class="legenda">
        ${grupos().map((g) => `<span><i style="background:${g.cor}"></i>${esc(g.nome)}</span>`).join("")}
        <span><i class="leg-atraso"></i>Atrasada</span><span><i class="leg-pago"></i>Tudo pago</span>
      </div>
    </section>
    <aside class="painel-dia">
      ${sel ? `
        <h3>${sel} de ${nomeMes(mes).split(" de ")[0].toLowerCase()}</h3>
        <p class="dica">${doDia.length ? `${doDia.length} conta${doDia.length > 1 ? "s" : ""} · ${brl(doDia.reduce((s, c) => s + c.valor, 0))}` : "Nenhuma conta vence neste dia."}</p>
        <div class="lista">${doDia.map((c) => cartaoConta(c, true)).join("")}</div>
        <button class="add" data-a="nova" data-dia="${sel}">${I.mais} Conta neste dia</button>`
      : `<h3>Escolha um dia</h3><p class="dica">Toque num dia do calendário para ver as contas que vencem nele.</p>`}
      ${semDia.length ? `
        <h3 class="sem-dia">Sem dia de vencimento <small>${brl(semDia.reduce((s, c) => s + c.valor, 0))}</small></h3>
        <div class="lista">${semDia.map((c) => cartaoConta(c, true)).join("")}</div>` : ""}
    </aside>
  </div>`;
}

// ----- Cartões de crédito -----
function limiteUsadoSem(cartao, compraNova) {
  const r = resumo(estado.contas.filter((x) => x.id !== compraNova.id), grupos(), estado.mes);
  return r.cartoes.find((x) => x.id === cartao.id)?.usado || 0;
}
function abaCartoes(r) {
  const cartoes = r.cartoes;
  if (!cartoes.length) return `
    <div class="vazio-cartao">
      ${I.cartao}
      <h3>Controle dos cartões de crédito</h3>
      <p class="dica">Cadastre cada cartão com o limite e o dia do vencimento. Depois lance as compras (à vista ou parceladas): o painel monta a fatura de cada mês, mostra quanto do limite já foi usado e avisa antes de estourar.</p>
      <button class="btn btn-principal" data-a="novo-cartao">${I.mais} Cadastrar cartão</button>
    </div>`;
  const totalFaturas = cartoes.reduce((t, c) => t + c.faturaMes, 0);
  const totalLimite = cartoes.reduce((t, c) => t + c.limite, 0);
  const totalLivre = cartoes.reduce((t, c) => t + Math.max(0, c.livre), 0);
  return `
  <section class="resumo cartoes-resumo">
    <div class="card-num"><small>Faturas de ${nomeMes(estado.mes, true)}</small><b>${brl(totalFaturas)}</b><em>${cartoes.filter((c) => c.faturaMes && !c.pago).length} em aberto</em></div>
    <div class="card-num"><small>Limite total</small><b>${brl(totalLimite)}</b><em>${cartoes.length} cartõ${cartoes.length === 1 ? "o" : "es"}</em></div>
    <div class="card-num"><small>Limite disponível</small><b class="${totalLivre < totalLimite * 0.2 ? "vermelho" : "verde"}">${brl(totalLivre)}</b><div class="barra"><i style="width:${pct(totalLimite - totalLivre, totalLimite)}%;background:${pct(totalLimite - totalLivre, totalLimite) >= 80 ? "var(--vermelho)" : "var(--azul)"}"></i></div><em>${pct(totalLimite - totalLivre, totalLimite)}% usado</em></div>
  </section>
  <div class="cartoes">
    ${cartoes.map((c) => blocoCartao(c)).join("")}
  </div>
  <button class="link" data-a="novo-cartao">${I.mais} Cadastrar outro cartão</button>`;
}
function blocoCartao(c) {
  const uso = c.limite ? Math.round((c.usado / c.limite) * 100) : 0;
  const nivel = uso >= 100 ? "estourou" : uso >= 80 ? "perto" : "ok";
  const proximas = Array.from({ length: 6 }, (_, i) => { const m = somarMes(estado.mes, i); return { m, v: fatura(c, estado.contas, m).total }; });
  const maxP = Math.max(...proximas.map((p) => p.v), 1);
  const hoje = hojeISO();
  const vencimento = c.dia ? `${String(Math.min(c.dia, diasNoMes(estado.mes))).padStart(2, "0")}/${estado.mes.slice(5)}` : "";
  const atrasada = !c.pago && c.faturaMes && c.dia && (estado.mes < hoje.slice(0, 7) || (estado.mes === hoje.slice(0, 7) && c.dia < Number(hoje.slice(8))));
  return `
  <section class="cartao-bloco" style="--cor:${corDe(c.grupo)}">
    <div class="plastico" data-a="editar" data-id="${c.id}" role="button" tabindex="0" title="Editar cartão">
      <div class="plastico-topo"><b>${esc(c.descricao)}</b><span>${esc(c.grupo)}</span></div>
      <div class="chip-cartao"></div>
      <div class="plastico-rodape">
        <div><small>Limite</small><b>${brl(c.limite)}</b></div>
        <div><small>Vence</small><b>dia ${c.dia || "—"}</b></div>
        <div><small>Fecha</small><b>dia ${c.fechamento || "—"}</b></div>
      </div>
    </div>
    <div class="cc-corpo">
      <div class="cc-fatura ${c.pago ? "paga" : atrasada ? "atrasada" : ""}">
        <div>
          <small>Fatura de ${nomeMes(estado.mes, true)}${vencimento ? ` · vence ${vencimento}` : ""}</small>
          <b>${brl(c.faturaMes)}</b>
          <em>${!c.faturaMes ? "Nenhuma compra nesta fatura" : c.pago ? "Paga ✓" : atrasada ? "Atrasada!" : "Em aberto"}</em>
        </div>
        ${c.faturaMes ? `<button class="btn ${c.pago ? "btn-secundario" : "btn-principal"}" data-a="pagar" data-id="${c.id}">${c.pago ? "Desmarcar" : `${I.check} Paguei`}</button>` : ""}
      </div>
      <div class="cc-limite ${nivel}">
        <div class="linha-limite"><span>Usado <b>${brl(c.usado)}</b></span><span>Disponível <b>${brl(Math.max(0, c.livre))}</b></span></div>
        <div class="barra grossa"><i style="width:${Math.min(100, uso)}%"></i></div>
        <small>${nivel === "estourou" ? `${I.alerta} Passou do limite em ${brl(-c.livre)}!` : nivel === "perto" ? `${I.alerta} Cuidado: ${uso}% do limite já está usado.` : `${uso}% do limite usado (conta as parcelas que ainda vão cair).`}</small>
      </div>
      <div class="cc-proximas">
        <small>Próximas faturas</small>
        <div class="mini-grafico">${proximas.map((p) => `<div title="${nomeMes(p.m)}: ${brl(p.v)}"><span>${p.v ? brlCurto(p.v) : "–"}</span><i style="height:${Math.max(3, pct(p.v, maxP))}%"></i><em>${nomeMes(p.m, true)}</em></div>`).join("")}</div>
      </div>
      <div class="lista cc-compras">
        ${c.compras.length ? c.compras.map((x) => `
          <button class="compra" data-a="editar" data-id="${x.compra.id}">
            <span><b>${esc(x.compra.descricao)}</b><small>${esc(x.compra.grupo)} · ${x.de > 1 ? `parcela ${x.n} de ${x.de} · total ${brl(x.compra.valor)}` : "à vista"}</small></span>
            <b>${brl(x.valor)}</b>
          </button>`).join("") : `<p class="vazio">Nenhuma compra na fatura deste mês.</p>`}
      </div>
      <button class="add" data-a="nova-compra" data-cartao="${c.id}">${I.mais} Lançar compra neste cartão</button>
    </div>
  </section>`;
}

function formCartao(c, padrao = {}) {
  const novo = !c;
  c = c || { grupo: padrao.grupo || grupos()[0].nome, descricao: "", valor: 0, dia: 14, fechamento: 7, obs: "" };
  return `
  <h2>${novo ? "Novo cartão de crédito" : "Editar cartão"}</h2>
  <form data-form="cartao" data-id="${c.id || ""}" novalidate>
    <span class="rotulo">De quem é</span>
    <div class="grupos-escolha">${grupos().map((g) => `<label style="--cor:${g.cor}"><input type="radio" name="grupo" value="${esc(g.nome)}" ${c.grupo === g.nome ? "checked" : ""}><span>${esc(g.nome)}</span></label>`).join("")}</div>
    <div class="dupla largura-2-1">
      ${campo("Nome do cartão", `<input name="descricao" required value="${esc(c.descricao)}" placeholder="Ex.: Santander, Nubank" ${novo ? "autofocus" : ""}>`)}
      ${campo("Limite", `<div class="dinheiro"><i>R$</i><input name="valor" inputmode="decimal" placeholder="0,00" value="${valorCampo(c.valor)}"></div>`)}
    </div>
    <div class="dupla">
      ${campo("Dia do vencimento", `<select name="dia">${opcoesDia(c.dia)}</select>`)}
      ${campo("Dia do fechamento", `<select name="fechamento">${opcoesDia(c.fechamento)}</select>`, "Compras a partir desse dia vão para a fatura seguinte")}
    </div>
    ${campo("Observação", `<input name="obs" value="${esc(c.obs)}" placeholder="Opcional">`)}
    <div class="acoes-linha">
      <button class="btn btn-principal" type="submit">${novo ? "Cadastrar cartão" : "Salvar"}</button>
      ${!novo ? `<button class="btn btn-perigo" type="button" data-a="apagar" data-id="${c.id}">Apagar cartão</button>` : ""}
    </div>
  </form>`;
}

function formCompra(p, padrao = {}) {
  const novo = !p;
  const cartoes = estado.contas.filter((x) => x.tipo === "cartao");
  const cartao = p ? cartoes.find((x) => x.descricao === p.cartao) : cartoes.find((x) => x.id === padrao.cartao) || cartoes[0];
  const inicio = p?.inicio || (estado.mes === mesAtual() ? mesDaFatura(hojeISO(), cartao) : estado.mes);
  p = p || { grupo: cartao.grupo, descricao: "", valor: 0, parcelas: 1, obs: "" };
  return `
  <h2>${novo ? "Compra no cartão" : "Editar compra"}</h2>
  <form data-form="compra" data-id="${p.id || ""}" novalidate>
    ${campo("Cartão", `<select name="cartaoId">${cartoes.map((x) => `<option value="${x.id}" ${x.id === cartao?.id ? "selected" : ""}>${esc(x.descricao)} · vence dia ${x.dia || "—"}</option>`).join("")}</select>`)}
    <span class="rotulo">Quem comprou</span>
    <div class="grupos-escolha">${grupos().map((g) => `<label style="--cor:${g.cor}"><input type="radio" name="grupo" value="${esc(g.nome)}" ${p.grupo === g.nome ? "checked" : ""}><span>${esc(g.nome)}</span></label>`).join("")}</div>
    <div class="dupla largura-2-1">
      ${campo("O que foi", `<input name="descricao" required value="${esc(p.descricao)}" placeholder="Ex.: Mercado, Pneu, Presente" ${novo ? "autofocus" : ""}>`)}
      ${campo("Valor total", `<div class="dinheiro"><i>R$</i><input name="valor" inputmode="decimal" placeholder="0,00" value="${valorCampo(p.valor)}"></div>`)}
    </div>
    <div class="dupla">
      ${campo("Parcelas", `<select name="parcelas">${Array.from({ length: 24 }, (_, k) => `<option value="${k + 1}" ${Number(p.parcelas) === k + 1 ? "selected" : ""}>${k ? `${k + 1}x` : "À vista"}</option>`).join("")}</select>`)}
      ${campo("1ª parcela na fatura de", `<input type="month" name="inicio" required value="${inicio}">`, novo ? "Já calculado pelo dia de fechamento" : "")}
    </div>
    <p class="dica calc" data-calc-compra></p>
    ${campo("Observação", `<input name="obs" value="${esc(p.obs)}" placeholder="Opcional">`)}
    <div class="acoes-linha">
      <button class="btn btn-principal" type="submit">${novo ? "Lançar compra" : "Salvar"}</button>
      ${!novo ? `<button class="btn btn-perigo" type="button" data-a="apagar" data-id="${p.id}">Apagar compra</button>` : ""}
    </div>
  </form>`;
}
function atualizarCompra(trocouCartao = false) {
  const f = $modal.querySelector('form[data-form="compra"]');
  if (!f) return;
  const cartao = conta(f.cartaoId.value);
  if (trocouCartao && !f.dataset.id && cartao && estado.mes === mesAtual()) f.inicio.value = mesDaFatura(hojeISO(), cartao);
  const alvo = f.querySelector("[data-calc-compra]");
  const v = lerValor(f.valor.value), n = Number(f.parcelas.value), ini = f.inicio.value;
  if (!cartao || !ini) return (alvo.textContent = "");
  const vence = (m) => `${String(cartao.dia || 1).padStart(2, "0")}/${m.slice(5)}/${m.slice(2, 4)}`;
  const livre = cartao.valor - limiteUsadoSem(cartao, { id: f.dataset.id });
  alvo.innerHTML = `${n > 1 ? `${n}x de <b>${brl(Math.ceil(v / n) || 0)}</b>: ` : ""}cai na fatura que vence em <b>${vence(ini)}</b>${n > 1 ? ` até <b>${vence(somarMes(ini, n - 1))}</b>` : ""}.<br>Limite livre no ${esc(cartao.descricao)}: <b class="${v > livre ? "vermelho" : ""}">${brl(Math.max(0, livre))}</b>${v > livre ? " · essa compra passa do limite!" : ""}`;
}

// ----- Dívidas -----
function abaDividas(r) {
  const abertas = r.dividasAbertas;
  const quitadas = r.dividas.filter((c) => c.pagos.length);
  const porGrupo = grupos().map((g) => ({ ...g, lista: abertas.filter((c) => c.grupo === g.nome) })).filter((g) => g.lista.length);
  return `
  <div class="divida-topo">
    <div><small>Total em aberto</small><b>${brl(r.totalDividas)}</b><em>${abertas.length} dívidas${abertas.filter((c) => !c.valor).length ? ` · ${abertas.filter((c) => !c.valor).length} ainda sem valor` : ""}</em></div>
    <p class="dica">Aqui ficam Serasa, empréstimos, limites e acordos que ainda não viraram parcelas. Elas não entram na soma do mês. Quando fizerem um acordo, edite e troque para “Parcelada”.</p>
  </div>
  <div class="quadro">
    ${porGrupo.map((g) => `
      <section class="coluna" style="--cor:${g.cor}">
        <header><div><h3>${esc(g.nome)}</h3><small>${g.lista.length} em aberto</small></div><b>${brl(g.lista.reduce((s, c) => s + c.valor, 0))}</b></header>
        <div class="lista">${g.lista.sort((a, b) => b.valor - a.valor).map((c) => `
          <div class="conta divida" style="--cor:${g.cor}">
            <button class="conta-meio" data-a="editar" data-id="${c.id}"><b>${esc(c.descricao)}</b>${c.obs ? `<small class="obs">${esc(c.obs)}</small>` : ""}</button>
            <span class="valor ${c.valor ? "" : "sem"}">${c.valor ? brl(c.valor) : "sem valor"}</span>
            <button class="btn-quitar" data-a="quitar" data-id="${c.id}">Quitei</button>
          </div>`).join("")}</div>
        <button class="add" data-a="nova" data-grupo="${esc(g.nome)}" data-tipo="divida">${I.mais} Dívida</button>
      </section>`).join("") || `<p class="vazio grande">Nenhuma dívida em aberto. 🎉</p>`}
  </div>
  ${quitadas.length ? `
  <section class="quitadas">
    <h3>Quitadas ✓</h3>
    ${quitadas.map((c) => `<div class="conta pago" style="--cor:${corDe(c.grupo)}"><button class="conta-meio" data-a="editar" data-id="${c.id}"><b>${esc(c.descricao)}</b><small>${esc(c.grupo)} · quitada em ${mesBR(c.pagos[0])}</small></button><span class="valor">${brl(c.valor)}</span><button class="btn-quitar desfazer" data-a="desquitar" data-id="${c.id}">Desfazer</button></div>`).join("")}
  </section>` : ""}`;
}

// ---------------------------------------------------------------------------
//  Janelas (formulário, ajustes, confirmação)
// ---------------------------------------------------------------------------
function abrirModal(html, largo = false) {
  $modal.innerHTML = `<div class="janela ${largo ? "larga" : ""}" role="dialog" aria-modal="true"><button class="fechar" data-a="fechar" aria-label="Fechar">${I.x}</button>${html}</div>`;
  $modal.classList.add("aberto");
  document.body.classList.add("travado");
  setTimeout(() => $modal.querySelector("[autofocus]")?.focus({ preventScroll: true }), 200);
}
function fecharModal() {
  $modal.classList.remove("aberto");
  document.body.classList.remove("travado");
  setTimeout(() => { if (!$modal.classList.contains("aberto")) $modal.innerHTML = ""; }, 250);
}
let respostaConfirmar = null;
function confirmar(texto, botao = "Apagar") {
  return new Promise((ok) => {
    respostaConfirmar = ok;
    abrirModal(`<h2>Tem certeza?</h2><p class="dica">${texto}</p><div class="acoes-linha"><button class="btn btn-perigo" data-a="confirmar-sim">${botao}</button><button class="btn btn-secundario" data-a="confirmar-nao">Cancelar</button></div>`);
  });
}

const campo = (rotulo, input, dica = "") => `<label class="campo"><span>${rotulo}</span>${input}${dica ? `<small class="dica">${dica}</small>` : ""}</label>`;
const opcoesDia = (atual) => `<option value="">Sem dia</option>` + Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}" ${Number(atual) === i + 1 ? "selected" : ""}>Dia ${i + 1}</option>`).join("");

function formConta(c, padrao = {}) {
  const novo = !c;
  c = c || { grupo: padrao.grupo || grupos()[0].nome, tipo: padrao.tipo || "fixa", dia: padrao.dia || null, valor: 0, descricao: "", obs: "", pagos: [], inicio: "", fim: "", parcelas: null };
  const nParcela = c.tipo === "parcelada" && c.inicio ? difMes(c.inicio, estado.mes) + 1 : 1;
  const tipoBtn = (t, nome, sub) => `<label class="tipo-op"><input type="radio" name="tipo" value="${t}" ${c.tipo === t ? "checked" : ""}><span><b>${nome}</b><small>${sub}</small></span></label>`;
  return `
  <h2>${novo ? "Nova conta" : "Editar conta"}</h2>
  <form data-form="conta" data-id="${c.id || ""}" novalidate>
    <span class="rotulo">De quem é</span>
    <div class="grupos-escolha">
      ${grupos().map((g) => `<label style="--cor:${g.cor}"><input type="radio" name="grupo" value="${esc(g.nome)}" ${c.grupo === g.nome ? "checked" : ""}><span>${esc(g.nome)}</span></label>`).join("")}
    </div>
    <div class="dupla largura-2-1">
      ${campo("Descrição", `<input name="descricao" required value="${esc(c.descricao)}" placeholder="Ex.: Aluguel, Cartão da loja, Canva" ${novo ? "autofocus" : ""}>`)}
      ${campo("Valor", `<div class="dinheiro"><i>R$</i><input name="valor" inputmode="decimal" placeholder="0,00" value="${valorCampo(c.valor)}"></div>`)}
    </div>
    <span class="rotulo">Como ela se repete</span>
    <div class="tipos">
      ${tipoBtn("fixa", "Todo mês", "Aluguel, internet, assinatura")}
      ${tipoBtn("parcelada", "Parcelada", "Tem número de parcelas")}
      ${tipoBtn("unica", "Só um mês", "Aparece uma vez e some")}
      ${tipoBtn("divida", "Dívida em aberto", "Serasa, empréstimo, limite")}
      ${tipoBtn("entrada", "Entrada", "Dinheiro que entra")}
      ${novo ? `<button type="button" class="tipo-op atalho" data-a="nova-compra"><span><b>Compra no cartão</b><small>Vai para a fatura</small></span></button>` : ""}
    </div>
    <div class="cond" data-cond="fixa entrada">
      <div class="dupla">
        ${campo("Começa em", `<input type="month" name="inicio_fixa" value="${c.tipo === "fixa" || c.tipo === "entrada" ? c.inicio : ""}">`, "Em branco: já vale")}
        ${campo("Termina em", `<input type="month" name="fim" value="${c.fim}">`, "Em branco: sem fim")}
      </div>
    </div>
    <div class="cond" data-cond="parcelada">
      <div class="dupla">
        ${campo("Total de parcelas", `<input type="number" name="parcelas" min="1" max="480" inputmode="numeric" value="${c.parcelas || ""}" placeholder="Ex.: 15">`)}
        ${campo(`Parcela de ${nomeMes(estado.mes, true)}`, `<input type="number" name="nparcela" min="1" max="480" inputmode="numeric" value="${nParcela}">`, "Ex.: está na 5ª, coloque 5")}
      </div>
      <p class="dica calc" data-calc></p>
    </div>
    <div class="cond" data-cond="unica">
      ${campo("Mês", `<input type="month" name="inicio_unica" value="${c.tipo === "unica" && c.inicio ? c.inicio : estado.mes}">`)}
    </div>
    <div class="cond" data-cond="fixa parcelada unica entrada">
      ${campo("Dia do vencimento", `<select name="dia">${opcoesDia(c.dia)}</select>`, "Aparece nesse dia no calendário")}
    </div>
    ${campo("Observação", `<input name="obs" value="${esc(c.obs)}" placeholder="Opcional">`)}
    <div class="acoes-linha">
      <button class="btn btn-principal" type="submit">${novo ? "Adicionar" : "Salvar"}</button>
      ${!novo && (c.tipo === "fixa" || c.tipo === "entrada") ? `<button class="btn btn-secundario" type="button" data-a="encerrar" data-id="${c.id}">Parar a partir de ${nomeMes(estado.mes, true)}</button>` : ""}
      ${!novo ? `<button class="btn btn-perigo" type="button" data-a="apagar" data-id="${c.id}">Apagar</button>` : ""}
    </div>
  </form>`;
}
function atualizarForm() {
  const f = $modal.querySelector('form[data-form="conta"]');
  if (!f) return;
  const tipo = f.tipo.value;
  f.querySelectorAll(".cond").forEach((el) => (el.hidden = !el.dataset.cond.split(" ").includes(tipo)));
  const calc = f.querySelector("[data-calc]");
  const n = Number(f.parcelas.value), k = Number(f.nparcela.value);
  if (tipo === "parcelada" && n && k) {
    const ini = somarMes(estado.mes, -(k - 1));
    const fim = somarMes(ini, n - 1);
    const v = lerValor(f.valor.value);
    calc.innerHTML = `Começou em <b>${nomeMes(ini, true)}</b> e termina em <b>${nomeMes(fim, true)}</b>. ${k > n ? `<span class="vermelho">A parcela atual não pode passar do total.</span>` : `Faltam ${n - k + 1} parcela${n - k + 1 > 1 ? "s" : ""}${v ? ` (${brl(v * (n - k + 1))})` : ""}.`}`;
  } else if (calc) calc.textContent = "";
}

function contaDoForm(f) {
  const d = Object.fromEntries(new FormData(f));
  const antiga = conta(f.dataset.id) || {};
  const tipo = d.tipo;
  const c = {
    id: f.dataset.id || undefined,
    grupo: d.grupo, descricao: d.descricao.trim(), valor: lerValor(d.valor), tipo,
    dia: tipo === "divida" ? null : Number(d.dia) || null,
    obs: d.obs.trim(), pagos: antiga.pagos || [],
    inicio: "", fim: "", parcelas: null,
  };
  if (!c.descricao) throw new Error("Escreva a descrição da conta.");
  if (!c.grupo) throw new Error("Escolha de quem é a conta.");
  if (tipo === "fixa" || tipo === "entrada") { c.inicio = d.inicio_fixa || ""; c.fim = d.fim || ""; if (c.inicio && c.fim && c.fim < c.inicio) throw new Error("O fim não pode ser antes do começo."); }
  if (tipo === "unica") c.inicio = d.inicio_unica || estado.mes;
  if (tipo === "parcelada") {
    const n = Number(d.parcelas), k = Number(d.nparcela) || 1;
    if (!(n >= 1)) throw new Error("Coloque o total de parcelas.");
    if (k > n) throw new Error("A parcela atual não pode passar do total.");
    c.parcelas = n; c.inicio = somarMes(estado.mes, -(k - 1));
  }
  if (tipo === "divida" && antiga.tipo !== "divida") c.pagos = [];
  return c;
}

function janelaAjustes() {
  const excel = dados.modo === "excel";
  abrirModal(`
    <h2>Ajustes</h2>
    <section class="secao">
      <h3>${I.excel} Ligação com o Excel</h3>
      ${excel ? `
        <p class="dica">Planilha: <b>${esc(dados.arquivo?.nome)}</b>, aba <b>${esc(ABA_EXCEL)}</b>.<br>Conta: ${esc(dados.usuario?.email || "")}</p>
        <p class="dica">O app confere o Excel a cada ${ATUALIZAR_A_CADA} segundos e quando você volta para a tela. O que mudar lá aparece aqui; o que mudar aqui vai para lá.</p>
        <div class="acoes-linha">
          <button class="btn btn-secundario" data-a="atualizar">${I.atualizar} Atualizar agora</button>
          <button class="btn btn-secundario" data-a="trocar-arquivo">Trocar planilha</button>
          <button class="btn btn-secundario" data-a="sair">${I.sair} Sair da conta</button>
        </div>`
      : `
        <p class="dica">${excelConfigurado() ? "Agora está salvando só neste aparelho." : "Ainda não está ligado ao Excel: as contas ficam salvas só neste aparelho. Para ligar, siga o passo a passo do README (criar o acesso na Microsoft leva uns 10 minutos)."}</p>
        ${excelConfigurado() ? `<button class="btn btn-principal" data-a="usar-excel">${I.ms} Ligar com o Excel</button>` : ""}`}
    </section>
    <section class="secao">
      <h3>${I.baixar} Importar e baixar</h3>
      <p class="dica">O CSV usa as mesmas colunas da aba “${esc(ABA_EXCEL)}”: ${COLUNAS.join(", ")}. Ao importar, contas com o mesmo ID não são duplicadas.</p>
      <div class="acoes-linha">
        <label class="btn btn-principal">Importar CSV<input type="file" accept=".csv,text/csv" data-input="csv" hidden></label>
        <button class="btn btn-secundario" data-a="baixar">${I.baixar} Baixar CSV</button>
        ${dados.modo === "local" ? `<button class="btn btn-secundario" data-a="recomecar">Voltar ao exemplo</button><button class="btn btn-perigo" data-a="limpar">Apagar tudo</button>` : ""}
      </div>
    </section>
    <p class="dica centro">Painel Financeiro · versão 1</p>`);
}

function baixarCSV() {
  const linhas = [COLUNAS, ...estado.contas.map(linhaDaConta)];
  const cel = (v) => { const s = typeof v === "number" ? String(v).replace(".", ",") : String(v ?? ""); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const csv = "﻿" + linhas.map((l) => l.map(cel).join(";")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = `contas-${estado.mes}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
}

// ---------------------------------------------------------------------------
//  Conectar ao Excel
// ---------------------------------------------------------------------------
async function irConectar(passo) {
  estado.tela = "conectar";
  estado.passo = passo;
  render();
  if (passo === "arquivo") {
    estado.arquivos = null; render();
    estado.arquivos = await dados.procurar("").catch((e) => { toast(e.message, "erro"); return []; });
    render();
  }
}
async function escolherArquivo(a) {
  dados.usar(a);
  toast("Preparando a planilha…");
  try {
    if (await dados.prepararTabela()) return irConectar("importar");
    await abrirApp();
  } catch (e) { toast(e.message, "erro"); }
}

// ---------------------------------------------------------------------------
//  Ações
// ---------------------------------------------------------------------------
async function acao(el) {
  const a = el.dataset.a;
  const c = el.dataset.id ? conta(el.dataset.id) : null;
  switch (a) {
    case "aba": estado.aba = el.dataset.aba; render(); return window.scrollTo({ top: 0, behavior: "smooth" });
    case "mes": estado.mes = somarMes(estado.mes, Number(el.dataset.n)); estado.diaSel = null; return render();
    case "mes-hoje": estado.mes = mesAtual(); estado.diaSel = null; return render();
    case "dia": estado.diaSel = Number(el.dataset.dia); render(); return document.querySelector(".painel-dia")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    case "atualizar": fecharModal(); return recarregar();
    case "nova": abrirModal(formConta(null, { grupo: el.dataset.grupo, tipo: el.dataset.tipo, dia: el.dataset.dia }), true); return atualizarForm();
    case "editar":
      if (!c) return;
      if (c.tipo === "cartao") return abrirModal(formCartao(c), true);
      if (c.tipo === "compra") { abrirModal(formCompra(c), true); return atualizarCompra(); }
      abrirModal(formConta(c), true); return atualizarForm();
    case "novo-cartao": return abrirModal(formCartao(null, { grupo: el.dataset.grupo }), true);
    case "nova-compra": {
      if (!estado.contas.some((x) => x.tipo === "cartao")) { toast("Cadastre um cartão primeiro."); return abrirModal(formCartao(null), true); }
      abrirModal(formCompra(null, { cartao: el.dataset.cartao }), true); return atualizarCompra();
    }
    case "fechar": if (respostaConfirmar) { respostaConfirmar(false); respostaConfirmar = null; } return fecharModal();
    case "confirmar-sim": respostaConfirmar?.(true); respostaConfirmar = null; return fecharModal();
    case "confirmar-nao": respostaConfirmar?.(false); respostaConfirmar = null; return fecharModal();
    case "pagar": {
      if (!c) return;
      const pago = c.pagos.includes(estado.mes);
      const pagos = pago ? c.pagos.filter((m) => m !== estado.mes) : [...c.pagos, estado.mes];
      return salvarConta({ ...c, pagos }, pago ? "Pagamento desmarcado." : `${c.descricao}: pago ✓`);
    }
    case "quitar": return salvarConta({ ...c, pagos: [mesAtual()] }, "Dívida quitada! 🎉");
    case "desquitar": return salvarConta({ ...c, pagos: [] }, "Voltou para as dívidas em aberto.");
    case "encerrar": fecharModal(); return salvarConta({ ...c, fim: somarMes(estado.mes, -1) }, `${c.descricao} não aparece mais a partir de ${nomeMes(estado.mes, true)}.`);
    case "apagar": {
      if (!c) return;
      if (c.tipo === "cartao") {
        const compras = comprasDo(c, estado.contas);
        if (!(await confirmar(`Apagar o cartão “${esc(c.descricao)}”${compras.length ? ` e as ${compras.length} compras dele` : ""}?`))) return;
        for (const x of compras) apagarConta(x.id);
        return apagarConta(c.id, "Cartão apagado.");
      }
      const sim = await confirmar(`Apagar “${esc(c.descricao)}” de todos os meses${dados.modo === "excel" ? " (e a linha dela no Excel)" : ""}?${c.tipo === "fixa" ? " Para só parar de aparecer daqui para frente, use “Parar a partir de…”." : ""}`);
      if (sim) return apagarConta(c.id, "Conta apagada.");
      return;
    }
    case "ajustes": return janelaAjustes();
    case "baixar": return baixarCSV();
    case "recomecar":
      if (!(await confirmar("Trocar tudo pelas contas de exemplo?", "Trocar"))) return;
      await dados.recomecar(); return recarregar();
    case "limpar":
      if (!(await confirmar("Apagar todas as contas deste aparelho?"))) return;
      await dados.limpar(); return recarregar();
    // Excel
    case "entrar-ms":
      try { await dados.entrar(); if (dados.usuario) await irConectar("arquivo"); } catch (e) { toast(e.message, "erro"); }
      return;
    case "escolher-arquivo": return escolherArquivo(estado.arquivos[Number(el.dataset.i)]);
    case "trocar-arquivo": fecharModal(); return irConectar("arquivo");
    case "comecar-vazio": return abrirApp();
    case "sair": fecharModal(); await dados.sair?.(); return location.reload();
    case "usar-local": localStorage.setItem("pf_modo", "local"); return location.reload();
    case "usar-excel": localStorage.removeItem("pf_modo"); return location.reload();
  }
}

document.addEventListener("click", (e) => {
  if (e.target === $modal) { if (respostaConfirmar) { respostaConfirmar(false); respostaConfirmar = null; } return fecharModal(); }
  const el = e.target.closest("[data-a]");
  if (!el || (el.form && el.type === "submit")) return;
  e.preventDefault();
  acao(el).catch((err) => toast(err.message, "erro"));
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && $modal.classList.contains("aberto")) { respostaConfirmar?.(false); respostaConfirmar = null; fecharModal(); }
  if ((e.key === "Enter" || e.key === " ") && e.target.matches("div[data-a]")) { e.preventDefault(); acao(e.target); }
});
document.addEventListener("input", (e) => {
  const k = e.target.dataset.input;
  if (k === "busca") {
    estado.busca = e.target.value;
    const pos = e.target.selectionStart;
    render();
    const novo = document.querySelector('[data-input="busca"]');
    novo.focus(); novo.setSelectionRange(pos, pos);
  } else if (k === "pendentes") { estado.soPendentes = e.target.checked; render(); }
  else if (e.target.closest("#modal form")) { atualizarForm(); atualizarCompra(); }
});
document.addEventListener("change", (e) => {
  if (e.target.dataset.input === "csv") return importarArquivo(e.target);
  if (e.target.closest("#modal form")) { atualizarForm(); atualizarCompra(e.target.name === "cartaoId"); }
});

async function importarArquivo(input) {
  const arq = input.files?.[0];
  input.value = "";
  if (!arq) return;
  try {
    const buf = await arq.arrayBuffer();
    let texto = new TextDecoder("utf-8").decode(buf);
    if (texto.includes("\ufffd")) texto = new TextDecoder("windows-1252").decode(buf); // CSV salvo pelo Excel antigo
    const linhas = lerCSV(texto);
    if (!linhas.length) throw new Error("Não achei nenhuma conta nesse arquivo.");
    fecharModal();
    toast(`Importando ${linhas.length} contas…`);
    estado.sync = { estado: "salvando", em: Date.now() };
    renderSync();
    await dados.importar(linhas);
    estado.sync = { estado: "ok", em: Date.now() };
    toast(`${linhas.length} contas importadas ✓`);
    if (estado.tela !== "app") return abrirApp();
    await recarregar();
  } catch (e) {
    estado.sync = { estado: "ok", em: Date.now() };
    toast(e.message, "erro");
  }
}
document.addEventListener("submit", async (e) => {
  const f = e.target.closest("form[data-form]");
  if (!f) return;
  e.preventDefault();
  try {
    switch (f.dataset.form) {
      case "conta": {
        const c = contaDoForm(f);
        const novo = !c.id;
        if (novo) c.id = "c" + Math.random().toString(36).slice(2, 10);
        fecharModal();
        if (c.tipo !== "divida" && c.tipo !== "entrada" && !noMes(c, estado.mes, estado.contas)) toast("Salvo. Ela não aparece neste mês: confira as datas.");
        return salvarConta(c, novo ? "Conta adicionada ✓" : "Conta salva ✓");
      }
      case "cartao": {
        const d = Object.fromEntries(new FormData(f));
        const antigo = conta(f.dataset.id);
        const nome = d.descricao.trim();
        if (!nome) throw new Error("Dê um nome para o cartão.");
        if (estado.contas.some((x) => x.tipo === "cartao" && x.descricao.toLowerCase() === nome.toLowerCase() && x.id !== antigo?.id)) throw new Error("Já existe um cartão com esse nome.");
        const limite = lerValor(d.valor);
        if (!limite) throw new Error("Coloque o limite do cartão.");
        const cartao = { ...(antigo || { id: "c" + Math.random().toString(36).slice(2, 10), pagos: [], inicio: "", fim: "", parcelas: null, cartao: "" }), tipo: "cartao", grupo: d.grupo, descricao: nome, valor: limite, dia: Number(d.dia) || null, fechamento: Number(d.fechamento) || null, obs: d.obs.trim() };
        fecharModal();
        // Trocou o nome: as compras acompanham.
        if (antigo && antigo.descricao !== nome) for (const x of comprasDo(antigo, estado.contas)) salvarConta({ ...x, cartao: nome });
        return salvarConta(cartao, antigo ? "Cartão salvo ✓" : "Cartão cadastrado ✓");
      }
      case "compra": {
        const d = Object.fromEntries(new FormData(f));
        const antiga = conta(f.dataset.id);
        const cartao = conta(d.cartaoId);
        if (!cartao) throw new Error("Escolha o cartão.");
        if (!d.descricao.trim()) throw new Error("Escreva o que foi comprado.");
        const valor = lerValor(d.valor);
        if (!valor) throw new Error("Coloque o valor da compra.");
        if (!d.inicio) throw new Error("Escolha a fatura da primeira parcela.");
        const compra = { ...(antiga || { id: "c" + Math.random().toString(36).slice(2, 10), pagos: [], fim: "", dia: null, fechamento: null }), tipo: "compra", cartao: cartao.descricao, grupo: d.grupo, descricao: d.descricao.trim(), valor, parcelas: Number(d.parcelas) || 1, inicio: d.inicio, obs: d.obs.trim() };
        fecharModal();
        const livre = cartao.valor - limiteUsadoSem(cartao, compra);
        const passou = valor > livre;
        return salvarConta(compra, passou ? `⚠️ Lançada, mas passou do limite do ${cartao.descricao} (livre: ${brl(Math.max(0, livre))})` : antiga ? "Compra salva ✓" : "Compra lançada no cartão ✓");
      }
      case "buscar-arquivo":
        estado.arquivos = null; render();
        estado.arquivos = await dados.procurar(f.texto.value.trim()).catch((err) => { toast(err.message, "erro"); return []; });
        return render();
      case "link-arquivo":
        if (!f.link.value.trim()) throw new Error("Cole o link do Excel.");
        return escolherArquivo(await dados.porLink(f.link.value));
    }
  } catch (err) { toast(err.message, "erro"); }
});

render();
iniciar();
