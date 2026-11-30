import { APP_VERSION, CHANGELOG } from "../lib/changelog";
import { formatDate } from "../lib/format";

export default function About() {
  return (
    <div className="page">
      <header className="page-header">
        <h1>Sobre</h1>
        <p className="muted">Versão {APP_VERSION}</p>
      </header>

      <section className="card" aria-labelledby="about-title">
        <h2 id="about-title" className="card-title">
          SelfMoney
        </h2>
        <p>
          Sistema de gestão financeira pessoal: contas, lançamentos, orçamentos, cartão de
          crédito, movimentações e relatórios, num só lugar e protegido por senha.
        </p>
      </section>

      <section className="card" aria-labelledby="changelog-title">
        <h2 id="changelog-title" className="card-title">
          Histórico de versões
        </h2>
        <ol className="changelog">
          {CHANGELOG.map((release) => (
            <li key={release.version}>
              <h3 className="changelog-version">
                Versão {release.version}
                {release.version === APP_VERSION && <span className="badge">Atual</span>}
              </h3>
              <p className="muted changelog-date">{formatDate(release.date)}</p>
              <ul>
                {release.changes.map((change) => (
                  <li key={change}>{change}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
