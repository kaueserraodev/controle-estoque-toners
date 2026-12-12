"use strict";

// ==========================================
// CONFIGURAÇÃO (chaves do Supabase mantidas)
// ==========================================
const SUPABASE_URL = "https://wkyxbpuronxldycuejeb.supabase.co";
const SUPABASE_KEY = "sb_publishable_I26XAGQOKH7ojKbcCW7AYA_n4yRYATA";
const TABELA = "estoque_toners";
const TAB_MOV = "movimentacoes";
const CHAVE_TEMA = "tema_estoque_toners_nasp";
const CHAVE_ATLAS = "atlas_aberto_nasp";

// Se a biblioteca não carregar, o resto da página (tema etc.) continua funcionando
const db = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

const MAPA_ARMARIOS = { "1": "TONERS E786 & 4303", "2": "TONERS 432", "3": "TONER X579", "4": "TONERS E645" };
const MODELO_PADRAO = "HP Color LaserJet Pro";
const COR_POR_CODIGO = { W2150XC: "Preto", W2151XC: "Ciano", W2152XC: "Amarelo", W2153XC: "Magenta" };
const CORES = ["Preto", "Ciano", "Magenta", "Amarelo"];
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
// TEMA (não depende do Supabase)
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
    console.warn("Histórico indisponível (rode o supabase.sql):", error.message);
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
    numArmario: String(i.num_armario || "1"),
    armario: i.armario || MAPA_ARMARIOS[i.num_armario] || "",
    serie: i.serie || "",
    modeloCompleto: i.modelo_completo || "",
    modelo: i.modelo || "",
    cor: i.cor || "",
    localidade: i.localidade || "NASP",
    departamento: i.departamento || "CENTRAL DE CÓPIAS",
    quantidade: Number(i.quantidade ?? 0),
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
  $("alertaTitulo").textContent = `${plural(abaixo.length, "toner abaixo", "toners abaixo")} do estoque mínimo`;
  const nomes = crit.slice(0, 3).map(t => t.modelo || "sem código").join(", ");
  $("alertaTexto").textContent = crit.length
    ? `${plural(crit.length, "em nível crítico", "em nível crítico")}: ${nomes}${crit.length > 3 ? "…" : ""}. Sem reposição, a Central de Cópias pode parar.`
    : "Nenhum em nível crítico, mas vale planejar a reposição.";
}

function renderMapa() {
  $("mapaArmarios").innerHTML = ["1", "2", "3", "4"].map(n => {
    const itens = estoque.filter(t => t.numArmario === n);
    const total = somar(itens);
    const pct = somar(estoque) ? (total / somar(estoque)) * 100 : 0;
    const porCor = CORES.map(c => somar(itens.filter(t => norm(t.cor) === norm(c))));
    const crit = itens.some(t => status(t) === "critico");
    const baixo = itens.some(t => status(t) === "baixo");
    const st = crit ? ["critico", "Crítico"] : baixo ? ["baixo", "Atenção"] : ["ok", "Normal"];
    return `
      <div class="arm ${crit ? "cr" : ""}">
        <div class="t">Armário ${n}<span class="st ${st[0]}">${st[1]}</span></div>
        <div class="s">${escapar(MAPA_ARMARIOS[n])}</div>
        <div class="n">${total}<small> un. · ${pct.toFixed(1).replace(".", ",")}%</small></div>
        <div class="stack">${CORES.map((c, i) => porCor[i] ? `<i class="${classeCor(c)}" style="width:${(porCor[i] / total) * 100}%"></i>` : "").join("")}</div>
        <div class="cores">${CORES.map((c, i) => `<span><i class="dot ${classeCor(c)}"></i>${c}<b>${porCor[i]}</b></span>`).join("")}</div>
      </div>`;
  }).join("");
}

function listaReposicao() {
  return abaixoDoMinimo().sort((a, b) => a.quantidade / (a.minimo || 1) - b.quantidade / (b.minimo || 1) || a.quantidade - b.quantidade);
}

function renderReposicao() {
  const lista = listaReposicao().slice(0, 6);
  $("listaReposicao").innerHTML = lista.length
    ? lista.map(t => `
      <div class="ri">
        <div><b>${escapar(t.modelo || "Sem código")}</b><small>${escapar(t.cor || "-")} · Arm. ${escapar(t.numArmario)} · ${t.quantidade}/${t.minimo} un.</small></div>
        <button type="button" data-acao="repor" data-id="${t.id}">Repor</button>
        <div class="lv"><i class="${status(t)}" style="width:${Math.max(6, Math.min(100, (t.quantidade / (t.minimo || 1)) * 100))}%"></i></div>
      </div>`).join("")
    : `<div class="vazio-msg">Tudo certo! Nenhum toner abaixo do mínimo.</div>`;
}

