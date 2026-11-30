import type { Lesson } from "./types";

/** Level 4 — Python for quant trading; Level 5 — Strategy research & backtesting; Level 6 — Validation, risk & advanced. */
export const LEVEL4: Lesson[] = [
  {
    id: "l4-basics", level: 4, topic: "python", title: "Python fundamentals: variables, types, lists and dictionaries", minutes: 12,
    simple: ["Python stores values in variables. Common types: int (whole numbers), float (decimals), str (text), bool (True/False). A list holds an ordered sequence; a dictionary maps keys to values."],
    advanced: ["Lists are mutable and zero-indexed (prices[0] is the first, prices[-1] the last). Slicing prices[1:4] returns elements 1, 2 and 3. Dictionaries are ideal for named parameters: params = {'fast': 20, 'slow': 50}. Floats have finite precision — compare with tolerances, not ==."],
    example: "prices = [100, 102, 101]; returns = [prices[i]/prices[i-1] - 1 for i in range(1, len(prices))] → [0.02, -0.0098].",
    code: `prices = [100.0, 102.0, 101.0, 105.0]
params = {"fast": 2, "slow": 3}

last = prices[-1]
change = prices[-1] / prices[0] - 1
print(f"Last price: {last}, total change: {change:.2%}")
print("Fast window:", params["fast"])`,
    quiz: [
      { q: "prices[-1] returns…", options: ["The first element", "The last element", "An error", "The length"], answer: 1, explain: "Negative indices count from the end." },
      { q: "Best structure for named strategy parameters:", options: ["list", "dict", "str", "bool"], answer: 1, explain: "Dictionaries map names to values." },
    ],
    mistakes: ["Off-by-one errors in indexing.", "Comparing floats with ==.", "Mutating a list you are iterating over."],
    takeaways: ["Lists for sequences, dicts for named values.", "Zero-based indexing.", "Run the code in the Python Lab."],
    links: [{ label: "Open the Python Lab", href: "#/python" }],
  },
  {
    id: "l4-control", level: 4, topic: "python", title: "Functions, loops and conditions", minutes: 12,
    simple: ["Functions package reusable logic: def sma(values, n): ... . Loops repeat work over items; if/elif/else choose between actions."],
    advanced: ["Write small pure functions (same input → same output, no hidden state) — they are easy to test. In quant research, explicit loops are clear but slow; NumPy/pandas vectorized operations are usually 10–100× faster. A loop-based backtest is still useful because it makes the timing of decisions explicit."],
    example: "A loop over bars that decides at each close and records the position for the next bar is the simplest honest backtest.",
    code: `def sma(values, n):
    """Simple moving average; None until enough data."""
    out = []
    for i in range(len(values)):
        if i + 1 < n:
            out.append(None)
        else:
            out.append(sum(values[i + 1 - n:i + 1]) / n)
    return out

closes = [10, 11, 12, 13, 14, 13, 12]
print(sma(closes, 3))`,
    quiz: [
      { q: "A pure function…", options: ["Uses global variables", "Returns the same output for the same input with no side effects", "Never returns", "Must use loops"], answer: 1, explain: "Purity makes code testable." },
    ],
    mistakes: ["Functions that silently depend on global state.", "Loops that accidentally read index i+1 (future data).", "Not handling the warm-up period."],
    takeaways: ["Functions make research reproducible.", "Loops make timing explicit.", "Vectorize for speed once logic is correct."],
  },
  {
    id: "l4-classes", level: 4, topic: "python", title: "Classes, file handling and error handling", minutes: 12,
    simple: ["Classes bundle data and behaviour (e.g. a Portfolio with cash, positions and a buy() method). Files store data (CSV). try/except handles errors gracefully."],
    advanced: ["Use 'with open(path) as f:' so files close automatically. Validate external data and raise clear errors instead of silently continuing. Catch specific exceptions (ValueError, KeyError), never a bare except that hides bugs."],
    example: "A Portfolio class that refuses an order exceeding available cash is safer than a function that lets cash go negative silently.",
    code: `class Portfolio:
    def __init__(self, cash):
        self.cash = cash
        self.qty = 0.0

    def buy(self, qty, price, fee_rate=0.001):
        cost = qty * price * (1 + fee_rate)
        if cost > self.cash:
            raise ValueError(f"Insufficient cash: need {cost:.2f}, have {self.cash:.2f}")
        self.cash -= cost
        self.qty += qty

p = Portfolio(1000)
p.buy(5, 100)
print(p.cash, p.qty)
try:
    p.buy(10, 100)
except ValueError as e:
    print("Rejected:", e)`,
    quiz: [
      { q: "Why use 'with open(...)'?", options: ["It's faster", "The file is closed automatically", "It encrypts the file", "Required for CSV"], answer: 1, explain: "Context managers clean up resources." },
      { q: "A bare 'except:' is dangerous because…", options: ["It's slow", "It hides unexpected bugs", "It's deprecated", "It raises errors"], answer: 1, explain: "It swallows every exception, including real bugs." },
    ],
    mistakes: ["Swallowing exceptions.", "Leaving files open.", "No input validation."],
    takeaways: ["Classes model trading objects.", "Validate inputs, fail loudly.", "Handle specific errors."],
  },
  {
    id: "l4-numpy", level: 4, topic: "python", title: "NumPy for numerical computing", minutes: 12,
    simple: ["NumPy provides fast arrays and vectorized math: operations apply to whole arrays at once without Python loops."],
    advanced: ["np.diff, np.log, np.cumprod, np.std(ddof=1) cover most return/volatility work. Broadcasting lets you combine arrays of different shapes. Random generation with np.random.default_rng(seed) makes simulations reproducible."],
    example: "Log returns of an array of prices: np.diff(np.log(prices)).",
    code: `import numpy as np

rng = np.random.default_rng(42)
rets = rng.normal(0.0005, 0.01, 252)        # one year of daily returns
prices = 100 * np.cumprod(1 + rets)
vol = rets.std(ddof=1) * np.sqrt(252)
sharpe = rets.mean() / rets.std(ddof=1) * np.sqrt(252)
print(f"Final price {prices[-1]:.2f}, vol {vol:.1%}, Sharpe {sharpe:.2f}")`,
    quiz: [
      { q: "np.std(x, ddof=1) computes…", options: ["Population std", "Sample std (n−1)", "Variance", "Mean"], answer: 1, explain: "ddof=1 applies Bessel's correction." },
    ],
    mistakes: ["Forgetting ddof=1.", "Unseeded random numbers in research.", "Looping where vectorization is easy."],
    takeaways: ["Vectorize with NumPy.", "Seed simulations.", "Know your ddof."],
  },
  {
    id: "l4-pandas", level: 4, topic: "python", title: "Pandas: returns, rolling windows, cleaning and resampling", minutes: 14,
    simple: ["Pandas DataFrames are tables with a time index — the workhorse for financial data. Key tools: pct_change() for returns, rolling(n).mean() for moving averages, shift() to lag series."],
    advanced: ["shift(1) is your main defence against look-ahead: a signal computed on day t must be shifted so positions taken on day t+1 earn day t+1's return: strategy_ret = position.shift(1) * ret. Clean data with dropna(), check duplicates with index.duplicated(), resample('W').last() for weekly bars. Rolling statistics are trailing by default; never use center=True in signals."],
    example: "df['signal'] = (df.close.rolling(20).mean() > df.close.rolling(50).mean()).astype(int); df['strat'] = df.signal.shift(1) * df.close.pct_change().",
    code: `import pandas as pd
import numpy as np

# 'df' with columns open/high/low/close/volume is preloaded in the Python Lab
df["ret"] = df["close"].pct_change()
df["fast"] = df["close"].rolling(20).mean()
df["slow"] = df["close"].rolling(50).mean()
df["pos"] = (df["fast"] > df["slow"]).astype(int)
df["strat"] = df["pos"].shift(1) * df["ret"]      # trade the NEXT bar
ann = 252
print("Buy&hold Sharpe:", round(df.ret.mean() / df.ret.std() * np.sqrt(ann), 2))
print("Strategy Sharpe:", round(df.strat.mean() / df.strat.std() * np.sqrt(ann), 2))`,
    quiz: [
      { q: "Why shift(1) the position before multiplying by returns?", options: ["Style", "So the position decided at t earns t+1's return (no look-ahead)", "To speed up pandas", "To remove NaNs"], answer: 1, explain: "Without shifting, today's signal earns today's return — using information from the close you couldn't trade on." },
      { q: "rolling(20).mean() at row t uses…", options: ["Rows t−19..t", "Rows t..t+19", "All rows", "Rows t−10..t+9"], answer: 0, explain: "Trailing window by default." },
    ],
    mistakes: ["Forgetting shift(1).", "center=True rolling windows.", "Forward-filling missing prices without thought."],
    takeaways: ["pandas = indexed time series tables.", "shift() prevents look-ahead.", "Rolling windows are trailing."],
  },
  {
    id: "l4-plotting", level: 4, topic: "python", title: "Plotting financial data with Matplotlib", minutes: 8,
    simple: ["Matplotlib turns arrays into charts: plt.plot(dates, equity). Always plot your equity curve, drawdown and the raw data before trusting any statistic."],
    advanced: ["Use log scale for long equity curves (equal vertical distance = equal % change). Plot drawdowns as their own panel. Label axes, units and data sources — a chart without provenance is an opinion."],
    example: "A log-scale equity chart reveals whether returns were steady or came from a single period.",
    code: `import matplotlib.pyplot as plt
import numpy as np

eq = (1 + df["close"].pct_change().fillna(0)).cumprod()
dd = eq / eq.cummax() - 1
fig, ax = plt.subplots(2, 1, figsize=(8, 5), sharex=True)
ax[0].plot(df.index, eq); ax[0].set_yscale("log"); ax[0].set_title("Buy & hold (synthetic data)")
ax[1].fill_between(df.index, dd, 0, color="tab:red", alpha=0.4); ax[1].set_title("Drawdown")
plt.tight_layout()
plt.show()`,
    quiz: [{ q: "Why use a log scale for long equity curves?", options: ["It looks better", "Equal distances represent equal percentage changes", "It hides losses", "Required by pandas"], answer: 1, explain: "Log scale makes early and late periods comparable." }],
    mistakes: ["Linear-scale charts over decades.", "Unlabelled charts.", "Not looking at the data at all."],
    takeaways: ["Always visualize.", "Log scale for growth.", "Plot drawdowns separately."],
  },
  {
    id: "l4-workflow", level: 4, topic: "python", title: "Research workflow: notebooks, APIs and historical data", minutes: 10,
    simple: ["Researchers use Jupyter notebooks to mix code, charts and notes. Data comes from APIs (programmatic data services) or downloaded files."],
    advanced: ["A reproducible workflow: (1) write the hypothesis first, (2) fetch and cache raw data with timestamps and source, (3) validate and clean, (4) build features with trailing windows only, (5) backtest with realistic costs, (6) validate out-of-sample, (7) document everything — including failures. Keep API keys in environment variables, never in notebooks. Respect provider rate limits and licensing."],
    example: "requests.get('https://api.binance.com/api/v3/klines', params={'symbol': 'BTCUSDT', 'interval': '1d', 'limit': 1000}).json() returns raw candles; convert to a DataFrame, set a UTC DatetimeIndex, drop the incomplete last candle.",
    code: `# Typical pattern (run locally — the in-browser lab has no network access to arbitrary APIs)
import os, requests, pandas as pd
API_KEY = os.environ.get("DATA_API_KEY")       # never hard-code keys
url = "https://api.binance.com/api/v3/klines"
rows = requests.get(url, params={"symbol": "BTCUSDT", "interval": "1d", "limit": 1000}, timeout=10).json()
df = pd.DataFrame(rows).iloc[:, :6]
df.columns = ["t", "open", "high", "low", "close", "volume"]
df.index = pd.to_datetime(df.pop("t"), unit="ms", utc=True)
df = df.astype(float).iloc[:-1]                  # drop still-forming candle`,
    quiz: [{ q: "Where should API keys live?", options: ["In the notebook", "In environment variables or a secrets manager", "In the git repo", "In the URL"], answer: 1, explain: "Never commit secrets." }],
    mistakes: ["Hard-coding API keys.", "Not caching raw data.", "Skipping documentation of failed experiments."],
    takeaways: ["Hypothesis → data → features → backtest → validation → documentation.", "Protect secrets.", "Cache raw data with provenance."],
    links: [{ label: "Research Notebook", href: "#/notebook" }],
  },
  {
    id: "l4-backtest", level: 4, topic: "python", title: "Implementing and evaluating a backtest in Python", minutes: 14,
    simple: ["A vectorized backtest computes a position series, shifts it, multiplies by returns and subtracts costs on position changes."],
    advanced: ["Costs: turnover = |pos − pos.shift()|; strat = pos.shift(1)·ret − turnover.shift(1)·cost. Evaluate with Sharpe, max drawdown, CAGR, and compare to buy-and-hold. Then run a parameter grid — and remember every grid cell is a test that counts toward multiple-testing."],
    example: "The Python Lab includes this as an exercise with automatic checks.",
    code: `import numpy as np
cost = 0.0015                                   # 15 bps per unit of turnover
ret = df["close"].pct_change().fillna(0)
pos = (df["close"].rolling(20).mean() > df["close"].rolling(50).mean()).astype(float)
turn = pos.diff().abs().fillna(0)
strat = pos.shift(1).fillna(0) * ret - turn.shift(1).fillna(0) * cost
eq = (1 + strat).cumprod()
mdd = (eq / eq.cummax() - 1).min()
print(f"Total {eq.iloc[-1]-1:.1%}  Sharpe {strat.mean()/strat.std()*np.sqrt(252):.2f}  MaxDD {mdd:.1%}")`,
    quiz: [{ q: "In a vectorized backtest, costs are charged on…", options: ["Every bar", "Changes in position (turnover)", "Winning trades only", "Nothing"], answer: 1, explain: "You pay when you trade." }],
    mistakes: ["No costs.", "Unshifted positions.", "Reporting the best grid cell only."],
    takeaways: ["Position × next return − costs.", "Compare with buy-and-hold.", "Validate before believing."],
  },
];

