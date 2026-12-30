/** A released version of SelfMoney, newest first in CHANGELOG. */
export interface Release {
  version: string;
  /** YYYY-MM-DD */
  date: string;
  changes: string[];
}

// Add the new release at the top and bump "version" in package.json to match (a test checks it).
export const CHANGELOG: Release[] = [
  {
    version: "1.0.0",
    date: "2026-12-29",
    changes: [
      "Removida a página Balanços.",
      "Primeira versão estável do SelfMoney.",
    ],
  },
  {
    version: "0.8.0",
    date: "2026-12-29",
    changes: [
      "Lançamentos: filtros com várias opções ao mesmo tempo, por exemplo duas categorias, " +
        "várias categorias do orçamento ou várias contas.",
    ],
  },
  {
    version: "0.7.0",
    date: "2026-11-30",
    changes: [
      "Página Sobre com o histórico de versões, aberta pela versão ao lado do botão Sair.",
      "Relatório em PDF: o Saving do mês aparece em destaque no orçamento, comparado com o saldo.",
      "Relatório em PDF: status verde “No limite” no gráfico e na tabela do orçamento.",
    ],
  },
  {
    version: "0.6.0",
    date: "2026-11-09",
    changes: [
      "Lançamentos: filtros por categoria, categoria do orçamento, conta e datas, e ordenação " +
        "por valor.",
      "Balanços: histórico em colunas (data, dia da semana, hora e intervalo), com filtros e " +
        "ordenação.",
      "Cartão de crédito: parcelas exportadas entram no item “Cartão de Crédito” do orçamento " +
        "do mês.",
      "Gráfico de orçamento: status verde “No limite” quando o gasto é igual ao planejado.",
      "Novo ícone de categoria: gato.",
    ],
  },
  {
    version: "0.5.0",
    date: "2026-10-30",
    changes: [
      "Orçamentos: Saving do mês e categoria automática “Extras” com o que sobra da receita.",
      "Novas páginas Balanços e Coleções.",
      "Cartão de crédito: editar compras e enviar compras selecionadas para Lançamentos; a " +
        "exportação passou a ser sempre manual.",
      "Mais ícones de categoria.",
      "A sessão de login expira em 24 horas.",
    ],
  },
  {
    version: "0.4.0",
    date: "2026-10-29",
    changes: [
      "Movimentações podem ser editadas e excluídas.",
      "No celular, os ícones da barra lateral rolam na horizontal.",
    ],
  },
  {
    version: "0.3.0",
    date: "2026-10-28",
    changes: [
      "Cartão de crédito: compras parceladas, faturas mês a mês e exportação para Lançamentos.",
      "Acesso protegido por senha.",
      "Guia de publicação no Render com banco no Supabase.",
    ],
  },
  {
    version: "0.2.0",
    date: "2026-10-28",
    changes: [
      "Relatório mensal em PDF.",
      "Categorias de receita e de despesa, edição de lançamentos e campos de valor com centavos.",
      "Gráficos de receitas vs. despesas e de orçamento por categoria no Dashboard.",
      "Filtro por data nas movimentações e vínculo com o orçamento direto em Lançamentos.",
      "Logo do SelfMoney.",
    ],
  },
  {
    version: "0.1.0",
    date: "2026-10-26",
    changes: [
      "Primeira versão: contas, categorias, lançamentos, orçamentos, movimentações e Dashboard.",
    ],
  },
];

export const APP_VERSION = CHANGELOG[0].version;
