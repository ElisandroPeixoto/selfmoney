import { useEffect, useMemo, useState } from "react";

import {
  deleteBalanceCheck,
  fetchBalanceChecks,
  recordBalanceCheck,
  type BalanceCheck,
} from "../api/client";
import { TrashIcon } from "../components/icons";
import { formatDateTimeWithWeekday, toIsoDate } from "../lib/format";

const DAY_MS = 24 * 60 * 60 * 1000;

const WEEKDAYS = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
];

const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" });
const timeFormat = new Intl.DateTimeFormat("pt-BR", { timeStyle: "short" });

/** "" keeps the newest first. */
type Sort = "" | "oldest" | "longest" | "shortest";

interface Filters {
  from: string;
  to: string;
  weekday: string;
}

const NO_FILTERS: Filters = { from: "", to: "", weekday: "" };

interface Row {
  check: BalanceCheck;
  time: number;
  /** Local calendar day, YYYY-MM-DD. */
  day: string;
  weekday: number;
  /** Calendar days since the previous check; null for the first one. */
  gap: number | null;
}

/** Rows in the user's time zone, with the gap to the check before each one. */
function toRows(checks: BalanceCheck[]): Row[] {
  const chronological = checks
    .map((check) => ({ check, date: new Date(check.created_at) }))
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  let previous: number | null = null;
  return chronological.map(({ check, date }) => {
    // Calendar days, not 24-hour periods: Monday night to Tuesday morning is 1 day.
    const dayNumber = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS;
    const gap = previous === null ? null : dayNumber - previous;
    previous = dayNumber;
    return {
      check,
      time: date.getTime(),
      day: toIsoDate(date.getFullYear(), date.getMonth() + 1, date.getDate()),
      weekday: date.getDay(),
      gap,
    };
  });
}

function gapText(gap: number | null): string {
  if (gap === null) return "—";
  if (gap === 0) return "No mesmo dia";
  return gap === 1 ? "1 dia" : `${gap} dias`;
}

