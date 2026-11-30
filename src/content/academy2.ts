import type { Lesson } from "./types";

/** Level 3 — Mathematics for quantitative trading. */
export const LEVEL3: Lesson[] = [
  {
    id: "l3-returns", level: 3, topic: "math", title: "Percentages, returns and compounding", minutes: 10, viz: "compounding",
    simple: [
      "A return is the percentage change in value: (new − old) / old. Compounding means returns earn returns: 10% per year for 2 years is 21%, not 20%.",
      "Losses hurt more than equal gains help: after −50% you need +100% to get back.",
    ],
    advanced: [
      "Multi-period growth multiplies: total = Π(1 + rᵢ) − 1. The compound annual growth rate (CAGR) is (end/start)^(1/years) − 1.",
      "Volatility drag: the geometric (compound) mean ≈ arithmetic mean − σ²/2. Two strategies with the same average return but different volatility end with different wealth. This is why reducing volatility can increase long-run growth.",
      "Exponential growth is extremely sensitive to the rate: 10% for 30 years is ×17.4; 15% for 30 years is ×66. Be suspicious of projections that extrapolate backtested returns.",
    ],
    example: "+50% then −50%: 100 → 150 → 75. Arithmetic mean = 0%, actual result −25%. Volatility drag in action.",
    exercise: { prompt: "An account falls 40%. What percentage gain is needed to recover to the starting value? (one decimal)", answer: 66.7, tolerance: 0.01, unit: "%", solution: "Required gain = 1/(1 − 0.4) − 1 = 0.6667 → 66.7%." },
    quiz: [
      { q: "+20% followed by −20% leaves you…", options: ["Flat", "Down 4%", "Up 4%", "Down 20%"], answer: 1, explain: "1.2 × 0.8 = 0.96." },
      { q: "Geometric mean ≈ arithmetic mean minus…", options: ["σ", "σ²/2", "2σ", "Nothing"], answer: 1, explain: "Volatility drag ≈ half the variance." },
      { q: "$10,000 grows to $16,105 in 5 years. CAGR ≈", options: ["12.2%", "10%", "6.1%", "16%"], answer: 1, explain: "1.6105^(1/5) = 1.10." },
    ],
    mistakes: ["Adding percentage returns over multiple periods.", "Ignoring that drawdowns require larger recoveries.", "Extrapolating high backtest CAGRs for decades."],
    takeaways: ["Returns compound multiplicatively.", "Volatility reduces compound growth.", "Losses require disproportionate gains to recover."],
  },
  {
    id: "l3-logreturns", level: 3, topic: "math", title: "Arithmetic vs logarithmic returns", minutes: 8, viz: "logreturns",
    simple: [
      "Simple (arithmetic) return: P₁/P₀ − 1. Log return: ln(P₁/P₀). For small moves they are almost identical; for large moves they differ.",
      "Log returns add up over time; simple returns don't.",
    ],
    advanced: [
      "Log returns are time-additive: ln(P₂/P₀) = ln(P₂/P₁) + ln(P₁/P₀). This makes them convenient for statistics, rolling sums and modelling (e.g. geometric Brownian motion assumes normally distributed log returns).",
      "Simple returns are asset-additive: a portfolio's simple return is the weighted sum of asset simple returns. Log returns are not. Use simple returns for portfolio aggregation and P&L, log returns for time-series statistics.",
      "Conversion: r_log = ln(1 + r), r = e^{r_log} − 1. A log return of −∞ corresponds to a total loss; log returns can never imply a price below zero.",
    ],
    example: "Price 100 → 110 → 100. Simple: +10%, −9.09% (sum 0.91% ≠ 0). Log: +9.53%, −9.53% (sum exactly 0).",
    exercise: { prompt: "Price goes from 80 to 100. What is the log return in % (two decimals)?", answer: 22.31, tolerance: 0.002, unit: "%", solution: "ln(100/80) = ln(1.25) = 0.2231 → 22.31%. The simple return is 25%." },
    quiz: [
      { q: "Which return type adds across time?", options: ["Simple", "Log", "Both", "Neither"], answer: 1, explain: "Logs of ratios sum." },
      { q: "Which return type aggregates across assets in a portfolio?", options: ["Simple", "Log", "Both", "Neither"], answer: 0, explain: "Portfolio simple return = Σ wᵢ rᵢ." },
    ],
    mistakes: ["Averaging simple returns to compute long-run growth.", "Summing log returns across assets for a portfolio return.", "Mixing both types in one calculation."],
    takeaways: ["Log returns: time-additive.", "Simple returns: portfolio-additive.", "They converge for small moves."],
  },
  {
    id: "l3-ev", level: 3, topic: "stats", title: "Probability and expected value", minutes: 10, viz: "ev",
    simple: [
      "Probability measures how likely an outcome is, from 0 to 1. Expected value (EV) is the probability-weighted average outcome: what you'd earn per bet on average over many repetitions.",
      "A strategy can win most of the time and still lose money if its losses are larger than its wins.",
    ],
    advanced: [
      "Trading expectancy per trade = p_win × avg_win − p_loss × avg_loss − costs. Positive EV is necessary but not sufficient: sizing determines whether you survive long enough to realize it.",
      "Even with positive EV, betting too large a fraction of capital leads to ruin with high probability — the Kelly criterion f* = p − q/b (for a binary bet paying b:1) gives the growth-optimal fraction; practitioners use a fraction of Kelly because estimates of p and b are noisy.",
      "Ensemble average vs time average: the average outcome across many parallel players can be positive while the typical single player's wealth shrinks over time (non-ergodicity of multiplicative bets).",
    ],
    example: "Win 40% of trades at +3%, lose 60% at −1.5%: EV = 0.4·3 − 0.6·1.5 = 1.2 − 0.9 = +0.3% per trade before costs. A 60% win rate with +1% wins and −2% losses has EV = 0.6 − 0.8 = −0.2%.",
    exercise: { prompt: "A strategy wins 55% of the time with average win 2% and loses 45% of the time with average loss 2.2%. What is the expected return per trade in % (two decimals)?", answer: 0.11, tolerance: 0.02, unit: "%", solution: "0.55·2 − 0.45·2.2 = 1.10 − 0.99 = 0.11%." },
    quiz: [
      { q: "A 90% win rate guarantees profitability.", options: ["True", "False"], answer: 1, explain: "One large loss can outweigh many small wins." },
      { q: "Why do traders use fractional Kelly?", options: ["Kelly is illegal", "Inputs are uncertain and full Kelly is very volatile", "It maximizes return", "It removes risk"], answer: 1, explain: "Overestimating edge with full Kelly leads to over-betting." },
    ],
    mistakes: ["Judging strategies by win rate.", "Ignoring costs in expectancy.", "Sizing positive-EV bets too large."],
    takeaways: ["EV = Σ probability × outcome.", "Win rate alone is meaningless.", "Sizing turns EV into growth — or ruin."],
  },
  {
    id: "l3-descriptive", level: 3, topic: "stats", title: "Mean, median, variance and standard deviation", minutes: 8, viz: "distribution",
    simple: [
      "The mean is the average; the median is the middle value. Variance measures how spread out values are; standard deviation (σ) is its square root, in the same units as the data.",
      "In finance, the standard deviation of returns is the standard measure of volatility.",
    ],
    advanced: [
      "Sample variance divides by n − 1 (Bessel's correction) to remove bias when estimating population variance from a sample.",
      "Return distributions are skewed by large outliers: the mean can be dominated by a few extreme days, while the median describes the 'typical' day. For trades, compare mean and median trade returns: if the mean is positive but the median negative, results depend on a few large winners.",
      "Means are estimated with much less precision than volatilities. The standard error of the mean = σ/√n: with daily σ = 1% and 1,000 days, the mean's standard error is 0.032% per day — about 8% annualized. Expected returns are notoriously hard to measure.",
    ],
    example: "Daily returns: +1%, −2%, +0.5%, +3%, −0.5%. Mean = 0.4%, median = 0.5%, sample std ≈ 1.92%.",
    exercise: { prompt: "Returns: 2%, −1%, 4%, −1%. What is the mean return in % ?", answer: 1, tolerance: 0.001, unit: "%", solution: "(2 − 1 + 4 − 1)/4 = 4/4 = 1%." },
    quiz: [
      { q: "Standard error of the mean scales with…", options: ["n", "1/n", "1/√n", "√n"], answer: 2, explain: "SE = σ/√n." },
      { q: "If mean trade return > 0 but median < 0, the strategy…", options: ["Has no edge", "Depends on a few large winners", "Has a 100% win rate", "Is mean reverting"], answer: 1, explain: "Most trades lose; outliers carry the result." },
    ],
    mistakes: ["Reporting only the mean.", "Believing return estimates from a few years of data are precise.", "Forgetting n − 1 in sample variance."],
    takeaways: ["σ is volatility.", "Median shows the typical case.", "Means are measured imprecisely."],
  },
  {
    id: "l3-distributions", level: 3, topic: "stats", title: "Distributions, skewness and kurtosis (fat tails)", minutes: 9, viz: "distribution",
    simple: [
      "A distribution describes how often each outcome occurs. The normal (bell-curve) distribution is a common model, but real market returns have fatter tails: extreme moves happen far more often than the normal curve predicts.",
    ],
    advanced: [
      "Skewness measures asymmetry: negative skew = occasional large losses (e.g. option selling), positive skew = occasional large gains (trend following). Excess kurtosis measures tail fatness; normal = 0, daily equity returns often 5–20.",
      "Under a normal model, a −5σ day should occur about once every ~14,000 years of trading. Markets produce them every few years. Risk models based on normality badly understate tail risk.",
      "Fat tails and volatility clustering are related: mixing calm and turbulent regimes produces a fat-tailed unconditional distribution even if each regime is normal.",
    ],
    example: "Use the widget: compare a normal sample with a Student-t (fat-tailed) sample of equal variance. The t sample has a sharper peak, fewer moderate moves and many more extreme moves.",
    quiz: [
      { q: "A strategy of selling deep out-of-the-money options typically has…", options: ["Positive skew", "Negative skew", "Zero kurtosis", "Normal returns"], answer: 1, explain: "Steady small gains, rare large losses." },
      { q: "Excess kurtosis of a normal distribution is…", options: ["0", "3", "1", "Infinity"], answer: 0, explain: "Excess kurtosis = kurtosis − 3." },
    ],
    mistakes: ["Assuming returns are normal.", "Using σ alone to describe tail risk.", "Ignoring skew when comparing strategies."],
    takeaways: ["Market returns have fat tails.", "Skew describes asymmetry of outcomes.", "Normal-based risk estimates understate extremes."],
  },
  {
    id: "l3-regression", level: 3, topic: "stats", title: "Correlation, covariance and regression", minutes: 10, viz: "correlation",
    simple: [
      "Covariance measures whether two variables move together; correlation rescales it to the −1…+1 range. Regression fits a line y = a + b·x to describe how y changes with x.",
    ],
    advanced: [
      "In finance, regressing an asset's returns on a market's returns gives beta (b, sensitivity to the market) and alpha (a, return not explained by the market). In pairs trading, regressing one price on another gives the hedge ratio.",
      "R² is the share of y's variance explained by x. In return prediction, an R² of 1% can be economically meaningful — and one of 30% is almost certainly a bug or look-ahead.",
      "Regression assumptions (independent errors, constant variance) are often violated by financial time series; standard errors can be far too small. Regressing one trending price level on another can produce high R² from pure coincidence (spurious regression).",
    ],
    example: "A stock with beta 1.5 is expected to move about 1.5% for every 1% market move, all else equal.",
    exercise: { prompt: "Cov(stock, market) = 0.0006 and Var(market) = 0.0004. What is the stock's beta?", answer: 1.5, tolerance: 0.001, solution: "β = Cov/Var = 0.0006/0.0004 = 1.5." },
    quiz: [
      { q: "A return-forecasting regression with R² = 0.35 on daily data most likely indicates…", options: ["A great strategy", "A bug or look-ahead bias", "Low volatility", "Cointegration"], answer: 1, explain: "Genuine daily return predictability is tiny." },
      { q: "Beta is…", options: ["Correlation", "Cov(asset, market)/Var(market)", "Volatility", "Alpha divided by R²"], answer: 1, explain: "The regression slope on market returns." },
    ],
    mistakes: ["Regressing price levels and trusting the R².", "Confusing correlation with causation.", "Over-trusting OLS standard errors on time series."],
    takeaways: ["Regression gives slopes (beta, hedge ratios).", "Small R² is normal in return prediction.", "Beware spurious regression on trending series."],
  },
  {
    id: "l3-inference", level: 3, topic: "stats", title: "Sampling, confidence intervals and hypothesis tests", minutes: 11, viz: "sampling",
    simple: [
      "A backtest is a sample from an unknown process. Different samples give different results — the measured Sharpe ratio is an estimate with an error bar.",
      "A confidence interval is a range that would contain the true value in, say, 95% of repeated samples.",
    ],
    advanced: [
      "Hypothesis test: assume a null (e.g. true mean return = 0), compute how unlikely the observed result would be under it. t = mean / (σ/√n). |t| > ~2 → reject at ~5%.",
      "For Sharpe ratios: t ≈ SR_annual × √years. A Sharpe of 0.5 needs about 16 years of data to reach t = 2; a Sharpe of 1.0 needs 4 years. This is why short backtests can't prove much.",
      "Confidence intervals for strategy metrics should account for autocorrelation and non-normality; bootstrapping (resampling the data) is a practical, assumption-light alternative.",
    ],
    example: "A strategy has annualized Sharpe 0.8 over 6 years: t ≈ 0.8 × √6 ≈ 1.96 — borderline significant at 5%, *if* it was the only strategy tested.",
    exercise: { prompt: "Annualized Sharpe 1.2 measured over 4 years. Approximate t-statistic?", answer: 2.4, tolerance: 0.01, solution: "t ≈ 1.2 × √4 = 2.4." },
    quiz: [
      { q: "Years of data needed for Sharpe 0.5 to reach t ≈ 2:", options: ["2", "4", "16", "100"], answer: 2, explain: "2 = 0.5 × √T → T = 16." },
      { q: "A 95% confidence interval means…", options: ["95% chance the strategy is profitable", "The procedure captures the true value in 95% of repeated samples", "The true value is the midpoint", "5% error in the data"], answer: 1, explain: "It's a statement about the procedure's long-run coverage." },
    ],
    mistakes: ["Treating point estimates as exact.", "Ignoring how many tests were run.", "Using short backtests to 'prove' an edge."],
    takeaways: ["Every metric has uncertainty.", "t ≈ Sharpe × √years.", "Long samples and few tests are needed for credibility."],
  },
  {
    id: "l3-pvalues", level: 3, topic: "stats", title: "P-values, significance and Bayesian thinking", minutes: 10,
    simple: [
      "A p-value is the probability of seeing a result at least this extreme if there were no real effect. A small p-value (e.g. < 0.05) is called 'statistically significant'.",
      "It is NOT the probability that the strategy works.",
    ],
    advanced: [
      "Multiple testing: test 20 useless strategies and on average one will have p < 0.05. Corrections: Bonferroni (divide α by the number of tests), false discovery rate methods, or the deflated Sharpe ratio, which raises the bar based on how many trials were run.",
      "Bayesian thinking combines prior beliefs with evidence: posterior ∝ likelihood × prior. Most proposed trading strategies have no edge, so the prior probability of any new idea working is low; a single significant backtest should only moderately raise your belief.",
      "Economic rationale acts as a prior: a strategy with a plausible mechanism (risk premium, behavioural bias, structural flow) deserves more credence than a pattern found by mining.",
    ],
    example: "Suppose 10% of strategies you try have a real edge, your test detects real edges 80% of the time and flags 5% of useless ones. Out of 100 ideas: 8 true positives and 4.5 false positives → only ~64% of 'significant' results are real.",
    exercise: { prompt: "You test 40 independent useless strategies at the 5% significance level. How many false positives do you expect?", answer: 2, tolerance: 0.001, solution: "40 × 0.05 = 2." },
    quiz: [
      { q: "p = 0.03 means…", options: ["3% chance the strategy is useless", "If no effect existed, a result this extreme would occur 3% of the time", "97% chance of profit", "The effect is large"], answer: 1, explain: "p-values condition on the null being true." },
      { q: "Bonferroni correction for 10 tests at α = 5% uses a per-test threshold of…", options: ["5%", "0.5%", "50%", "10%"], answer: 1, explain: "α/n = 0.05/10." },
    ],
    mistakes: ["Interpreting p as the probability the hypothesis is true.", "Ignoring the number of tests.", "Ignoring prior plausibility."],
    takeaways: ["p-values are conditional on 'no effect'.", "Multiple testing creates false discoveries.", "Think in priors and updates."],
  },
  {
    id: "l3-randomwalk", level: 3, topic: "math", title: "Random walks, Brownian motion and Monte Carlo", minutes: 10, viz: "randomwalk",
    simple: [
      "In a random walk, each step is random and independent of the past. Many price series look like random walks, which means past prices tell you little about the next move.",
      "Monte Carlo simulation means generating thousands of random scenarios to study the range of possible outcomes.",
    ],
    advanced: [
      "Geometric Brownian motion (GBM): dS = μS dt + σS dW. Log prices follow a random walk with drift μ − σ²/2. GBM underlies Black–Scholes and many simulations, but ignores fat tails, jumps and volatility clustering.",
      "The efficient market hypothesis in its weak form says prices already reflect past prices, so technical rules shouldn't earn excess returns after costs. Empirically, there are persistent anomalies (momentum, low volatility) but they are small, noisy and time-varying.",
      "Monte Carlo is only as good as the generating model. Simulating from a model fitted to your backtest inherits all of the backtest's biases.",
    ],
    example: "Use the widget: generate 50 random walks with zero drift. Some will look like strong trends — none of them have any real trend.",
    quiz: [
      { q: "In a pure random walk, the best forecast of tomorrow's price is…", options: ["Today's price (plus drift)", "The 50-day average", "The highest recent price", "Impossible to say"], answer: 0, explain: "Increments are unpredictable; the expectation is the current level plus drift." },
      { q: "Monte Carlo results are limited by…", options: ["Computer speed only", "The assumptions of the simulated model", "Nothing", "The number of decimals"], answer: 1, explain: "Garbage in, garbage out." },
    ],
    mistakes: ["Seeing patterns in randomness.", "Treating GBM as reality.", "Trusting Monte Carlo built on biased inputs."],
    takeaways: ["Random walks produce convincing fake trends.", "GBM is a useful but simplified model.", "Simulation explores assumptions, not truth."],
  },
  {
    id: "l3-timeseries", level: 3, topic: "math", title: "Time series: autocorrelation and stationarity", minutes: 11, viz: "acf",
    simple: [
      "Autocorrelation measures whether a series is correlated with its own past. Positive autocorrelation of returns suggests momentum; negative suggests mean reversion.",
      "A stationary series has stable statistical properties over time (constant mean and variance). Prices usually aren't stationary; returns are closer.",
    ],
    advanced: [
      "An AR(1) process xₜ = φxₜ₋₁ + εₜ is stationary when |φ| < 1 and mean-reverts with half-life ln(0.5)/ln(φ). φ = 1 is a random walk (unit root).",
      "The Augmented Dickey–Fuller (ADF) test checks for a unit root. A sufficiently negative ADF statistic rejects non-stationarity. In pairs trading, the Engle–Granger method applies an ADF test to regression residuals, with stricter critical values.",
      "Most statistical tools (regression, correlation, z-scores) assume stationarity. Applying them to non-stationary prices produces misleading results.",
    ],
    example: "A spread with φ = 0.9 per day has a half-life of ln(0.5)/ln(0.9) ≈ 6.6 days — fast enough to trade. φ = 0.995 gives ≈ 138 days — capital would be tied up for months.",
    exercise: { prompt: "An AR(1) spread has φ = 0.8. What is its half-life in bars? (two decimals)", answer: 3.11, tolerance: 0.01, solution: "ln(0.5)/ln(0.8) = −0.6931/−0.2231 ≈ 3.11." },
    quiz: [
      { q: "Which is typically closer to stationary?", options: ["Price levels", "Returns", "Cumulative volume", "Market cap"], answer: 1, explain: "Prices wander; returns fluctuate around a mean." },
      { q: "An ADF statistic of −4.2 with 5% critical value −2.86 suggests…", options: ["Unit root (non-stationary)", "Stationarity", "Trend", "Nothing"], answer: 1, explain: "More negative than the critical value → reject the unit root." },
    ],
    mistakes: ["Running z-score strategies on non-stationary prices.", "Using ordinary ADF critical values for cointegration residuals.", "Ignoring the half-life when trading mean reversion."],
    takeaways: ["Autocorrelation reveals momentum or reversion.", "Stationarity is a prerequisite for mean reversion.", "Half-life tells you how long reversion takes."],
  },
  {
    id: "l3-volmodels", level: 3, topic: "math", title: "Volatility modelling: GARCH and ARIMA fundamentals", minutes: 10, viz: "garch",
    simple: [
      "Volatility changes over time and clusters. Models like GARCH forecast tomorrow's volatility from recent volatility and recent shocks.",
      "ARIMA models describe a series using its own past values (AR), past forecast errors (MA) and differencing (I) to remove trends.",
    ],
    advanced: [
      "GARCH(1,1): σ²ₜ = ω + α·ε²ₜ₋₁ + β·σ²ₜ₋₁. α captures reaction to shocks, β persistence. α + β close to 1 (typical: ~0.98) means volatility shocks decay slowly. The long-run variance is ω / (1 − α − β).",
      "ARIMA(p,d,q): difference d times to achieve stationarity, then model with p autoregressive and q moving-average terms. On financial returns, ARIMA typically finds very little predictability in the mean — the action is in the variance.",
      "Practical uses: GARCH/EWMA volatility forecasts drive position sizing, risk limits and option pricing. Even a simple EWMA (RiskMetrics λ = 0.94) captures much of the benefit.",
    ],
    example: "With α = 0.08, β = 0.90: a large shock today raises tomorrow's variance by 8% of the squared shock, and that effect decays by 2% per day (α + β = 0.98).",
    exercise: { prompt: "GARCH(1,1) with ω = 0.000002, α = 0.08, β = 0.90. What is the long-run daily variance? Give the long-run daily volatility in % (two decimals).", answer: 1, tolerance: 0.01, unit: "%", solution: "Long-run variance = 0.000002 / (1 − 0.98) = 0.0001 → σ = 0.01 = 1.00% per day." },
    quiz: [
      { q: "In GARCH(1,1), persistence is measured by…", options: ["ω", "α + β", "α − β", "1/ω"], answer: 1, explain: "α + β near 1 → slow decay of volatility shocks." },
      { q: "On daily returns, ARIMA models typically find…", options: ["Strong mean predictability", "Little mean predictability", "Perfect forecasts", "Only seasonality"], answer: 1, explain: "Returns are close to unpredictable in mean." },
    ],
    mistakes: ["Forecasting prices with ARIMA and trusting the results.", "Assuming constant volatility in sizing.", "Overfitting complex volatility models."],
    takeaways: ["Volatility is forecastable; returns largely aren't.", "GARCH: shocks + persistence.", "Use vol forecasts for sizing and risk."],
  },
  {
    id: "l3-linalg", level: 3, topic: "math", title: "Vectors, matrices, optimization and gradient descent", minutes: 11, viz: "gradient",
    simple: [
      "A vector is a list of numbers (e.g. portfolio weights). A matrix is a grid of numbers (e.g. the covariance matrix of several assets). Optimization means finding inputs that minimize or maximize an objective.",
      "Gradient descent is an algorithm that repeatedly takes small steps downhill on a loss function until it finds a minimum.",
    ],
    advanced: [
      "Portfolio variance = wᵀΣw, where w is the weight vector and Σ the covariance matrix. Mean–variance optimization maximizes wᵀμ − (λ/2)wᵀΣw. It is notoriously sensitive to estimation error in μ: small changes in expected returns produce wildly different weights ('error maximization').",
      "Gradient descent updates θ ← θ − η∇L(θ). Too large a learning rate η diverges; too small converges slowly. It powers machine learning — and machine learning can overfit financial data easily because the signal-to-noise ratio is very low.",
      "Robust alternatives: shrink covariance estimates, constrain weights, use risk-based allocation (inverse volatility, risk parity) that does not require expected-return estimates.",
    ],
    example: "Two assets, w = [0.6, 0.4], σ = [20%, 10%], ρ = 0.2: wᵀΣw = 0.36·0.04 + 0.16·0.01 + 2·0.6·0.4·0.2·0.2·0.1 = 0.0144 + 0.0016 + 0.00192 = 0.01792 → σ_p ≈ 13.4%.",
    quiz: [
      { q: "Portfolio variance in matrix form is…", options: ["wᵀμ", "wᵀΣw", "Σw", "μᵀΣμ"], answer: 1, explain: "Quadratic form of weights and covariance." },
      { q: "Mean–variance optimization is most sensitive to errors in…", options: ["Expected returns", "Asset names", "Number of assets", "Currency"], answer: 0, explain: "Expected returns are poorly estimated and dominate the solution." },
      { q: "A learning rate that is too large causes gradient descent to…", options: ["Converge faster always", "Overshoot or diverge", "Stop immediately", "Find the global optimum"], answer: 1, explain: "Steps jump past the minimum." },
    ],
    mistakes: ["Trusting unconstrained mean–variance weights.", "Training ML models on financial data without strict out-of-sample tests.", "Ignoring estimation error."],
    takeaways: ["Linear algebra expresses portfolios compactly.", "Optimizers amplify estimation error.", "Gradient descent is powerful — and can overfit."],
  },
];
