export interface PyExercise {
  id: string;
  title: string;
  level: "Beginner" | "Intermediate" | "Advanced";
  prompt: string;
  starter: string;
  /** Hidden checks run after the user's code in the same namespace. Must raise AssertionError with a helpful message on failure. */
  check: string;
  solution: string;
}

export const PY_EXERCISES: PyExercise[] = [
  {
    id: "py-returns", title: "Simple returns from a list", level: "Beginner",
    prompt: "Write a function simple_returns(prices) that returns a list of simple returns p[i]/p[i-1] − 1 (one shorter than the input).",
    starter: `def simple_returns(prices):\n    # your code here\n    pass\n\nprint(simple_returns([100, 110, 99]))`,
    check: `r = simple_returns([100, 110, 99])\nassert r is not None, "Function returned None"\nassert len(r) == 2, f"Expected 2 returns, got {len(r)}"\nassert abs(r[0] - 0.10) < 1e-9 and abs(r[1] - (-0.1)) < 1e-9, f"Got {r}"`,
    solution: `def simple_returns(prices):\n    return [prices[i] / prices[i - 1] - 1 for i in range(1, len(prices))]`,
  },
  {
    id: "py-cagr", title: "CAGR", level: "Beginner",
    prompt: "Write cagr(start_value, end_value, years) returning the compound annual growth rate as a decimal.",
    starter: `def cagr(start_value, end_value, years):\n    pass\n\nprint(cagr(10000, 16105.1, 5))`,
    check: `assert abs(cagr(10000, 16105.1, 5) - 0.10) < 1e-4, f"Got {cagr(10000, 16105.1, 5)}"\nassert abs(cagr(100, 100, 3)) < 1e-12`,
    solution: `def cagr(start_value, end_value, years):\n    return (end_value / start_value) ** (1 / years) - 1`,
  },
  {
    id: "py-sma", title: "Trailing moving average without look-ahead", level: "Beginner",
    prompt: "Write sma(values, n) returning a list of the same length with None for the first n−1 positions and the trailing mean afterwards (window ends at the current element).",
    starter: `def sma(values, n):\n    pass\n\nprint(sma([1, 2, 3, 4, 5], 3))`,
    check: `r = sma([1, 2, 3, 4, 5], 3)\nassert r[:2] == [None, None], f"Warm-up should be None: {r[:2]}"\nassert r[2:] == [2, 3, 4], f"Got {r[2:]}"`,
    solution: `def sma(values, n):\n    return [None if i + 1 < n else sum(values[i + 1 - n:i + 1]) / n for i in range(len(values))]`,
  },
  {
    id: "py-maxdd", title: "Maximum drawdown with NumPy", level: "Intermediate",
    prompt: "Write max_drawdown(equity) using NumPy that returns the maximum peak-to-trough decline as a positive decimal.",
    starter: `import numpy as np\n\ndef max_drawdown(equity):\n    equity = np.asarray(equity, dtype=float)\n    # hint: np.maximum.accumulate\n    pass\n\nprint(max_drawdown([100, 120, 90, 130, 104]))`,
    check: `assert abs(max_drawdown([100, 120, 90, 130, 104]) - 0.25) < 1e-9, f"Got {max_drawdown([100, 120, 90, 130, 104])}"\nassert max_drawdown([1, 2, 3]) == 0`,
    solution: `import numpy as np\n\ndef max_drawdown(equity):\n    equity = np.asarray(equity, dtype=float)\n    peak = np.maximum.accumulate(equity)\n    return float((1 - equity / peak).max())`,
  },
  {
    id: "py-sharpe", title: "Annualized Sharpe ratio", level: "Intermediate",
    prompt: "Write sharpe(returns, periods_per_year) for a NumPy array of per-period returns (risk-free = 0). Use the sample standard deviation (ddof=1).",
    starter: `import numpy as np\n\ndef sharpe(returns, periods_per_year=252):\n    pass\n\nr = np.array([0.01, -0.005, 0.002, 0.007, -0.003])\nprint(sharpe(r))`,
    check: `import numpy as np\nr = np.array([0.01, -0.005, 0.002, 0.007, -0.003])\nexp = r.mean() / r.std(ddof=1) * np.sqrt(252)\nassert abs(sharpe(r) - exp) < 1e-9, f"Expected {exp:.4f}, got {sharpe(r)} — did you use ddof=1 and sqrt(periods)?"`,
    solution: `import numpy as np\n\ndef sharpe(returns, periods_per_year=252):\n    r = np.asarray(returns, dtype=float)\n    return r.mean() / r.std(ddof=1) * np.sqrt(periods_per_year)`,
  },
  {
    id: "py-signal", title: "Lagged signal backtest in pandas", level: "Intermediate",
    prompt: "Using the preloaded DataFrame df (columns open/high/low/close/volume), create df['pos'] = 1 when close > 50-bar SMA else 0, and df['strat'] = pos shifted by one bar × close-to-close return. NaNs should be 0.",
    starter: `ret = df["close"].pct_change()\n# df["pos"] = ...\n# df["strat"] = ...\nprint(df[["close", "pos", "strat"]].tail())`,
    check: `import numpy as np\n_sma = df["close"].rolling(50).mean()\n_pos = (df["close"] > _sma).astype(int)\n_exp = (_pos.shift(1) * df["close"].pct_change()).fillna(0)\nassert "pos" in df and "strat" in df, "Create df['pos'] and df['strat']"\nassert np.allclose(df["strat"].fillna(0).values, _exp.values), "strat must use pos.shift(1) — a position decided at the close earns the NEXT bar's return"`,
    solution: `ret = df["close"].pct_change()\ndf["pos"] = (df["close"] > df["close"].rolling(50).mean()).astype(int)\ndf["strat"] = (df["pos"].shift(1) * ret).fillna(0)`,
  },
  {
    id: "py-costs", title: "Add transaction costs", level: "Advanced",
    prompt: "Building on the previous exercise, write net_returns(pos, ret, cost) that subtracts cost × |change in position| on the bar the trade earns from (i.e. lag turnover one bar as well). pos and ret are pandas Series.",
    starter: `import pandas as pd\n\ndef net_returns(pos, ret, cost=0.001):\n    pass\n\npos = pd.Series([0, 1, 1, 0, 0, 1])\nret = pd.Series([0.0, 0.01, 0.02, -0.01, 0.005, 0.01])\nprint(net_returns(pos, ret))`,
    check: `import pandas as pd, numpy as np\npos = pd.Series([0, 1, 1, 0, 0, 1])\nret = pd.Series([0.0, 0.01, 0.02, -0.01, 0.005, 0.01])\nexp = (pos.shift(1) * ret - pos.diff().abs().shift(1) * 0.001).fillna(0)\nout = net_returns(pos, ret, 0.001)\nassert out is not None, "Return a Series"\nassert np.allclose(pd.Series(out).fillna(0).values, exp.values), f"Expected {list(exp.round(4))}, got {list(pd.Series(out).round(4))}"`,
    solution: `import pandas as pd\n\ndef net_returns(pos, ret, cost=0.001):\n    turnover = pos.diff().abs()\n    return (pos.shift(1) * ret - turnover.shift(1) * cost).fillna(0)`,
  },
  {
    id: "py-montecarlo", title: "Monte Carlo of trade outcomes", level: "Advanced",
    prompt: "Write simulate(win_rate, win, loss, n_trades, n_paths, seed) returning a NumPy array of final equity multiples, where each trade multiplies equity by (1 + win) with probability win_rate, else (1 − loss). Use np.random.default_rng(seed).",
    starter: `import numpy as np\n\ndef simulate(win_rate, win, loss, n_trades, n_paths, seed=0):\n    rng = np.random.default_rng(seed)\n    pass\n\nfinals = simulate(0.5, 0.02, 0.01, 100, 1000)\nprint(np.median(finals), (finals < 1).mean())`,
    check: `import numpy as np\nf = simulate(0.5, 0.02, 0.01, 100, 2000, 1)\nassert hasattr(f, "shape") and f.shape == (2000,), "Return an array with one final value per path"\nexp_med = (1.02 ** 50) * (0.99 ** 50)\nassert abs(np.median(f) - exp_med) / exp_med < 0.06, f"Median {np.median(f):.3f} far from expected ≈{exp_med:.3f}"\nf2 = simulate(0.0, 0.02, 0.01, 10, 5, 1)\nassert np.allclose(f2, 0.99 ** 10), "With win_rate=0 every path should lose every trade"`,
    solution: `import numpy as np\n\ndef simulate(win_rate, win, loss, n_trades, n_paths, seed=0):\n    rng = np.random.default_rng(seed)\n    wins = rng.random((n_paths, n_trades)) < win_rate\n    mult = np.where(wins, 1 + win, 1 - loss)\n    return mult.prod(axis=1)`,
  },
];
