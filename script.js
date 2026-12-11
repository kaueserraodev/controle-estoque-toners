const SUPABASE_URL = "https://wkyxbpuronxldycuejeb.supabase.co";
const SUPABASE_KEY = "sb_publishable_I26XAGQOKH7ojKbcCW7AYA_n4yRYATA";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const CHAVE_TEMA = "tema_estoque_toners_nasp";

let estoque = [];
let idEditando = null;
let idEditandoQtd = null;
let idDestacado = null;
let chartArmarios = null;
let chartCores = null;
let timerToast = null;

function mostrarToast(mensagem, tipo = "sucesso") {
  let toast = document.getElementById("toastSistema");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "toastSistema";
    toast.className = "toast-notificacao";
    document.body.appendChild(toast);
  }

  toast.textContent = mensagem;
  toast.classList.toggle("erro", tipo === "erro");

  clearTimeout(timerToast);
  requestAnimationFrame(() => {
    toast.classList.add("visivel");
  });

  timerToast = setTimeout(() => {
    toast.classList.remove("visivel");
  }, 3000);
}

function animarContador(idElemento, valorFinal) {
  const el = document.getElementById(idElemento);
  if (!el) return;

  const alvo = Number(valorFinal) || 0;
  const atual = Number(el.dataset.valorAtual ?? 0);

  if (atual === alvo) {
    el.textContent = alvo;
    return;
  }

  const duracao = 550;
  const inicio = performance.now();

  function atualizarFrame(agora) {
    const progresso = Math.min((agora - inicio) / duracao, 1);
    const suavizado = 1 - Math.pow(1 - progresso, 3);
    const valorIntermediario = Math.round(atual + (alvo - atual) * suavizado);
    el.textContent = valorIntermediario;

    if (progresso < 1) {
      requestAnimationFrame(atualizarFrame);
    } else {
      el.textContent = alvo;
      el.dataset.valorAtual = alvo;
    }
  }

  requestAnimationFrame(atualizarFrame);
}

const btnTema = document.getElementById("btnTema");
const iconeSol = document.getElementById("iconeSol");
const iconeLua = document.getElementById("iconeLua");

function aplicarTema(tema) {
  const escuro = tema === "escuro";
  document.body.classList.toggle("tema-escuro", escuro);
  iconeSol.style.display = escuro ? "none" : "block";
  iconeLua.style.display = escuro ? "block" : "none";
  btnTema.title = escuro ? "Tema escuro ativo (clique para tema claro)" : "Tema claro ativo (clique para tema escuro)";

  if (estoque.length > 0) {
    atualizarDashboard();
  }
}

aplicarTema(localStorage.getItem(CHAVE_TEMA) || "claro");

btnTema.addEventListener("click", () => {
  const novoTema = document.body.classList.contains("tema-escuro") ? "claro" : "escuro";
  localStorage.setItem(CHAVE_TEMA, novoTema);
  aplicarTema(novoTema);
});

// ==========================================
// CONTROLE DE AUTENTICAÇÃO (LOGIN / SENHA)
// ==========================================
const telaLogin = document.getElementById("telaLogin");
const telaNovaSenha = document.getElementById("telaNovaSenha");
const sistemaPrincipal = document.getElementById("sistemaPrincipal");
const btnSair = document.getElementById("btnSair");
const loginErro = document.getElementById("loginErro");
const loginSucesso = document.getElementById("loginSucesso");
const btnEntrar = document.getElementById("btnEntrar");
const btnEsqueciSenha = document.getElementById("btnEsqueciSenha");
const novaSenhaErro = document.getElementById("novaSenhaErro");

let modoRecuperacaoEmail = false;

function alternarVisibilidadeSenha(idInput, botao) {
  const input = document.getElementById(idInput);
  if (!input) return;

  const olhoAberto = botao.querySelector(".icone-olho-aberto");
  const olhoFechado = botao.querySelector(".icone-olho-fechado");
  const mostrar = input.type === "password";

  input.type = mostrar ? "text" : "password";
  if (olhoAberto) olhoAberto.style.display = mostrar ? "none" : "block";
  if (olhoFechado) olhoFechado.style.display = mostrar ? "block" : "none";
  botao.title = mostrar ? "Ocultar senha" : "Mostrar senha";
}

function mostrarTelaLogin() {
  telaLogin.style.display = "flex";
  telaNovaSenha.style.display = "none";
  sistemaPrincipal.style.display = "none";
  btnSair.style.display = "none";

  const janelaAtlas = document.getElementById("janelaAtlas");
  if (janelaAtlas) janelaAtlas.style.display = "none";
}

function abrirTelaNovaSenha(vindoDoEmail = false) {
  modoRecuperacaoEmail = vindoDoEmail;
  novaSenhaErro.style.display = "none";
  document.getElementById("formNovaSenha").reset();

  telaLogin.style.display = "none";
  sistemaPrincipal.style.display = "none";
  telaNovaSenha.style.display = "flex";
  btnSair.style.display = vindoDoEmail ? "none" : "inline-block";
}

