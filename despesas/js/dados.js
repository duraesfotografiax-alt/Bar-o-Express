// Dados do painel. Duas formas de guardar, com o mesmo jeito de usar:
//  - Excel no OneDrive (pela Microsoft Graph), quando MS_CLIENT_ID está preenchido;
//  - só neste aparelho (localStorage), no modo demonstração.
// As duas trabalham com as mesmas linhas da tabela "Contas".
import { MS_CLIENT_ID, ABA_EXCEL, TABELA_EXCEL } from "./config.js";
import { lerMes, lerMeses, lerValor, lerTipo, mesBR, TIPOS } from "./modelo.js";
import { CONTAS_PLANILHA } from "./exemplo.js";

export const COLUNAS = ["ID", "Grupo", "Descrição", "Valor", "Dia", "Tipo", "Início", "Fim", "Parcelas", "Pago em", "Observação", "Cartão", "Fechamento"];
const FORMATOS = ["@", "@", "@", "#,##0.00", "0", "@", "@", "@", "0", "@", "@", "@", "0"];
const novoId = () => "c" + Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 8);
const semAcento = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

// Linha do Excel (lista de valores) ↔ conta usada no app.
function mapaColunas(cabecalho) {
  const m = {};
  cabecalho.forEach((h, i) => {
    const n = semAcento(h);
    const k = COLUNAS.find((c) => semAcento(c) === n) || (n.startsWith("obs") ? "Observação" : n.startsWith("pago") ? "Pago em" : null);
    if (k && m[k] === undefined) m[k] = i;
  });
  return m;
}
export function contaDaLinha(valores, mapa) {
  const v = (k) => (mapa[k] === undefined ? "" : valores[mapa[k]]);
  const descricao = String(v("Descrição") ?? "").trim();
  if (!descricao && !v("Valor")) return null; // linha vazia
  const tipo = lerTipo(v("Tipo"));
  return {
    id: String(v("ID") ?? "").trim(),
    grupo: String(v("Grupo") ?? "").trim() || "Sem grupo",
    descricao: descricao || "(sem nome)",
    valor: lerValor(v("Valor")),
    dia: Math.min(31, Math.max(0, parseInt(v("Dia"), 10) || 0)) || null,
    tipo,
    inicio: lerMes(v("Início")),
    fim: lerMes(v("Fim")),
    parcelas: parseInt(v("Parcelas"), 10) || null,
    pagos: lerMeses(v("Pago em")),
    obs: String(v("Observação") ?? "").trim(),
    cartao: tipo === "compra" ? String(v("Cartão") ?? "").trim() : "",
    fechamento: tipo === "cartao" ? Math.min(31, Math.max(0, parseInt(v("Fechamento"), 10) || 0)) || null : null,
  };
}
export const linhaDaConta = (c) => [
  c.id, c.grupo, c.descricao, c.valor / 100, c.dia || "", TIPOS[c.tipo].curto,
  mesBR(c.inicio), mesBR(c.fim), c.tipo === "parcelada" || c.tipo === "compra" ? c.parcelas || "" : "",
  [...new Set(c.pagos)].sort().map(mesBR).join(", "), c.obs || "",
  c.tipo === "compra" ? c.cartao || "" : "", c.tipo === "cartao" ? c.fechamento || "" : "",
];
const linhaDoExemplo = ([grupo, descricao, valor, dia, tipo, inicio, fim, parcelas, pagos, obs, cartao = "", fechamento = null]) =>
  linhaDaConta({ id: novoId(), grupo, descricao, valor: Math.round(valor * 100), dia, tipo, inicio, fim, parcelas, pagos: pagos ? [pagos] : [], obs, cartao, fechamento });
export const linhasDoExemplo = () => CONTAS_PLANILHA.map(linhaDoExemplo);

