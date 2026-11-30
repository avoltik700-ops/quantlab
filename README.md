# QuantLab — Learn. Research. Test.

An educational platform for learning quantitative trading research: a 6-level academy, an honest backtesting engine, validation tools, paper trading, a research notebook, a Python lab and an AI mentor. **It never places real trades and nothing in it is investment advice.**

## Quick start

```bash
npm install
npm run dev        # http://localhost:5178
```

Optional — enable the AI mentor (server-side only; the key never reaches the browser):

```powershell
$env:ANTHROPIC_API_KEY = "sk-ant-..."     # PowerShell
$env:QUANTLAB_MODEL   = "claude-opus-5-5" # optional override
npm run dev
```

Without a key the mentor runs as an **offline tutor** that answers from the built-in lessons, glossary and pitfalls and reviews your latest backtest with rule-based checks.

Other scripts: `npm run build` (production bundle), `npm run preview` (serves the build *with* the mentor endpoint), `npm run typecheck`, `npm test` (engine + content tests).

## What's inside

| Area | Highlights |
|---|---|
| Dashboard | streak, progress, daily quant challenge, goals, recent backtests |
| Academy | 45 lessons in 6 levels; beginner/advanced explanations, worked examples, 15 interactive simulations, Python snippets, exercises, quizzes, exams, weak-area tracking |
| Roadmap / Projects | 10 learning stages, 15 guided projects with checklists |
| Market Explorer | candles + indicators, regimes, watchlist, correlation, keyless Binance/Coinbase fetch, CSV upload with validation report |
| Strategy Library / Builder | 7 documented strategies, pairs trading with Engle–Granger, portfolio simulator, AND/OR rule builder |
| Backtesting Lab | event-driven engine: signal at close → fill next open, fees, slippage, gap-aware stops, stop-first on ambiguous bars, shorts with borrow cost, 3 sizing modes, full metrics, trade inspector |
| Validation Lab | IS/OOS split, sensitivity heatmap (robust region vs best cell, expected max Sharpe), walk-forward, Monte Carlo, regime analysis |
| Paper trading | historical replay that never renders future bars; market/limit/stop orders, journal, session analysis |
| Notebook | experiment template, folders, attached backtests, comparison, Markdown export |
| Risk | position size, compounding with volatility, drawdowns & losing streaks, risk of ruin, leverage/liquidation |
| Python Lab | Pyodide (numpy/pandas/matplotlib) in the browser, dataset preloaded as `df`, 8 auto-checked exercises |
| Glossary | 180+ terms (simple + technical + example + related) |

## Data honesty

* Built-in datasets are **synthetic** (seeded regime-switching model) and always labelled `SYNTHETIC`.
* Real data is fetched from keyless public endpoints (Binance, Coinbase) and labelled with source and fetch time; the still-forming last candle is dropped. It is historical, not live.
* Uploaded CSVs are labelled `UPLOADED`; QuantLab cannot verify their accuracy or adjustments.
* Yahoo Finance and paid equity APIs are intentionally not implemented (see Market Explorer → Data sources).

## Architecture

* Vite + React 18 + TypeScript (strict). Hash routing, lazy-loaded pages, custom SVG charts, no UI framework.
* `src/lib` — pure, tested logic: indicators, statistics (ADF, Engle–Granger, OLS), backtest engine & metrics, validation, pairs, portfolio.
* `src/content` — lessons, glossary, roadmap, projects, challenges, Python exercises.
* `server/mentor.ts` — `/api/mentor` middleware mounted on the Vite dev/preview server; uses `@anthropic-ai/sdk` with the key from the environment.
* State persists in `localStorage` (`quantlab.state.v1`, `quantlab.datasets.v1`); export/import from Settings.