async function cancelarNovaSenha() {
  document.getElementById("formNovaSenha").reset();
  novaSenhaErro.style.display = "none";

  const { data: { session } } = await db.auth.getSession();
  if (session && !modoRecuperacaoEmail) {
    await mostrarSistema();
  } else {
    modoRecuperacaoEmail = false;
    mostrarTelaLogin();
  }
}

async function mostrarSistema() {
  telaLogin.style.display = "none";
  telaNovaSenha.style.display = "none";
  sistemaPrincipal.style.display = "block";
  btnSair.style.display = "inline-block";
  await carregarEstoque();
}

document.getElementById("formLogin").addEventListener("submit", async e => {
  e.preventDefault();
  loginErro.style.display = "none";
  loginSucesso.style.display = "none";
  btnEntrar.disabled = true;
  btnEntrar.textContent = "Entrando...";

  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginSenha").value;

  const { error } = await db.auth.signInWithPassword({ email, password });

  btnEntrar.disabled = false;
  btnEntrar.textContent = "Entrar";

  if (error) {
    console.error("Erro no login:", error);
    loginErro.textContent = "E-mail ou senha inválidos. Verifique os dados e tente novamente.";
    loginErro.style.display = "block";
    return;
  }

  document.getElementById("formLogin").reset();
  await mostrarSistema();
});

async function solicitarAlteracaoSenha() {
  loginErro.style.display = "none";
  loginSucesso.style.display = "none";

  const email = document.getElementById("loginEmail").value.trim();
  if (!email) {
    loginErro.textContent = "Digite seu e-mail no campo acima primeiro para receber o link de redefinição.";
    loginErro.style.display = "block";
    document.getElementById("loginEmail").focus();
    return;
  }

  btnEsqueciSenha.disabled = true;
  btnEsqueciSenha.textContent = "Enviando e-mail...";

  const urlRetorno = window.location.origin + window.location.pathname;
  const { error } = await db.auth.resetPasswordForEmail(email, {
    redirectTo: urlRetorno
  });

  btnEsqueciSenha.disabled = false;
  btnEsqueciSenha.textContent = "Esqueci minha senha";

  if (error) {
    console.error("Erro ao enviar redefinição:", error);
    loginErro.textContent = "Não foi possível enviar o e-mail de redefinição. Verifique o endereço digitado.";
    loginErro.style.display = "block";
    return;
  }

  loginSucesso.textContent = "Enviamos um link para o seu e-mail. Abra-o para cadastrar a nova senha.";
  loginSucesso.style.display = "block";
}

document.getElementById("formNovaSenha").addEventListener("submit", async e => {
  e.preventDefault();
  novaSenhaErro.style.display = "none";

  const novaSenha = document.getElementById("novaSenha").value;
  const confirmarNovaSenha = document.getElementById("confirmarNovaSenha").value;

  if (novaSenha.length < 6) {
    novaSenhaErro.textContent = "A nova senha deve ter pelo menos 6 caracteres.";
    novaSenhaErro.style.display = "block";
    return;
  }

  if (novaSenha !== confirmarNovaSenha) {
    novaSenhaErro.textContent = "As duas senhas digitadas não coincidem.";
    novaSenhaErro.style.display = "block";
    return;
  }

  const btnSalvar = document.getElementById("btnSalvarNovaSenha");
  btnSalvar.disabled = true;
  btnSalvar.textContent = "Salvando...";

  const { error } = await db.auth.updateUser({ password: novaSenha });

  btnSalvar.disabled = false;
  btnSalvar.textContent = "Salvar nova senha";

  if (error) {
    console.error("Erro ao atualizar senha:", error);
    novaSenhaErro.textContent = "Não foi possível atualizar a senha. Tente solicitar um novo link.";
    novaSenhaErro.style.display = "block";
    return;
  }

  mostrarToast("Senha alterada com sucesso!");
  document.getElementById("formNovaSenha").reset();
  modoRecuperacaoEmail = false;
  await mostrarSistema();
});

async function fazerLogout() {
  await db.auth.signOut();
  estoque = [];
  idEditando = null;
  idEditandoQtd = null;
  mostrarTelaLogin();
}

db.auth.onAuthStateChange((event) => {
  if (event === "PASSWORD_RECOVERY") {
    abrirTelaNovaSenha(true);
  }
});

async function verificarSessao() {
  const { data: { session } } = await db.auth.getSession();
  if (window.location.hash.includes("type=recovery")) {
    abrirTelaNovaSenha(true);
    return;
  }

  if (session) {
    await mostrarSistema();
  } else {
    mostrarTelaLogin();
  }
}

