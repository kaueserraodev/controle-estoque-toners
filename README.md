# Controle de Estoque — Toners HP (NASP - Central de Cópias)

Sistema web responsivo para gerenciamento e controle de inventário de toners HP do departamento **Central de Cópias** (**NASP**), integrado em tempo real com **Supabase** (banco de dados e autenticação) e hospedado via **GitHub Pages**.

---

## Funcionalidades

* **Autenticação e Segurança (Supabase Auth):**
  * Tela de login restrito com e-mail e senha.
  * Botão de visualização de senha (ícone de olho) para conferir o texto digitado.
  * Fluxo de redefinição de senha via e-mail (**"Esqueci minha senha"**) com tela dedicada para cadastro de nova senha.
  * Controle de sessão persistente e botão **Sair** no cabeçalho.
  * Proteção de dados no servidor via *Row Level Security (RLS)*, liberando leitura e escrita apenas para usuários autenticados.
* **Painel de Resumo em Tempo Real:**
  * Contagem automática de códigos cadastrados, total geral de unidades em estoque e distribuição individual por armário (Armários 1 a 4).
* **Gestão de Estoque (CRUD Completo):**
  * Cadastro de toners com preenchimento automático de linha e cor a partir do código selecionado (`W2150XC`, `W2151XC`, `W2152XC`, `W2153XC`, entre outros).
  * Edição completa de registros e exclusão com confirmação.
  * **Edição Rápida de Quantidade:** Alteração direta na tabela por meio do ícone de lápis, com botões de incremento (`+` / `−`) e atalhos de teclado (`Enter` para salvar, `Esc` para cancelar).
* **Busca e Filtros Instantâneos:**
  * Pesquisa por código do toner, número de série, modelo ou linha.
  * Filtros combinados por **Nº do Armário** e **Cor**.
* **Relatório em PDF:**
  * Exportação direta de toda a tabela de estoque em formato **PDF paisagem (A4)** (`estoque_toners_NASP.pdf`) utilizando **jsPDF** e **jsPDF-AutoTable**, contendo cabeçalho institucional, data/hora de emissão, somatório total e paginação automática.
* **Interface Responsiva e Temas:**
  * Alternância entre **Tema Claro** e **Tema Escuro** salva automaticamente no navegador (`localStorage`).

---

## Tecnologias Utilizadas

* **Front-end:** HTML5, CSS3 (variáveis CSS e Grid/Flexbox) e JavaScript (ES6+).
* **Back-end & Autenticação:** [Supabase](https://supabase.com/) (PostgreSQL + Supabase Auth + RLS).
* **Geração de Relatórios:** [jsPDF](https://github.com/parallax/jsPDF) e [jsPDF-AutoTable](https://github.com/simonbengtsson/jsPDF-AutoTable).
* **Hospedagem:** GitHub Pages.
* **Link para acessar:** https://kaueserraodev.github.io/controle-estoque-toners/

---

## Estrutura do Projeto

```text
controle-estoque-toners/
├── index.html   # Estrutura da tela de login, redefinição de senha, cards, formulário e tabela
├── style.css    # Estilização responsiva, componentes de autenticação e temas claro/escuro
├── script.js    # Lógica de autenticação, CRUD com Supabase, filtros e exportação em PDF
└── README.md    # Documentação do projeto
