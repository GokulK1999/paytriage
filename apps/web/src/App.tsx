import { useEffect, useState } from "react";
import { Evaluation } from "./pages/Evaluation";
import { HowItWorks } from "./pages/HowItWorks";
import { THEMES, savedTheme, saveTheme, type Theme } from "./theme";
import { Workbench } from "./workbench/Workbench";

const PAGES = [
  { hash: "#/", label: "Triage" },
  { hash: "#/evaluation", label: "Evaluation" },
  { hash: "#/how-it-works", label: "How it works" },
] as const;

const pageFromAddress = () => PAGES.find(({ hash }) => hash === window.location.hash) ?? PAGES[0];

export function App() {
  const [page, setPage] = useState(pageFromAddress);
  const [theme, setTheme] = useState<Theme>(savedTheme);

  useEffect(() => {
    const update = () => {
      setPage(pageFromAddress());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);

  useEffect(() => {
    document.title = `${page.label} | PayTriage`;
  }, [page]);

  return (
    <>
      <header className="top">
        <strong className="brand">PayTriage</strong>
        <nav aria-label="Pages">
          {PAGES.map(({ hash, label }) => (
            <a key={hash} href={hash} aria-current={hash === page.hash ? "page" : undefined}>
              {label}
            </a>
          ))}
        </nav>
        <a className="source" href="https://github.com/GokulK1999/paytriage">
          Source code
        </a>
        <label className="theme">
          Theme
          <select
            value={theme}
            onChange={(event) => {
              const next = THEMES.find((name) => name === event.target.value) ?? "system";
              setTheme(next);
              saveTheme(next);
            }}
          >
            <option value="system">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
      </header>
      <p className="notice">
        <strong>Synthetic data only.</strong> Do not paste real payment messages, account numbers or customer names.
      </p>
      {/* Hidden, not removed, so that a message being checked survives a look at the other page. */}
      <main hidden={page.hash !== "#/"}>
        <Workbench active={page.hash === "#/"} />
      </main>
      {page.hash === "#/evaluation" && (
        <main>
          <Evaluation />
        </main>
      )}
      {page.hash === "#/how-it-works" && (
        <main>
          <HowItWorks />
        </main>
      )}
    </>
  );
}