function filtrar() {
  const busca = norm($("pesquisa").value).trim();
  const arm = $("filtroNumArmario").value;
  const cor = $("filtroCor").value;
  const st = $("filtroStatus").value;
  return estoque.filter(t => {
    const texto = norm([MAPA_ARMARIOS[t.numArmario], t.numArmario, t.serie, t.modeloCompleto, t.modelo, t.cor].join(" "));
    return texto.includes(busca) && (!arm || t.numArmario === arm) && (!cor || t.cor === cor) && (!st || status(t) === st);
  });
}

function renderTabela() {
  const lista = filtrar();
  $("listaEstoque").innerHTML = lista.length
    ? lista.map((t, i) => `
      <tr class="${idDestacado === t.id ? "linha-destaque" : ""}" style="animation-delay:${Math.min(i * 0.03, 0.4)}s">
        <td><strong>${escapar(t.modelo || "-")}</strong><small class="sub-linha">${escapar(t.modeloCompleto || "-")} · ${escapar(t.localidade)}</small></td>
        <td><span class="cl"><i class="dot ${classeCor(t.cor)}"></i>${escapar(t.cor || "-")}</span></td>
        <td>${escapar(t.numArmario)}</td>
        <td>${escapar(t.serie || "-")}</td>
        <td><span class="q">
          <button type="button" data-acao="menos" data-id="${t.id}" title="Dar baixa de 1" ${t.quantidade <= 0 ? "disabled" : ""}>−</button>
          <b>${t.quantidade}</b>
          <button type="button" data-acao="mais" data-id="${t.id}" title="Entrada de 1">+</button></span></td>
        <td>${t.minimo}</td>
        <td><span class="st ${status(t)}">${ROTULO[status(t)]}</span></td>
        <td><div class="acoes">
          <button type="button" data-acao="entrada" data-id="${t.id}" title="Registrar entrada">Entrada</button>
          <button type="button" data-acao="saida" data-id="${t.id}" title="Registrar saída">Saída</button>
          <button type="button" data-acao="editar" data-id="${t.id}">Editar</button>
          <button type="button" class="excluir" data-acao="excluir" data-id="${t.id}">Excluir</button>
        </div></td>
      </tr>`).join("")
    : `<tr><td colspan="8" class="vazio">Nenhum toner encontrado.</td></tr>`;
}

function renderMovs() {
  const box = $("timelineMovs");
  if (!movDisponivel) {
    $("subMovs").textContent = "Histórico desativado";
    box.innerHTML = `<div class="aviso-sql">O histórico ainda não está ativo. Rode o arquivo <b>supabase.sql</b> no Supabase (SQL Editor) e recarregue.</div>`;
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
          <small><i class="dot ${classeCor(m.cor)}"></i>${escapar(m.cor || "-")} · Armário ${escapar(m.num_armario || "-")}</small>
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
  const PALETA = ["#0a0a0a", "#00c8ff", "#f01ef0", "#ffd400"]; // Preto, Ciano, Magenta, Amarelo
  const contornoPreto = escuro ? "#7d8aa3" : "#0a0a0a";

  const totaisArm = ["1", "2", "3", "4"].map(n => somar(estoque.filter(t => t.numArmario === n)));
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
    data: { labels: ["Armário 1", "Armário 2", "Armário 3", "Armário 4"], datasets: [{ data: totaisArm, backgroundColor: "#1d8cff", borderRadius: 4, maxBarThickness: 54 }] },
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
  $("movSub").textContent = `${t.modelo || "Sem código"} · ${t.cor || "-"} · Armário ${t.numArmario} · atual: ${t.quantidade} un.`;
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
  if (!confirm("Deseja realmente excluir este toner?")) return;
  const { error } = await db.from(TABELA).delete().eq("id", id);
  if (error) {
    console.error("Erro ao excluir:", error);
    return mostrarToast("Não foi possível excluir do banco de dados.", "erro");
  }
  mostrarToast("Toner removido do estoque.");
  await carregarEstoque();
}

$("pesquisa").addEventListener("input", renderTabela);
["filtroNumArmario", "filtroCor", "filtroStatus"].forEach(id => $(id).addEventListener("change", renderTabela));

function textoReposicao() {
  return listaReposicao().map(t => `${t.modelo} (${t.cor}, Arm. ${t.numArmario}): atual ${t.quantidade} / mín. ${t.minimo} → comprar ${compraSugerida(t)}`).join("\n");
}

function abrirReposicao() {
  const lista = listaReposicao();
  if (!lista.length) { mostrarToast("Nenhum toner abaixo do mínimo."); return false; }
  $("corpoReposicao").innerHTML = lista.map(t => `
    <tr><td><strong>${escapar(t.modelo)}</strong></td><td><span class="cl"><i class="dot ${classeCor(t.cor)}"></i>${escapar(t.cor)}</span></td>
    <td>${escapar(t.numArmario)}</td><td>${t.quantidade}</td><td>${t.minimo}</td><td><b>${compraSugerida(t)}</b></td></tr>`).join("");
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
  titulo: "LISTA DE REPOSIÇÃO — TONERS HP", arquivo: "reposicao_toners_NASP.pdf",
  cabecalho: ["CÓDIGO", "COR", "ARMÁRIO", "ATUAL", "MÍNIMO", "COMPRAR"],
  linhas: listaReposicao().map(t => [t.modelo, t.cor, t.numArmario, t.quantidade, t.minimo, compraSugerida(t)])
}));

