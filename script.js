"use strict";

// ==========================================
// CONFIGURAÇÃO
// ==========================================
const SUPABASE_URL = "https://wkyxbpuronxldycuejeb.supabase.co";
const SUPABASE_KEY = "sb_publishable_I26XAGQOKH7ojKbcCW7AYA_n4yRYATA";
const TABELA = "estoque_toners";
const TAB_MOV = "movimentacoes";
const CHAVE_TEMA = "tema_estoque_toners_nasp";
const CHAVE_ATLAS = "atlas_aberto_nasp";

const db = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

const MAPA_ARMARIOS = {
  "1": "TONERS E786 & 4303",
  "2": "TONERS 432",
  "3": "TONER X579",
  "4": "TONERS E645",
  "NENHUM": "CAIXA DE FORA"
};

const COR_POR_CODIGO = {
  W9150MC: "Preto",   W9151MC: "Ciano",   W9152MC: "Amarelo", W9153MC: "Magenta",
  W9250MC: "Preto",   W9251MC: "Ciano",   W9252MC: "Amarelo", W9253MC: "Magenta",
  W2150XC: "Preto",   W2151XC: "Ciano",   W2152XC: "Amarelo", W2153XC: "Magenta",
  W9008MZ: "Preto",   W9024MZ: "Preto",   W1332AC: "Preto",   W1330XZ: "Preto",
  Q7432A: "N/A"
};

const LOCAIS_MAPA = ["1", "2", "3", "4", "NENHUM"];
const CORES = ["Preto", "Ciano", "Magenta", "Amarelo", "N/A"];
const CORES_CMYK = ["Preto", "Ciano", "Magenta", "Amarelo"];
const MINIMO_PADRAO = 4;
const ROTULO = { critico: "Crítico", baixo: "Baixo", ok: "Normal" };

const $ = id => document.getElementById(id);
const somar = lista => lista.reduce((s, t) => s + Number(t.quantidade || 0), 0);
const norm = s => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const plural = (n, s, p) => `${n} ${n === 1 ? s : p}`;

let estoque = [];
let movs = [];
let idEditando = null;
let idDestacado = null;
let usuarioEmail = "";
let movDisponivel = true;
let modoRecuperacao = false;
let chartArmarios = null;
let chartCores = null;
let timerToast = null;
const ocupados = new Set();