export const LEVEL5: Lesson[] = [
  {
    id: "l5-hypothesis", level: 5, topic: "backtesting", title: "From idea to testable strategy", minutes: 10,
    simple: ["A strategy starts with a hypothesis — a reason why some pattern should exist — and becomes testable when every rule is precise: what to buy, when, how much, and when to exit."],
    advanced: ["Good hypotheses name a mechanism: a risk premium (being paid to bear a risk others avoid), a behavioural bias (under-reaction, herding), or a structural flow (index rebalancing, hedging demand). Strategies found by mining data without a mechanism have high false-discovery rates. Write the hypothesis, rules, data, parameters and validation plan before running the first backtest — the Research Notebook template enforces this."],
    example: "Vague: 'buy when the market looks strong'. Testable: 'Hold the index when its 6-month return is positive, otherwise hold cash; rebalance monthly; 10 bps cost; test 1990–2015, validate 2016–2024'.",
    quiz: [
      { q: "Which is the best hypothesis?", options: ["Buy low, sell high", "Assets with positive 12-month returns continue to outperform over the next month because investors under-react to news", "Use AI", "Follow the trend when it looks good"], answer: 1, explain: "Specific, mechanism-based and testable." },
    ],
    mistakes: ["Starting with the data instead of the idea.", "Leaving rules ambiguous.", "Changing the hypothesis after seeing results without recording it."],
    takeaways: ["Mechanism → precise rules → test plan.", "Write it down first.", "Ambiguity hides overfitting."],
    links: [{ label: "Research Notebook", href: "#/notebook" }],
  },
  {
    id: "l5-mechanics", level: 5, topic: "backtesting", title: "Backtest mechanics and execution assumptions", minutes: 12,
    simple: ["A backtest replays history: at each bar it checks the rules using only past data, simulates orders, and tracks cash, positions and equity."],
    advanced: ["Key design decisions: event timing (signal at close t → fill at open t+1), fill prices (spread/slippage), intrabar ambiguity (stop vs target), position sizing information sets, handling of gaps, corporate actions, and end-of-test treatment. Each optimistic shortcut inflates results. QuantLab documents each choice in the lab's Assumptions tab, and its engine is unit-tested for look-ahead."],
    example: "Filling at the same close that generated the signal can turn a mediocre strategy into an apparently excellent one — especially short-term mean reversion, where the close-to-next-open move is a large part of the edge.",
    exercise: { prompt: "A signal fires at today's close of 100. Tomorrow opens at 101. With 5 bps slippage, what is the buy fill price? (two decimals)", answer: 101.05, tolerance: 0.0001, solution: "101 × (1 + 0.0005) = 101.0505 ≈ 101.05." },
    quiz: [
      { q: "If daily OHLC shows both stop and target were touched, a conservative backtest assumes…", options: ["The target was hit first", "The stop was hit first", "Neither", "Average of both"], answer: 1, explain: "Intrabar order is unknown; assume the worse outcome." },
    ],
    mistakes: ["Same-bar fills.", "Ignoring gaps through stops.", "Assuming all limit orders fill."],
    takeaways: ["Decide at t, trade at t+1.", "Model gaps and ambiguity conservatively.", "Document every assumption."],
    links: [{ label: "Backtesting Lab", href: "#/backtest" }],
  },
  {
    id: "l5-metrics", level: 5, topic: "backtesting", title: "Performance metrics: Sharpe, Sortino, drawdown and more", minutes: 12,
    simple: ["Total return tells you how much you made; risk-adjusted metrics tell you how much risk you took to make it. The Sharpe ratio is average excess return divided by volatility, annualized. Maximum drawdown is the worst peak-to-trough loss."],
    advanced: ["Sharpe = mean(r − r_f)/σ(r) × √(periods per year). Sortino uses downside deviation instead of σ. Calmar = CAGR/|MaxDD|. Profit factor = gross wins/gross losses. Each metric has blind spots: Sharpe penalizes upside volatility and ignores skew; drawdown is a single path statistic; win rate ignores payoff size. A high Sharpe from a short sample or with negative skew can be misleading."],
    example: "Monthly returns with mean 1% and std 4% → Sharpe = 1/4 × √12 ≈ 0.87.",
    exercise: { prompt: "Daily strategy returns have mean 0.05% and standard deviation 1%. Risk-free rate 0. What is the annualized Sharpe ratio (252 days)? (two decimals)", answer: 0.79, tolerance: 0.02, solution: "0.0005/0.01 × √252 = 0.05 × 15.87 ≈ 0.79." },
    quiz: [
      { q: "Sortino differs from Sharpe by…", options: ["Using downside deviation", "Using total return", "Ignoring the risk-free rate", "Using drawdowns"], answer: 0, explain: "Only downside volatility is penalized." },
      { q: "Profit factor of 0.9 means…", options: ["Profitable", "Gross losses exceed gross wins", "90% win rate", "Sharpe 0.9"], answer: 1, explain: "Wins/losses < 1 → net loss." },
    ],
    mistakes: ["Annualizing with the wrong period count.", "Comparing Sharpe ratios from different sample lengths without uncertainty.", "Ignoring drawdown duration."],
    takeaways: ["Measure return per unit of risk.", "Every metric has blind spots.", "Report several, with definitions."],
  },
  {
    id: "l5-costs", level: 5, topic: "backtesting", title: "Transaction costs, slippage and capacity", minutes: 9, viz: "costs",
    simple: ["Every trade costs money. Strategies that trade often must have a large edge per trade to survive costs."],
    advanced: ["Break-even cost = gross return per trade. If your average gross trade earns 0.12% and round-trip costs are 0.15%, the strategy loses money regardless of how good the signal is. Capacity: as size grows, market impact rises and the edge shrinks; many published strategies are only viable at small size."],
    example: "Re-run any strategy in the Backtesting Lab with fees at 0, 10 and 30 bps. High-turnover strategies change dramatically; slow trend strategies barely move.",
    quiz: [{ q: "Which strategy is most sensitive to costs?", options: ["Monthly rebalanced trend", "Intraday mean reversion", "Buy and hold", "Annual rebalancing"], answer: 1, explain: "Turnover × cost per trade." }],
    mistakes: ["Zero-cost backtests.", "Ignoring capacity.", "Using maker fees when you trade with market orders."],
    takeaways: ["Cost per trade × turnover = drag.", "Know the break-even cost.", "Stress-test costs."],
  },
];

