import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";

import {
  deleteTransaction,
  fetchAccounts,
  fetchBudgets,
  fetchCategories,
  fetchMonthlyTotals,
  fetchTransactions,
  updateTransaction,
  type Account,
  type Budget,
  type Category,
  type Currency,
  type MonthTotals,
  type Transaction,
} from "../api/client";
import CategoryLabel from "../components/CategoryLabel";
import { EditIcon, TrashIcon } from "../components/icons";
import MultiSelect, { type MultiSelectOption } from "../components/MultiSelect";
import TransactionForm from "../components/TransactionForm";
import { budgetFor } from "../lib/budgets";
import { formatCurrency, formatDate, formatMonth, monthName, toIsoDate } from "../lib/format";
import { UNCATEGORIZED_COLOR } from "../lib/options";

const WHOLE_YEAR = 0;

/** Filter value for "Sem categoria" / "Fora do orçamento". */
const NONE = "none";

/**
 * Filters over the loaded period. The lists hold the picked values (empty means "all"): a record
 * passes a list if it matches any of them, and it must pass every filter. Budget items match by
 * name across months.
 */
interface Filters {
  category: string[];
  budgetItem: string[];
  account: string[];
  from: string;
  to: string;
}

const NO_FILTERS: Filters = { category: [], budgetItem: [], account: [], from: "", to: "" };

/** Drops picked values that are no longer offered (another period or currency). */
function onlyOffered(selected: string[], options: MultiSelectOption[]): string[] {
  return selected.filter((value) => options.some((o) => o.value === value));
}

/** "" keeps the order the API returns (newest first). */
type Sort = "" | "asc" | "desc";

type Records =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; transactions: Transaction[]; months: MonthTotals[] };

function yearOptions(current: number): number[] {
  return Array.from({ length: 7 }, (_, i) => current + 1 - i);
}