function escapar(v) {
  return String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function mostrarToast(msg, tipo = "sucesso") {
  let t = $("toastSistema");
  if (!t) {
    t = document.createElement("div");
    t.id = "toastSistema";
    t.className = "toast-notificacao";
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.toggle("erro", tipo === "erro");
  clearTimeout(timerToast);
  requestAnimationFrame(() => t.classList.add("visivel"));
  timerToast = setTimeout(() => t.classList.remove("visivel"), 3200);
}

function mostrarMsg(el, texto) { el.textContent = texto; el.hidden = false; }

function animarContador(id, alvo) {
  const el = $(id);
  const de = Number(el.dataset.v ?? 0);
  el.dataset.v = alvo;
  if (de === alvo) { el.textContent = alvo; return; }
  const inicio = performance.now();
  (function passo(agora) {
    const p = Math.min((agora - inicio) / 500, 1);
    el.textContent = Math.round(de + (alvo - de) * (1 - Math.pow(1 - p, 3)));
    if (p < 1) requestAnimationFrame(passo);
  })(inicio);
}

function quando(iso) {
  const d = new Date(iso);
  const h = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const igual = (a, b) => a.toDateString() === b.toDateString();
  if (igual(d, new Date())) return `Hoje, ${h}`;
  if (igual(d, new Date(Date.now() - 864e5))) return `Ontem, ${h}`;
  return `${d.toLocaleDateString("pt-BR")} ${h}`;
}

// ==========================================
// REGRAS DE ESTOQUE
// ==========================================
const status = t => (t.quantidade <= Math.floor(t.minimo / 2) ? "critico" : t.quantidade < t.minimo ? "baixo" : "ok");
const abaixoDoMinimo = () => estoque.filter(t => t.quantidade < t.minimo);
const classeCor = cor => {
  const c = norm(cor || "");
  if (c === "n/a") return "c-na";
  return ["preto", "ciano", "magenta", "amarelo"].includes(c) ? `c-${c}` : "c-padrao";
};
const compraSugerida = t => Math.max(t.minimo * 2 - t.quantidade, 1);
const movsHoje = () => movs.filter(m => new Date(m.criado_em).toDateString() === new Date().toDateString());

function previsoes() {
  const limite = Date.now() - 14 * 864e5;
  const saidas = new Map();
  movs.filter(m => m.tipo === "saida" && new Date(m.criado_em).getTime() >= limite)
    .forEach(m => saidas.set(m.toner_id, (saidas.get(m.toner_id) || 0) + m.quantidade));
  return estoque
    .map(t => ({ t, saidas: saidas.get(t.id) || 0 }))
    .filter(p => p.saidas > 0)
    .map(p => ({ ...p, porDia: p.saidas / 14, dias: p.t.quantidade / (p.saidas / 14) }))
    .sort((a, b) => a.dias - b.dias);
}
const fmtDias = d => (d < 1 ? "menos de 1 dia" : `~${Math.round(d)} dia${Math.round(d) === 1 ? "" : "s"}`);

// ==========================================
// TEMA
// ==========================================
function aplicarTema(tema) {
  const escuro = tema === "escuro";
  document.body.classList.toggle("tema-escuro", escuro);
  document.querySelectorAll(".js-icone-tema").forEach(u => u.setAttribute("href", escuro ? "#i-lua" : "#i-sol"));
  document.querySelectorAll(".js-tema").forEach(b => { b.title = escuro ? "Tema escuro (clique para claro)" : "Tema claro (clique para escuro)"; });
  if (estoque.length) atualizarGraficos();
}
function temaInicial() {
  try { const s = localStorage.getItem(CHAVE_TEMA); if (s === "claro" || s === "escuro") return s; } catch (e) { /* ignora */ }
  return "escuro";
}
document.querySelectorAll(".js-tema").forEach(btn => btn.addEventListener("click", () => {
  const novo = document.body.classList.contains("tema-escuro") ? "claro" : "escuro";
  try { localStorage.setItem(CHAVE_TEMA, novo); } catch (e) { /* ignora */ }
  aplicarTema(novo);
}));
aplicarTema(temaInicial());
$("dataHoje").textContent = new Date().toLocaleDateString("pt-BR");

// ==========================================
// TELAS E AUTENTICAÇÃO
// ==========================================
function mostrarTela(tela) {
  $("telaLogin").hidden = tela !== "login";
  $("telaNovaSenha").hidden = tela !== "novaSenha";
  $("sistemaPrincipal").hidden = tela !== "sistema";
  $("temaLogin").hidden = tela === "sistema";
  if (tela !== "sistema") fecharModais();
}

async function mostrarSistema() {
  try {
    const { data: { session } } = await db.auth.getSession();
    usuarioEmail = session?.user?.email || "";
  } catch (e) { usuarioEmail = ""; }
  $("avatarUsuario").title = usuarioEmail || "Usuário logado";
  mostrarTela("sistema");
  iniciarAtlas();
  await carregarEstoque();
}

function abrirNovaSenha(viaEmail) {
  modoRecuperacao = viaEmail;
  $("novaSenhaErro").hidden = true;
  $("formNovaSenha").reset();
  mostrarTela("novaSenha");
}

document.addEventListener("click", e => {
  const olho = e.target.closest("[data-olho]");
  if (!olho) return;
  const input = $(olho.dataset.olho);
  const mostrar = input.type === "password";
  input.type = mostrar ? "text" : "password";
  olho.querySelector("use").setAttribute("href", mostrar ? "#i-olho-off" : "#i-olho");
});

$("formLogin").addEventListener("submit", async e => {
  e.preventDefault();
  $("loginErro").hidden = true;
  $("loginSucesso").hidden = true;
  if (!db) return mostrarMsg($("loginErro"), "Não foi possível carregar o Supabase. Verifique sua internet e recarregue a página.");

  const btn = $("btnEntrar");
  btn.disabled = true;
  btn.textContent = "Entrando...";
  try {
    const { error } = await db.auth.signInWithPassword({ email: $("loginEmail").value.trim(), password: $("loginSenha").value });
    if (error) throw error;
    $("formLogin").reset();
    await mostrarSistema();
  } catch (err) {
    console.error("Erro no login:", err);
    mostrarMsg($("loginErro"), "E-mail ou senha inválidos. Verifique os dados e tente novamente.");
  } finally {
    btn.disabled = false;
    btn.textContent = "Entrar";
  }
});

$("btnEsqueciSenha").addEventListener("click", async () => {
  $("loginErro").hidden = true;
  $("loginSucesso").hidden = true;
  const email = $("loginEmail").value.trim();
  if (!db) return mostrarMsg($("loginErro"), "Supabase não carregou. Recarregue a página.");
  if (!email) {
    mostrarMsg($("loginErro"), "Digite seu e-mail no campo acima para receber o link de redefinição.");
    return $("loginEmail").focus();
  }
  const btn = $("btnEsqueciSenha");
  btn.disabled = true;
  btn.textContent = "Enviando e-mail...";
  const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  btn.disabled = false;
  btn.textContent = "Esqueci minha senha";
  if (error) {
    console.error("Erro ao enviar redefinição:", error);
    return mostrarMsg($("loginErro"), "Não foi possível enviar o e-mail. Verifique o endereço digitado.");
  }
  mostrarMsg($("loginSucesso"), "Enviamos um link para o seu e-mail. Abra-o para cadastrar a nova senha.");
});

$("formNovaSenha").addEventListener("submit", async e => {
  e.preventDefault();
  const erro = $("novaSenhaErro");
  erro.hidden = true;
  const nova = $("novaSenha").value;
  if (nova.length < 6) return mostrarMsg(erro, "A nova senha deve ter pelo menos 6 caracteres.");
  if (nova !== $("confirmarNovaSenha").value) return mostrarMsg(erro, "As duas senhas não coincidem.");

  const btn = $("btnSalvarNovaSenha");
  btn.disabled = true;
  btn.textContent = "Salvando...";
  const { error } = await db.auth.updateUser({ password: nova });
  btn.disabled = false;
  btn.textContent = "Salvar nova senha";
  if (error) {
    console.error("Erro ao atualizar senha:", error);
    return mostrarMsg(erro, "Não foi possível atualizar a senha. Tente solicitar um novo link.");
  }
  mostrarToast("Senha alterada com sucesso!");
  modoRecuperacao = false;
  await mostrarSistema();
});

$("btnCancelarNovaSenha").addEventListener("click", async () => {
  const { data: { session } } = await db.auth.getSession();
  if (session && !modoRecuperacao) await mostrarSistema();
  else { modoRecuperacao = false; mostrarTela("login"); }
});

$("btnSair").addEventListener("click", async () => {
  await db.auth.signOut();
  estoque = []; movs = [];
  idEditando = null;
  mostrarTela("login");
});

async function verificarSessao() {
  if (!db) { mostrarTela("login"); return; }
  db.auth.onAuthStateChange(evento => { if (evento === "PASSWORD_RECOVERY") abrirNovaSenha(true); });
  if (location.hash.includes("type=recovery")) { abrirNovaSenha(true); return; }
  const { data: { session } } = await db.auth.getSession();
  if (session) await mostrarSistema();
  else mostrarTela("login");
}

// ==========================================
// DADOS
// ==========================================
async function carregarMovs() {
  const { data, error } = await db.from(TAB_MOV).select("*").order("criado_em", { ascending: false }).limit(300);
  if (error) {
    console.warn("Histórico indisponível:", error.message);
    movDisponivel = false;
    movs = [];
    return;
  }
  movDisponivel = true;
  movs = data || [];
}

async function carregarEstoque() {
  const { data, error } = await db.from(TABELA).select("*").order("id", { ascending: true });
  if (error) {
    console.error("Erro ao carregar estoque:", error);
    mostrarToast("Erro ao conectar com o banco de dados.", "erro");
    return;
  }
  estoque = (data || []).map(i => ({
    id: i.id,
    item: i.item || "Cartucho de Toner HP",
    tipo: i.tipo || "LASER JET",
    numArmario: String(i.num_armario || "1"),
    armario: i.armario || MAPA_ARMARIOS[i.num_armario] || "",
    prateleira: String(i.prateleira || "-"),
    modelo: i.modelo || "",
    cor: i.cor || "",
    localidade: i.localidade || "NASP",
    departamento: i.departamento || "CENTRAL DE CÓPIAS",
    quantidade: Number(i.quantidade ?? 0),
    estoqueInicial: Number(i.estoque_inicial ?? i.quantidade ?? 0),
    minimo: Number(i.estoque_minimo ?? MINIMO_PADRAO)
  }));
  await carregarMovs();
  renderizar();
}

async function registrarMov(t, tipo, qtd, antes, depois) {
  if (!movDisponivel) return;
  const { error } = await db.from(TAB_MOV).insert([{
    toner_id: t.id, modelo: t.modelo, cor: t.cor, num_armario: t.numArmario,
    tipo, quantidade: qtd, qtd_antes: antes, qtd_depois: depois, usuario: usuarioEmail
  }]);
  if (error) { console.warn("Movimentação não registrada:", error.message); movDisponivel = false; }
}

async function movimentar(id, tipo, qtd) {
  const t = estoque.find(i => i.id === id);
  if (!t || ocupados.has(id)) return false;
  qtd = Number(qtd);
  if (!Number.isInteger(qtd) || qtd <= 0) { mostrarToast("Informe uma quantidade válida (1 ou mais).", "erro"); return false; }

  const antes = t.quantidade;
  const depois = tipo === "entrada" ? antes + qtd : antes - qtd;
  if (depois < 0) { mostrarToast(`Estoque insuficiente: ${t.modelo} tem só ${antes} un.`, "erro"); return false; }

  ocupados.add(id);
  const { error } = await db.from(TABELA).update({ quantidade: depois }).eq("id", id);
  if (error) {
    ocupados.delete(id);
    console.error("Erro ao atualizar quantidade:", error);
    mostrarToast("Não foi possível atualizar a quantidade.", "erro");
    return false;
  }
  await registrarMov(t, tipo, qtd, antes, depois);
  ocupados.delete(id);
  idDestacado = id;
  mostrarToast(`${tipo === "entrada" ? "Entrada" : "Saída"} de ${qtd} un. · ${t.modelo}: ${antes} → ${depois}`);
  await carregarEstoque();
  setTimeout(() => { idDestacado = null; }, 1500);
  return true;
}

// ==========================================
// RENDERIZAÇÃO
// ==========================================
function renderizar() {
  renderKpis();
  renderBanner();
  renderMapa();
  renderReposicao();
  renderTabela();
  renderMovs();
  renderAtlasScan();
  atualizarGraficos();
}

function renderKpis() {
  const hoje = movsHoje();
  const entradas = hoje.filter(m => m.tipo === "entrada").length;
  const saidas = hoje.filter(m => m.tipo === "saida").length;
  const abaixo = abaixoDoMinimo();
  const criticos = estoque.filter(t => status(t) === "critico").length;

  animarContador("totalUnidades", somar(estoque));
  $("subUnidades").textContent = plural(estoque.length, "registro", "registros");
  animarContador("totalModelos", new Set(estoque.map(t => t.modelo).filter(Boolean)).size);
  $("subModelos").textContent = "códigos distintos";
  animarContador("kpiAbaixo", abaixo.length);
  $("subAbaixo").textContent = `${plural(criticos, "crítico", "críticos")}`;
  animarContador("kpiMovHoje", hoje.length);
  $("subMovHoje").textContent = movDisponivel ? `${plural(entradas, "entrada", "entradas")} · ${plural(saidas, "saída", "saídas")}` : "histórico desativado";

  const badge = $("badgeRep");
  badge.hidden = abaixo.length === 0;
  badge.textContent = abaixo.length;
}

function renderBanner() {
  const abaixo = abaixoDoMinimo();
  $("alertaBanner").hidden = abaixo.length === 0;
  if (!abaixo.length) return;
  const crit = abaixo.filter(t => status(t) === "critico");
  $("alertaTitulo").textContent = `${plural(abaixo.length, "item abaixo", "itens abaixo")} do estoque mínimo`;
  const nomes = crit.slice(0, 3).map(t => t.modelo || "sem código").join(", ");
  $("alertaTexto").textContent = crit.length
    ? `${plural(crit.length, "em nível crítico", "em nível crítico")}: ${nomes}${crit.length > 3 ? "…" : ""}. Sem reposição, a Central de Cópias pode parar.`
    : "Nenhum em nível crítico, mas vale planejar a reposição.";
}

function renderMapa() {
  $("mapaArmarios").innerHTML = LOCAIS_MAPA.map(n => {
    const itens = estoque.filter(t => t.numArmario === n);
    const total = somar(itens);
    const pct = somar(estoque) ? (total / somar(estoque)) * 100 : 0;
    const porCor = CORES_CMYK.map(c => somar(itens.filter(t => norm(t.cor) === norm(c))));
    const crit = itens.some(t => status(t) === "critico");
    const baixo = itens.some(t => status(t) === "baixo");
    const st = crit ? ["critico", "Crítico"] : baixo ? ["baixo", "Atenção"] : ["ok", "Normal"];
    const titulo = n === "NENHUM" ? "Caixa de Fora" : `Armário ${n}`;
    const sub = n === "4" ? "TONERS E645 / E646 / E647" : (MAPA_ARMARIOS[n] || "");
    return `
      <div class="arm ${crit ? "cr" : ""}">
        <div class="t">${titulo}<span class="st ${st[0]}">${st[1]}</span></div>
        <div class="s">${escapar(sub)}</div>
        <div class="n">${total}<small> un. · ${pct.toFixed(1).replace(".", ",")}%</small></div>
        <div class="stack">${CORES_CMYK.map((c, i) => porCor[i] ? `<i class="${classeCor(c)}" style="width:${(porCor[i] / total) * 100}%"></i>` : "").join("")}</div>
        <div class="cores">${CORES_CMYK.map((c, i) => `<span><i class="dot ${classeCor(c)}"></i>${c}<b>${porCor[i]}</b></span>`).join("")}</div>
      </div>`;
  }).join("");
}

function listaReposicao() {
  return abaixoDoMinimo().sort((a, b) => a.quantidade / (a.minimo || 1) - b.quantidade / (b.minimo || 1) || a.quantidade - b.quantidade);
}

function renderReposicao() {
  const lista = listaReposicao().slice(0, 6);
  $("listaReposicao").innerHTML = lista.length
    ? lista.map(t => {
      const local = t.numArmario === "NENHUM" ? "Caixa de Fora" : `Arm. ${escapar(t.numArmario)} (Prat. ${escapar(t.prateleira)})`;
      return `
        <div class="ri">
          <div><b>${escapar(t.modelo || "Sem código")}</b><small>${escapar(t.cor || "-")} · ${local} · ${t.quantidade}/${t.minimo} un.</small></div>
          <button type="button" data-acao="repor" data-id="${t.id}">Repor</button>
          <div class="lv"><i class="${status(t)}" style="width:${Math.max(6, Math.min(100, (t.quantidade / (t.minimo || 1)) * 100))}%"></i></div>
        </div>`;
    }).join("")
    : `<div class="vazio-msg">Tudo certo! Nenhum item abaixo do mínimo.</div>`;
}

function filtrar() {
  const busca = norm($("pesquisa").value).trim();
  const arm = $("filtroNumArmario").value;
  const cor = $("filtroCor").value;
  const st = $("filtroStatus").value;
  return estoque.filter(t => {
    const texto = norm([t.item, t.tipo, t.armario, t.numArmario, t.prateleira, t.modelo, t.cor].join(" "));
    return texto.includes(busca) && (!arm || t.numArmario === arm) && (!cor || t.cor === cor) && (!st || status(t) === st);
  });
}

function renderTabela() {
  const lista = filtrar();
  $("listaEstoque").innerHTML = lista.length
    ? lista.map((t, i) => {
      const localTitulo = t.numArmario === "NENHUM" ? "CAIXA DE FORA" : `Armário ${escapar(t.numArmario)}`;
      const localSub = t.numArmario === "NENHUM" ? "Sem prateleira" : `${escapar(t.armario)} · Prat. ${escapar(t.prateleira)}`;
      return `
        <tr class="${idDestacado === t.id ? "linha-destaque" : ""}" style="animation-delay:${Math.min(i * 0.03, 0.4)}s">
          <td><strong>${escapar(t.item)}</strong><small class="sub-linha">${escapar(t.tipo)}</small></td>
          <td><strong>${escapar(t.modelo || "-")}</strong></td>
          <td><span class="cl"><i class="dot ${classeCor(t.cor)}"></i>${escapar(t.cor || "-")}</span></td>
          <td><strong>${localTitulo}</strong><small class="sub-linha">${localSub}</small></td>
          <td>${escapar(t.localidade)}<small class="sub-linha">${escapar(t.departamento)}</small></td>
          <td><span class="q">
            <button type="button" data-acao="menos" data-id="${t.id}" title="Dar baixa de 1" ${t.quantidade <= 0 ? "disabled" : ""}>−</button>
            <b>${t.quantidade}</b>
            <button type="button" data-acao="mais" data-id="${t.id}" title="Entrada de 1">+</button></span></td>
          <td>${t.estoqueInicial}</td>
          <td><span class="st ${status(t)}">${ROTULO[status(t)]}</span></td>
          <td><div class="acoes">
            <button type="button" data-acao="entrada" data-id="${t.id}" title="Registrar entrada">Entrada</button>
            <button type="button" data-acao="saida" data-id="${t.id}" title="Registrar saída">Saída</button>
            <button type="button" data-acao="editar" data-id="${t.id}">Editar</button>
            <button type="button" class="excluir" data-acao="excluir" data-id="${t.id}">Excluir</button>
          </div></td>
        </tr>`;
    }).join("")
    : `<tr><td colspan="9" class="vazio">Nenhum item encontrado.</td></tr>`;
}

function renderMovs() {
  const box = $("timelineMovs");
  if (!movDisponivel) {
    $("subMovs").textContent = "Histórico desativado";
    box.innerHTML = `<div class="aviso-sql">O histórico ainda não está ativo.</div>`;
    return;
  }
  const lista = movs.slice(0, 18);
  $("subMovs").textContent = movs.length ? `Mostrando as ${lista.length} mais recentes de ${movs.length}` : "Entradas, saídas e ajustes";
  const nomes = { entrada: "Entrada", saida: "Saída", ajuste: "Ajuste" };
  const simbolos = { entrada: "+", saida: "−", ajuste: "±" };
  box.innerHTML = lista.length
    ? lista.map(m => `
      <div class="mov-card">
        <div class="ic ${m.tipo}">${simbolos[m.tipo] || "±"}</div>
        <div>
          <p><b>${nomes[m.tipo] || "Movimento"} de ${m.quantidade}</b> · ${escapar(m.modelo || "-")}</p>
          <small><i class="dot ${classeCor(m.cor)}"></i>${escapar(m.cor || "-")} · ${m.num_armario === "NENHUM" ? "Caixa de Fora" : `Armário ${escapar(m.num_armario || "-")}`}</small>
          <small>${m.qtd_antes ?? "?"} → ${m.qtd_depois ?? "?"} un. · ${quando(m.criado_em)}${m.usuario ? ` · ${escapar(String(m.usuario).split("@")[0])}` : ""}</small>
        </div>
      </div>`).join("")
    : `<p class="painel-sub sem-mov" style="margin:0">Nenhuma movimentação registrada ainda.</p>`;
}

// ==========================================
// GRÁFICOS
// ==========================================
$("btnToggleDashboard").addEventListener("click", () => {
  const box = $("conteudoDashboard");
  const oculto = box.hidden;
  box.hidden = !oculto;
  $("btnToggleDashboard").textContent = oculto ? "Ocultar gráficos" : "Mostrar gráficos";
  if (oculto) atualizarGraficos();
});

function atualizarGraficos() {
  const escuro = document.body.classList.contains("tema-escuro");
  const corTexto = escuro ? "#cbd5e1" : "#334155";
  const corGrade = escuro ? "rgba(148,163,184,.15)" : "rgba(148,163,184,.25)";
  const corTitulo = escuro ? "#ffffff" : "#0f1b33";
  const PALETA = ["#0a0a0a", "#00c8ff", "#f01ef0", "#ffd400", "#94a3b8"];
  const contornoPreto = escuro ? "#7d8aa3" : "#0a0a0a";

  const totaisArm = LOCAIS_MAPA.map(n => somar(estoque.filter(t => t.numArmario === n)));
  const totaisCor = CORES.map(c => somar(estoque.filter(t => norm(t.cor) === norm(c))));
  const totalCor = totaisCor.reduce((a, b) => a + b, 0);

  $("legendaCores").innerHTML = CORES.map((c, i) => `
    <li><i style="background:${PALETA[i]};${i === 0 ? `box-shadow:0 0 0 1px ${contornoPreto}` : ""}"></i><span>${c}</span><b>${totalCor ? ((totaisCor[i] / totalCor) * 100).toFixed(1) : "0.0"}%</b></li>`).join("");

  if (!window.Chart || $("conteudoDashboard").hidden || $("relatorios").classList.contains("minimizado")) return;

  const rotulos = {
    id: "rotulos",
    afterDatasetsDraw(c) {
      const { ctx } = c;
      ctx.save(); ctx.fillStyle = corTitulo; ctx.font = "600 13px Inter, sans-serif"; ctx.textAlign = "center";
      c.getDatasetMeta(0).data.forEach((b, i) => ctx.fillText(totaisArm[i], b.x, b.y - 8));
      ctx.restore();
    }
  };
  const centro = {
    id: "centro",
    afterDraw(c) {
      const { ctx, chartArea: { left, right, top, bottom } } = c;
      const x = (left + right) / 2, y = (top + bottom) / 2;
      ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillStyle = corTitulo; ctx.font = "700 26px Sora, sans-serif"; ctx.fillText(totalCor, x, y - 8);
      ctx.fillStyle = corTexto; ctx.font = "12px Inter, sans-serif"; ctx.fillText("Total", x, y + 14);
      ctx.restore();
    }
  };

  if (chartArmarios) chartArmarios.destroy();
  chartArmarios = new Chart($("graficoArmarios"), {
    type: "bar",
    data: { labels: ["Armário 1", "Armário 2", "Armário 3", "Armário 4", "Caixa de Fora"], datasets: [{ data: totaisArm, backgroundColor: "#1d8cff", borderRadius: 4, maxBarThickness: 48 }] },
    plugins: [rotulos],
    options: {
      responsive: true, maintainAspectRatio: false, animation: { duration: 500 }, layout: { padding: { top: 22 } },
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: corTexto }, grid: { display: false } },
        y: { beginAtZero: true, ticks: { color: corTexto, precision: 0 }, grid: { color: corGrade } }
      }
    }
  });

  if (chartCores) chartCores.destroy();
  chartCores = new Chart($("graficoCores"), {
    type: "doughnut",
    data: { labels: CORES, datasets: [{ data: totaisCor, backgroundColor: PALETA, borderColor: PALETA.map((_, i) => (i === 0 ? contornoPreto : escuro ? "#0c1a33" : "#ffffff")), borderWidth: 3 }] },
    plugins: [centro],
    options: { responsive: true, maintainAspectRatio: false, animation: { duration: 500 }, cutout: "66%", plugins: { legend: { display: false } } }
  });
}

