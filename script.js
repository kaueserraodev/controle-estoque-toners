"use strict";

// ==========================================
// CONFIGURAÇÃO (chaves do Supabase mantidas)
// ==========================================
const SUPABASE_URL = "https://wkyxbpuronxldycuejeb.supabase.co";
const SUPABASE_KEY = "sb_publishable_I26XAGQOKH7ojKbcCW7AYA_n4yRYATA";
const TABELA = "estoque_toners";
const CHAVE_TEMA = "tema_estoque_toners_nasp";

// Se a biblioteca não carregar, o resto da página (tema etc.) continua funcionando
const db = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

const MAPA_ARMARIOS = { "1": "TONERS E786 & 4303", "2": "TONERS 432", "3": "TONER X579", "4": "TONERS E645" };
const MODELO_PADRAO = "HP Color LaserJet Pro";
const COR_POR_CODIGO = { W2150XC: "Preto", W2151XC: "Ciano", W2152XC: "Amarelo", W2153XC: "Magenta" };
const CORES = ["Preto", "Ciano", "Magenta", "Amarelo"];
const LIMITE_CRITICO = 2;

const $ = id => document.getElementById(id);
const somar = lista => lista.reduce((s, t) => s + Number(t.quantidade || 0), 0);

let estoque = [];
let idEditando = null;
let idEditandoQtd = null;
let idDestacado = null;
let chartArmarios = null;
let chartCores = null;
let timerToast = null;
let modoRecuperacao = false;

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
  timerToast = setTimeout(() => t.classList.remove("visivel"), 3000);
}

function mostrarMsg(el, texto) {
  el.textContent = texto;
  el.hidden = false;
}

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

// ==========================================
// TEMA (não depende do Supabase)
// ==========================================
function aplicarTema(tema) {
  const escuro = tema === "escuro";
  document.body.classList.toggle("tema-escuro", escuro);
  document.querySelectorAll(".js-icone-tema").forEach(u => u.setAttribute("href", escuro ? "#i-lua" : "#i-sol"));
  document.querySelectorAll(".js-tema").forEach(b => { b.title = escuro ? "Tema escuro (clique para claro)" : "Tema claro (clique para escuro)"; });
  if (estoque.length) atualizarDashboard();
}

function temaInicial() {
  try {
    const salvo = localStorage.getItem(CHAVE_TEMA);
    if (salvo === "claro" || salvo === "escuro") return salvo;
  } catch (e) { /* storage indisponível */ }
  return "escuro";
}

document.querySelectorAll(".js-tema").forEach(btn => btn.addEventListener("click", () => {
  const novo = document.body.classList.contains("tema-escuro") ? "claro" : "escuro";
  try { localStorage.setItem(CHAVE_TEMA, novo); } catch (e) { /* ignora */ }
  aplicarTema(novo);
}));
$("dataHoje").textContent = new Date().toLocaleDateString("pt-BR");
aplicarTema(temaInicial());

// ==========================================
// TELAS E AUTENTICAÇÃO
// ==========================================
function mostrarTela(tela) {
  $("telaLogin").hidden = tela !== "login";
  $("telaNovaSenha").hidden = tela !== "novaSenha";
  $("sistemaPrincipal").hidden = tela !== "sistema";
  $("temaLogin").hidden = tela === "sistema";
  if (tela !== "sistema") $("janelaAtlas").hidden = true;
}

async function mostrarSistema() {
  mostrarTela("sistema");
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

  if (!db) {
    mostrarMsg($("loginErro"), "Não foi possível carregar o Supabase. Verifique sua internet e recarregue a página.");
    return;
  }

  const btn = $("btnEntrar");
  btn.disabled = true;
  btn.textContent = "Entrando...";

  try {
    const { error } = await db.auth.signInWithPassword({
      email: $("loginEmail").value.trim(),
      password: $("loginSenha").value
    });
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
    $("loginEmail").focus();
    return;
  }

  const btn = $("btnEsqueciSenha");
  btn.disabled = true;
  btn.textContent = "Enviando e-mail...";
  const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  btn.disabled = false;
  btn.textContent = "Esqueci minha senha";

  if (error) {
    console.error("Erro ao enviar redefinição:", error);
    mostrarMsg($("loginErro"), "Não foi possível enviar o e-mail. Verifique o endereço digitado.");
    return;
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
  estoque = [];
  idEditando = idEditandoQtd = null;
  limparFormulario();
  mostrarTela("login");
});