export const LEVEL6: Lesson[] = [
  {
    id: "l6-overfit", level: 6, topic: "validation", title: "Overfitting and out-of-sample testing", minutes: 12, viz: "overfit",
    simple: ["Overfitting means tuning a strategy to past noise. The fix is to test on data the strategy has never seen (out-of-sample)."],
    advanced: ["Split chronologically: develop on the first part, test once on the rest. Every look at the test set and subsequent tweak leaks information. More parameters → more overfitting capacity. The widget shows a model with increasing complexity fitting the training data better and better while test error eventually rises."],
    example: "A 9-parameter strategy with Sharpe 2.1 in-sample and 0.2 out-of-sample is overfit; a 2-parameter one with 0.9 → 0.7 is more believable.",
    quiz: [
      { q: "The most reliable sign of overfitting is…", options: ["High in-sample Sharpe", "Large drop from in-sample to out-of-sample performance", "Many trades", "Low costs"], answer: 1, explain: "Performance that doesn't generalize." },
      { q: "Random train/test splits on time series cause…", options: ["Nothing", "Leakage of future information", "Lower returns", "More trades"], answer: 1, explain: "Neighbouring observations are correlated." },
    ],
    mistakes: ["Peeking at the test set repeatedly.", "Random splits.", "Adding rules to fix individual losing trades."],
    takeaways: ["Fewer parameters, more data.", "Test once on unseen data.", "Expect degradation; plan for it."],
    links: [{ label: "Validation Lab", href: "#/validation" }],
  },
  {
    id: "l6-wfmc", level: 6, topic: "validation", title: "Walk-forward analysis and Monte Carlo", minutes: 12,
    simple: ["Walk-forward analysis repeats optimize-then-test across many periods. Monte Carlo resamples your trades to show the range of results luck alone could produce."],
    advanced: ["Walk-forward produces an equity curve made only of out-of-sample segments, and reveals whether optimal parameters are stable. Monte Carlo trade resampling estimates drawdown distributions, losing-streak lengths and risk of ruin — under the assumption that trades are independent and representative, which real markets violate."],
    example: "If your backtest max drawdown is 18% but Monte Carlo says the 95th-percentile drawdown is 35%, plan for 35%.",
    quiz: [{ q: "Shuffling trade order in Monte Carlo changes…", options: ["Final return", "The path, including drawdowns", "Number of trades", "Win rate"], answer: 1, explain: "Same trades, different order → same end, different path." }],
    mistakes: ["Optimizing walk-forward settings until the result looks good (that's overfitting again).", "Treating Monte Carlo bands as guarantees."],
    takeaways: ["Walk-forward = realistic re-optimization.", "Monte Carlo = range of luck.", "Plan for worse-than-backtest drawdowns."],
  },
  {
    id: "l6-sizing", level: 6, topic: "risk", title: "Position sizing, risk per trade and risk of ruin", minutes: 12,
    simple: ["Position sizing decides how much to trade. A common rule: risk a small fixed percentage (e.g. 1%) of your account per trade — the amount you'd lose if your stop is hit."],
    advanced: ["Quantity = (equity × risk%) / |entry − stop|. Fixed-fractional sizing shrinks positions after losses and grows them after wins. Risk of ruin rises steeply with risk per trade: with a 50% win rate, 1:1 payoff and no edge, any fixed risk eventually leads to large drawdowns; with an edge, smaller risk fractions dramatically lower ruin probability. Losing streaks of 8–12 trades are common in long samples even with good strategies."],
    example: "$50,000 account, 1% risk = $500. Entry $40, stop $38 → $2 risk per share → 250 shares ($10,000 notional).",
    exercise: { prompt: "Account $20,000, risk 1.5%, entry $80, stop $76. How many shares?", answer: 75, tolerance: 0.001, solution: "Risk = $300; per-share risk = $4; 300/4 = 75 shares." },
    quiz: [{ q: "With a 40% win rate, the probability of 8 losses in a row at some point over 500 trades is…", options: ["Negligible", "High", "Exactly 0.6⁸", "Zero"], answer: 1, explain: "0.6⁸ ≈ 1.7% per 8-trade window; over hundreds of windows it becomes very likely." }],
    mistakes: ["Sizing by conviction.", "Moving stops further away to avoid being stopped.", "Ignoring correlated positions."],
    takeaways: ["Size by risk, not dollars.", "Small risk per trade buys survival.", "Losing streaks are normal."],
    links: [{ label: "Risk calculators", href: "#/risk" }],
  },
  {
    id: "l6-portfolio", level: 6, topic: "risk", title: "Portfolio construction and diversification", minutes: 10, viz: "correlation",
    simple: ["Combining several assets or strategies that don't move together smooths the overall result."],
    advanced: ["Portfolio σ² = Σᵢ Σⱼ wᵢwⱼσᵢσⱼρᵢⱼ. With N uncorrelated strategies of equal Sharpe, portfolio Sharpe ≈ Sharpe × √N. Risk parity allocates so each component contributes equal risk. Rebalancing restores target weights but costs money; its benefit depends on volatility and mean reversion between assets."],
    example: "Three uncorrelated strategies each with Sharpe 0.5 → combined Sharpe ≈ 0.87.",
    exercise: { prompt: "Four uncorrelated strategies each have Sharpe 0.6. Approximate Sharpe of an equal-risk combination?", answer: 1.2, tolerance: 0.01, solution: "0.6 × √4 = 1.2." },
    quiz: [{ q: "Diversification benefit is largest when correlations are…", options: ["+1", "Low or negative", "Exactly 0.5", "Irrelevant"], answer: 1, explain: "Imperfect co-movement cancels risk." }],
    mistakes: ["Many positions that are really one bet.", "Assuming crisis correlations stay low.", "Over-rebalancing."],
    takeaways: ["Combine uncorrelated return streams.", "Measure risk contributions.", "Diversify across strategies, not just assets."],
    links: [{ label: "Portfolio simulator", href: "#/library" }],
  },
  {
    id: "l6-ml", level: 6, topic: "validation", title: "Machine learning in trading: fundamentals and pitfalls", minutes: 12, viz: "overfit",
    simple: ["Machine learning (ML) finds patterns in data automatically. In finance, the signal is weak and noisy, so ML can easily learn noise instead of signal."],
    advanced: ["Financial data has low signal-to-noise, non-stationarity, overlapping labels and limited independent samples. Use purged, embargoed time-series cross-validation; prefer simple models and strong regularization; check feature importance stability; and always compare against a simple baseline with identical costs. More complicated is not better — complexity multiplies the ways to overfit."],
    example: "A gradient-boosted model with 200 features and 3 years of daily data has far more capacity than the data can constrain. Its in-sample accuracy is meaningless.",
    quiz: [{ q: "Which is the biggest ML risk in trading?", options: ["Slow training", "Overfitting noise in low signal-to-noise data", "Too little memory", "Python version"], answer: 1, explain: "Capacity ≫ information content." }],
    mistakes: ["Random K-fold cross-validation on time series.", "Hundreds of features with little data.", "No simple baseline."],
    takeaways: ["Signal is weak; noise is strong.", "Time-aware validation only.", "Baselines first."],
  },
];