// ==========================================
// DADOS, DASHBOARD E FUNÇÕES DO ESTOQUE
// ==========================================
const MAPA_ARMARIOS = {
  "1": "TONERS E786 & 4303",
  "2": "TONERS 432",
  "3": "TONER X579",
  "4": "TONERS E645"
};

const MODELO_PADRAO_IMPRESSORA = "HP Color LaserJet Pro";

const MAPA_CODIGOS = {
  "W2150XC": { cor: "Preto", numArmario: "1", modeloCompleto: MODELO_PADRAO_IMPRESSORA },
  "W2151XC": { cor: "Ciano", numArmario: "1", modeloCompleto: MODELO_PADRAO_IMPRESSORA },
  "W22151XC": { cor: "Ciano", numArmario: "1", modeloCompleto: MODELO_PADRAO_IMPRESSORA },
  "W2152XC": { cor: "Amarelo", numArmario: "1", modeloCompleto: MODELO_PADRAO_IMPRESSORA },
  "W2153XC": { cor: "Magenta", numArmario: "1", modeloCompleto: MODELO_PADRAO_IMPRESSORA }
};

function alternarDashboard() {
  const conteudo = document.getElementById("conteudoDashboard");
  const btn = document.getElementById("btnToggleDashboard");
  const oculto = conteudo.style.display === "none";

  conteudo.style.display = oculto ? "grid" : "none";
  btn.textContent = oculto ? "Ocultar gráficos" : "Mostrar gráficos";
  if (oculto) {
    atualizarDashboard();
  }
}