// ==========================================
// MODAIS
// ==========================================
function abrirModal(id) { $(id).hidden = false; }
function fecharModais() { document.querySelectorAll(".modal").forEach(m => { m.hidden = true; }); }
document.addEventListener("click", e => {
  if (e.target.closest("[data-fechar]") || (e.target.classList.contains("modal") && e.target === e.target.closest(".modal"))) fecharModais();
});
document.addEventListener("keydown", e => { if (e.key === "Escape") fecharModais(); });

// ==========================================
// TABELA, REPOSIÇÃO E AÇÕES
// ==========================================
let movAlvo = null;

function abrirMov(id, tipo) {
  const t = estoque.find(i => i.id === id);
  if (!t) return;
  movAlvo = { id, tipo };
  $("movTitulo").textContent = tipo === "entrada" ? "Registrar entrada" : "Registrar saída";
  const local = t.numArmario === "NENHUM" ? "Caixa de Fora" : `Armário ${t.numArmario} (Prat. ${t.prateleira})`;
  $("movSub").textContent = `${t.modelo || "Sem código"} · ${t.cor || "-"} · ${local} · atual: ${t.quantidade} un.`;
  $("movQtd").value = tipo === "entrada" && t.quantidade < t.minimo ? compraSugerida(t) : 1;
  abrirModal("modalMov");
  setTimeout(() => { $("movQtd").focus(); $("movQtd").select(); }, 50);
}