// ==========================================
// FORMULÁRIO (modal)
// ==========================================
$("numArmario").addEventListener("change", function () { $("armario").value = MAPA_ARMARIOS[this.value] || ""; });
$("modelo").addEventListener("change", function () { $("cor").value = COR_POR_CODIGO[this.value] || ""; });

function limparFormulario() {
  $("formulario").reset();
  $("numArmario").value = "1";
  $("armario").value = MAPA_ARMARIOS["1"];
  $("modelo").value = "";
  $("cor").value = "";
  $("modeloCompleto").value = MODELO_PADRAO;
  $("localidade").value = "NASP";
  $("departamento").value = "CENTRAL DE CÓPIAS";
  $("quantidade").value = 1;
  $("estoqueMinimo").value = MINIMO_PADRAO;
  idEditando = null;
  $("tituloFormulario").textContent = "Cadastrar toner";
}
$("btnLimpar").addEventListener("click", limparFormulario);

function abrirForm(id = null) {
  limparFormulario();
  if (id !== null) {
    const t = estoque.find(i => i.id === id);
    if (!t) return;
    idEditando = id;
    const sel = $("modelo");
    if (t.modelo && ![...sel.options].some(o => o.value === t.modelo)) sel.add(new Option(t.modelo, t.modelo));
    $("numArmario").value = t.numArmario;
    $("armario").value = MAPA_ARMARIOS[t.numArmario] || "";
    sel.value = t.modelo || "";
    $("cor").value = COR_POR_CODIGO[t.modelo] || t.cor || "";
    $("serie").value = t.serie;
    $("modeloCompleto").value = t.modeloCompleto;
    $("localidade").value = t.localidade;
    $("departamento").value = t.departamento;
    $("quantidade").value = t.quantidade;
    $("estoqueMinimo").value = t.minimo;
    $("tituloFormulario").textContent = "Editar toner";
  }
  abrirModal("modalForm");
}
$("btnNovo").addEventListener("click", () => abrirForm());

$("formulario").addEventListener("submit", async e => {
  e.preventDefault();
  const num = $("numArmario").value;
  const quantidade = Number($("quantidade").value);
  const minimo = Number($("estoqueMinimo").value);
  if (!Number.isInteger(quantidade) || quantidade < 0) return mostrarToast("Informe uma quantidade válida.", "erro");
  if (!Number.isInteger(minimo) || minimo < 0) return mostrarToast("Informe um estoque mínimo válido.", "erro");

  const registro = {
    num_armario: num,
    armario: MAPA_ARMARIOS[num],
    serie: $("serie").value.trim(),
    modelo_completo: $("modeloCompleto").value.trim(),
    modelo: $("modelo").value.trim(),
    cor: $("cor").value,
    localidade: $("localidade").value.trim(),
    departamento: $("departamento").value.trim(),
    quantidade,
    estoque_minimo: minimo
  };

  const editando = idEditando !== null;
  const idAlvo = idEditando;
  const anterior = editando ? estoque.find(i => i.id === idAlvo) : null;
  const btn = $("btnSalvar");
  btn.disabled = true;

  const gravar = () => (editando
    ? db.from(TABELA).update(registro).eq("id", idAlvo).select("id")
    : db.from(TABELA).insert([registro]).select("id"));

  let semMinimo = false;
  let { data, error } = await gravar();
  if (error && /estoque_minimo/.test(error.message || "")) {
    semMinimo = true;
    delete registro.estoque_minimo;
    ({ data, error } = await gravar());
  }
  btn.disabled = false;

  if (error) {
    console.error("Erro ao salvar:", error);
    return mostrarToast("Não foi possível salvar no banco de dados.", "erro");
  }

  const idFinal = editando ? idAlvo : data?.[0]?.id;
  const t = { id: idFinal, modelo: registro.modelo, cor: registro.cor, numArmario: num };
  if (!editando) await registrarMov(t, "entrada", quantidade, 0, quantidade);
  else if (anterior && anterior.quantidade !== quantidade) await registrarMov(t, "ajuste", Math.abs(quantidade - anterior.quantidade), anterior.quantidade, quantidade);

  idDestacado = idFinal ?? null;
  setTimeout(() => { idDestacado = null; }, 1500);
  fecharModais();
  limparFormulario();
  if (semMinimo) mostrarToast("Salvo, mas o estoque mínimo só funciona após rodar o supabase.sql.", "erro");
  else mostrarToast(editando ? "Toner atualizado com sucesso!" : "Toner cadastrado com sucesso!");
  await carregarEstoque();
});