// Lê um CSV (separado por ; ou ,) com as colunas do app e devolve as linhas prontas.
export function lerCSV(texto) {
  texto = texto.replace(/^\ufeff/, "");
  const primeira = texto.split(/\r?\n/)[0] || "";
  const sep = (primeira.match(/;/g) || []).length >= (primeira.match(/,/g) || []).length ? ";" : ",";
  const linhas = [];
  let campo = "", linha = [], aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (aspas) {
      if (ch === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (ch === '"') aspas = false;
      else campo += ch;
    } else if (ch === '"') aspas = true;
    else if (ch === sep) { linha.push(campo); campo = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && texto[i + 1] === "\n") i++;
      linha.push(campo); linhas.push(linha); linha = []; campo = "";
    } else campo += ch;
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha); }
  const [cab, ...corpo] = linhas;
  const mapa = mapaColunas(cab || []);
  if (mapa["Descrição"] === undefined || mapa.Valor === undefined) throw new Error("O arquivo precisa ter pelo menos as colunas Descrição e Valor.");
  return corpo.map((l) => contaDaLinha(l, mapa)).filter(Boolean).map((c) => linhaDaConta({ ...c, id: c.id || novoId() }));
}

// ---------------------------------------------------------------------------
//  Só neste aparelho
// ---------------------------------------------------------------------------
export function criarLocal(chave = "pf_linhas") {
  const ler = () => { try { return JSON.parse(localStorage.getItem(chave)) ?? null; } catch { return null; } };
  const gravar = (l) => { try { localStorage.setItem(chave, JSON.stringify(l)); } catch {} };
  const mapa = mapaColunas(COLUNAS);
  // Enquanto só tiver o exemplo, importar troca tudo em vez de misturar.
  const exemplo = { get: () => localStorage.getItem(chave + "_exemplo") === "1", set: (v) => { try { localStorage.setItem(chave + "_exemplo", v ? "1" : "0"); } catch {} } };
  if (!ler()) { gravar(linhasDoExemplo()); exemplo.set(true); }
  return {
    modo: "local",
    descricao: "Salvo só neste aparelho",
    async listar() { return ler().map((l) => contaDaLinha(l, mapa)).filter(Boolean); },
    async salvar(c) {
      const linhas = ler();
      const conta = { ...c, id: c.id || novoId() };
      const i = linhas.findIndex((l) => l[0] === conta.id);
      if (i >= 0) linhas[i] = linhaDaConta(conta); else linhas.push(linhaDaConta(conta));
      gravar(linhas);
      exemplo.set(false);
      return conta;
    },
    async apagar(id) { gravar(ler().filter((l) => l[0] !== id)); exemplo.set(false); },
    async importar(novas) {
      const ids = new Set(novas.map((l) => l[0]));
      gravar([...(exemplo.get() ? [] : ler().filter((l) => !ids.has(l[0]))), ...novas]);
      exemplo.set(false);
    },
    async recomecar() { gravar(linhasDoExemplo()); exemplo.set(true); },
    async limpar() { gravar([]); exemplo.set(false); },
  };
}