export default function Transactions() {
  const today = new Date();
  const [searchParams, setSearchParams] = useSearchParams();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [currency, setCurrency] = useState<Currency>("BRL");
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [records, setRecords] = useState<Records>({ status: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [sort, setSort] = useState<Sort>("");
  const showForm = searchParams.get("nova") === "1";

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetchAccounts(controller.signal),
      fetchCategories(controller.signal),
      fetchBudgets(controller.signal),
    ])
      .then(([accs, cats, buds]) => {
        setAccounts(accs);
        setCategories(cats);
        setBudgets(buds);
      })
      .catch(() => !controller.signal.aborted && setRecords({ status: "error" }));
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setRecords({ status: "loading" });
    Promise.all([
      fetchTransactions(
        { year, month: month === WHOLE_YEAR ? undefined : month, currency },
        controller.signal,
      ),
      fetchMonthlyTotals(year, currency, controller.signal),
    ])
      .then(([transactions, months]) => setRecords({ status: "ready", transactions, months }))
      .catch(() => !controller.signal.aborted && setRecords({ status: "error" }));
    return () => controller.abort();
  }, [year, month, currency, reloadKey]);

  const accountsById = useMemo(() => new Map(accounts?.map((a) => [a.id, a])), [accounts]);
  const categoriesById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const currencies = useMemo(
    () => [...new Set(accounts?.map((a) => a.currency) ?? [])].sort(),
    [accounts],
  );

  const itemNames = useMemo(
    () => new Map(budgets.flatMap((b) => b.items.map((i) => [i.id, i.name] as const))),
    [budgets],
  );
  const periodItemNames = useMemo(() => {
    const inPeriod = budgets.filter(
      (b) =>
        b.year === year && (month === WHOLE_YEAR || b.month === month) && b.currency === currency,
    );
    const names = new Set(inPeriod.flatMap((b) => b.items.map((i) => i.name)));
    return [...names].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [budgets, year, month, currency]);
  const categoryOptions = useMemo<MultiSelectOption[]>(
    () => [
      { value: NONE, label: "Sem categoria" },
      ...[...categories]
        .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
        .map((c) => ({ value: String(c.id), label: `${c.icon ? `${c.icon} ` : ""}${c.name}` })),
    ],
    [categories],
  );
  const budgetItemOptions = useMemo<MultiSelectOption[]>(
    () => [
      { value: NONE, label: "Fora do orçamento" },
      ...periodItemNames.map((name) => ({ value: name, label: name })),
    ],
    [periodItemNames],
  );
  const accountOptions = useMemo<MultiSelectOption[]>(
    () =>
      (accounts ?? [])
        .filter((a) => a.currency === currency)
        .map((a) => ({ value: String(a.id), label: a.name })),
    [accounts, currency],
  );
  const active = useMemo(
    () => ({
      ...filters,
      category: onlyOffered(filters.category, categoryOptions),
      budgetItem: onlyOffered(filters.budgetItem, budgetItemOptions),
      account: onlyOffered(filters.account, accountOptions),
    }),
    [filters, categoryOptions, budgetItemOptions, accountOptions],
  );
  const periodStart = toIsoDate(year, month === WHOLE_YEAR ? 1 : month, 1);
  const periodEnd =
    month === WHOLE_YEAR
      ? toIsoDate(year, 12, 31)
      : toIsoDate(year, month, new Date(year, month, 0).getDate());

  const shown = useMemo(() => {
    if (records.status !== "ready") return [];
    const { category, budgetItem, account, from, to } = active;
    const filtered = records.transactions.filter((tx) => {
      if (category.length && !category.includes(String(tx.category_id ?? NONE))) return false;
      if (account.length && !account.includes(String(tx.account_id))) return false;
      if (budgetItem.length) {
        const name = tx.budget_item_id !== null ? itemNames.get(tx.budget_item_id) : undefined;
        if (!budgetItem.includes(name ?? NONE)) return false;
      }
      return (!from || tx.date >= from) && (!to || tx.date <= to);
    });
    if (!sort) return filtered;
    const sign = sort === "asc" ? 1 : -1;
    return filtered.sort((a, b) => sign * (Number(a.amount) - Number(b.amount)));
  }, [records, active, sort, itemNames]);
  const filtering = Object.values(active).some((value) => value.length > 0);

  function setFilter<K extends keyof Filters>(key: K, value: Filters[K]) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  // Dates outside the new period would hide everything, so they reset with it.
  function changePeriod(nextYear: number, nextMonth: number) {
    setYear(nextYear);
    setMonth(nextMonth);
    setFilters((current) => ({ ...current, from: "", to: "" }));
  }

  function setShowForm(open: boolean) {
    setEditing(null);
    setSearchParams(open ? { nova: "1" } : {}, { replace: true });
  }

  function startEditing(tx: Transaction) {
    setSearchParams({}, { replace: true });
    setNotice(null);
    setEditing(tx);
    // The form opens above the filters; bring it into view.
    requestAnimationFrame(() =>
      document.getElementById("transaction-form-title")?.scrollIntoView({ block: "center" }),
    );
  }

  function handleSaved(tx: Transaction) {
    const verb = editing ? "atualizado" : "adicionado";
    const account = accountsById.get(tx.account_id);
    const [txYear, txMonth] = tx.date.split("-").map(Number);
    const visible =
      account?.currency === currency &&
      txYear === year &&
      (month === WHOLE_YEAR || txMonth === month);
    setNotice(
      visible
        ? `Lançamento ${verb}.`
        : `Lançamento ${verb} em ${formatMonth(txYear, txMonth)}` +
            (account && account.currency !== currency ? ` (${account.currency})` : "") +
            ".",
    );
    setEditing(null);
    setReloadKey((k) => k + 1);
  }

  async function changeBudgetLink(tx: Transaction, budgetItemId: number | null) {
    try {
      const saved = await updateTransaction(tx.id, {
        budget_item_id: budgetItemId,
      });
      setNotice(null);
      setRecords((current) =>
        current.status === "ready"
          ? {
              ...current,
              transactions: current.transactions.map((t) => (t.id === saved.id ? saved : t)),
            }
          : current,
      );
    } catch {
      setNotice("Não foi possível alterar a categoria do orçamento.");
    }
  }

  async function handleDelete(tx: Transaction) {
    if (!window.confirm(`Excluir o lançamento "${tx.description}"?`)) return;
    try {
      await deleteTransaction(tx.id);
      setNotice(null);
      setReloadKey((k) => k + 1);
    } catch {
      setNotice("Não foi possível excluir o lançamento.");
    }
  }

  const periodTotals =
    records.status === "ready"
      ? (month === WHOLE_YEAR
          ? records.months
          : records.months.filter((m) => m.month === month)
        ).reduce(
          (acc, m) => ({
            income: acc.income + Number(m.income),
            expense: acc.expense + Number(m.expense),
          }),
          { income: 0, expense: 0 },
        )
      : null;

  const periodLabel = month === WHOLE_YEAR ? `Ano de ${year}` : formatMonth(year, month);

  return (
    <div className="page">
      <header className="page-header page-header-row">
        <div>
          <h1>Lançamentos</h1>
          <p className="muted">Despesas e receitas por mês e por ano.</p>
        </div>
        {!showForm && !editing && (
          <button type="button" className="button primary" onClick={() => setShowForm(true)}>
            + Novo lançamento
          </button>
        )}
      </header>

      {(showForm || editing) && accounts && (
        <TransactionForm
          // A fresh form per transaction, so its fields start from that transaction.
          key={editing?.id ?? "new"}
          accounts={accounts}
          categories={categories}
          budgets={budgets}
          years={yearOptions(today.getFullYear())}
          initialYear={year}
          initialMonth={month === WHOLE_YEAR ? today.getMonth() + 1 : month}
          transaction={editing ?? undefined}
          onSaved={handleSaved}
          onCancel={() => (editing ? setEditing(null) : setShowForm(false))}
        />
      )}

      <div className="filters" role="group" aria-label="Período">
        <label className="field" htmlFor="filter-month">
          <span>Mês</span>
          <select
            id="filter-month"
            value={month}
            onChange={(e) => changePeriod(year, Number(e.target.value))}
          >
            <option value={WHOLE_YEAR}>Ano inteiro</option>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                {monthName(m)}
              </option>
            ))}
          </select>
        </label>
        <label className="field" htmlFor="filter-year">
          <span>Ano</span>
          <select
            id="filter-year"
            value={year}
            onChange={(e) => changePeriod(Number(e.target.value), month)}
          >
            {yearOptions(today.getFullYear()).map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        {currencies.length > 1 && (
          <label className="field" htmlFor="filter-currency">
            <span>Moeda</span>
            <select
              id="filter-currency"
              value={currency}
              onChange={(e) => {
                setCurrency(e.target.value as Currency);
                // Accounts are per currency.
                setFilter("account", []);
              }}
            >
              {currencies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}

      {records.status === "loading" && <p className="muted">Carregando…</p>}
      {records.status === "error" && (
        <p role="alert" className="error">
          Não foi possível carregar os lançamentos.
        </p>
      )}

      {records.status === "ready" && periodTotals && (
        <>
          <section className="stat-row" aria-label={`Resumo: ${periodLabel}`}>
            <div className="card stat">
              <span className="muted">Receitas</span>
              <strong className="positive">{formatCurrency(periodTotals.income, currency)}</strong>
            </div>
            <div className="card stat">
              <span className="muted">Despesas</span>
              <strong className="negative">{formatCurrency(periodTotals.expense, currency)}</strong>
            </div>
            <div className="card stat">
              <span className="muted">Saldo do período</span>
              <strong>
                {formatCurrency(periodTotals.income - periodTotals.expense, currency)}
              </strong>
            </div>
          </section>

          {month === WHOLE_YEAR && (
            <section className="card" aria-labelledby="months-title">
              <h2 id="months-title" className="card-title">
                Resumo mensal de {year}
              </h2>
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Mês</th>
                    <th scope="col" className="num">
                      Receitas
                    </th>
                    <th scope="col" className="num">
                      Despesas
                    </th>
                    <th scope="col" className="num">
                      Saldo
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {records.months.map((m) => {
                    const net = Number(m.income) - Number(m.expense);
                    return (
                      <tr key={m.month}>
                        <td>
                          <button
                            type="button"
                            className="link-button"
                            onClick={() => changePeriod(year, m.month)}
                            title={`Ver lançamentos de ${monthName(m.month)}`}
                          >
                            {monthName(m.month)}
                          </button>
                        </td>
                        <td className="value">{formatCurrency(m.income, currency)}</td>
                        <td className="value">{formatCurrency(m.expense, currency)}</td>
                        <td className={net < 0 ? "value negative" : "value"}>
                          {formatCurrency(net, currency)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          )}

          <section className="card" aria-labelledby="records-title">
            <h2 id="records-title" className="card-title">
              Registros — {periodLabel}
            </h2>
            {records.transactions.length > 0 && (
              <>
                <div className="filters" role="group" aria-label="Filtrar registros">
                  <MultiSelect
                    id="filter-category"
                    label="Categoria"
                    options={categoryOptions}
                    selected={active.category}
                    onChange={(value) => setFilter("category", value)}
                  />
                  <MultiSelect
                    id="filter-budget-item"
                    label="Categoria do orçamento"
                    options={budgetItemOptions}
                    selected={active.budgetItem}
                    onChange={(value) => setFilter("budgetItem", value)}
                  />
                  <MultiSelect
                    id="filter-account"
                    label="Conta"
                    options={accountOptions}
                    selected={active.account}
                    onChange={(value) => setFilter("account", value)}
                  />
                  <label className="field" htmlFor="filter-from">
                    <span>De</span>
                    <input
                      id="filter-from"
                      type="date"
                      value={filters.from}
                      min={periodStart}
                      max={filters.to || periodEnd}
                      onChange={(e) => setFilter("from", e.target.value)}
                    />
                  </label>
                  <label className="field" htmlFor="filter-to">
                    <span>Até</span>
                    <input
                      id="filter-to"
                      type="date"
                      value={filters.to}
                      min={filters.from || periodStart}
                      max={periodEnd}
                      onChange={(e) => setFilter("to", e.target.value)}
                    />
                  </label>
                  <label className="field" htmlFor="sort-amount">
                    <span>Ordenar</span>
                    <select
                      id="sort-amount"
                      value={sort}
                      onChange={(e) => setSort(e.target.value as Sort)}
                    >
                      <option value="">Por data (original)</option>
                      <option value="asc">Valor: menor para o maior</option>
                      <option value="desc">Valor: maior para o menor</option>
                    </select>
                  </label>
                </div>
                <div className="records-toolbar">
                  <span className="muted">
                    {filtering
                      ? `${shown.length} de ${records.transactions.length} lançamentos`
                      : `${records.transactions.length} lançamentos`}
                  </span>
                  {sort && (
                    <button type="button" className="button" onClick={() => setSort("")}>
                      Limpar ordenação
                    </button>
                  )}
                  {filtering && (
                    <button
                      type="button"
                      className="button"
                      onClick={() => setFilters(NO_FILTERS)}
                    >
                      Limpar filtros
                    </button>
                  )}
                </div>
              </>
            )}
            {records.transactions.length === 0 ? (
              <p className="empty">Nenhum lançamento neste período.</p>
            ) : shown.length === 0 ? (
              <p className="empty">Nenhum lançamento com esses filtros.</p>
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Data</th>
                      <th scope="col">Descrição</th>
                      <th scope="col">Categoria</th>
                      <th scope="col">Conta</th>
                      <th scope="col">Orçamento</th>
                      <th scope="col" className="num">
                        Valor
                      </th>
                      <th scope="col">
                        <span className="visually-hidden">Ações</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((tx) => {
                      const category =
                        tx.category_id !== null ? categoriesById.get(tx.category_id) : undefined;
                      const isIncome = tx.type === "income";
                      const [txYear, txMonth] = tx.date.split("-").map(Number);
                      const budget = isIncome
                        ? undefined
                        : budgetFor(
                            budgets,
                            txYear,
                            txMonth,
                            accountsById.get(tx.account_id)?.currency,
                          );
                      return (
                        <tr key={tx.id}>
                          <td className="nowrap">{formatDate(tx.date)}</td>
                          <td>{tx.description}</td>
                          <td>
                            <CategoryLabel
                              name={category?.name ?? "Sem categoria"}
                              color={category?.color ?? UNCATEGORIZED_COLOR}
                              icon={category?.icon}
                            />
                          </td>
                          <td>{accountsById.get(tx.account_id)?.name ?? "—"}</td>
                          <td>
                            {budget && budget.items.length > 0 ? (
                              <select
                                className="compact-select budget-link-select"
                                aria-label={`Categoria do orçamento de ${tx.description}`}
                                value={tx.budget_item_id ?? ""}
                                onChange={(e) =>
                                  changeBudgetLink(
                                    tx,
                                    e.target.value ? Number(e.target.value) : null,
                                  )
                                }
                              >
                                <option value="">Fora do orçamento</option>
                                {budget.items.map((item) => (
                                  <option key={item.id} value={item.id}>
                                    {item.name}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span
                                className="muted"
                                title={
                                  isIncome
                                    ? "Receitas não entram no orçamento"
                                    : "Sem orçamento neste mês"
                                }
                              >
                                —
                              </span>
                            )}
                          </td>
                          <td
                            className={isIncome ? "value positive nowrap" : "value negative nowrap"}
                          >
                            {isIncome ? "+ " : "− "}
                            {formatCurrency(tx.amount, currency)}
                          </td>
                          <td className="row-actions">
                            <button
                              type="button"
                              className="icon-button"
                              onClick={() => startEditing(tx)}
                              aria-label={`Editar ${tx.description}`}
                              title="Editar"
                            >
                              <EditIcon />
                            </button>
                            <button
                              type="button"
                              className="icon-button danger"
                              onClick={() => handleDelete(tx)}
                              aria-label={`Excluir ${tx.description}`}
                              title="Excluir"
                            >
                              <TrashIcon />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