// ==========================================
// PDF
// ==========================================
function gerarPdf({ titulo, cabecalho, linhas, arquivo, estilosColunas = {} }) {
  if (!window.jspdf) return mostrarToast("Biblioteca de PDF não carregou. Recarregue a página.", "erro");
  if (!linhas.length) return mostrarToast("Não há itens para exportar.", "erro");

  const doc = new window.jspdf.jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  doc.setFillColor(18, 59, 93);
  doc.rect(0, 0, 297, 22, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(titulo, 14, 10);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(`NASP | CENTRAL DE CÓPIAS   •   Emitido em: ${new Date().toLocaleString("pt-BR")}   •   Total em estoque: ${somar(estoque)} unidades`, 14, 17);

  doc.autoTable({
    startY: 27, head: [cabecalho], body: linhas, theme: "grid",
    styles: { fontSize: 8, cellPadding: 2.5, textColor: [30, 41, 59], lineColor: [203, 213, 225], lineWidth: 0.2 },
    headStyles: { fillColor: [18, 59, 93], textColor: [255, 255, 255], fontStyle: "bold" },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: estilosColunas
  });

  const total = doc.internal.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text("Sistema de Controle de Estoque de Toners HP — NASP / Central de Cópias", 14, doc.internal.pageSize.height - 8);
    doc.text(`Página ${p} de ${total}`, doc.internal.pageSize.width - 32, doc.internal.pageSize.height - 8);
  }
  doc.save(arquivo);
  mostrarToast("Relatório PDF gerado com sucesso!");
}

function gerarPdfEstoque() {
  gerarPdf({
    titulo: "CONTROLE DE ESTOQUE — TONERS HP", arquivo: "estoque_toners_NASP.pdf",
    cabecalho: ["ITEM", "Nº ARM.", "ARMÁRIO", "SÉRIE", "MODELO COMPLETO", "CÓDIGO TONER", "COR", "LOCALIDADE", "DEPARTAMENTO", "QTD", "MÍN.", "STATUS"],
    linhas: estoque.map((t, i) => [i + 1, t.numArmario, MAPA_ARMARIOS[t.numArmario] || t.armario || "-", t.serie || "-", t.modeloCompleto || "-", t.modelo || "-", t.cor || "-", t.localidade, t.departamento, t.quantidade, t.minimo, ROTULO[status(t)]]),
    estilosColunas: { 0: { halign: "center", cellWidth: 12 }, 1: { halign: "center", cellWidth: 16 }, 5: { fontStyle: "bold" }, 9: { halign: "center", fontStyle: "bold" }, 10: { halign: "center" } }
  });
}
$("btnPdf").addEventListener("click", gerarPdfEstoque);

// ==========================================
// ATLAS
// ==========================================
let atlasIniciado = false;
let seqPend = 0;
const pendencias = new Map();

function abrirAtlas(abrir, focar = false) {
  $("sistemaPrincipal").classList.toggle("atlas-aberto", abrir);
  try { localStorage.setItem(CHAVE_ATLAS, abrir ? "1" : "0"); } catch (e) { /* ignora */ }
  if (abrir && !atlasIniciado) {
    atlasIniciado = true;
    msgAtlas("Oi! Eu sou o <strong>ATLAS</strong>, seu assistente de estoque.<br><br>Posso <b>dar baixa ou registrar entrada</b> por comando, <b>gerar a lista de reposição</b>, <b>prever o que vai acabar</b> e explicar os números.<br><br>Experimente: <em>“dá baixa em 2 do W2150XC”</em>.");
  }
  if (abrir && focar) setTimeout(() => $("inputAtlas").focus(), 120);
}

function iniciarAtlas() {
  if (!$("atlasInsight")) {
    const ins = document.createElement("div");
    ins.id = "atlasInsight";
    ins.className = "ins";
    $("atlasMensagens").prepend(ins);
  }
  let salvo = null;
  try { salvo = localStorage.getItem(CHAVE_ATLAS); } catch (e) { /* ignora */ }
  abrirAtlas(salvo === null ? window.innerWidth >= 1500 : salvo === "1" && window.innerWidth >= 1500);
}