// ---------------------------------------------------------------------------
//  Excel no OneDrive (Microsoft Graph)
// ---------------------------------------------------------------------------
const GRAPH = "https://graph.microsoft.com/v1.0";
const ESCOPOS = ["User.Read", "Files.ReadWrite.All"];
const letra = (n) => { let s = ""; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
const numeroColuna = (s) => [...s].reduce((t, ch) => t * 26 + ch.charCodeAt(0) - 64, 0) - 1;
const linkCompartilhado = (url) => "u!" + btoa(unescape(encodeURIComponent(url.trim()))).replace(/=+$/, "").replace(/\//g, "_").replace(/\+/g, "-");

function carregarScript(src) {
  return new Promise((ok, erro) => {
    const s = document.createElement("script");
    s.src = src; s.onload = ok; s.onerror = () => erro(new Error("Não foi possível carregar o login da Microsoft. Confira a internet."));
    document.head.appendChild(s);
  });
}

export function criarExcel() {
  let pca, conta;
  let arquivo = (() => { try { return JSON.parse(localStorage.getItem("pf_arquivo")); } catch { return null; } })();
  const base = () => `/drives/${arquivo.driveId}/items/${arquivo.itemId}/workbook`;
  const aba = () => `/worksheets/${encodeURIComponent(ABA_EXCEL)}`;

  async function token() {
    try {
      return (await pca.acquireTokenSilent({ scopes: ESCOPOS, account: conta })).accessToken;
    } catch {
      try { return (await pca.acquireTokenPopup({ scopes: ESCOPOS, account: conta })).accessToken; }
      catch { await pca.acquireTokenRedirect({ scopes: ESCOPOS, account: conta }); }
    }
  }

  async function graph(metodo, caminho, corpo, tentativa = 0) {
    const r = await fetch(GRAPH + caminho, {
      method: metodo,
      headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json" },
      body: corpo ? JSON.stringify(corpo) : undefined,
    }).catch(() => { throw new Error("Sem conexão com a internet."); });
    if ((r.status === 429 || r.status === 503 || r.status === 504) && tentativa < 3) {
      await new Promise((ok) => setTimeout(ok, (Number(r.headers.get("Retry-After")) || 2 ** tentativa) * 1000));
      return graph(metodo, caminho, corpo, tentativa + 1);
    }
    if (r.status === 204) return null;
    const json = await r.json().catch(() => null);
    if (!r.ok) {
      const e = new Error(traduzir(r.status, json?.error));
      e.status = r.status; e.codigo = json?.error?.code;
      throw e;
    }
    return json;
  }
  function traduzir(status, erro) {
    const c = erro?.code || "";
    if (status === 401) return "O login venceu. Entre de novo com a Microsoft.";
    if (status === 403 || c === "accessDenied") return "Sem permissão para editar esse Excel. Peça para quem é dono compartilhar com edição.";
    if (status === 404) return "Não encontrei o arquivo ou a tabela no Excel.";
    if (status === 409 || c.includes("EditModeCannotAcquireLock")) return "O Excel está ocupado. Tente de novo em alguns segundos.";
    return erro?.message || `Erro do Excel (${status}).`;
  }

  // Lê a tabela inteira. Devolve as contas e onde cada uma está na planilha.
  async function lerTabela() {
    const r = await graph("GET", `${base()}/tables/${TABELA_EXCEL}/range?$select=address,values`);
    const m = String(r.address).match(/!?\$?([A-Z]+)\$?(\d+):\$?([A-Z]+)\$?(\d+)$/);
    const [, colIni, linIni] = m;
    const [cab, ...corpo] = r.values;
    const mapa = mapaColunas(cab);
    const itens = [];
    const semId = [];
    corpo.forEach((valores, i) => {
      const c = contaDaLinha(valores, mapa);
      if (!c) return;
      const pos = { indice: i, linha: Number(linIni) + 1 + i };
      if (!c.id) { c.id = novoId(); semId.push({ c, pos }); }
      itens.push({ c, pos });
    });
    const info = { colIni: numeroColuna(colIni), colunas: cab.length, mapa };
    // Linhas digitadas direto no Excel ganham um ID para o app achar depois.
    if (semId.length && mapa.ID !== undefined) {
      for (const { c, pos } of semId) {
        const col = letra(info.colIni + mapa.ID);
        await graph("PATCH", `${base()}${aba()}/range(address='${col}${pos.linha}')`, { values: [[c.id]] }).catch(() => {});
      }
    }
    return { itens, info };
  }
  const enderecoLinha = (info, linha) => `${letra(info.colIni)}${linha}:${letra(info.colIni + info.colunas - 1)}${linha}`;
  // Coloca os valores na ordem das colunas que o Excel tem (o usuário pode ter mudado a ordem).
  const naOrdem = (info, linha) => {
    const out = Array(info.colunas).fill("");
    COLUNAS.forEach((k, i) => { if (info.mapa[k] !== undefined) out[info.mapa[k]] = linha[i]; });
    return out;
  };
  const formatosNaOrdem = (info) => {
    const out = Array(info.colunas).fill("General");
    COLUNAS.forEach((k, i) => { if (info.mapa[k] !== undefined) out[info.mapa[k]] = FORMATOS[i]; });
    return out;
  };

  return {
    modo: "excel",
    get descricao() { return arquivo ? `Excel: ${arquivo.nome}` : "Excel"; },
    get arquivo() { return arquivo; },
    get usuario() { return conta ? { nome: conta.name || conta.username, email: conta.username } : null; },

    async iniciar() {
      if (!window.msal) await carregarScript("https://cdn.jsdelivr.net/npm/@azure/msal-browser@2.39.0/lib/msal-browser.min.js");
      pca = new window.msal.PublicClientApplication({
        auth: { clientId: MS_CLIENT_ID, authority: "https://login.microsoftonline.com/common", redirectUri: location.origin + location.pathname },
        cache: { cacheLocation: "localStorage" },
      });
      if (pca.initialize) await pca.initialize();
      const volta = await pca.handleRedirectPromise().catch(() => null);
      conta = volta?.account || pca.getAllAccounts()[0] || null;
    },
    async entrar() {
      try {
        conta = (await pca.loginPopup({ scopes: ESCOPOS, prompt: "select_account" })).account;
      } catch (e) {
        if (String(e?.errorCode).includes("popup")) return pca.loginRedirect({ scopes: ESCOPOS, prompt: "select_account" });
        if (String(e?.errorCode).includes("user_cancelled")) throw new Error("Login cancelado.");
        throw new Error(e?.errorMessage || e?.message || "Não foi possível entrar.");
      }
    },
    async sair() {
      const c = conta; conta = null;
      localStorage.removeItem("pf_arquivo"); arquivo = null;
      await pca.logoutPopup({ account: c }).catch(() => pca.logoutRedirect({ account: c }));
    },

    // Planilhas do OneDrive (as suas e as compartilhadas com você).
    async procurar(texto = "") {
      const minhas = await graph("GET", `/me/drive/root/search(q='${encodeURIComponent((texto || "xlsx").replace(/'/g, "''"))}')?$top=50&$select=id,name,parentReference,lastModifiedDateTime,file`).catch(() => ({ value: [] }));
      const comigo = await graph("GET", `/me/drive/sharedWithMe?$top=50`).catch(() => ({ value: [] }));
      const lista = [
        ...minhas.value.map((f) => ({ itemId: f.id, driveId: f.parentReference?.driveId, nome: f.name, quando: f.lastModifiedDateTime, compartilhado: false })),
        ...comigo.value.map((f) => ({ itemId: f.remoteItem?.id || f.id, driveId: f.remoteItem?.parentReference?.driveId || f.parentReference?.driveId, nome: f.name, quando: f.lastModifiedDateTime, compartilhado: true })),
      ];
      const t = semAcento(texto);
      return lista.filter((f) => /\.xlsx$/i.test(f.nome) && f.driveId && (!t || semAcento(f.nome).includes(t)))
        .sort((a, b) => String(b.quando).localeCompare(String(a.quando)));
    },
    async porLink(url) {
      const f = await graph("GET", `/shares/${linkCompartilhado(url)}/driveItem?$select=id,name,parentReference`);
      if (!/\.xlsx$/i.test(f.name)) throw new Error("Esse link não é de um arquivo Excel (.xlsx).");
      return { itemId: f.id, driveId: f.parentReference.driveId, nome: f.name };
    },
    usar(a) { arquivo = a; localStorage.setItem("pf_arquivo", JSON.stringify(a)); },

    // Cria a aba "App Contas" com a tabela "Contas", se ainda não existir. Devolve true se criou.
    async prepararTabela() {
      let existe = false;
      try { await graph("GET", `${base()}/tables/${TABELA_EXCEL}?$select=name`); existe = true; }
      catch (e) { if (e.status !== 404) throw e; }
      if (existe) {
        // Tabela criada por uma versão antiga: acrescenta as colunas que faltam (ex.: Cartão, Fechamento).
        const cols = await graph("GET", `${base()}/tables/${TABELA_EXCEL}/columns?$select=name`).catch(() => ({ value: [] }));
        const tem = new Set(cols.value.map((c) => semAcento(c.name)));
        if (tem.size) for (const nome of COLUNAS) if (!tem.has(semAcento(nome))) await graph("POST", `${base()}/tables/${TABELA_EXCEL}/columns/add`, { values: [[nome]] }).catch(() => {});
        return false;
      }
      try { await graph("POST", `${base()}/worksheets/add`, { name: ABA_EXCEL }); }
      catch (e) { if (!String(e.codigo).includes("Exists") && e.status !== 409 && e.status !== 400) throw e; }
      const fim = letra(COLUNAS.length - 1);
      await graph("PATCH", `${base()}${aba()}/range(address='A1:${fim}1')`, { values: [COLUNAS] });
      const t = await graph("POST", `${base()}${aba()}/tables/add`, { address: `A1:${fim}1`, hasHeaders: true });
      await graph("PATCH", `${base()}/tables/${t.id}`, { name: TABELA_EXCEL, style: "TableStyleMedium7" }).catch(() =>
        graph("PATCH", `${base()}/tables/${t.id}`, { name: TABELA_EXCEL }));
      // Colunas de mês ficam como texto, para o Excel não trocar "11/2026" por data.
      const texto = (n) => Array.from({ length: n }, () => ["@"]);
      for (const col of ["G", "H", "J", "L"]) await graph("PATCH", `${base()}${aba()}/range(address='${col}2:${col}600')`, { numberFormat: texto(599) }).catch(() => {});
      return true;
    },

    async listar() { return (await lerTabela()).itens.map((x) => x.c); },
    async salvar(c) {
      const conta = { ...c, id: c.id || novoId() };
      const { itens, info } = await lerTabela();
      const achou = itens.find((x) => x.c.id === conta.id);
      const valores = naOrdem(info, linhaDaConta(conta));
      if (achou) {
        await graph("PATCH", `${base()}${aba()}/range(address='${enderecoLinha(info, achou.pos.linha)}')`, { numberFormat: [formatosNaOrdem(info)], values: [valores] });
      } else {
        await graph("POST", `${base()}/tables/${TABELA_EXCEL}/rows/add`, { values: [valores] });
      }
      return conta;
    },
    async apagar(id) {
      const { itens, info } = await lerTabela();
      const achou = itens.find((x) => x.c.id === id);
      if (!achou) return;
      try {
        await graph("DELETE", `${base()}/tables/${TABELA_EXCEL}/rows/itemAt(index=${achou.pos.indice})`);
      } catch {
        await graph("POST", `${base()}${aba()}/range(address='${enderecoLinha(info, achou.pos.linha)}')/delete`, { shift: "Up" });
      }
    },
    async importar(novas) {
      const { itens, info } = await lerTabela();
      const existentes = new Set(itens.map((x) => x.c.id));
      const linhas = novas.filter((l) => !existentes.has(l[0])).map((l) => naOrdem(info, l));
      for (let i = 0; i < linhas.length; i += 200) await graph("POST", `${base()}/tables/${TABELA_EXCEL}/rows/add`, { values: linhas.slice(i, i + 200) });
      const r = await graph("GET", `${base()}/tables/${TABELA_EXCEL}/rows/itemAt(index=0)?$select=values`).catch(() => null);
      if (r && r.values?.[0]?.every((x) => x === "" || x === null)) await graph("DELETE", `${base()}/tables/${TABELA_EXCEL}/rows/itemAt(index=0)`).catch(() => {});
      await graph("POST", `${base()}${aba()}/range(address='A:${letra(COLUNAS.length - 1)}')/format/autofitColumns`).catch(() => {});
      return linhas.length;
    },
  };
}

export const excelConfigurado = () => Boolean(MS_CLIENT_ID);