$("formMov").addEventListener("submit", async e => {
  e.preventDefault();
  if (!movAlvo) return;
  const btn = $("btnConfirmarMov");
  btn.disabled = true;
  const ok = await movimentar(movAlvo.id, movAlvo.tipo, $("movQtd").value);
  btn.disabled = false;
  if (ok) fecharModais();
});

async function aoClicarAcao(e) {
  const btn = e.target.closest("[data-acao]");
  if (!btn) return;
  const id = Number(btn.dataset.id);
  switch (btn.dataset.acao) {
    case "menos": return movimentar(id, "saida", 1);
    case "mais": return movimentar(id, "entrada", 1);
    case "entrada": return abrirMov(id, "entrada");
    case "saida": return abrirMov(id, "saida");
    case "repor": return abrirMov(id, "entrada");
    case "editar": return abrirForm(id);
    case "excluir": return excluir(id);
  }
}
$("listaEstoque").addEventListener("click", aoClicarAcao);
$("listaReposicao").addEventListener("click", aoClicarAcao);

async function excluir(id) {
  if (!confirm("Deseja realmente excluir este item?")) return;
  const { error } = await db.from(TABELA).delete().eq("id", id);
  if (error) {
    console.error("Erro ao excluir:", error);
    return mostrarToast("Não foi possível excluir do banco de dados.", "erro");
  }
  mostrarToast("Item removido do estoque.");
  await carregarEstoque();
}