function renderAtlasScan() {
  const criticos = estoque.filter(t => status(t) === "critico");
  const abaixo = abaixoDoMinimo();
  const prev = previsoes();

  $("scCriticos").textContent = criticos.length;
  $("scCriticosSub").textContent = `${abaixo.length} abaixo do mín.`;
  $("scEsgota").textContent = prev.length ? fmtDias(prev[0].dias).replace("menos de 1 dia", "<1 dia") : "—";
  $("scEsgotaSub").textContent = prev.length ? prev[0].t.modelo : "sem saídas recentes";
  $("scHoje").textContent = movsHoje().length;
  $("atlasOnline").textContent = `Online · monitorando ${somar(estoque)} unidades`;

  const ins = $("atlasInsight");
  if (!ins) return;
  let tag = "STATUS", html;
  if (prev.length && prev[0].dias <= 7) {
    tag = "ALERTA DO ATLAS";
    const p = prev[0];
    html = `<b>${escapar(p.t.modelo)}</b> (${escapar(p.t.cor)}, Arm. ${p.t.numArmario}) deve acabar em <b>${fmtDias(p.dias)}</b> no ritmo atual (${p.saidas} saídas em 14 dias). Quer gerar a lista de reposição?`;
  } else if (criticos.length) {
    tag = "ALERTA DO ATLAS";
    const t = criticos.sort((a, b) => a.quantidade - b.quantidade)[0];
    html = `<b>${escapar(t.modelo)}</b> (${escapar(t.cor)}, Arm. ${t.numArmario}) está com <b>${t.quantidade} un.</b> (mínimo ${t.minimo}). ${plural(criticos.length, "item crítico", "itens críticos")} no total.`;
  } else {
    html = abaixo.length ? `${plural(abaixo.length, "item está", "itens estão")} abaixo do mínimo, mas nenhum crítico.` : "Tudo sob controle: nenhum toner abaixo do mínimo.";
  }
  ins.innerHTML = `<span class="tag">${tag}</span>${html}`;
}

function msgAtlas(html) {
  const box = $("atlasMensagens");
  const linha = document.createElement("div");
  linha.className = "linha-atlas";
  linha.innerHTML = `<svg class="mini-av" aria-hidden="true"><use href="#atlas-cabeca"/></svg>`;
  const d = document.createElement("div");
  d.className = "msg-atlas";
  d.innerHTML = html;
  linha.appendChild(d);
  box.appendChild(linha);
  box.scrollTop = box.scrollHeight;
  return d;
}

function msgUsuario(texto) {
  const box = $("atlasMensagens");
  const d = document.createElement("div");
  d.className = "msg-usuario";
  d.textContent = texto;
  box.appendChild(d);
  box.scrollTop = box.scrollHeight;
}

function perguntar(texto) {
  msgUsuario(texto);
  setTimeout(() => msgAtlas(responderAtlas(texto)), 220);
}

const NUMEROS = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };

function propor(t, tipo, qtd) {
  const antes = t.quantidade;
  const depois = tipo === "entrada" ? antes + qtd : antes - qtd;
  if (depois < 0) return `Não consigo: <b>${escapar(t.modelo)}</b> (Arm. ${t.numArmario}) tem só <b>${antes}</b> un.`;
  const key = `p${++seqPend}`;
  pendencias.set(key, { id: t.id, tipo, qtd });
  return `<b>Entendi.</b> Vou registrar ${tipo === "entrada" ? "uma <b>entrada</b>" : "uma <b>saída</b>"} de ${plural(qtd, "unidade", "unidades")}.
    <div class="row"><span>Código</span><b>${escapar(t.modelo)} · ${escapar(t.cor)}</b></div>
    <div class="row"><span>Armário</span><b>${t.numArmario}</b></div>
    <div class="row"><span>Estoque</span><b>${antes} → ${depois} un.</b></div>
    <div class="acts"><button type="button" class="y" data-atlas-ok="${key}">Confirmar</button><button type="button" class="n" data-atlas-no="${key}">Cancelar</button></div>`;
}

$("atlasMensagens").addEventListener("click", async e => {
  const ok = e.target.closest("[data-atlas-ok]");
  const no = e.target.closest("[data-atlas-no]");
  const alvo = ok || no;
  if (!alvo) return;
  const key = alvo.dataset.atlasOk || alvo.dataset.atlasNo;
  const pend = pendencias.get(key);
  alvo.closest(".acts").querySelectorAll("button").forEach(b => { b.disabled = true; });
  if (!pend) return;
  pendencias.delete(key);
  if (no) return msgAtlas("Tudo bem, cancelei. Nada foi alterado.");
  const feito = await movimentar(pend.id, pend.tipo, pend.qtd);
  const t = estoque.find(i => i.id === pend.id);
  msgAtlas(feito && t ? `Pronto! <b>${escapar(t.modelo)}</b> agora tem <b>${t.quantidade} un.</b>${status(t) !== "ok" ? ` (${ROTULO[status(t)].toLowerCase()}, mínimo ${t.minimo})` : ""}` : "Não consegui registrar. Veja a mensagem na tela.");
});