export default function BalanceChecks() {
  const [checks, setChecks] = useState<BalanceCheck[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [sort, setSort] = useState<Sort>("");

  useEffect(() => {
    const controller = new AbortController();
    fetchBalanceChecks(controller.signal)
      .then(setChecks)
      .catch(
        () => !controller.signal.aborted && setError("Não foi possível carregar os balanços."),
      );
    return () => controller.abort();
  }, []);

  const rows = useMemo(() => toRows(checks ?? []), [checks]);
  const shown = useMemo(() => {
    const { from, to, weekday } = filters;
    const filtered = rows.filter(
      (r) =>
        (!from || r.day >= from) &&
        (!to || r.day <= to) &&
        (!weekday || String(r.weekday) === weekday),
    );
    // Checks without a gap (the first one) go last when sorting by gap.
    const gapOf = (r: Row, missing: number) => r.gap ?? missing;
    const order: Record<Sort, (a: Row, b: Row) => number> = {
      "": (a, b) => b.time - a.time,
      oldest: (a, b) => a.time - b.time,
      longest: (a, b) => gapOf(b, -1) - gapOf(a, -1) || b.time - a.time,
      shortest: (a, b) => gapOf(a, Infinity) - gapOf(b, Infinity) || b.time - a.time,
    };
    return filtered.sort(order[sort]);
  }, [rows, filters, sort]);
  const filtering = Object.values(filters).some(Boolean);

  function setFilter(key: keyof Filters, value: string) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  async function handleRecord() {
    setSaving(true);
    try {
      const check = await recordBalanceCheck();
      setChecks((prev) => [check, ...(prev ?? [])]);
      setNotice(`Balanço registrado em ${formatDateTimeWithWeekday(check.created_at)}.`);
      setError(null);
    } catch {
      setNotice(null);
      setError("Não foi possível registrar o balanço.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(check: BalanceCheck) {
    const when = formatDateTimeWithWeekday(check.created_at);
    if (!window.confirm(`Excluir o registro de ${when}?`)) return;
    try {
      await deleteBalanceCheck(check.id);
      setChecks((prev) => prev?.filter((c) => c.id !== check.id) ?? null);
      setNotice(null);
      setError(null);
    } catch {
      setError("Não foi possível excluir o registro.");
    }
  }

  const last = rows.at(-1)?.check;

  return (
    <div className="page">
      <header className="page-header">
        <h1>Balanços</h1>
        <p className="muted">
          Registre o dia e a hora em que você fez o balanço financeiro. Basta apertar o botão
          quando terminar a revisão.
        </p>
      </header>

      <section className="card" aria-labelledby="balance-record-title">
        <h2 id="balance-record-title" className="card-title">
          Último balanço
        </h2>
        {checks === null && !error && <p className="muted">Carregando…</p>}
        {checks && (
          <p className="balance-last">
            {last ? (
              <strong>{formatDateTimeWithWeekday(last.created_at)}</strong>
            ) : (
              "Nenhum balanço registrado."
            )}
          </p>
        )}
        <div className="button-row">
          <button type="button" className="button primary" onClick={handleRecord} disabled={saving}>
            Registrar balanço agora
          </button>
        </div>
        {notice && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </section>

      <section className="card" aria-labelledby="balance-history-title">
        <h2 id="balance-history-title" className="card-title">
          Histórico
        </h2>
        {checks?.length === 0 && <p className="empty">Os balanços registrados aparecerão aqui.</p>}
        {checks && checks.length > 0 && (
          <>
            <div className="filters" role="group" aria-label="Filtrar balanços">
              <label className="field" htmlFor="balance-from">
                <span>De</span>
                <input
                  id="balance-from"
                  type="date"
                  value={filters.from}
                  max={filters.to || undefined}
                  onChange={(e) => setFilter("from", e.target.value)}
                />
              </label>
              <label className="field" htmlFor="balance-to">
                <span>Até</span>
                <input
                  id="balance-to"
                  type="date"
                  value={filters.to}
                  min={filters.from || undefined}
                  onChange={(e) => setFilter("to", e.target.value)}
                />
              </label>
              <label className="field" htmlFor="balance-weekday">
                <span>Dia da semana</span>
                <select
                  id="balance-weekday"
                  value={filters.weekday}
                  onChange={(e) => setFilter("weekday", e.target.value)}
                >
                  <option value="">Todos</option>
                  {WEEKDAYS.map((name, i) => (
                    <option key={name} value={i}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field" htmlFor="balance-sort">
                <span>Ordenar</span>
                <select
                  id="balance-sort"
                  value={sort}
                  onChange={(e) => setSort(e.target.value as Sort)}
                >
                  <option value="">Mais recentes primeiro</option>
                  <option value="oldest">Mais antigos primeiro</option>
                  <option value="longest">Maior intervalo primeiro</option>
                  <option value="shortest">Menor intervalo primeiro</option>
                </select>
              </label>
            </div>
            <div className="records-toolbar">
              <span className="muted">
                {filtering
                  ? `${shown.length} de ${rows.length} balanços`
                  : `${rows.length} balanços`}
              </span>
              {sort && (
                <button type="button" className="button" onClick={() => setSort("")}>
                  Limpar ordenação
                </button>
              )}
              {filtering && (
                <button type="button" className="button" onClick={() => setFilters(NO_FILTERS)}>
                  Limpar filtros
                </button>
              )}
            </div>
            {shown.length === 0 ? (
              <p className="empty">Nenhum balanço com esses filtros.</p>
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Data</th>
                      <th scope="col">Dia da semana</th>
                      <th scope="col">Hora</th>
                      <th scope="col">Desde o anterior</th>
                      <th scope="col">
                        <span className="visually-hidden">Ações</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map(({ check, time, weekday, gap }) => (
                      <tr key={check.id}>
                        <td className="nowrap">{dateFormat.format(time)}</td>
                        <td>{WEEKDAYS[weekday]}</td>
                        <td className="nowrap">{timeFormat.format(time)}</td>
                        <td className="nowrap">{gapText(gap)}</td>
                        <td className="row-actions">
                          <button
                            type="button"
                            className="icon-button danger"
                            onClick={() => handleDelete(check)}
                            aria-label={`Excluir balanço de ${formatDateTimeWithWeekday(
                              check.created_at,
                            )}`}
                            title="Excluir"
                          >
                            <TrashIcon />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