function atualizarDashboard() {
  const escuro = document.body.classList.contains("tema-escuro");
  const corTexto = escuro ? "#cbd5e1" : "#334155";
  const corGrade = escuro ? "rgba(148, 163, 184, 0.15)" : "rgba(148, 163, 184, 0.25)";

  const totaisArmarios = ["1", "2", "3", "4"].map(num =>
    estoque
      .filter(t => t.numArmario === num)
      .reduce((s, t) => s + Number(t.quantidade || 0), 0)
  );

  const CORES_PERMITIDAS = ["Preto", "Ciano", "Magenta", "Amarelo"];
  const mapaCores = {
    "Preto": 0,
    "Ciano": 0,
    "Magenta": 0,
    "Amarelo": 0
  };

  estoque.forEach(t => {
    const corMatch = CORES_PERMITIDAS.find(
      c => c.toLowerCase() === (t.cor || "").trim().toLowerCase()
    );
    if (corMatch) {
      mapaCores[corMatch] += Number(t.quantidade || 0);
    }
  });

  const labelsCores = CORES_PERMITIDAS;
  const valoresCores = labelsCores.map(c => mapaCores[c]);
  const paletaCores = {
    "Preto": "#1e293b",
    "Ciano": "#06b6d4",
    "Magenta": "#db2777",
    "Amarelo": "#eab308"
  };

  const totalUnidades = estoque.reduce((s, t) => s + Number(t.quantidade || 0), 0);
  const totalRegistros = estoque.length;
  const media = totalRegistros > 0 ? (totalUnidades / totalRegistros).toFixed(1) : "0";

  const itensCriticos = estoque
    .filter(t => Number(t.quantidade || 0) <= 2)
    .sort((a, b) => Number(a.quantidade) - Number(b.quantidade));

  const maxArmarioValor = Math.max(...totaisArmarios);
  const idxMaior = totaisArmarios.indexOf(maxArmarioValor);
  const maiorArmarioLabel = maxArmarioValor > 0 ? `Armário ${idxMaior + 1} (${maxArmarioValor})` : "-";

  document.getElementById("kpiMediaCodigo").textContent = media;
  document.getElementById("kpiCriticos").textContent = itensCriticos.length;
  document.getElementById("kpiMaiorArmario").textContent = maiorArmarioLabel;

  const listaAlertas = document.getElementById("listaAlertasEstoque");
  if (itensCriticos.length === 0) {
    listaAlertas.innerHTML = `<span class="badge-ok">Nenhum toner em nível crítico no momento.</span>`;
  } else {
    listaAlertas.innerHTML = itensCriticos.map(t => `
      <li>
        <span><strong>${escapar(t.modelo || "Sem código")}</strong> (${escapar(t.cor \vert{}\vert{} "-")}) — Arm. ${escapar(t.numArmario)}</span>
        <span class="badge-alerta">${Number(t.quantidade)} un.</span>
      </li>
    `).join("");
  }

  if (!window.Chart) return;

  const ctxArmarios = document.getElementById("graficoArmarios");
  if (ctxArmarios) {
    if (chartArmarios) chartArmarios.destroy();
    chartArmarios = new Chart(ctxArmarios, {
      type: "bar",
      data: {
        labels: ["Armário 1", "Armário 2", "Armário 3", "Armário 4"],
        datasets: [{
          label: "Unidades",
          data: totaisArmarios,
          backgroundColor: ["#176b9b", "#0284c7", "#0ea5e9", "#38bdf8"],
          borderRadius: 5,
          maxBarThickness: 42
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 600 },
        plugins: {
          legend: { display: false }
        },
        scales: {
          x: {
            ticks: { color: corTexto, font: { size: 11, weight: "600" } },
            grid: { display: false }
          },
          y: {
            beginAtZero: true,
            ticks: { color: corTexto, precision: 0 },
            grid: { color: corGrade }
          }
        }
      }
    });
  }

  const ctxCores = document.getElementById("graficoCores");
  if (ctxCores) {
    if (chartCores) chartCores.destroy();
    chartCores = new Chart(ctxCores, {
      type: "doughnut",
      data: {
        labels: labelsCores,
        datasets: [{
          data: valoresCores,
          backgroundColor: labelsCores.map(c => paletaCores[c]),
          borderColor: escuro ? "#1e293b" : "#ffffff",
          borderWidth: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 650 },
        cutout: "62%",
        plugins: {
          legend: {
            position: "right",
            labels: {
              color: corTexto,
              boxWidth: 12,
              font: { size: 11.5, weight: "600" }
            }
          }
        }
      }
    });
  }
}

async function carregarEstoque() {
  const { data, error } = await db
    .from("estoque_toners")
    .select("*")
    .order("id", { ascending: true });

  if (error) {
    console.error("Erro ao carregar estoque:", error);
    mostrarToast("Erro ao conectar com o banco de dados.", "erro");
    return;
  }

  estoque = (data || []).map(item => ({
    id: item.id,
    numArmario: item.num_armario || "1",
    armario: item.armario || MAPA_ARMARIOS[item.num_armario] || "",
    serie: item.serie || "",
    modeloCompleto: item.modelo_completo || "",
    modelo: item.modelo || "",
    cor: item.cor || "",
    localidade: item.localidade || "NASP",
    departamento: item.departamento || "CENTRAL DE CÓPIAS",
    quantidade: Number(item.quantidade ?? 0)
  }));

  renderizar();
}

document.getElementById("numArmario").addEventListener("change", function() {
  document.getElementById("armario").value = MAPA_ARMARIOS[this.value] || "";
});

document.getElementById("modelo").addEventListener("change", function() {
  const info = MAPA_CODIGOS[this.value];
  if (info) {
    document.getElementById("cor").value = info.cor;
    document.getElementById("numArmario").value = info.numArmario;
    document.getElementById("armario").value = MAPA_ARMARIOS[info.numArmario];

    const campoModeloCompleto = document.getElementById("modeloCompleto");
    if (!campoModeloCompleto.value.trim()) {
      campoModeloCompleto.value = info.modeloCompleto;
    }
  } else {
    document.getElementById("cor").value = "";
  }
});

function escapar(valor) {
  return String(valor ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[c]);
}

function classePontoCor(cor) {
  const c = (cor || "").toLowerCase();
  if (c === "preto") return "ponto-preto";
  if (c === "ciano") return "ponto-ciano";
  if (c === "magenta") return "ponto-magenta";
  if (c === "amarelo") return "ponto-amarelo";
  return "ponto-padrao";
}

function abrirEditorQtd(id) {
  idEditandoQtd = id;
  renderizar();
  const input = document.getElementById(`input-qtd-${id}`);
  if (input) {
    input.focus();
    input.select();
  }
}

function fecharEditorQtd() {
  idEditandoQtd = null;
  renderizar();
}

function alterarValorQtd(id, delta) {
  const input = document.getElementById(`input-qtd-${id}`); if (!input) return; const atual = Number(input.value \vert{}\vert{} 0); const novo = Math.max(0, atual + delta); input.value = novo; }  async function salvarQtdInline(id) { const input = document.getElementById(`input-qtd-${id}`);
  if (!input) return;

  const novaQtd = Number(input.value);
  if (!Number.isInteger(novaQtd) || novaQtd < 0) {
    mostrarToast("Informe uma quantidade válida (0 ou maior).", "erro");
    return;
  }

  const { error } = await db
    .from("estoque_toners")
    .update({ quantidade: novaQtd })
    .eq("id", id);

  if (error) {
    console.error("Erro ao atualizar quantidade:", error);
    mostrarToast("Não foi possível atualizar a quantidade.", "erro");
    return;
  }

  idEditandoQtd = null;
  idDestacado = id;
  mostrarToast(`Quantidade atualizada para ${novaQtd} un.`);
  await carregarEstoque();
  setTimeout(() => { idDestacado = null; }, 1500);
}

function renderizarCelulaQuantidade(t) {
  if (idEditandoQtd === t.id) {
    return `
      <div class="qtd-editor-inline">
        <button type="