function listaHtml(itens, max = 8) {
  return itens.slice(0, max).map(t => `• <b>${escapar(t.modelo || "Sem código")}</b> (${escapar(t.cor)}) — Arm. ${t.numArmario}: <b>${t.quantidade}</b>/${t.minimo} un.`).join("<br>") + (itens.length > max ? `<br>… e mais ${itens.length - max}.` : "");
}

function responderAtlas(original) {
  const p = norm(original);
  const tem = (...ts) => ts.some(t => p.includes(t));
  const codigos = [...new Set(estoque.map(t => (t.modelo || "").toLowerCase()).filter(Boolean))];
  const codigo = codigos.find(c => p.includes(c));
  const comoFazer = /^(como|onde)\b/.test(p);
  const saida = /\b(da baixa|dar baixa|baixa|saida|retira|retirar|retirei|tirar|tirei|usei|usamos|consumi|consumimos|pegar|peguei)\b/.test(p);
  const entrada = /\b(entrada|entrou|chegou|chegaram|adicionar|adiciona|adicione|recebi|recebemos|acrescenta|acrescentar|repus|repor)\b/.test(p);
  const mArm = p.match(/armario\s*(\d)/);

  // 1) Comandos: baixa / entrada
  if (codigo && (saida || entrada) && !comoFazer) {
    let regs = estoque.filter(t => (t.modelo || "").toLowerCase() === codigo);
    if (mArm) regs = regs.filter(t => t.numArmario === mArm[1]);
    if (!regs.length) return `Não achei <b>${codigo.toUpperCase()}</b> no armário ${mArm ? mArm[1] : "informado"}.`;
    if (regs.length > 1) return `Há ${regs.length} registros de <b>${codigo.toUpperCase()}</b>:<br>${regs.map(t => `• Armário ${t.numArmario}${t.serie ? ` (série ${escapar(t.serie)})` : ""}: ${t.quantidade} un.`).join("<br>")}<br>Diga o armário, ex.: <em>“dá baixa em 2 do ${codigo.toUpperCase()} no armário ${regs[0].numArmario}”</em>.`;
    const resto = p.replace(codigo, "").replace(/armario\s*\d/, "");
    const dig = resto.match(/\d+/);
    const pal = Object.keys(NUMEROS).find(w => new RegExp(`\\b${w}\\b`).test(resto));
    const qtd = dig ? Number(dig[0]) : pal ? NUMEROS[pal] : 1;
    return propor(regs[0], saida ? "saida" : "entrada", qtd);
  }

  // 2) Lista de reposição
  if (tem("lista de reposicao", "gerar lista", "pedido de compra", "o que comprar", "comprar")) {
    const lista = listaReposicao();
    if (!lista.length) return "Nenhum toner abaixo do mínimo, então não há nada para repor agora.";
    abrirReposicao();
    return `Abri a <b>lista de reposição</b> com <b>${plural(lista.length, "item", "itens")}</b>. Você pode copiar ou exportar em PDF.<br><br>${listaHtml(lista.map(t => ({ ...t })), 5)}`;
  }

  // 3) Gráficos
  if (tem("grafico", "dashboard", "relatorios")) {
    const arm = ["1", "2", "3", "4"].map(n => ({ n, v: somar(estoque.filter(t => t.numArmario === n)) })).sort((a, b) => b.v - a.v);
    const cores = CORES.map(c => ({ c, v: somar(estoque.filter(t => norm(t.cor) === norm(c))) })).sort((a, b) => b.v - a.v);
    $("relatorios").scrollIntoView({ behavior: "smooth" });
    return `<b>Barras:</b> unidades por armário. O Armário ${arm[0].n} lidera (${arm[0].v} un.) e o Armário ${arm[3].n} tem menos (${arm[3].v} un.).<br><b>Rosca:</b> distribuição por cor. ${cores[0].c} é a maior fatia (${cores[0].v} un.) e ${cores[3].c} a menor (${cores[3].v} un.).`;
  }

  // 4) Previsão
  if (tem("acabar", "esgota", "previsao", "duracao", "quando vai")) {
    const prev = previsoes();
    if (!prev.length) return movDisponivel ? "Ainda não há saídas nos últimos 14 dias para calcular a previsão. Conforme você registrar baixas, eu estimo quando cada toner acaba." : "Para prever o esgotamento preciso do histórico. Rode o <b>supabase.sql</b> no Supabase e registre algumas saídas.";
    return `Pelo ritmo das saídas dos últimos 14 dias:<br>${prev.slice(0, 5).map(x => `• <b>${escapar(x.t.modelo)}</b> (${escapar(x.t.cor)}, Arm. ${x.t.numArmario}): acaba em <b>${fmtDias(x.dias)}</b> (${x.t.quantidade} un.)`).join("<br>")}`;
  }

  // 5) Críticos / abaixo do mínimo
  if (tem("critico", "acabando", "abaixo do minimo", "estoque baixo", "precisam", "falta", "baixo")) {
    const lista = listaReposicao();
    return lista.length ? `Atenção! <b>${plural(lista.length, "item", "itens")}</b> abaixo do mínimo:<br><br>${listaHtml(lista)}` : "Tudo certo! Nenhum toner está abaixo do mínimo.";
  }

  // 6) Armário específico / mais vazio / mais cheio
  if (mArm && !comoFazer) {
    const itens = estoque.filter(t => t.numArmario === mArm[1]);
    const crit = itens.filter(t => status(t) !== "ok");
    return `<b>Armário ${mArm[1]}</b> (${escapar(MAPA_ARMARIOS[mArm[1]])}): <b>${somar(itens)}</b> unidades em ${plural(itens.length, "registro", "registros")}.${crit.length ? `<br><br>Pedem atenção:<br>${listaHtml(crit)}` : "<br>Todos os itens estão acima do mínimo."}`;
  }
  if (tem("armario") && tem("vazio", "menos", "menor", "cheio", "mais", "maior")) {
    const arm = ["1", "2", "3", "4"].map(n => ({ n, v: somar(estoque.filter(t => t.numArmario === n)) })).sort((a, b) => a.v - b.v);
    const total = somar(estoque) || 1;
    const vazio = tem("vazio", "menos", "menor");
    const a = vazio ? arm[0] : arm[3];
    return `O armário ${vazio ? "mais vazio" : "mais cheio"} é o <b>Armário ${a.n}</b> (${escapar(MAPA_ARMARIOS[a.n])}) com <b>${plural(a.v, "unidade", "unidades")}</b>, ${((a.v / total) * 100).toFixed(1).replace(".", ",")}% do total.`;
  }

  // 7) Resumo
  if (tem("resumo", "panorama", "status", "hoje", "movimentacoes", "movimentacao")) {
    const hoje = movsHoje();
    const arm = ["1", "2", "3", "4"].map(n => ({ n, v: somar(estoque.filter(t => t.numArmario === n)) })).sort((a, b) => b.v - a.v)[0];
    return `<b>Resumo do estoque</b><br>• ${somar(estoque)} unidades em ${plural(estoque.length, "registro", "registros")}<br>• ${abaixoDoMinimo().length} abaixo do mínimo (${estoque.filter(t => status(t) === "critico").length} críticos)<br>• ${movDisponivel ? `${hoje.length} movimentações hoje (${hoje.filter(m => m.tipo === "entrada").length} entradas, ${hoje.filter(m => m.tipo === "saida").length} saídas)` : "histórico desativado"}<br>• Armário mais cheio: ${arm.n} (${arm.v} un.)`;
  }

  // 8) Cor ou código
  const cor = CORES.find(c => p.includes(norm(c)));
  if (cor && !comoFazer) {
    const itens = estoque.filter(t => norm(t.cor) === norm(cor));
    return `Temos <b>${somar(itens)} unidade(s)</b> de toner <b>${cor.toUpperCase()}</b> em ${plural(itens.length, "registro", "registros")}.`;
  }
  if (codigo && !comoFazer) {
    const regs = estoque.filter(t => (t.modelo || "").toLowerCase() === codigo);
    return `<b>${codigo.toUpperCase()}</b>:<br>${regs.map(t => `• Armário ${t.numArmario}: <b>${t.quantidade}</b> un. (mín. ${t.minimo}, ${ROTULO[status(t)].toLowerCase()})`).join("<br>")}`;
  }

  // 9) Ações e como fazer
  if (tem("pdf", "exportar", "imprimir")) { gerarPdfEstoque(); return "Gerei o <b>PDF do estoque</b>. O download deve começar agora."; }
  if (tem("cadastr", "novo toner", "adicionar toner")) return "Para <b>cadastrar</b>, clique em <b>Novo toner</b> no topo, escolha o armário e o código (a cor preenche sozinha), informe quantidade e estoque mínimo e salve.";
  if (tem("quantidade", "qtd", "baixa", "entrada", "saida")) return "Você pode: usar <b>− / +</b> na linha da tabela, clicar em <b>Entrada</b>/<b>Saída</b> para informar a quantidade, ou me pedir direto: <em>“dá baixa em 2 do W2150XC”</em>.";
  if (tem("editar", "alterar", "corrigir")) return "Clique em <b>Editar</b> na linha do toner. Você pode mudar série, armário, quantidade e estoque mínimo.";
  if (tem("excluir", "apagar", "remover")) return "Clique em <b>Excluir</b> na coluna <em>AÇÕES</em> e confirme.";
  if (tem("armario")) return Object.entries(MAPA_ARMARIOS).map(([n, l]) => `• <b>Armário ${n}:</b> ${escapar(l)}`).join("<br>");
  if (tem("tema", "escuro", "claro")) return "Use o ícone de <b>Sol/Lua</b> no topo para alternar o tema.";
  if (tem("minimo")) return "O <b>estoque mínimo</b> é definido em cada toner. Abaixo dele o item vira <b>Baixo</b>; com metade do mínimo ou menos, vira <b>Crítico</b>.";
  if (tem("ajuda", "o que voce faz", "comandos", "help")) return "Posso:<br>• <b>Dar baixa/entrada</b>: <em>“retirei 3 do W2151XC”</em><br>• <b>Lista de reposição</b> e alertas de estoque baixo<br>• <b>Previsão</b> de esgotamento<br>• <b>Consultas</b>: por cor, código, armário<br>• <b>Resumo do dia</b>, explicar gráficos e exportar PDF";
  if (/\b(oi|ola|bom dia|boa tarde|boa noite|atlas)\b/.test(p)) return "Olá! Posso dar baixa, registrar entrada, gerar a lista de reposição e responder sobre o estoque. Digite <em>ajuda</em> para ver tudo.";

  if ((saida || entrada) && !codigo) return "Qual toner? Informe o código, ex.: <em>“dá baixa em 2 do W2150XC”</em>.";
  return "Não entendi bem. Tente: <em>“dá baixa em 2 do W2150XC”</em>, <em>“quais estão abaixo do mínimo?”</em> ou <em>“resumo do dia”</em>. Digite <em>ajuda</em> para ver o que sei fazer.";
}

