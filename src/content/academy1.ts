import type { Lesson } from "./types";

/** Level 1 — Financial markets from zero. Level 2 — Charts and market data. */
export const LEVEL1: Lesson[] = [
  {
    id: "l1-markets", level: 1, topic: "markets", title: "What markets, trading and investing are", minutes: 8,
    simple: [
      "A financial market is a place — today almost always electronic — where people who want to buy something meet people who want to sell it. The 'something' can be a share of a company, a currency, a barrel of oil or a cryptocurrency.",
      "The price is simply the last level at which a buyer and a seller agreed to trade. Nobody 'sets' it; it emerges from everyone's orders.",
      "Investing usually means buying assets you expect to grow in value or pay income over years. Trading usually means buying and selling more frequently to profit from price changes over shorter periods.",
    ],
    advanced: [
      "Markets perform three economic functions: capital allocation (companies raise money by selling shares and bonds), risk transfer (a farmer sells wheat futures to lock in a price; a speculator accepts that risk for an expected premium) and price discovery (aggregating dispersed information into a single number).",
      "The difference between investing and trading is about the source of expected return. Investors mainly harvest risk premia — compensation for bearing equity, credit or inflation risk. Traders try to earn returns from mispricings, liquidity provision, or behavioural patterns, and their returns are a zero-sum game before costs relative to other traders.",
      "Quantitative trading is trading where decisions follow explicit, testable rules derived from data. The 'quant' part is not complex mathematics for its own sake — it is the discipline of stating a hypothesis precisely enough that it can be tested and falsified.",
    ],
    example: "An index investor buys a global stock ETF every month and holds for 30 years, expecting to earn the equity risk premium. A trend-following trader buys crude-oil futures when prices have risen for 3 months and sells when the trend breaks, holding for weeks. Both use the same markets with completely different hypotheses about where their returns come from.",
    quiz: [
      { q: "Who sets the price of a share on an exchange?", options: ["The exchange", "The company", "It emerges from matched buy and sell orders", "The government regulator"], answer: 2, explain: "The price is the level where the latest buyer and seller agreed to trade." },
      { q: "Which best describes what distinguishes quantitative trading?", options: ["Using complicated maths", "Trading very fast", "Decisions follow explicit rules that can be tested on data", "Only trading cryptocurrencies"], answer: 2, explain: "Quant trading is defined by explicit, testable decision rules — complexity and speed are optional." },
      { q: "Before costs, the aggregate excess return of all short-term traders relative to each other is approximately…", options: ["Positive", "Zero", "Always negative", "Equal to the market return"], answer: 1, explain: "Trading gains of one participant are another's losses; after costs the sum is negative." },
    ],
    mistakes: ["Believing prices are set by someone who can be 'outsmarted' directly.", "Treating trading as investing with more excitement — they rely on different sources of return.", "Assuming 'quant' means a strategy must be mathematically complex."],
    takeaways: ["Markets match buyers and sellers; prices emerge from orders.", "Investors mainly earn risk premia; traders need an edge over other traders.", "Quant trading = precise, testable hypotheses."],
  },
  {
    id: "l1-assets", level: 1, topic: "markets", title: "Asset classes: stocks, ETFs, bonds, commodities, forex and crypto", minutes: 10,
    simple: [
      "Stocks (shares/equities) are small ownership pieces of a company. Bonds are loans: you lend money to a government or company and receive interest. Commodities are physical goods like oil, gold or wheat. Forex (FX) is the exchange of one currency for another. Cryptocurrencies are digital tokens traded on crypto exchanges.",
      "An ETF (exchange-traded fund) is a basket of assets — for example all 500 stocks of the S&P 500 — that trades like a single stock.",
    ],
    advanced: [
      "Each asset class has distinct return drivers and microstructure. Equities: earnings growth, discount rates, risk appetite; traded on exchanges with defined sessions. Government bonds: interest-rate and inflation expectations; prices move inversely to yields. Commodities: supply/demand, storage costs, and the futures term structure (contango/backwardation). FX: interest-rate differentials, trade flows, central-bank policy; trades 24 hours on weekdays, mostly over the counter. Crypto: trades 24/7 on many fragmented venues with high volatility and frequent structural changes.",
      "Typical annualized volatilities differ by an order of magnitude: short-term government bonds ~1–3%, major FX pairs ~6–10%, equity indices ~15–20%, single stocks 25–50%, major crypto assets 50–80%+. This is why position sizing must be risk-based rather than dollar-based.",
      "ETFs package exposures cheaply, but can embed tracking error, futures roll costs (commodity ETFs), or leverage decay (daily-rebalanced leveraged ETFs).",
    ],
    example: "A 2× leveraged ETF on an index that goes +10% then −10% does not end flat: the index ends at 0.99 (−1%) while the 2× ETF ends at 1.2 × 0.8 = 0.96 (−4%). Daily rebalancing turns volatility into a drag.",
    exercise: { prompt: "An index rises 10% one day and falls 10% the next. A 3× daily leveraged ETF on it starts at $100. What is its price after two days?", answer: 91, tolerance: 0.05, unit: "$", solution: "Day 1: 100 × (1 + 0.30) = 130. Day 2: 130 × (1 − 0.30) = 91. The index itself ends at 99." },
    quiz: [
      { q: "When interest rates rise, the price of existing fixed-rate bonds typically…", options: ["Rises", "Falls", "Is unaffected", "Doubles"], answer: 1, explain: "Existing bonds pay below-market coupons, so their price falls until their yield matches the market." },
      { q: "Which market trades 24/7?", options: ["US stocks", "Major FX", "Cryptocurrency", "Government bonds"], answer: 2, explain: "Crypto venues operate continuously; FX trades 24h on weekdays only." },
      { q: "Why must position sizes differ between a bond fund and a crypto asset?", options: ["Bonds are always safer", "Their volatilities differ by an order of magnitude", "Crypto has no fees", "Regulators require it"], answer: 1, explain: "Equal dollars in assets with 3% vs 70% volatility carry vastly different risk." },
    ],
    mistakes: ["Holding leveraged ETFs long-term without understanding volatility decay.", "Comparing returns across asset classes without adjusting for volatility.", "Assuming an ETF always tracks its index perfectly."],
    takeaways: ["Asset classes have different drivers, trading hours and volatilities.", "ETFs are baskets that trade like stocks — with their own quirks.", "Risk, not dollars, is the right unit for comparing positions."],
  },
  {
    id: "l1-derivatives", level: 1, topic: "markets", title: "Derivatives: futures and options", minutes: 10,
    simple: [
      "A derivative is a contract whose value depends on another asset. A futures contract is an agreement to buy or sell something at a fixed price on a future date. An option gives the right — but not the obligation — to buy (call) or sell (put) at a fixed price.",
      "Futures let you get large exposure with a small deposit (margin). That is leverage: gains and losses are magnified.",
    ],
    advanced: [
      "Futures are marked to market daily: gains and losses are settled in cash each day, and if your account falls below maintenance margin you face a margin call or liquidation. Futures prices differ from spot by the cost of carry (financing, storage, dividends or convenience yield). Rolling from an expiring contract to the next creates roll yield, which can be positive (backwardation) or negative (contango).",
      "Options have non-linear payoffs. A call's value depends on the underlying price, strike, time to expiry, interest rates and — crucially — implied volatility. Option sellers collect premium in exchange for tail risk; option buyers pay a premium for convexity. Many 'high win-rate' strategies are disguised short-option exposures that occasionally lose large amounts.",
      "Crypto perpetual futures never expire; instead longs and shorts exchange a periodic funding payment that keeps the contract near spot. Funding can be a significant cost or income.",
    ],
    example: "Buying 1 crude-oil future (1,000 barrels) at $80 is $80,000 of exposure. With ~$8,000 margin, a 10% drop in oil (−$8,000) wipes out the entire margin.",
    exercise: { prompt: "You buy a call option with strike $100 for a $4 premium. At expiry the stock is at $109. What is your profit per share?", answer: 5, tolerance: 0.01, unit: "$", solution: "Payoff = max(109 − 100, 0) = 9. Profit = 9 − 4 = $5 per share." },
    quiz: [
      { q: "What does a put option give its buyer?", options: ["The obligation to buy", "The right to sell at the strike", "The right to buy at the strike", "A dividend"], answer: 1, explain: "Put = right to sell at the strike price." },
      { q: "A strategy wins 95% of the time with small gains and occasionally loses a lot. It most resembles…", options: ["Buying options", "Selling options", "Holding bonds", "Holding cash"], answer: 1, explain: "Short option payoffs collect small premiums and suffer rare large losses." },
      { q: "In futures, 'marked to market' means…", options: ["Prices are set by the market maker", "Profits and losses are settled daily", "The contract trades only at market close", "You must hold until expiry"], answer: 1, explain: "Variation margin is exchanged daily." },
    ],
    mistakes: ["Confusing a small margin deposit with a small risk.", "Ignoring roll costs in commodity futures or funding in perpetuals.", "Selling options for 'consistent income' without modelling tail losses."],
    takeaways: ["Derivatives derive value from an underlying asset.", "Futures embed leverage and daily settlement.", "Options are non-linear; high win rates can hide tail risk."],
  },
  {
    id: "l1-participants", level: 1, topic: "markets", title: "Exchanges, brokers and market participants", minutes: 8,
    simple: [
      "An exchange runs the marketplace and matches orders. A broker is the company that gives you access to the exchange and holds your account. Market makers continuously offer to buy and sell, earning the small difference between their prices.",
      "Participants include retail traders (individuals), institutional investors (pension funds, mutual funds), hedge funds, proprietary trading firms, corporations hedging risk, and central banks.",
    ],
    advanced: [
      "Modern equity markets are fragmented: the same stock trades on many exchanges and off-exchange venues (dark pools, wholesalers). Brokers route orders according to best-execution rules — and some retail brokers are paid for order flow by wholesalers.",
      "Market makers profit from the spread but face adverse selection: when they trade against better-informed traders they lose. They widen spreads when uncertainty rises, which is why liquidity evaporates in stress.",
      "Counterparty risk is the risk that the other side — including your broker or exchange — fails. Crypto history contains several exchange collapses where customer funds were lost; regulated brokers usually segregate client assets, but protections vary by jurisdiction.",
    ],
    example: "When you click 'buy' in a retail app, your broker may route the order to a wholesaler who fills it internally at or slightly better than the best public price, and pays the broker a small fee for the order flow.",
    quiz: [
      { q: "What is adverse selection for a market maker?", options: ["Choosing the wrong exchange", "Systematically trading against better-informed traders", "Paying high fees", "Being selected for an audit"], answer: 1, explain: "Informed flow makes the market maker's fills lose money on average." },
      { q: "Counterparty risk includes the risk that…", options: ["Prices fall", "Your broker or exchange fails", "Volatility rises", "You make a typo"], answer: 1, explain: "It's the risk of the other side of an arrangement not fulfilling obligations." },
    ],
    mistakes: ["Keeping large balances on unregulated venues.", "Assuming you always get the displayed price.", "Ignoring how your broker routes and charges for orders."],
    takeaways: ["Exchanges match, brokers give access, market makers provide liquidity.", "Liquidity providers widen spreads under uncertainty.", "Counterparty risk is real — choose venues carefully."],
  },
  {
    id: "l1-orderbook", level: 1, topic: "markets", title: "Bid, ask, spread and the order book", minutes: 10, viz: "orderbook",
    simple: [
      "The bid is the highest price someone is currently willing to pay. The ask (or offer) is the lowest price someone is willing to sell at. The spread is the gap between them.",
      "The order book lists all waiting (limit) orders at each price level. Buying immediately means paying the ask; selling immediately means receiving the bid. So a round trip costs at least the spread.",
    ],
    advanced: [
      "Order-book depth is the quantity available at each level. A large market order 'walks the book', consuming several levels and getting a worse average price — that difference is market impact.",
      "Price discovery happens as orders arrive: aggressive buyers lift offers, pushing the price up; new limit orders refill the book. The mid-price ((bid+ask)/2) is a common reference for 'fair value' in backtests, but you cannot trade at the mid with a market order.",
      "Spreads are usually quoted in basis points (bps): 1 bp = 0.01%. A spread of 2 bps on a liquid index ETF is tiny; 50–200 bps on a small-cap stock or illiquid coin is a large hidden cost.",
    ],
    example: "Bid 99.98 / ask 100.02: spread = 0.04 = 4 bps of the mid. Buying 10,000 shares when only 3,000 are offered at 100.02, 4,000 at 100.03 and 5,000 at 100.05 gives an average price of 100.033 — 3.3 bps above the mid.",
    exercise: { prompt: "Bid = 49.95, ask = 50.05. What is the spread in basis points of the mid-price?", answer: 20, tolerance: 0.02, unit: "bps", solution: "Spread = 0.10. Mid = 50.00. 0.10 / 50 = 0.002 = 20 bps." },
    quiz: [
      { q: "If you send a market buy order, you typically pay…", options: ["The bid", "The ask (or worse)", "The mid", "The last trade price"], answer: 1, explain: "Aggressive buys take liquidity at the ask, and larger ones walk up the book." },
      { q: "Walking the book causes…", options: ["Lower fees", "Market impact / worse average price", "A better price", "Nothing if the order is large"], answer: 1, explain: "Consuming multiple levels raises the average fill price." },
      { q: "1 basis point equals…", options: ["1%", "0.1%", "0.01%", "0.001%"], answer: 2, explain: "1 bp = 1/100 of 1%." },
    ],
    mistakes: ["Backtesting at mid or close prices with no spread.", "Sending large market orders into thin books.", "Ignoring that spreads widen at the open, close and during news."],
    takeaways: ["Buy at the ask, sell at the bid: the spread is a guaranteed cost.", "Depth determines how much you can trade before moving the price.", "Measure costs in basis points."],
  },
  {
    id: "l1-orders", level: 1, topic: "markets", title: "Order types: market, limit and stop orders", minutes: 9, viz: "orderbook",
    simple: [
      "A market order executes immediately at the best available price — guaranteed execution, uncertain price. A limit order sets the worst price you'll accept — certain price, uncertain execution. A stop order becomes a market order once a trigger price is reached, typically used to exit losing positions.",
    ],
    advanced: [
      "A stop-loss is not a guaranteed price. If the market gaps through your stop (e.g. overnight news), you are filled at the next available price, which can be far worse. A stop-limit avoids bad fills but may not fill at all, leaving you in a losing position.",
      "Limit orders suffer adverse selection: they tend to fill when the price moves against you and stay unfilled when it moves your way. Backtests that assume every touched limit order fills are optimistic.",
      "Time-in-force options (day, GTC, IOC, FOK) control how long an order lives. Execution algorithms (TWAP, VWAP) split large orders over time to reduce market impact.",
    ],
    example: "You hold a stock at $50 with a stop at $45. Bad earnings are released after the close and the stock opens at $38. Your stop triggers at the open and fills near $38 — a 24% loss, not the 10% you planned. QuantLab's backtest engine models exactly this gap behaviour.",
    quiz: [
      { q: "Which order guarantees execution but not price?", options: ["Limit", "Market", "Stop-limit", "Fill-or-kill limit"], answer: 1, explain: "Market orders execute immediately at whatever price is available." },
      { q: "A stock gaps from $50 to $40 overnight. Your stop at $46 will most likely fill near…", options: ["$46", "$50", "$40", "It won't fill"], answer: 2, explain: "Stops become market orders when triggered; the first available price is ~$40." },
      { q: "Why are 'all touched limit orders fill' backtests optimistic?", options: ["Limit orders have higher fees", "Queue position and adverse selection mean many touches don't fill", "Exchanges reject limit orders", "They are not optimistic"], answer: 1, explain: "Being touched isn't being filled; you may be behind other orders in the queue." },
    ],
    mistakes: ["Treating stop-losses as guaranteed exit prices.", "Using market orders in illiquid markets.", "Assuming limit orders always fill when price touches them."],
    takeaways: ["Market = certain fill, uncertain price. Limit = certain price, uncertain fill.", "Stops can gap.", "Model execution conservatively."],
  },
  {
    id: "l1-liquidity", level: 1, topic: "markets", title: "Liquidity, slippage and trading fees", minutes: 9, viz: "costs",
    simple: [
      "Liquidity is how easily you can trade without moving the price. Slippage is the difference between the price you expected and the price you got. Fees are what your broker or exchange charges per trade.",
      "These costs look tiny per trade, but they are paid on every trade. A strategy that trades often can lose its entire edge to costs.",
    ],
    advanced: [
      "Total implementation cost ≈ fees + half-spread + market impact + delay cost. Impact grows roughly with the square root of order size relative to daily volume. For backtests, a simple per-side cost in bps is a reasonable first approximation for small orders in liquid markets.",
      "Annual cost drag ≈ round-trip cost × number of round trips per year. 20 bps per round trip × 100 trades = 20% per year, which very few edges can overcome.",
      "Liquidity is state-dependent: it disappears in crises, at market opens/closes and around news. A backtest that assumes constant costs understates costs exactly when the strategy trades most.",
    ],
    example: "A strategy with a gross edge of 0.15% per trade, trading 150 times a year, earns 22.5% before costs. With 0.10% fees + slippage per round trip it keeps 7.5%. With 0.20% it loses 7.5% per year.",
    exercise: { prompt: "A strategy makes 80 round trips per year. Each round trip costs 0.12% in fees and slippage. What is the approximate annual cost drag in %?", answer: 9.6, tolerance: 0.02, unit: "%", solution: "80 × 0.12% = 9.6% per year (ignoring compounding)." },
    quiz: [
      { q: "Which typically increases market impact?", options: ["Smaller order size", "Larger order relative to daily volume", "Trading liquid assets", "Using limit orders patiently"], answer: 1, explain: "Impact grows with order size relative to available liquidity." },
      { q: "When is liquidity usually worst?", options: ["Calm mid-session markets", "During crises and news events", "On Tuesdays", "It is constant"], answer: 1, explain: "Market makers widen spreads and pull quotes under uncertainty." },
    ],
    mistakes: ["Backtesting with zero costs.", "Using average costs when the strategy trades mainly in volatile moments.", "Ignoring capacity: what works with $1,000 may fail with $10 million."],
    takeaways: ["Costs scale with turnover.", "Slippage and impact are real and state-dependent.", "Stress-test every strategy with higher costs."],
  },
  {
    id: "l1-volatility", level: 1, topic: "markets", title: "Volatility and trading sessions", minutes: 8, viz: "garch",
    simple: [
      "Volatility measures how much prices move. High volatility means large, frequent swings — more opportunity and more risk.",
      "Different markets trade at different times. US stocks trade roughly 9:30–16:00 New York time; FX trades 24 hours on weekdays; crypto never closes. Prices can jump between sessions (gaps).",
    ],
    advanced: [
      "Volatility is usually measured as the annualized standard deviation of returns: σ_annual ≈ σ_daily × √(trading days per year). It clusters: calm periods follow calm periods and turbulent periods follow turbulent ones — the basis of GARCH models and volatility targeting.",
      "Intraday volatility has a pattern: highest at the open and close of equity sessions, and around scheduled announcements. Overnight returns (close to next open) behave differently from intraday returns.",
      "Implied volatility (from option prices) is the market's forward-looking estimate; realized volatility is what actually happened. The gap between them is the variance risk premium.",
    ],
    example: "Daily standard deviation of 1.2% for a stock index → annualized ≈ 1.2% × √252 ≈ 19%. For crypto trading 365 days with 3.5% daily std → 3.5% × √365 ≈ 67%.",
    exercise: { prompt: "An asset has a daily return standard deviation of 2% and trades 252 days a year. What is its annualized volatility in % (one decimal)?", answer: 31.7, tolerance: 0.01, unit: "%", solution: "2% × √252 = 2% × 15.87 ≈ 31.7%." },
    quiz: [
      { q: "Volatility clustering means…", options: ["Volatility is constant", "High-vol days tend to be followed by high-vol days", "All assets have the same volatility", "Volatility only rises"], answer: 1, explain: "Volatility is persistent — the key observation behind GARCH." },
      { q: "To annualize daily volatility you multiply by…", options: ["252", "√252 (or √365 for 24/7 markets)", "12", "1/252"], answer: 1, explain: "Variance scales with time, so std scales with √time (assuming independent returns)." },
    ],
    mistakes: ["Annualizing volatility by multiplying by 252 instead of √252.", "Assuming tomorrow's volatility equals the long-run average.", "Ignoring overnight gap risk."],
    takeaways: ["Volatility = dispersion of returns, scaled by √time.", "It clusters and is partly predictable.", "Session structure creates gaps and intraday patterns."],
  },
];

