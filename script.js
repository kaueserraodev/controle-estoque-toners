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
        <span><strong>${escapar(t.modelo || "Sem código")}</strong> (${escapar(t.cor || "-")}) — Arm. ${escapar(t.numArmario)}</span>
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
  const input = document.getElementById(`input-qtd-${id}`);
  if (!input) return;
  const atual = Number(input.value || 0);
  const novo = Math.max(0, atual + delta);
  input.value = novo;
}

async function salvarQtdInline(id) {
  const input = document.getElementById(`input-qtd-${id}`);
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
        <button type="button" class="btn-qtd-step" onclick="alterarValorQtd(${t.id}, -1)" title="Diminuir">−</button>
        <input type="number" id="input-qtd-${t.id}" min="0" value="${Number(t.quantidade)}"
               onkeydown="if(event.key==='Enter'){event.preventDefault();salvarQtdInline(${t.id});}else if(event.key==='Escape'){fecharEditorQtd();}">
        <button type="button" class="btn-qtd-step" onclick="alterarValorQtd(${t.id}, 1)" title="Aumentar">+</button>
        <button type="button" class="btn-qtd-ok" onclick="salvarQtdInline(${t.id})" title="Salvar quantidade">✓</button>
        <button type="button" class="btn-qtd-cancel" onclick="fecharEditorQtd()" title="Cancelar">✕</button>
      </div>
    `;
  }

  return `
    <div class="qtd-celula">
      <strong>${Number(t.quantidade)}</strong>
      <button type="button" class="btn-lapis-qtd" onclick="abrirEditorQtd(${t.id})" title="Alterar quantidade" aria-label="Alterar quantidade">
        <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"></path>
        </svg>
      </button>
    </div>
  `;
}

function renderizar() {
  const busca = document.getElementById("pesquisa").value.toLowerCase();
  const numArmario = document.getElementById("filtroNumArmario").value;
  const cor = document.getElementById("filtroCor").value;

  const filtrados = estoque.filter(t => {
    const linhaAtual = MAPA_ARMARIOS[t.numArmario] || t.armario || "";
    const texto = [
      linhaAtual, t.numArmario, t.serie, t.modeloCompleto, t.modelo, t.cor
    ].join(" ").toLowerCase();

    return texto.includes(busca) &&
      (!numArmario || t.numArmario === numArmario) &&
      (!cor || t.cor === cor);
  });

  document.getElementById("listaEstoque").innerHTML =
    filtrados.map((t, i) => `
      <tr style="animation-delay: ${Math.min(i * 0.035, 0.45)}s" class="${idDestacado === t.id ? "linha-destaque" : ""}">
        <td>${i + 1}</td>
        <td>${escapar(t.numArmario)}</td>
        <td>${escapar(MAPA_ARMARIOS[t.numArmario] || t.armario || "-")}</td>
        <td>${escapar(t.serie || "-")}</td>
        <td>${escapar(t.modeloCompleto || "-")}</td>
        <td><strong>${escapar(t.modelo || "-")}</strong></td>
        <td>
          <span class="indicador-cor">
            <span class="ponto-cor ${classePontoCor(t.cor)}"></span>
            ${escapar(t.cor || "-")}
          </span>
        </td>
        <td>${escapar(t.localidade)}</td>
        <td>${escapar(t.departamento)}</td>
        <td>${renderizarCelulaQuantidade(t)}</td>
        <td>
          <div class="acoes">
            <button type="button" class="editar" onclick="editar(${t.id})">Editar</button>
            <button type="button" class="excluir" onclick="excluir(${t.id})">Excluir</button>
          </div>
        </td>
      </tr>
    `).join("");

  const modelos = new Set(
    estoque.map(t => t.modelo).filter(Boolean)
  );

  const contarPorNumArmario = (num) =>
    estoque.filter(t => t.numArmario === num)
      .reduce((s, t) => s + Number(t.quantidade || 0), 0);

  animarContador("totalModelos", modelos.size);
  animarContador("totalUnidades", estoque.reduce((s, t) => s + Number(t.quantidade || 0), 0));
  animarContador("armario1", contarPorNumArmario("1"));
  animarContador("armario2", contarPorNumArmario("2"));
  animarContador("armario3", contarPorNumArmario("3"));
  animarContador("armario4", contarPorNumArmario("4"));

  atualizarDashboard();
}

document.getElementById("formulario").addEventListener("submit", async e => {
  e.preventDefault();

  const num = document.getElementById("numArmario").value;
  const quantidade = Number(document.getElementById("quantidade").value);

  if (!Number.isInteger(quantidade) || quantidade < 0) {
    mostrarToast("Informe uma quantidade válida.", "erro");
    return;
  }

  const registroBanco = {
    num_armario: num,
    armario: MAPA_ARMARIOS[num],
    serie: document.getElementById("serie").value.trim(),
    modelo_completo: document.getElementById("modeloCompleto").value.trim(),
    modelo: document.getElementById("modelo").value.trim(),
    cor: document.getElementById("cor").value,
    localidade: document.getElementById("localidade").value.trim(),
    departamento: document.getElementById("departamento").value.trim(),
    quantidade: quantidade
  };

  let erro;
  const editando = idEditando !== null;
  const idAlvo = idEditando;

  if (editando) {
    const res = await db
      .from("estoque_toners")
      .update(registroBanco)
      .eq("id", idAlvo);
    erro = res.error;
  } else {
    const res = await db
      .from("estoque_toners")
      .insert([registroBanco]);
    erro = res.error;
  }

  if (erro) {
    console.error("Erro ao salvar:", erro);
    mostrarToast("Não foi possível salvar no banco de dados.", "erro");
    return;
  }

  if (editando) {
    idDestacado = idAlvo;
    setTimeout(() => { idDestacado = null; }, 1500);
  }

  limparFormulario();
  mostrarToast(editando ? "Toner atualizado com sucesso!" : "Toner cadastrado com sucesso!");
  await carregarEstoque();
});

function editar(id) {
  const t = estoque.find(item => item.id === id);
  if (!t) return;

  idEditando = id;
  idEditandoQtd = null;

  const num = t.numArmario || "1";
  const selectCodigo = document.getElementById("modelo");

  if (t.modelo && !Array.from(selectCodigo.options).some(opt => opt.value === t.modelo)) {
    const optExtra = new Option(t.modelo, t.modelo);
    selectCodigo.add(optExtra);
  }

  document.getElementById("numArmario").value = num;
  document.getElementById("armario").value = MAPA_ARMARIOS[num];
  selectCodigo.value = t.modelo || "";
  document.getElementById("cor").value = MAPA_CODIGOS[t.modelo]?.cor || t.cor || "";
  document.getElementById("serie").value = t.serie;
  document.getElementById("modeloCompleto").value = t.modeloCompleto;
  document.getElementById("localidade").value = t.localidade;
  document.getElementById("departamento").value = t.departamento;
  document.getElementById("quantidade").value = t.quantidade;

  document.getElementById("tituloFormulario").textContent = "Editar toner";
  window.scrollTo({top: 0, behavior: "smooth"});
}

async function excluir(id) {
  if (!confirm("Deseja realmente excluir este toner?")) return;

  const { error } = await db
    .from("estoque_toners")
    .delete()
    .eq("id", id);

  if (error) {
    console.error("Erro ao excluir:", error);
    mostrarToast("Não foi possível excluir do banco de dados.", "erro");
    return;
  }

  mostrarToast("Toner removido do estoque.");
  await carregarEstoque();
}

function limparFormulario() {
  document.getElementById("formulario").reset();
  document.getElementById("numArmario").value = "1";
  document.getElementById("armario").value = MAPA_ARMARIOS["1"];
  document.getElementById("modelo").value = "";
  document.getElementById("cor").value = "";
  document.getElementById("modeloCompleto").value = MODELO_PADRAO_IMPRESSORA;
  document.getElementById("localidade").value = "NASP";
  document.getElementById("departamento").value = "CENTRAL DE CÓPIAS";
  document.getElementById("quantidade").value = 1;

  idEditando = null;
  document.getElementById("tituloFormulario").textContent = "Cadastrar toner";
}

function exportarPDF() {
  if (!window.jspdf) {
    mostrarToast("Biblioteca de PDF ainda carregando. Tente novamente.", "erro");
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

  const dataAtual = new Date().toLocaleString("pt-BR");
  const totalUnidades = estoque.reduce((s, t) => s + Number(t.quantidade || 0), 0);

  doc.setFillColor(18, 59, 93);
  doc.rect(0, 0, 297, 22, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("CONTROLE DE ESTOQUE — TONERS HP", 14, 10);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(`NASP | CENTRAL DE CÓPIAS   •   Emitido em: ${dataAtual}   •   Total em estoque: ${totalUnidades} unidades`, 14, 17);

  const colunas = [
    "ITEM",
    "Nº ARM.",
    "ARMÁRIO",
    "SÉRIE",
    "MODELO COMPLETO",
    "CÓDIGO TONER",
    "COR",
    "LOCALIDADE",
    "DEPARTAMENTO",
    "QTD"
  ];

  const linhas = estoque.map((t, i) => [
    i + 1,
    t.numArmario || "-",
    MAPA_ARMARIOS[t.numArmario] || t.armario || "-",
    t.serie || "-",
    t.modeloCompleto || "-",
    t.modelo || "-",
    t.cor || "-",
    t.localidade || "NASP",
    t.departamento || "CENTRAL DE CÓPIAS",
    Number(t.quantidade || 0)
  ]);

  doc.autoTable({
    startY: 27,
    head: [colunas],
    body: linhas,
    theme: "grid",
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.2
    },
    headStyles: {
      fillColor: [18, 59, 93],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      halign: "left"
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    columnStyles: {
      0: { halign: "center", cellWidth: 12 },
      1: { halign: "center", cellWidth: 18 },
      5: { fontStyle: "bold" },
      9: { halign: "center", fontStyle: "bold", cellWidth: 14 }
    },
    didDrawPage: function (data) {
      const totalPaginas = doc.internal.getNumberOfPages();
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        "Sistema de Controle de Estoque de Toners HP — NASP / Central de Cópias",
        14,
        doc.internal.pageSize.height - 8
      );
      doc.text(
        `Página ${data.pageNumber} de ${totalPaginas}`,
        doc.internal.pageSize.width - 32,
        doc.internal.pageSize.height - 8
      );
    }
  });

  doc.save("estoque_toners_NASP.pdf");
  mostrarToast("Relatório PDF gerado com sucesso!");
}

// ==========================================
// ASSISTENTE VIRTUAL N.A.S.P. (ESTILO JARVIS)
// ==========================================
let jarvisIniciado = false;

function alternarJarvis() {
  const janela = document.getElementById("janelaJarvis");
  const abrindo = janela.style.display === "none";
  janela.style.display = abrindo ? "flex" : "none";

  if (abrindo) {
    if (!jarvisIniciado) {
      jarvisIniciado = true;
      adicionarMsgJarvis(
        "Olá! Sou o <strong>N.A.S.P.</strong>, seu assistente virtual da Central de Cópias.<br><br>Posso te ajudar a usar o sistema ou consultar o estoque em tempo real. O que você precisa?"
      );
    }
    setTimeout(() => document.getElementById("inputJarvis").focus(), 100);
  }
}

function adicionarMsgJarvis(htmlTexto) {
  const box = document.getElementById("jarvisMensagens");
  const div = document.createElement("div");
  div.className = "msg-jarvis";
  div.innerHTML = htmlTexto;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

function adicionarMsgUsuario(texto) {
  const box = document.getElementById("jarvisMensagens");
  const div = document.createElement("div");
  div.className = "msg-usuario";
  div.textContent = texto;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

function perguntarRapido(pergunta) {
  adicionarMsgUsuario(pergunta);
  setTimeout(() => {
    adicionarMsgJarvis(gerarRespostaJarvis(pergunta));
  }, 240);
}

function gerarRespostaJarvis(perguntaOriginal) {
  const p = perguntaOriginal
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  // 1. Consultas ao estoque em tempo real
  if (p.includes("acabando") || p.includes("critico") || p.includes("baixo") || p.includes("falta") || p.includes("repor")) {
    if (estoque.length === 0) {
      return "Faça login no sistema primeiro para que eu possa analisar os níveis do estoque em tempo real.";
    }
    const criticos = estoque.filter(t => Number(t.quantidade || 0) <= 2);
    if (criticos.length === 0) {
      return "Tudo sob controle! Nenhum toner está em nível crítico (2 unidades ou menos) no momento.";
    }
    const lista = criticos
      .map(t => `• <strong>${escapar(t.modelo || "Sem código")}</strong> (${escapar(t.cor)}) — Arm. ${escapar(t.numArmario)}: <strong>${t.quantidade} un.</strong>`)
      .join("<br>");
    return `Atenção! Encontrei <strong>${criticos.length}</strong> item(ns) com estoque baixo:<br><br>${lista}`;
  }

  if (p.includes("resumo") || p.includes("quanto tem") || p.includes("total") || p.includes("relatorio") || p.includes("status")) {
    if (estoque.length === 0) {
      return "Entre com seu e-mail e senha para que eu carregue os indicadores atualizados do banco de dados.";
    }
    const totalUn = estoque.reduce((s, t) => s + Number(t.quantidade || 0), 0);
    const modelos = new Set(estoque.map(t => t.modelo).filter(Boolean)).size;
    return `Aqui está o panorama atual do NASP:<br>• <strong>${modelos}</strong> códigos cadastrados<br>• <strong>${totalUn}</strong> unidades totais em estoque<br>• Você pode visualizar os gráficos detalhados no painel <strong>Dashboard e Relatórios Gerais</strong>.`;
  }

  // Consulta por cor específica
  const cores = ["preto", "ciano", "magenta", "amarelo"];
  const corBuscada = cores.find(c => p.includes(c));
  if (corBuscada && (p.includes("quant") || p.includes("tem") || p.includes("estoque") || p.includes("toner"))) {
    if (estoque.length === 0) {
      return "Faça login primeiro para que eu possa contar os toners por cor.";
    }
    const totalCor = estoque
      .filter(t => (t.cor || "").toLowerCase() === corBuscada)
      .reduce((s, t) => s + Number(t.quantidade || 0), 0);
    return `Temos atualmente <strong>${totalCor} unidade(s)</strong> de toner na cor <strong>${corBuscada.toUpperCase()}</strong> distribuídas nos armários.`;
  }

  // 2. Dúvidas operacionais de uso do sistema
  if (p.includes("cadastr") || p.includes("adicionar") || p.includes("novo")) {
    return "Para <strong>cadastrar um toner</strong>:<br>1. Escolha o <strong>Nº Armário</strong> (a linha preenche sozinha).<br>2. Selecione o <strong>Código de Identificação</strong> (a cor preenche automaticamente).<br>3. Informe a quantidade e clique em <strong>Salvar toner</strong>.";
  }

  if (p.includes("quantidade") || p.includes("qtd") || p.includes("lapis") || p.includes("dar baixa") || p.includes("retirar")) {
    return "Para <strong>alterar a quantidade rapidamente</strong> sem abrir o formulário:<br>Clique no <strong>ícone de lápis</strong> ao lado do número na coluna <em>QUANTIDADE</em>, use os botões <strong>+</strong> ou <strong>−</strong> e clique no botão verde <strong>✓</strong> (ou aperte <em>Enter</em>).";
  }

  if (p.includes("editar") || p.includes("alterar") || p.includes("corrigir")) {
    return "Para <strong>editar dados completos</strong> de um toner (como série ou armário), clique no botão <strong>Editar</strong> na linha correspondente. Os dados subirão para o formulário no topo da tela.";
  }

  if (p.includes("excluir") || p.includes("apagar") || p.includes("remover")) {
    return "Para <strong>remover um registro</strong>, clique no botão vermelho <strong>Excluir</strong> na coluna <em>AÇÕES</em> da tabela e confirme a operação.";
  }

  if (p.includes("pdf") || p.includes("exportar") || p.includes("imprimir")) {
    return "Para gerar o relatório pronto para impressão, clique no botão verde <strong>Exportar PDF</strong> no canto superior direito da tabela de estoque.";
  }

  if (p.includes("senha") || p.includes("login") || p.includes("acesso") || p.includes("entrar")) {
    return "Na tela de login, clique no <strong>ícone de olho</strong> para conferir a senha digitada. Se esqueceu a senha, digite seu e-mail e clique em <strong>Esqueci minha senha</strong> para receber o link de redefinição.";
  }

  if (p.includes("armario")) {
    return "A organização dos armários do NASP funciona assim:<br>• <strong>Armário 1:</strong> TONERS E786 & 4303<br>• <strong>Armário 2:</strong> TONERS 432<br>• <strong>Armário 3:</strong> TONER X579<br>• <strong>Armário 4:</strong> TONERS E645";
  }

  if (p.includes("tema") || p.includes("escuro") || p.includes("claro")) {
    return "Você pode alternar entre <strong>Modo Claro</strong> e <strong>Modo Escuro</strong> clicando no ícone de Sol/Lua no canto superior direito do cabeçalho.";
  }

  if (p.includes("oi") || p.includes("ola") || p.includes("bom dia") || p.includes("boa tarde") || p.includes("boa noite") || p.includes("jarvis")) {
    return "Às suas ordens! Pergunte sobre <em>como cadastrar</em>, <em>alterar quantidade</em>, <em>exportar PDF</em>, <em>armários</em> ou peça um <em>resumo do estoque</em>.";
  }

  return "Posso te ajudar com: <strong>cadastro de toners</strong>, <strong>alteração rápida de quantidade</strong>, <strong>filtros e busca</strong>, <strong>exportação em PDF</strong>, <strong>recuperação de senha</strong> ou <strong>consulta de estoque crítico</strong>. Sobre qual desses pontos você quer saber?";
}

document.getElementById("formJarvis").addEventListener("submit", e => {
  e.preventDefault();
  const input = document.getElementById("inputJarvis");
  const texto = input.value.trim();
  if (!texto) return;

  input.value = "";
  perguntarRapido(texto);
});

document.getElementById("pesquisa").addEventListener("input", renderizar);
document.getElementById("pesquisa").addEventListener("keydown", e => {
  if (e.key === "Enter") {
    e.preventDefault();
    renderizar();
  }
});
document.getElementById("btnPesquisar").addEventListener("click", renderizar);
document.getElementById("filtroNumArmario").addEventListener("change", renderizar);
document.getElementById("filtroCor").addEventListener("change", renderizar);

verificarSessao();