$("atlasFab").addEventListener("click", () => abrirAtlas(true, true));
$("btnFecharAtlas").addEventListener("click", () => abrirAtlas(false));
$("btnCmd").addEventListener("click", () => abrirAtlas(true, true));
$("atlasSugestoes").addEventListener("click", e => {
  const b = e.target.closest("[data-pergunta]");
  if (b) perguntar(b.dataset.pergunta);
});
$("formAtlas").addEventListener("submit", e => {
  e.preventDefault();
  const texto = $("inputAtlas").value.trim();
  if (!texto) return;
  $("inputAtlas").value = "";
  perguntar(texto);
});
document.addEventListener("keydown", e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && !$("sistemaPrincipal").hidden) {
    e.preventDefault();
    abrirAtlas(true, true);
  }
});

// ==========================================
// MINIMIZAR PAINÉIS
// ==========================================
const CHAVE_MIN = "paineis_minimizados_nasp";
function lerMinimizados() {
  try { return JSON.parse(localStorage.getItem(CHAVE_MIN) || "[]"); } catch (e) { return []; }
}
function aplicarMinimizados() {
  const lista = lerMinimizados();
  document.querySelectorAll("[data-min]").forEach(b => {
    const min = lista.includes(b.dataset.min);
    $(b.dataset.min).classList.toggle("minimizado", min);
    b.title = min ? "Expandir" : "Minimizar";
    b.setAttribute("aria-label", min ? "Expandir painel" : "Minimizar painel");
    b.setAttribute("aria-expanded", String(!min));
  });
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-min]");
  if (!b) return;
  const id = b.dataset.min;
  const lista = lerMinimizados();
  const novo = lista.includes(id) ? lista.filter(x => x !== id) : [...lista, id];
  try { localStorage.setItem(CHAVE_MIN, JSON.stringify(novo)); } catch (err) { /* ignora */ }
  aplicarMinimizados();
  if (id === "relatorios" && !novo.includes(id)) atualizarGraficos();
});
aplicarMinimizados();

// ==========================================
// MENU LATERAL
// ==========================================
document.querySelector(".menu").addEventListener("click", e => {
  const b = e.target.closest("[data-nav]");
  if (!b) return;
  const alvo = b.dataset.nav;
  if (alvo === "atlas") return abrirAtlas(!$("sistemaPrincipal").classList.contains("atlas-aberto"), true);
  document.querySelectorAll(".menu-item[data-nav]").forEach(i => i.classList.toggle("ativo", i === b));
  if (alvo === "topo") window.scrollTo({ top: 0, behavior: "smooth" });
  else $(alvo).scrollIntoView({ behavior: "smooth" });
});

// ==========================================
// INÍCIO
// ==========================================
limparFormulario();
verificarSessao();
