import { lazy, Suspense, useEffect, useState, type ComponentType } from "react";
import { Icon, Logo } from "./components/icons";
import { navigate, Toaster, useRoute } from "./components/ui";
import { markActive, useApp, streak } from "./store/store";

const pages: Record<string, ComponentType> = {
  dashboard: lazy(() => import("./pages/Dashboard")),
  academy: lazy(() => import("./pages/Academy")),
  roadmap: lazy(() => import("./pages/Roadmap")),
  market: lazy(() => import("./pages/MarketExplorer")),
  library: lazy(() => import("./pages/StrategyLibrary")),
  builder: lazy(() => import("./pages/StrategyBuilder")),
  backtest: lazy(() => import("./pages/BacktestLab")),
  validation: lazy(() => import("./pages/ValidationLab")),
  paper: lazy(() => import("./pages/PaperTrading")),
  notebook: lazy(() => import("./pages/Notebook")),
  risk: lazy(() => import("./pages/RiskManagement")),
  python: lazy(() => import("./pages/PythonLab")),
  projects: lazy(() => import("./pages/Projects")),
  glossary: lazy(() => import("./pages/Glossary")),
  mentor: lazy(() => import("./pages/Mentor")),
  settings: lazy(() => import("./pages/Settings")),
};

const NAV: { section: string; items: { id: string; label: string; icon: string }[] }[] = [
  { section: "Learn", items: [
    { id: "dashboard", label: "Dashboard", icon: "dashboard" },
    { id: "academy", label: "Academy", icon: "academy" },
    { id: "roadmap", label: "Roadmap", icon: "roadmap" },
  ] },
  { section: "Research", items: [
    { id: "market", label: "Market Explorer", icon: "market" },
    { id: "library", label: "Strategy Library", icon: "library" },
    { id: "builder", label: "Strategy Builder", icon: "builder" },
    { id: "backtest", label: "Backtesting Lab", icon: "backtest" },
    { id: "validation", label: "Validation Lab", icon: "validation" },
  ] },
  { section: "Practice", items: [
    { id: "paper", label: "Paper Trading", icon: "paper" },
    { id: "notebook", label: "Research Notebook", icon: "notebook" },
    { id: "risk", label: "Risk Management", icon: "risk" },
    { id: "python", label: "Python Lab", icon: "python" },
    { id: "projects", label: "Quant Projects", icon: "projects" },
  ] },
  { section: "Reference", items: [
    { id: "glossary", label: "Glossary", icon: "glossary" },
    { id: "mentor", label: "AI Mentor", icon: "mentor" },
    { id: "settings", label: "Settings", icon: "settings" },
  ] },
];

export default function App() {
  const route = useRoute();
  const [open, setOpen] = useState(false);
  const days = useApp((s) => s.progress.activeDays);
  const reduceMotion = useApp((s) => s.settings.reducedMotion);
  useEffect(() => markActive(), []);
  useEffect(() => { document.documentElement.classList.toggle("reduce-motion", reduceMotion); }, [reduceMotion]);
  useEffect(() => {
    setOpen(false);
    document.querySelector(".main")?.scrollTo(0, 0);
  }, [route.page]);
  const Page = pages[route.page] ?? pages.dashboard;
  return (
    <div className="app">
      <aside className={`sidebar ${open ? "open" : ""}`} aria-label="Main navigation">
        <div className="brand">
          <div className="brand-mark"><Logo /></div>
          <div>
            <div className="brand-name">QUANTLAB</div>
            <div className="brand-tag">Learn · Research · Test</div>
          </div>
        </div>
        <nav className="nav">
          {NAV.map((g) => (
            <div key={g.section}>
              <div className="nav-section">{g.section}</div>
              {g.items.map((it) => (
                <a key={it.id} href={`#/${it.id}`} className={`nav-item ${route.page === it.id ? "active" : ""}`} aria-current={route.page === it.id ? "page" : undefined}>
                  <Icon name={it.icon} />
                  {it.label}
                </a>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div>🔥 {streak(days)}-day streak</div>
          <div className="mt-s">Educational software. Nothing here is investment advice; past performance does not predict future results.</div>
        </div>
      </aside>
      <main className="main">
        <div className="mobile-bar">
          <button className="btn sm ghost" onClick={() => setOpen(!open)} aria-label="Toggle navigation"><Icon name="menu" /></button>
          <Logo /> <b>QUANTLAB</b>
        </div>
        <Suspense fallback={<div className="page"><span className="spinner" /> Loading…</div>}>
          <Page key={route.page} />
        </Suspense>
      </main>
      <Toaster />
    </div>
  );
}

export { navigate };
