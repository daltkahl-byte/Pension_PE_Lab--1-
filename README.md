# Pension PE Lab

An editable, offline dashboard for exploring private equity in a pension portfolio. Built from the uploaded Claude HTML and the supplied IPC/MSCI reports, with an expanded pension accounting model, stress overlays, scenario persistence and audit tables.

## Open it in VS Code

1. Extract this ZIP completely.
2. In VS Code, choose **File → Open Folder** and select `pension-pe-lab`.
3. Open `index.html` in your browser (double-click it in File Explorer/Finder). **No installation, npm, internet access or API key is required.** Keep `model.js`, `app.js` and `styles.css` beside `index.html`.
4. Move sliders or type precise numbers. If you edit the source files in VS Code, save and refresh the browser.

Optional: use VS Code's Live Server extension for automatic refresh. Alternatively, run `python -m http.server 8000` from this folder (or `python3` on macOS/Linux), then visit `http://localhost:8000`.

`standalone.html` is a self-contained copy of the dashboard. It is convenient for opening directly or sending to yourself. Edit the modular files for ongoing development; run `python build_standalone.py` after editing to regenerate the standalone version.

## What you can explore

- **Portfolio overview:** deterministic base/stress/zero-PE comparisons; plan annualized return; projected PE money-weighted IRR; ending funded ratio; reserve cover; Monte Carlo funded-ratio bands and conditional risk frequencies.
- **Allocation lab:** click-to-apply exposure/IRR matrix; ending funded ratio, annual return, liquidity cover or peak NAV weight; allocation sweep and portfolio comparison table.
- **Cash & liquidity:** PE distributions, calls, net cash flow, commitment pacing, emergency secondary sales, haircut losses, annual pension cash flows and balance sheets.
- **Data & methodology:** transcribed source tables, source attribution, calibration check and a plain-language model explanation.

Controls include initial assets/funding, annual benefit and contribution rates, escalation, liability roll-forward, initial PE NAV and commitments, target exposure, commitment pacing, target net IRR, distribution environment, call pace, equity/bond returns, volatility, beta, reserve policy, sale haircut and shock timing/severity.

The target is **NAV + unfunded commitments as a percentage of assets**. It is not a target for invested NAV alone. Lowering a target does not sell existing PE holdings. Use zero initial NAV and unfunded commitments to study building a program from scratch.

**Save scenario** downloads a JSON file. **Load scenario** restores one after validating every control. **Export annual data** downloads all three deterministic paths as CSV, with dollar amounts in billions, percentages as decimal ratios, and `stopped=1` after path failure. Save the scenario JSON alongside the CSV to retain assumptions. Your last assumptions also persist locally in the browser when storage is available. Reset returns to the shipped defaults.

## Source data and provenance

1. **Brown, Lundblad, Hu and Volckmann, _Buyout Fund Exits and Distributions_, May 20, 2026.** Supplied filename: `IPC_ExitsDistributions_May-20-2026.pdf`. Figure 5, printed/PDF p. 24: annual distribution/NAV rates by fund age, pre-2022 versus 2022–25. Text around Figure 1: approximately 12% annualized aggregate distribution/NAV in 2022–25.
2. **MSCI, _Private Capital Benchmarks Summary, Q2 2026_, published October 2026.** Supplied filename: `MSCI Private Capital Benchmarks Summary (3).pdf`. Printed p. 13: global private equity contribution/distribution rates, H1 2026 net cash flow of −$16.5bn, 9% annualized H1 distribution rate, and modestly positive Q2 net flows.

`data/ipc-age-rates.csv` and `data/msci-pe-cash-flow-rates.csv` contain these numeric transcriptions. IPC rates drive distributions; MSCI data provide context rather than a fitted return forecast. The app embeds the small numeric arrays so it works via `file://` without fetch permissions. If replacing the CSV observations, also update the arrays in `model.js` / `app.js`.

MSCI contribution rates and the engine's call pace have **different denominators**. The former are report benchmark rates; the latter is a model assumption on remaining unfunded capital. The 9% H1 2026 distribution rate is already annualized and is not doubled. The legacy code's uncertain calendar-year buyout IRRs are not reused.

The source reports and their images are not redistributed in this package. No pension-specific historical observations were supplied. All initial plan values are illustrative and editable.

## Financial model

All time steps are annual. Cash flows occur at year-end, after investment returns; liquid equity/bond weights rebalance annually without cost.

### Fund cash flows