async function verificarSessao() {
  if (!db) { mostrarTela("login"); return; }

  db.auth.onAuthStateChange(evento => {
    if (evento === "PASSWORD_RECOVERY") abrirNovaSenha(true);
  });

  if (location.hash.includes("type=recovery")) { abrirNovaSenha(true); return; }

  const { data: { session } } = await db.auth.getSession();
  if (session) await mostrarSistema();
  else mostrarTela("login");
}

// ==========================================
// DADOS
// ==========================================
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
    quantidade: Number(i.quantidade ?? 0)
  }));
  renderizar();
}

// ==========================================
// DASHBOARD
// ==========================================
$("btnToggleDashboard").addEventListener("click", () => {
  const box = $("conteudoDashboard");
  const oculto = box.hidden;
  box.hidden = !oculto;
  $("btnToggleDashboard").textContent = oculto ? "Ocultar gráficos" : "Mostrar gráficos";
  if (oculto) atualizarDashboard();
});

function atualizarDashboard() {
  const escuro = document.body.classList.contains("tema-escuro");
  const corTexto = escuro ? "#cbd5e1" : "#334155";
  const corGrade = escuro ? "rgba(148,163,184,.15)" : "rgba(148,163,184,.25)";

  const totaisArm = ["1", "2", "3", "4"].map(n => somar(estoque.filter(t => t.numArmario === n)));
  const totaisCor = CORES.map(c => somar(estoque.filter(t => (t.cor || "").trim().toLowerCase() === c.toLowerCase())));
  const criticos = estoque.filter(t => t.quantidade <= LIMITE_CRITICO).sort((a, b) => a.quantidade - b.quantidade);
  const maior = Math.max(...totaisArm);

  $("kpiMediaCodigo").textContent = estoque.length ? (somar(estoque) / estoque.length).toFixed(1) : "0";
  $("kpiCriticos").textContent = criticos.length;
  $("kpiMaiorArmario").textContent = maior > 0 ? `Armário ${totaisArm.indexOf(maior) + 1} (${maior})` : "-";

  $("listaAlertasEstoque").innerHTML = criticos.length
    ? criticos.map(t => `
        <li>
          <span><strong>${escapar(t.modelo || "Sem código")}</strong> (${escapar(t.cor || "-")}) — Arm. ${escapar(t.numArmario)}</span>
          <span class="badge-alerta">${t.quantidade} un.</span>
        </li>`).join("")
    : `<li><span class="badge-ok">Nenhum toner em nível crítico.</span></li>`;

  const PALETA = ["#1e4fa8", "#22c3f5", "#a855d6", "#e5b93c"];
  const totalCor = totaisCor.reduce((a, b) => a + b, 0);
  $("legendaCores").innerHTML = CORES.map((c, i) => `
    <li><i style="background:${PALETA[i]}"></i><span>${c}</span><b>${totalCor ? (totaisCor[i] / totalCor * 100).toFixed(1) : "0.0"}%</b></li>`).join("");

  if (!window.Chart || $("conteudoDashboard").hidden) return;
  const corTitulo = escuro ? "#ffffff" : "#0f1b33";

  const rotulos = {
    id: "rotulos",
    afterDatasetsDraw(c) {
      const { ctx } = c;
      ctx.save();
      ctx.fillStyle = corTitulo;
      ctx.font = "600 13px Inter, sans-serif";
      ctx.textAlign = "center";
      c.getDatasetMeta(0).data.forEach((barra, i) => ctx.fillText(totaisArm[i], barra.x, barra.y - 8));
      ctx.restore();
    }
  };
  const centro = {
    id: "centro",
    afterDraw(c) {
      const { ctx, chartArea: { left, right, top, bottom } } = c;
      const x = (left + right) / 2, y = (top + bottom) / 2;
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = corTitulo;
      ctx.font = "700 26px Sora, sans-serif";
      ctx.fillText(totalCor, x, y - 8);
      ctx.fillStyle = corTexto;
      ctx.font = "12px Inter, sans-serif";
      ctx.fillText("Total", x, y + 14);
      ctx.restore();
    }
  };

  if (chartArmarios) chartArmarios.destroy();
  chartArmarios = new Chart($("graficoArmarios"), {
    type: "bar",
    data: {
      labels: ["Armário 1", "Armário 2", "Armário 3", "Armário 4"],
      datasets: [{ label: "Unidades", data: totaisArm, backgroundColor: "#1d8cff", borderRadius: 4, maxBarThickness: 54 }]
    },
    plugins: [rotulos],
    options: {
      responsive: true, maintainAspectRatio: false, animation: { duration: 500 },
      layout: { padding: { top: 22 } },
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
    data: { labels: CORES, datasets: [{ data: totaisCor, backgroundColor: PALETA, borderColor: escuro ? "#0c1a33" : "#ffffff", borderWidth: 3 }] },
    plugins: [centro],
    options: {
      responsive: true, maintainAspectRatio: false, animation: { duration: 500 }, cutout: "66%",
      plugins: { legend: { display: false } }
    }
  });
}

// ==========================================
// TABELA
// ==========================================
function classePonto(cor) {
  const c = (cor || "").toLowerCase();
  return ["preto", "ciano", "magenta", "amarelo"].includes(c) ? `ponto-${c}` : "ponto-padrao";
}

function celulaQuantidade(t) {
  if (idEditandoQtd === t.id) {
    return `
      <div class="qtd-editor-inline">
        <button type="button" class="btn-mini" data-acao="menos" data-id="${t.id}" title="Diminuir">−</button>
        <input type="number" id="input-qtd-${t.id}" data-qtd-input="${t.id}" min="0" value="${t.quantidade}">
        <button type="button" class="btn-mini" data-acao="mais" data-id="${t.id}" title="Aumentar">+</button>
        <button type="button" class="btn-mini ok" data-acao="salvar-qtd" data-id="${t.id}" title="Salvar">✓</button>
        <button type="button" class="btn-mini" data-acao="cancelar-qtd" data-id="${t.id}" title="Cancelar">✕</button>
      </div>`;
  }
  return `
    <div class="qtd-celula">
      <strong>${t.quantidade}</strong>
      <button type="button" class="btn-mini" data-acao="editar-qtd" data-id="${t.id}" title="Alterar quantidade" aria-label="Alterar quantidade">
        <svg class="ico" width="13" height="13"><use href="#i-lapis"/></svg>
      </button>
    </div>`;
}

function filtrar() {
  const busca = $("pesquisa").value.toLowerCase().trim();
  const arm = $("filtroNumArmario").value;
  const cor = $("filtroCor").value;
  return estoque.filter(t => {
    const texto = [MAPA_ARMARIOS[t.numArmario], t.numArmario, t.serie, t.modeloCompleto, t.modelo, t.cor].join(" ").toLowerCase();
    return texto.includes(busca) && (!arm || t.numArmario === arm) && (!cor || t.cor === cor);
  });
}

function renderizarTabela() {
  const lista = filtrar();
  $("listaEstoque").innerHTML = lista.length
    ? lista.map((t, i) => `
      <tr class="${idDestacado === t.id ? "linha-destaque" : ""}" style="animation-delay:${Math.min(i * 0.03, 0.4)}s">
        <td>${i + 1}</td>
        <td>${escapar(t.numArmario)}</td>
        <td>${escapar(MAPA_ARMARIOS[t.numArmario] || t.armario || "-")}</td>
        <td>${escapar(t.serie || "-")}</td>
        <td>${escapar(t.modeloCompleto || "-")}</td>
        <td><strong>${escapar(t.modelo || "-")}</strong></td>
        <td><span class="indicador-cor"><span class="ponto-cor ${classePonto(t.cor)}"></span>${escapar(t.cor || "-")}</span></td>
        <td>${escapar(t.localidade)}</td>
        <td>${escapar(t.departamento)}</td>
        <td>${celulaQuantidade(t)}</td>
        <td><div class="acoes">
          <button type="button" data-acao="editar" data-id="${t.id}">Editar</button>
          <button type="button" class="excluir" data-acao="excluir" data-id="${t.id}">Excluir</button>
        </div></td>
      </tr>`).join("")
    : `<tr><td colspan="11" class="vazio">Nenhum toner encontrado.</td></tr>`;
}

function renderizar() {
  renderizarTabela();
  animarContador("totalModelos", new Set(estoque.map(t => t.modelo).filter(Boolean)).size);
  const totalGeral = somar(estoque);
  animarContador("totalUnidades", totalGeral);
  ["1", "2", "3", "4"].forEach(n => {
    const v = somar(estoque.filter(t => t.numArmario === n));
    const pct = totalGeral ? (v / totalGeral) * 100 : 0;
    animarContador(`armario${n}`, v);
    $(`pct${n}`).textContent = `${pct.toFixed(1)}% do total`;
    $(`barra${n}`).style.width = `${pct}%`;
  });
  atualizarDashboard();
}

// Ações da tabela (delegação de eventos)
$("listaEstoque").addEventListener("click", async e => {
  const btn = e.target.closest("[data-acao]");
  if (!btn) return;
  const id = Number(btn.dataset.id);

  switch (btn.dataset.acao) {
    case "editar": return editar(id);
    case "excluir": return excluir(id);
    case "editar-qtd":
      idEditandoQtd = id;
      renderizarTabela();
      { const inp = $(`input-qtd-${id}`); if (inp) { inp.focus(); inp.select(); } }
      return;
    case "cancelar-qtd":
      idEditandoQtd = null;
      return renderizarTabela();
    case "menos":
    case "mais": {
      const inp = $(`input-qtd-${id}`);
      inp.value = Math.max(0, Number(inp.value || 0) + (btn.dataset.acao === "mais" ? 1 : -1));
      return;
    }
    case "salvar-qtd": return salvarQtd(id);
  }
});

$("listaEstoque").addEventListener("keydown", e => {
  const inp = e.target.closest("[data-qtd-input]");
  if (!inp) return;
  if (e.key === "Enter") { e.preventDefault(); salvarQtd(Number(inp.dataset.qtdInput)); }
  else if (e.key === "Escape") { idEditandoQtd = null; renderizarTabela(); }
});

async function salvarQtd(id) {
  const nova = Number($(`input-qtd-${id}`).value);
  if (!Number.isInteger(nova) || nova < 0) return mostrarToast("Informe uma quantidade válida (0 ou maior).", "erro");

  const { error } = await db.from(TABELA).update({ quantidade: nova }).eq("id", id);
  if (error) {
    console.error("Erro ao atualizar quantidade:", error);
    return mostrarToast("Não foi possível atualizar a quantidade.", "erro");
  }
  idEditandoQtd = null;
  idDestacado = id;
  mostrarToast(`Quantidade atualizada para ${nova} un.`);
  await carregarEstoque();
  setTimeout(() => { idDestacado = null; }, 1500);
}

async function excluir(id) {
  if (!confirm("Deseja realmente excluir este toner?")) return;
  const { error } = await db.from(TABELA).delete().eq("id", id);
  if (error) {
    console.error("Erro ao excluir:", error);
    return mostrarToast("Não foi possível excluir do banco de dados.", "erro");
  }
  if (idEditando === id) limparFormulario();
  mostrarToast("Toner removido do estoque.");
  await carregarEstoque();
}

["pesquisa"].forEach(id => $(id).addEventListener("input", renderizarTabela));
["filtroNumArmario", "filtroCor"].forEach(id => $(id).addEventListener("change", renderizarTabela));

// ==========================================
// FORMULÁRIO
// ==========================================
$("numArmario").addEventListener("change", function () {
  $("armario").value = MAPA_ARMARIOS[this.value] || "";
});

$("modelo").addEventListener("change", function () {
  $("cor").value = COR_POR_CODIGO[this.value] || "";
});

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
  idEditando = null;
  $("tituloFormulario").textContent = "Cadastrar toner";
}
$("btnLimpar").addEventListener("click", limparFormulario);

