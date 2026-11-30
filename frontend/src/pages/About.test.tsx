import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import packageJson from "../../package.json";
import { APP_VERSION, CHANGELOG } from "../lib/changelog";
import { mockApi, renderApp } from "../test/utils";

describe("About page", () => {
  beforeEach(() => {
    mockApi({
      "GET /api/accounts": () => ({ body: [] }),
      "GET /api/categories": () => ({ body: [] }),
    });
  });

  it("keeps the app version in step with package.json", () => {
    expect(APP_VERSION).toBe(packageJson.version);
    const versions = CHANGELOG.map((r) => r.version);
    expect(new Set(versions).size).toBe(versions.length);
  });

  it("opens from the version next to the logout button", async () => {
    renderApp("/contas", { auth_required: true, authenticated: true });

    const footer = screen.getByRole("button", { name: "Sair" }).parentElement as HTMLElement;
    const version = within(footer).getByRole("link", { name: /^Versão \d+\.\d+\.\d+/ });
    expect(version).toHaveTextContent(`v${APP_VERSION}`);
    await userEvent.click(version);

    expect(screen.getByRole("heading", { level: 1, name: "Sobre" })).toBeInTheDocument();
  });

  it("lists every version, newest first", () => {
    renderApp("/sobre");

    const history = screen.getByRole("region", { name: "Histórico de versões" });
    const headings = within(history).getAllByRole("heading", { level: 3 });
    expect(headings.map((h) => h.textContent)).toEqual(
      CHANGELOG.map((r, i) => `Versão ${r.version}${i === 0 ? "Atual" : ""}`),
    );
    expect(history).toHaveTextContent("Primeira versão");
    expect(history).toHaveTextContent("26/10/2026");
  });
});