export const LEVEL2: Lesson[] = [
  {
    id: "l2-candles", level: 2, topic: "charts", title: "Candlesticks and OHLC data", minutes: 8, viz: "indicators",
    simple: [
      "A candlestick summarizes trading over one period with four prices: Open, High, Low and Close (OHLC). The body spans open to close — green/up if close > open, red/down otherwise. The wicks show the high and low.",
      "Volume is how many units traded during the period.",
    ],
    advanced: [
      "OHLC compresses a path into four numbers. You cannot tell from a daily bar whether the high or the low happened first — which matters when a backtest must decide whether a stop or a target was hit first. Honest backtesters assume the worse outcome or use finer data.",
      "Candle 'patterns' (doji, hammer, engulfing) are descriptive labels. Their predictive power, when tested rigorously with costs, is generally weak; test them like any other hypothesis.",
      "Close prices may be 'adjusted' for splits and dividends. Use adjusted prices for return calculations and unadjusted prices for anything involving actual trade prices or levels.",
    ],
    example: "Daily bar: O=100, H=106, L=97, C=104. A long position with a stop at 98 and a target at 105 — both were touched. Did you lose 2% or make 5%? From this bar alone, you can't know.",
    quiz: [
      { q: "A red (down) candle means…", options: ["Close < open", "Volume fell", "High < previous high", "The asset paid a dividend"], answer: 0, explain: "Colour reflects close relative to open." },
      { q: "From a single daily OHLC bar you can determine…", options: ["Whether the high came before the low", "The exact intraday path", "The range and the net move", "The number of trades"], answer: 2, explain: "Only the four prices are known, not their order." },
    ],
    mistakes: ["Assuming the order of high and low inside a bar.", "Trading candle patterns without testing.", "Mixing adjusted and unadjusted prices."],
    takeaways: ["OHLC = open, high, low, close over a period.", "Intrabar ordering is unknown.", "Patterns are hypotheses, not facts."],
  },
  {
    id: "l2-data", level: 2, topic: "charts", title: "Timeframes, tick, intraday and daily data, gaps and volume", minutes: 9,
    simple: [
      "The same market can be viewed as 1-minute, hourly, daily or weekly bars. Tick data records every single trade or quote. Daily data is the easiest to obtain and the most common starting point.",
      "A gap is when a bar opens far from the previous close, leaving empty space on the chart.",
    ],
    advanced: [
      "Higher-frequency data has more observations (better statistics) but more noise, higher relative costs, and stricter infrastructure needs. Many retail-accessible edges are found on daily or slower horizons where costs are manageable.",
      "Data quality problems: missing bars, duplicate timestamps, bad ticks (prints far from the market), time-zone inconsistencies, daylight-saving shifts, incomplete current bars, and survivorship (missing delisted assets). Always validate data before trusting a backtest — QuantLab's CSV importer reports each of these.",
      "Volume in crypto is fragmented across venues and some reported volume has historically been inflated. Volume on one exchange is not 'market volume'.",
    ],
    example: "Fetching daily candles at 15:00 UTC includes today's still-forming candle. If a strategy uses its 'close', the backtest is using a price that did not yet exist at the decision time — QuantLab's data adapters drop the incomplete last bar for this reason.",
    quiz: [
      { q: "Which is NOT a common data quality issue?", options: ["Duplicate timestamps", "Missing bars", "Incomplete last bar", "Too many decimal places"], answer: 3, explain: "Precision is rarely a problem; the others regularly corrupt backtests." },
      { q: "Relative to daily data, 1-minute data typically has…", options: ["Lower noise", "Higher relative transaction costs per unit of expected move", "Fewer observations", "No gaps"], answer: 1, explain: "Expected moves per bar are tiny, while spread and fees per trade are fixed." },
    ],
    mistakes: ["Using an incomplete live bar as if it were closed.", "Mixing time zones across datasets.", "Assuming free data is clean."],
    takeaways: ["Timeframe choice trades statistical power against noise and costs.", "Validate data: missing, duplicate, invalid, incomplete.", "Gaps are real and must be modelled."],
  },
  {
    id: "l2-trend", level: 2, topic: "charts", title: "Trend, range, support/resistance and market structure", minutes: 10, viz: "trendrange",
    simple: [
      "A trend is a persistent move in one direction — higher highs and higher lows in an uptrend. A range is sideways movement between a floor (support) and a ceiling (resistance).",
      "Market structure describes the sequence of swing highs and lows that traders use to judge trends.",
    ],
    advanced: [
      "Support and resistance are subjective when drawn by eye. A quant replaces them with objective definitions — e.g. the highest high of the past N bars (Donchian channel) — so they can be tested.",
      "Trend strength can be quantified: the efficiency ratio (|net move| ÷ total path length) is near 1 for a clean trend and near 0 for noise. Regime classifiers based on such measures let you check whether a strategy only works in one environment.",
      "Random walks also produce apparent trends and ranges. The human eye finds patterns in pure noise; that is exactly why hypotheses must be tested statistically.",
    ],
    example: "Over 50 days, a stock rises from 100 to 110 but its daily moves sum (in absolute terms) to 40 points. Efficiency ratio = 10/40 = 0.25 → choppy. Another moves 100→110 with 12 points of total path → 0.83 → clean trend.",
    exercise: { prompt: "Price moves from 200 to 230 over 20 bars. The sum of absolute bar-to-bar changes is 75. What is the efficiency ratio?", answer: 0.4, tolerance: 0.01, solution: "|230 − 200| / 75 = 30 / 75 = 0.40." },
    quiz: [
      { q: "An efficiency ratio near 0 indicates…", options: ["A strong trend", "Noisy, range-bound movement", "Low volume", "High prices"], answer: 1, explain: "Lots of movement with little net progress." },
      { q: "Why do quants prefer objective definitions of support/resistance?", options: ["They look nicer", "They can be tested without hindsight", "Regulators require them", "They are always more profitable"], answer: 1, explain: "Lines drawn by eye on historical charts use hindsight." },
    ],
    mistakes: ["Drawing levels after the fact and believing they 'worked'.", "Seeing trends in random noise.", "Applying trend tools in ranges and vice versa."],
    takeaways: ["Trend vs range is measurable.", "Replace subjective lines with rules.", "Randomness creates convincing illusions."],
  },
  {
    id: "l2-breakouts", level: 2, topic: "charts", title: "Breakouts and false breakouts", minutes: 7,
    simple: [
      "A breakout happens when price moves beyond a range boundary — above resistance or below support. Breakout traders bet that the move continues.",
      "A false breakout pokes through the level and quickly reverses.",
    ],
    advanced: [
      "Breakout systems (e.g. buy a new 55-day high, exit at a 20-day low) are a form of trend following with low win rates (often 30–40%) and positive skew: a few large winners pay for many small losers.",
      "Filters such as volume confirmation or a prior volatility contraction attempt to reduce false breakouts — but each filter adds a parameter and reduces the number of trades. Test whether the filter improves out-of-sample results, not just in-sample ones.",
      "Breakout bars tend to have above-average slippage because many traders act at the same moment.",
    ],
    example: "Try the Donchian Channel Breakout strategy in the Strategy Library on SYN-TREND and SYN-RANGE: it typically does well in the first and poorly in the second.",
    quiz: [
      { q: "A typical breakout system has…", options: ["High win rate, small losses", "Low win rate, large winners", "No losing trades", "Negative skew"], answer: 1, explain: "Many small failed breakouts, a few big trends." },
      { q: "Adding a volume filter to a breakout rule should be judged by…", options: ["In-sample Sharpe only", "Out-of-sample improvement and trade count", "How logical it sounds", "Win rate"], answer: 1, explain: "Filters add degrees of freedom; prove they help on unseen data." },
    ],
    mistakes: ["Judging breakouts by win rate.", "Stacking filters until few trades remain.", "Ignoring breakout-bar slippage."],
    takeaways: ["Breakouts are trend following with explicit levels.", "Expect low win rates and fat right tails.", "Validate filters out-of-sample."],
  },
  {
    id: "l2-ma", level: 2, topic: "charts", title: "Moving averages: SMA and EMA", minutes: 9, viz: "indicators",
    simple: [
      "A simple moving average (SMA) is the average of the last N closing prices. An exponential moving average (EMA) also averages past prices but gives more weight to recent ones, so it reacts faster.",
      "Moving averages smooth noise and help identify trend direction.",
    ],
    advanced: [
      "Indicators are deterministic transformations of past prices — they contain no information that is not already in the price history. Their value lies in summarizing it in a way that might relate to future returns, which must be tested.",
      "Lag: an N-period SMA is centred about (N−1)/2 bars in the past. An EMA with span N uses α = 2/(N+1). Shorter windows reduce lag but increase whipsaws.",
      "Implementation detail: at bar t a valid moving average may only use prices up to t. Centred or 'smoothed' averages that use future values create look-ahead bias.",
    ],
    example: "Closes 10, 11, 12, 13, 14 → 5-day SMA = 12. EMA(5) with α = 1/3 seeded at 12 then fed 16 → 12 + (16 − 12)/3 = 13.33, whereas the SMA would move to (11+12+13+14+16)/5 = 13.2.",
    exercise: { prompt: "Closes over 4 days: 50, 52, 51, 55. What is the 4-day SMA?", answer: 52, tolerance: 0.001, solution: "(50 + 52 + 51 + 55) / 4 = 208 / 4 = 52." },
    quiz: [
      { q: "Compared with an SMA of the same length, an EMA…", options: ["Lags more", "Reacts faster to recent prices", "Uses future prices", "Ignores old prices completely"], answer: 1, explain: "EMAs weight recent data more heavily." },
      { q: "Indicators are best described as…", options: ["Predictions", "Transformations of past data", "Leading signals", "Market secrets"], answer: 1, explain: "They summarize history; predictive value must be tested." },
      { q: "The approximate lag of a 50-day SMA is…", options: ["1 day", "~25 days", "50 days", "100 days"], answer: 1, explain: "Centred at (N−1)/2 ≈ 24.5 bars back." },
    ],
    mistakes: ["Believing indicators predict the future.", "Using centred moving averages in backtests.", "Optimizing MA lengths to the exact day."],
    takeaways: ["SMA = equal weights; EMA = recent-weighted.", "Shorter = faster but noisier.", "Indicators summarize; they don't foresee."],
  },
  {
    id: "l2-rsi-macd", level: 2, topic: "charts", title: "Momentum oscillators: RSI and MACD", minutes: 9, viz: "indicators",
    simple: [
      "RSI (Relative Strength Index) compares recent gains with recent losses on a 0–100 scale. Readings above 70 are often called overbought, below 30 oversold.",
      "MACD is the difference between a fast and a slow EMA (typically 12 and 26). Its signal line is a 9-period EMA of MACD. Crossovers are used as momentum signals.",
    ],
    advanced: [
      "RSI = 100 − 100/(1 + RS), where RS is the ratio of smoothed average gains to smoothed average losses (Wilder's smoothing). Short RSI periods (2–5) are used in mean-reversion systems; the classic 14 is smoother.",
      "'Overbought' does not mean 'about to fall'. In strong trends RSI can stay above 70 for weeks. Whether low RSI predicts bounces depends on asset, regime and horizon.",
      "MACD is mathematically a band-pass filter of price. MACD crossovers and MA crossovers are closely related; adding both to a strategy often adds parameters without new information.",
    ],
    example: "Over 14 days the average gain is 1.2 and the average loss is 0.6 → RS = 2 → RSI = 100 − 100/3 ≈ 66.7.",
    exercise: { prompt: "Average gain = 0.8, average loss = 0.8. What is the RSI?", answer: 50, tolerance: 0.001, solution: "RS = 1 → RSI = 100 − 100/(1+1) = 50." },
    quiz: [
      { q: "RSI above 70 in a strong uptrend most reliably indicates…", options: ["An imminent crash", "Strong recent upward momentum", "A sell signal", "Low volume"], answer: 1, explain: "It describes momentum; reversal is a hypothesis." },
      { q: "MACD is built from…", options: ["Two SMAs of volume", "The difference of a fast and slow EMA", "RSI and ATR", "Bid and ask"], answer: 1, explain: "MACD = EMA(12) − EMA(26) by default." },
    ],
    mistakes: ["Shorting simply because RSI > 70.", "Combining many correlated oscillators as if independent.", "Using default parameters without understanding them."],
    takeaways: ["RSI measures the balance of gains and losses.", "MACD measures the gap between fast and slow trends.", "Both describe momentum; neither guarantees reversals."],
  },
  {
    id: "l2-atr-bb", level: 2, topic: "charts", title: "Volatility indicators: ATR and Bollinger Bands", minutes: 8, viz: "indicators",
    simple: [
      "ATR (Average True Range) measures the typical size of a bar's range, including gaps. Bollinger Bands draw lines a number of standard deviations above and below a moving average.",
      "Both expand when markets are volatile and contract when calm.",
    ],
    advanced: [
      "True range = max(high − low, |high − previous close|, |low − previous close|). ATR is its smoothed average. It is in price units, so it is natural for setting stops (e.g. 2 × ATR) and sizing (units = risk budget ÷ ATR multiple).",
      "Bollinger Bands = SMA ± k·σ. If returns were normal and stationary, ~95% of closes would sit inside 2σ bands — in practice price levels are neither, so band touches are far more frequent in trends.",
      "A 'squeeze' (bands unusually narrow) indicates low realized volatility, which tends to mean-revert upwards — the basis for some breakout filters.",
    ],
    example: "Stock at $100 with ATR(14) = $2.50. A 2×ATR stop is $5 away. Risking $500 per trade → 100 shares ($10,000 position).",
    exercise: { prompt: "Previous close = 98, today's high = 103, low = 99. What is today's true range?", answer: 5, tolerance: 0.001, solution: "max(103−99, |103−98|, |99−98|) = max(4, 5, 1) = 5." },
    quiz: [
      { q: "Why does ATR use the previous close?", options: ["To include gaps", "To reduce lag", "For volume weighting", "It doesn't"], answer: 0, explain: "Gaps between bars are part of real risk." },
      { q: "A Bollinger squeeze means…", options: ["Volume is high", "Recent volatility is unusually low", "Price is about to fall", "The SMA is rising"], answer: 1, explain: "Bands narrow when the rolling std is small." },
    ],
    mistakes: ["Using fixed-dollar stops on assets with different volatility.", "Assuming 95% of prices stay within 2σ bands.", "Forgetting ATR is in price units."],
    takeaways: ["ATR measures typical range including gaps.", "Bollinger Bands measure deviation in σ.", "Volatility indicators are best for sizing and stops."],
  },
  {
    id: "l2-correlation", level: 2, topic: "charts", title: "Correlation between assets", minutes: 8, viz: "correlation",
    simple: [
      "Correlation measures how two assets move together, from −1 (opposite) through 0 (unrelated) to +1 (in lock-step).",
      "Combining assets that are not perfectly correlated reduces overall portfolio swings.",
    ],
    advanced: [
      "Compute correlation on returns, never on price levels: two unrelated trending series can show price correlation near 1 (spurious correlation).",
      "Correlations are unstable and tend to rise towards 1 in market crises — diversification fails when you need it most.",
      "Correlation is linear and symmetric; it can miss tail dependence (assets crashing together) and does not imply cointegration (a stable long-run relationship between price levels).",
    ],
    example: "Two assets each with 20% volatility and correlation 0.3, held 50/50: portfolio vol = √(0.25·0.04 + 0.25·0.04 + 2·0.25·0.3·0.04) = √0.026 ≈ 16.1%.",
    exercise: { prompt: "Two assets each have 20% volatility and correlation 0. A 50/50 portfolio has what volatility in % (one decimal)?", answer: 14.1, tolerance: 0.01, unit: "%", solution: "√(0.25·0.04 + 0.25·0.04) = √0.02 ≈ 14.1%." },
    quiz: [
      { q: "Correlation should be computed on…", options: ["Price levels", "Returns", "Volume", "Market caps"], answer: 1, explain: "Levels of trending series create spurious correlation." },
      { q: "In a crisis, correlations between risky assets tend to…", options: ["Fall to zero", "Rise", "Become negative", "Stay constant"], answer: 1, explain: "Correlations spike in stress, reducing diversification." },
    ],
    mistakes: ["Correlating prices instead of returns.", "Assuming historical correlations are stable.", "Confusing correlation with cointegration."],
    takeaways: ["Use returns for correlation.", "Diversification depends on imperfect correlation.", "Correlations change — especially in crises."],
  },
];
