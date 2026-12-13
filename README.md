# Controle de Estoque — Toners HP (NASP - Central de Cópias)

Sistema web responsivo para gerenciamento e controle de inventário de toners HP do departamento **Central de Cópias** (**NASP**), integrado em tempo real com **Supabase** (banco de dados e autenticação) e hospedado via **GitHub Pages**.

Além do CRUD de estoque, o sistema conta com **alertas de reposição**, **estoque mínimo por toner**, **histórico de movimentações** e o **ATLAS**, um assistente virtual que executa comandos e responde sobre o estoque.

**Acesse:** https://kaueserraodev.github.io/controle-estoque-toners/

---

## Funcionalidades

### Autenticação e Segurança (Supabase Auth)
* Tela de login restrito com e-mail e senha.
* Botão de visualização de senha (ícone de olho).
* Fluxo de redefinição de senha via e-mail (**"Esqueci minha senha"**) com tela dedicada para cadastro de nova senha.
* Sessão persistente e botão **Sair** no menu lateral.
* Proteção de dados no servidor via *Row Level Security (RLS)*, liberando leitura e escrita apenas para usuários autenticados.

### Painel (visão geral)
* **Menu lateral** com atalhos para Painel, Estoque, Movimentações, Reposição (com contador de itens), Relatórios e ATLAS.
* **Aviso de reposição** no topo, destacando quantos toners estão abaixo do mínimo e quais estão em nível crítico, com botão para gerar a lista de reposição.
* **Cards de resumo:** total de unidades, códigos cadastrados, itens abaixo do mínimo e movimentações do dia (entradas e saídas).
* **Mapa dos armários (1 a 4):** unidades, percentual do total, barra proporcional e contagem por cor (Preto, Ciano, Magenta e Amarelo), com status do armário (Normal, Atenção ou Crítico).
* **Reposição recomendada:** lista dos toners abaixo do mínimo, ordenados pelos mais urgentes, com barra de nível e botão **Repor** para registrar a entrada.
* **Painéis minimizáveis:** cada painel tem um botão de minimizar/expandir, e o estado é lembrado no navegador.

### Gestão de Estoque
* Cadastro de toners em janela (modal), com preenchimento automático de linha e cor a partir do código (`W2150XC`, `W2151XC`, `W2152XC`, `W2153XC`, entre outros).
* **Estoque mínimo por toner**, usado para calcular o status de cada item:
  * **Normal:** quantidade igual ou acima do mínimo.
  * **Baixo:** abaixo do mínimo.
  * **Crítico:** metade do mínimo ou menos.
* Edição completa de registros e exclusão com confirmação.
* **Ajuste rápido na tabela:** botões **−** e **+** registram a saída ou a entrada de 1 unidade, e os botões **Entrada** e **Saída** permitem informar a quantidade.
* Tabela ampliada, com cabeçalho fixo, indicador de cor, coluna de status e rolagem própria.
* **Busca e filtros:** por código, série ou modelo, combinados com filtros de armário, cor e status.

### Histórico de Movimentações
* Toda entrada, saída ou ajuste de quantidade é registrada com tipo, quantidade, estoque antes e depois, data/hora e usuário.
* Painel **Últimas movimentações** com as 18 mais recentes.
* O histórico alimenta a **previsão de esgotamento** do ATLAS.

### Lista de Reposição
* Janela com todos os toners abaixo do mínimo e a quantidade sugerida a comprar (reposição até o **dobro do estoque mínimo**).
* Opções de **copiar a lista** e **exportar em PDF**.

### ATLAS — Assistente Virtual
Painel lateral com um robô assistente, que abre pelo menu, pela barra do topo ou pelo atalho **Ctrl + K**.
* **Comandos por texto, sempre com confirmação:** por exemplo, "dá baixa em 2 do W2150XC" ou "chegaram 10 do W1932AC".
* **Alertas proativos** sobre itens críticos ou próximos de acabar.
* **Previsão de esgotamento** com base nas saídas dos últimos 14 dias.
* **Consultas:** quantidade por cor, por código ou por armário, armário mais cheio ou mais vazio, itens abaixo do mínimo e resumo do dia.
* Gera a lista de reposição, explica os gráficos e exporta o PDF do estoque.
* Digite **ajuda** no chat para ver tudo o que ele sabe fazer.

### Relatórios
* Gráfico de barras com unidades por armário.
* Gráfico de rosca com a distribuição por cor, usando as cores reais dos toners e o total no centro.
* **PDF do estoque** (`estoque_toners_NASP.pdf`) em formato paisagem A4, com cabeçalho institucional, data/hora de emissão, total em estoque, status de cada item e paginação automática.
* **PDF da lista de reposição** (`reposicao_toners_NASP.pdf`).

### Interface
* Layout responsivo com menu lateral, que no celular vira uma barra no topo.
* **Tema Escuro (padrão)** e **Tema Claro**, com a escolha salva no navegador (`localStorage`).

---

## Tecnologias Utilizadas

* **Front-end:** HTML5, CSS3 (variáveis CSS, Grid e Flexbox) e JavaScript (ES6+), sem frameworks.
* **Back-end e Autenticação:** [Supabase](https://supabase.com/) (PostgreSQL + Supabase Auth + RLS).
* **Gráficos:** [Chart.js](https://www.chartjs.org/).
* **Relatórios em PDF:** [jsPDF](https://github.com/parallax/jsPDF) e [jsPDF-AutoTable](https://github.com/simonbengtsson/jsPDF-AutoTable).
* **Hospedagem:** GitHub Pages.

---

## Estrutura do Projeto

```text
controle-estoque-toners/
├── index.html     # Telas de login e redefinição de senha, painel, tabela, modais e painel do ATLAS
├── style.css      # Estilos responsivos, temas claro/escuro e visual do ATLAS
├── script.js      # Autenticação, CRUD com Supabase, movimentações, ATLAS, gráficos e PDF
├── supabase.sql   # Script do banco: estoque mínimo e tabela de movimentações
└── README.md      # Documentação do projeto
```

---

## Banco de Dados (Supabase)

### Tabelas
* **`estoque_toners`:** registros de toners (armário, série, modelo, código, cor, localidade, departamento, quantidade) e o campo **`estoque_minimo`** (padrão: 4).
* **`movimentacoes`:** histórico de entradas, saídas e ajustes (`toner_id`, `modelo`, `cor`, `num_armario`, `tipo`, `quantidade`, `qtd_antes`, `qtd_depois`, `usuario` e `criado_em`).

### Configuração
1. Crie o projeto no Supabase e a tabela `estoque_toners`.
2. Cadastre os usuários em **Authentication**, pois o sistema é de acesso restrito.
3. Abra **SQL Editor**, cole o conteúdo do arquivo `supabase.sql` e clique em **Run**. Ele cria o campo de estoque mínimo e a tabela de movimentações, com as políticas de RLS.
4. No início do `script.js`, informe a **URL** e a **chave pública (publishable key)** do seu projeto nas constantes `SUPABASE_URL` e `SUPABASE_KEY`.

> Sem o passo 3, o sistema continua funcionando, mas sem histórico de movimentações, sem previsão de esgotamento e com o estoque mínimo padrão (10) para todos os toners.

---

## Como Executar Localmente

1. Clone o repositório e mantenha todos os arquivos na mesma pasta.
2. Abra o `index.html` no navegador ou use uma extensão como o *Live Server*.
3. É necessário conexão com a internet para carregar o Supabase, o Chart.js e as bibliotecas de PDF.

---

## Autor

Desenvolvido por **Kauê Serrão**.