function editar(id) {
  const t = estoque.find(i => i.id === id);
  if (!t) return;
  idEditando = id;
  idEditandoQtd = null;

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
  $("tituloFormulario").textContent = "Editar toner";
  renderizarTabela();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

$("formulario").addEventListener("submit", async e => {
  e.preventDefault();
  const num = $("numArmario").value;
  const quantidade = Number($("quantidade").value);
  if (!Number.isInteger(quantidade) || quantidade < 0) return mostrarToast("Informe uma quantidade válida.", "erro");

  const registro = {
    num_armario: num,
    armario: MAPA_ARMARIOS[num],
    serie: $("serie").value.trim(),
    modelo_completo: $("modeloCompleto").value.trim(),
    modelo: $("modelo").value.trim(),
    cor: $("cor").value,
    localidade: $("localidade").value.trim(),
    departamento: $("departamento").value.trim(),
    quantidade
  };

  const editando = idEditando !== null;
  const idAlvo = idEditando;
  const btn = $("btnSalvar");
  btn.disabled = true;

  const { error } = editando
    ? await db.from(TABELA).update(registro).eq("id", idAlvo)
    : await db.from(TABELA).insert([registro]);

  btn.disabled = false;
  if (error) {
    console.error("Erro ao salvar:", error);
    return mostrarToast("Não foi possível salvar no banco de dados.", "erro");
  }

  if (editando) {
    idDestacado = idAlvo;
    setTimeout(() => { idDestacado = null; }, 1500);
  }
  limparFormulario();
  mostrarToast(editando ? "Toner atualizado com sucesso!" : "Toner cadastrado com sucesso!");
  await carregarEstoque();
});

// ==========================================
// EXPORTAR PDF
// ==========================================
$("btnPdf").addEventListener("click", () => {
  if (!window.jspdf) return mostrarToast("Biblioteca de PDF não carregou. Recarregue a página.", "erro");

  const doc = new window.jspdf.jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const agora = new Date().toLocaleString("pt-BR");

  doc.setFillColor(18, 59, 93);
  doc.rect(0, 0, 297, 22, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("CONTROLE DE ESTOQUE — TONERS HP", 14, 10);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(`NASP | CENTRAL DE CÓPIAS   •   Emitido em: ${agora}   •   Total em estoque: ${somar(estoque)} unidades`, 14, 17);

  doc.autoTable({
    startY: 27,
    head: [["ITEM", "Nº ARM.", "ARMÁRIO", "SÉRIE", "MODELO COMPLETO", "CÓDIGO TONER", "COR", "LOCALIDADE", "DEPARTAMENTO", "QTD"]],
    body: estoque.map((t, i) => [
      i + 1, t.numArmario, MAPA_ARMARIOS[t.numArmario] || t.armario || "-", t.serie || "-",
      t.modeloCompleto || "-", t.modelo || "-", t.cor || "-", t.localidade, t.departamento, t.quantidade
    ]),
    theme: "grid",
    styles: { fontSize: 8, cellPadding: 2.5, textColor: [30, 41, 59], lineColor: [203, 213, 225], lineWidth: 0.2 },
    headStyles: { fillColor: [18, 59, 93], textColor: [255, 255, 255], fontStyle: "bold" },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: { 0: { halign: "center", cellWidth: 12 }, 1: { halign: "center", cellWidth: 18 }, 5: { fontStyle: "bold" }, 9: { halign: "center", fontStyle: "bold", cellWidth: 14 } }
  });

  // Rodapé com numeração correta (total de páginas só é conhecido no fim)
  const total = doc.internal.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text("Sistema de Controle de Estoque de Toners HP — NASP / Central de Cópias", 14, doc.internal.pageSize.height - 8);
    doc.text(`Página ${p} de ${total}`, doc.internal.pageSize.width - 32, doc.internal.pageSize.height - 8);
  }

  doc.save("estoque_toners_NASP.pdf");
  mostrarToast("Relatório PDF gerado com sucesso!");
});

// ==========================================
// ASSISTENTE ATLAS
// ==========================================
let atlasIniciado = false;

function msgAtlas(html) {
  const box = $("atlasMensagens");
  const d = document.createElement("div");
  d.className = "msg-atlas";
  d.innerHTML = html;
  box.appendChild(d);
  box.scrollTop = box.scrollHeight;
}

function msgUsuario(texto) {
  const box = $("atlasMensagens");
  const d = document.createElement("div");
  d.className = "msg-usuario";
  d.textContent = texto;
  box.appendChild(d);
  box.scrollTop = box.scrollHeight;
}

function alternarAtlas() {
  const janela = $("janelaAtlas");
  janela.hidden = !janela.hidden;
  if (janela.hidden) return;
  if (!atlasIniciado) {
    atlasIniciado = true;
    msgAtlas("Oi! Eu sou o <strong>ATLAS</strong>, assistente da Central de Cópias.<br><br>Posso tirar dúvidas sobre o sistema ou consultar o estoque. Como posso ajudar?");
  }
  setTimeout(() => $("inputAtlas").focus(), 100);
}

function perguntar(texto) {
  msgUsuario(texto);
  setTimeout(() => msgAtlas(responderAtlas(texto)), 240);
}

function responderAtlas(pergunta) {
  const p = pergunta.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const tem = (...ts) => ts.some(t => p.includes(t));

  if (tem("acabando", "critico", "baixo", "falta", "repor")) {
    const crit = estoque.filter(t => t.quantidade <= LIMITE_CRITICO);
    if (!crit.length) return "Tudo certo! Nenhum toner está em nível crítico (2 unidades ou menos).";
    return `Atenção! <strong>${crit.length}</strong> item(ns) com estoque baixo:<br><br>` +
      crit.map(t => `• <strong>${escapar(t.modelo || "Sem código")}</strong> (${escapar(t.cor)}) — Arm. ${escapar(t.numArmario)}: <strong>${t.quantidade} un.</strong>`).join("<br>");
  }

  if (tem("resumo", "quanto tem", "total", "relatorio", "status")) {
    const codigos = new Set(estoque.map(t => t.modelo).filter(Boolean)).size;
    return `Panorama atual:<br>• <strong>${codigos}</strong> códigos cadastrados<br>• <strong>${somar(estoque)}</strong> unidades em estoque<br>• Gráficos no painel <strong>Dashboard</strong>.`;
  }

  const cor = CORES.map(c => c.toLowerCase()).find(c => p.includes(c));
  if (cor) {
    const total = somar(estoque.filter(t => (t.cor || "").toLowerCase() === cor));
    return `Temos <strong>${total} unidade(s)</strong> de toner <strong>${cor.toUpperCase()}</strong> nos armários.`;
  }

  if (tem("cadastr", "adicionar", "novo"))
    return "Para <strong>cadastrar</strong>:<br>1. Escolha o <strong>Nº Armário</strong>.<br>2. Selecione o <strong>Código</strong> (a cor preenche sozinha).<br>3. Informe a quantidade e clique em <strong>Salvar toner</strong>.";
  if (tem("quantidade", "qtd", "lapis", "baixa", "retirar"))
    return "Para <strong>alterar a quantidade</strong>: clique no <strong>lápis</strong> na coluna <em>QUANTIDADE</em>, use <strong>+</strong>/<strong>−</strong> e confirme no <strong>✓</strong> (ou Enter).";
  if (tem("editar", "alterar", "corrigir"))
    return "Para <strong>editar</strong> um registro, clique em <strong>Editar</strong> na linha. Os dados sobem para o formulário.";
  if (tem("excluir", "apagar", "remover"))
    return "Para <strong>remover</strong>, clique em <strong>Excluir</strong> na coluna <em>AÇÕES</em> e confirme.";
  if (tem("pdf", "exportar", "imprimir"))
    return "Clique em <strong>Exportar PDF</strong> no topo da tabela de estoque.";
  if (tem("armario"))
    return Object.entries(MAPA_ARMARIOS).map(([n, l]) => `• <strong>Armário ${n}:</strong> ${l}`).join("<br>");
  if (tem("tema", "escuro", "claro"))
    return "Use o ícone de <strong>Sol/Lua</strong> no cabeçalho para alternar o tema.";
  if (tem("oi", "ola", "bom dia", "boa tarde", "boa noite", "atlas"))
    return "Olá! Pergunte sobre <em>cadastro</em>, <em>quantidade</em>, <em>PDF</em>, <em>armários</em> ou peça um <em>resumo</em>.";

  return "Posso ajudar com <strong>cadastro</strong>, <strong>quantidade</strong>, <strong>filtros</strong>, <strong>PDF</strong>, <strong>armários</strong> e <strong>estoque crítico</strong>. Sobre qual você quer saber?";
}

$("btnAtlas").addEventListener("click", alternarAtlas);
$("btnFecharAtlas").addEventListener("click", alternarAtlas);
document.querySelector(".atlas-sugestoes").addEventListener("click", e => {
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

// ==========================================
// MENU LATERAL
// ==========================================
document.querySelector(".menu").addEventListener("click", e => {
  const b = e.target.closest("[data-nav]");
  if (!b) return;
  const alvo = b.dataset.nav;
  document.querySelectorAll(".menu-item[data-nav]").forEach(i => i.classList.toggle("ativo", i === b));

  if (alvo === "topo") window.scrollTo({ top: 0, behavior: "smooth" });
  else if (alvo === "estoque" || alvo === "relatorios") $(alvo).scrollIntoView({ behavior: "smooth" });
  else if (alvo === "config") document.querySelector(".conteudo .js-tema").click();
  else if (alvo === "sobre") mostrarToast("Controle de Estoque NASP — desenvolvido por Kauê Serrão");
});

// ==========================================
// INÍCIO
// ==========================================
limparFormulario();
verificarSessao();
