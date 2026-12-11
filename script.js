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
  if (iconeSol) iconeSol.style.display = escuro ? "none" : "block";
  if (iconeLua) iconeLua.style.display = escuro ? "block" : "none";
  if (btnTema) {
    btnTema.title = escuro ? "Tema escuro ativo (clique para tema claro)" : "Tema claro ativo (clique para tema escuro)";
  }

  if (estoque.length > 0) {
    atualizarDashboard();
  }
}

aplicarTema(localStorage.getItem(CHAVE_TEMA) || "escuro");

if (btnTema) {
  btnTema.addEventListener("click", () => {
    const novoTema = document.body.classList.contains("tema-escuro") ? "claro" : "escuro";
    localStorage.setItem(CHAVE_TEMA, novoTema);
    aplicarTema(novoTema);
  });
}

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
  document.body.classList.add("modo-login");
  telaLogin.style.display = "flex";
  telaNovaSenha.style.display = "none";
  sistemaPrincipal.style.display = "none";
  btnSair.style.display = "none";

  const janelaAtlas = document.getElementById("janelaAtlas");
  if (janelaAtlas) janelaAtlas.style.display = "none";
}

function abrirTelaNovaSenha(vindoDoEmail = false) {
  document.body.classList.add("modo-login");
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
  document.body.classList.remove("modo-login");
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

  try {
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
  } catch (err) {
    console.error("Falha inesperada no login:", err);
    btnEntrar.disabled = false;
    btnEntrar.textContent = "Entrar";
    loginErro.textContent = "Erro de conexão com o servidor. Tente novamente.";
    loginErro.style.display = "block";
  }
});

async function solicitarAlteracaoSenha() {
  login