$("pesquisa").addEventListener("input", renderTabela);
["filtroNumArmario", "filtroCor", "filtroStatus"].forEach(id => $(id).addEventListener("change", renderTabela));

function textoReposicao() {
  return listaReposicao().map(t => `${t.item} - ${t.modelo} (${t.cor}, ${t.numArmario === "NENHUM" ? "Caixa de Fora" : `Arm. ${t.numArmario}`}): atual ${t.quantidade} / mín. ${t.minimo} → comprar ${compraSugerida(t)}`).join("\n");
}

function abrirReposicao() {
  const lista = listaReposicao();
  if (!lista.length) { mostrarToast("Nenhum item abaixo do mínimo."); return false; }
  $("corpoReposicao").innerHTML = lista.map(t => `
    <tr>
      <td>${escapar(t.item)}</td>
      <td><strong>${escapar(t.modelo)}</strong></td>
      <td><span class="cl"><i class="dot ${classeCor(t.cor)}"></i>${escapar(t.cor)}</span></td>
      <td>${t.numArmario === "NENHUM" ? "Caixa de Fora" : `Arm. ${escapar(t.numArmario)} (Prat. ${escapar(t.prateleira)})`}</td>
      <td>${t.quantidade}</td>
      <td>${t.minimo}</td>
      <td><b>${compraSugerida(t)}</b></td>
    </tr>`).join("");
  abrirModal("modalRep");
  return true;
}