- The opening PE NAV is split into four synthetic cohorts at ages 2, 4, 6 and 8 (weights 10%, 25%, 35%, 30%). Opening unfunded is split 60%/40% into ages 2/4. These are modeling assumptions.
- New commitments = pacing × max(target exposure × opening plan assets − PE NAV − unfunded, 0). A reserve policy may pause them. New commitments can receive their first call in that same year.
- In fund years 1–5, calls = call pace × remaining unfunded. The entire remainder is called in fund year 6. No commitment silently disappears. Secondary sales leave uncalled obligations intact.
- Distributions = min(available NAV, beginning NAV × IPC age rate × distribution-speed multiplier). Rates for ages 11–14 equal the age-10 rate. All residual NAV is distributed in year 15. Tail and liquidation rules are assumptions.
- Each cohort's NAV roll-forward is `old NAV × (1 + net return) + calls − distributions`. Growth is floored above −100% and NAV cannot be negative.
- A stylized J-curve subtracts 8/6/4/2 percentage points from the mature-fund annual NAV growth rate in fund years 1/2/3/4. This age profile is a transparent assumption, not an estimate from the reports.
- The engine solves for mature-fund growth so a new 15-year fund's annual cash flows deliver the slider's **lifetime net IRR**. The assumed returns are already net: no additional fee schedule is charged. Reported PE IRR values are not interchangeable with the mature NAV growth rate.
- The stress IRR shift selects a different calibrated growth rate during shocked plan years only. It does **not** guarantee a specific realized portfolio IRR. Distribution shocks, legacy vintages, horizon and stochastic shocks all affect the result.

### Pension accounting

Starting liabilities = initial assets / initial funded ratio. Each year's scheduled benefits and contributions start as percentages of **initial** assets and escalate separately. Gross liability growth is before benefit payments: `L(t) = max(0, L(t−1) × (1+growth) − benefits(t))`. No new-service liability is separately modeled; choose gross growth accordingly. Fully run-off modeled liabilities produce an N/A funded ratio.

Liquid assets receive public investment gains, PE distributions and pension contributions, and fund PE calls and benefits. Calls/distributions transfer wealth within the plan and do not constitute plan investment returns. Annual investment return = `(public gains + PE gains − secondary haircut loss) / opening assets`. The reported plan return geometrically chains those annual returns, excluding external pension contributions and benefits.

The PE money-weighted return treats starting PE NAV as an investment, subsequent distributions minus calls plus secondary proceeds as cash flows, and terminal NAV as a final receipt. This assumes NAV is realizable at its reported value at the projection horizon, so it is not a cash-only exit return. Multiple/no IRR roots display as a dash. The distributions/calls ratio covers projected flows only and is **not lifetime fund DPI**.

Zero PE is a separate starting portfolio: all assets liquid, no existing NAV, no unfunded commitments and no new commitments. It retains the liquid equity/bond mix, public-market shocks and pension assumptions. It does not model unwinding an existing PE program.

### Liquidity and path failure

Liquid reserve cover = liquid assets / max(benefits − pension contributions, 0). N/A means no positive net benefit drain. This deliberately simple proxy excludes upcoming PE calls and counts all public assets as liquid; consult the cash-flow audit for commitment demands.

The reserve floor warns and can stop new commitments; it does not automatically liquidate PE. An actual cash deficit triggers a secondary sale at the chosen haircut. If selling all remaining PE still cannot fund cash obligations, the path is flagged as failed, unpaid cash obligations are reported, and all later economic activity stops. Remaining unfunded obligations are carried for disclosure, not paid after failure. Affected paths have zero subsequent assets/funded ratios and a conservative −100% annualized plan-return flag. This is not a claim that investment losses alone were −100%; those returns cease to be meaningful after failure.

Annual modeling cannot identify intrayear liquidity shortfalls. Liquidations, leverage, capital-call defaults and liability changes would need a more detailed institutional model.

### Monte Carlo

400 paths by default, adjustable 100–1,000; fixed seed and common draws for base and stress. Annual equity/bond shocks are independent normal draws. PE receives an equity-beta component plus independent noise. Distribution speed has a lognormal multiplier positively correlated with equity shocks. Extreme annual returns are capped for numerical stability, so realized moments need not exactly equal inputs.

The band is the **pointwise 5th–95th percentile** of stressed funded ratios, not one continuous path and not a confidence interval for a forecast. Reported frequencies are conditional on this model. Volatility, beta, pension inputs, J-curve profile, initial cohorts and preset shocks are assumptions, not fitted to the source reports. The matrix is deterministic and does not identify a statistically optimal or risk-adjusted allocation.

## Files and checks

- `index.html` — interface and explanatory text.
- `styles.css` — responsive styling.
- `model.js` — financial model and numerical helpers; also importable with Node.
- `app.js` — controls, SVG charts, exports, scenario persistence.
- `standalone.html` — generated all-in-one version.
- `build_standalone.py` — regenerates that version with Python standard library only.
- `data/` — source transcriptions; sample scenario/results.
- `test-model.cjs` — financial accounting, IRR, commitment, failure and reproducibility checks.
- `test-ui.cjs` — headless DOM harness for tab/control/export logic, without third-party dependencies.

With Node.js installed, run `node test-model.cjs` and `node test-ui.cjs`. Node is optional for using the dashboard itself.

Verification performed: source table visual checks, JavaScript syntax checks, financial model tests and a DOM interaction harness. A real browser render could not be checked in the creation environment because Chromium was unavailable and browser downloads were blocked. Verify the layout in your browser before using screenshots in your thesis.
