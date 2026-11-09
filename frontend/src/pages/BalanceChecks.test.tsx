import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import type { BalanceCheck } from "../api/client";
import { mockApi, renderApp } from "../test/utils";

const older: BalanceCheck = { id: 1, created_at: "2026-10-01T12:00:00+00:00" };

function bodyRows(history: HTMLElement): HTMLElement[] {
  return within(history).getAllByRole("row").slice(1);
}

describe("Balance checks page", () => {
  it("shows an empty state and records a balance with one click", async () => {
    let list: BalanceCheck[] = [];
    const spy = mockApi({
      "GET /api/balance-checks": () => ({ body: list }),
      "POST /api/balance-checks": () => {
        const created = { id: 2, created_at: "2026-10-30T18:45:00+00:00" };
        list = [created];
        return { status: 201, body: created };
      },
    });
    renderApp("/balancos");

    expect(await screen.findByText("Nenhum balanço registrado.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Registrar balanço agora" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Balanço registrado em");
    expect(spy.mock.calls.some(([, init]) => init?.method === "POST")).toBe(true);
    const history = screen.getByRole("region", { name: "Histórico" });
    expect(bodyRows(history)).toHaveLength(1);
  });

  it("lists the history and deletes a record after confirming", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const spy = mockApi({
      "GET /api/balance-checks": () => ({ body: [older] }),
      "DELETE /api/balance-checks/1": () => ({ status: 204 }),
    });
    renderApp("/balancos");

    const history = await screen.findByRole("region", { name: "Histórico" });
    expect(bodyRows(history)).toHaveLength(1);
    await userEvent.click(within(history).getByRole("button", { name: /Excluir balanço/ }));

    expect(await screen.findByText("Os balanços registrados aparecerão aqui.")).toBeInTheDocument();
    expect(spy.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(true);
  });
});

describe("Balance checks columns, filters and sorting", () => {
  // Noon UTC keeps the same calendar day in every time zone the tests may run in.
  const checks: BalanceCheck[] = [
    { id: 3, created_at: "2026-10-30T12:00:00+00:00" }, // Friday
    { id: 2, created_at: "2026-10-27T12:00:00+00:00" }, // Tuesday
    { id: 1, created_at: "2026-10-16T12:00:00+00:00" }, // Friday
  ];

  async function renderHistory() {
    mockApi({ "GET /api/balance-checks": () => ({ body: checks }) });
    renderApp("/balancos");
    const history = await screen.findByRole("region", { name: "Histórico" });
    const dates = () => bodyRows(history).map((r) => within(r).getAllByRole("cell")[0].textContent);
    return { history, dates };
  }

  it("splits each check into date, weekday, time and gap columns", async () => {
    const { history } = await renderHistory();

    const headers = within(history)
      .getAllByRole("columnheader")
      .map((h) => h.textContent);
    expect(headers.slice(0, 4)).toEqual(["Data", "Dia da semana", "Hora", "Desde o anterior"]);
    const cells = bodyRows(history).map((r) =>
      within(r)
        .getAllByRole("cell")
        .slice(0, 4)
        .map((c, i) => (i === 2 ? "" : c.textContent)),
    );
    expect(cells).toEqual([
      ["30/10/2026", "Sexta-feira", "", "3 dias"],
      ["27/10/2026", "Terça-feira", "", "11 dias"],
      ["16/10/2026", "Sexta-feira", "", "—"],
    ]);
  });

  it("filters by date range and weekday", async () => {
    const { history, dates } = await renderHistory();
    const group = within(history).getByRole("group", { name: "Filtrar balanços" });

    await userEvent.selectOptions(within(group).getByLabelText("Dia da semana"), "5");
    expect(dates()).toEqual(["30/10/2026", "16/10/2026"]);
    expect(history).toHaveTextContent("2 de 3 balanços");

    await userEvent.type(within(group).getByLabelText("De"), "2026-10-20");
    expect(dates()).toEqual(["30/10/2026"]);
    await userEvent.type(within(group).getByLabelText("Até"), "2026-10-29");
    expect(within(history).getByText("Nenhum balanço com esses filtros.")).toBeInTheDocument();

    await userEvent.click(within(history).getByRole("button", { name: "Limpar filtros" }));
    expect(dates()).toEqual(["30/10/2026", "27/10/2026", "16/10/2026"]);
  });

  it("sorts by date or gap and clears the sorting", async () => {
    const { history, dates } = await renderHistory();
    const sort = within(history).getByLabelText("Ordenar");

    await userEvent.selectOptions(sort, "oldest");
    expect(dates()).toEqual(["16/10/2026", "27/10/2026", "30/10/2026"]);
    await userEvent.selectOptions(sort, "longest");
    expect(dates()).toEqual(["27/10/2026", "30/10/2026", "16/10/2026"]);
    await userEvent.selectOptions(sort, "shortest");
    expect(dates()).toEqual(["30/10/2026", "27/10/2026", "16/10/2026"]);

    await userEvent.selectOptions(sort, "oldest");
    await userEvent.click(within(history).getByRole("button", { name: "Limpar ordenação" }));
    expect(dates()).toEqual(["30/10/2026", "27/10/2026", "16/10/2026"]);
    expect(sort).toHaveValue("");
  });
});