$("btnListaRep").addEventListener("click", abrirReposicao);
$("btnVerTodosRep").addEventListener("click", abrirReposicao);
$("btnVerItens").addEventListener("click", () => $("reposicao").scrollIntoView({ behavior: "smooth" }));
$("btnCopiarRep").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(textoReposicao()); mostrarToast("Lista copiada!"); }
  catch (e) { mostrarToast("Não foi possível copiar automaticamente.", "erro"); }
});
$("btnPdfRep").addEventListener("click", () => gerarPdf({
  titulo: "LISTA DE REPOSIÇÃO — TONERS E TAMBORES HP", arquivo: "reposicao_toners_NASP.pdf",
  cabecalho: ["ITEM", "CÓDIGO", "COR", "LOCAL", "ATUAL", "MÍNIMO", "COMPRAR"],
  linhas: listaReposicao().map(t => [t.item, t.modelo, t.cor, t.numArmario === "NENHUM" ? "CAIXA DE FORA" : `Arm. ${t.numArmario} - Prat. ${t.prateleira}`, t.quantidade, t.minimo, compraSugerida(t)])
}));

// ==========================================
// FORMULÁRIO (modal)
// ==========================================
$("numArmario").addEventListener("change", function () {
  $("armario").value = MAPA_ARMARIOS[this.value] || "";
  if (this.value === "NENHUM") $("prateleira").value = "-";
  else if ($("prateleira").value === "-") $("prateleira").value = "1";
});

$("modelo").addEventListener("change", function () {
  $("cor").value = COR_POR_CODIGO[this.value] || "";
  if (this.value === "W1332AC") $("itemTipo").value = "Tambor de Imagem HP";
  else if (this.value) $("itemTipo").value = "Cartucho de Toner HP";
});

function limparFormulario() {
  $("formulario").reset();
  $("itemTipo").value = "Cartucho de Toner HP";
  $("tipoImpressao").value = "LASER JET";
  $("numArmario").value = "1";
  $("armario").value = MAPA_ARMARIOS["1"];
  $("prateleira").value = "1";
  $("modelo").value = "";
  $("cor").value = "";
  $("localidade").value = "N
