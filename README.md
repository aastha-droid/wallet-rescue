# Wallet Rescue 🪙

A friendly money tracker that warns you before your wallet runs dry.
Built solo for the **SMBP FinHack (Finance Track)**.

My big sister used to borrow money from me, each time on a different day, and I wrote every amount in a different note. When she came to pay me back, I spent hours digging through notes to find the total. Wallet Rescue is the tracker I wish I'd had.

## Problem

I've always wanted to know exactly where my money goes. But my money lives in too many notes: income in one, savings in another, hobby spending in a third, and debts in whatever note was open that day. When I want one answer, I have to dig through all of them and do the math by hand. Most budget apps only show what I already spent, and they rarely warn me early enough.

## Solution

Wallet Rescue makes daily tracking quick, and turns my numbers into an early warning:

- Log a day in seconds: type an amount and press Enter.
- See at a glance whether I'm safe: a **spending jar** cracks when I go over my daily limit and breaks when I'm in debt.
- Watch my savings grow: coins fill a **clay saving pot** toward my goal.
- Get a plain-language warning like *"At this pace you may run out of money before Dec 9"* while there's still time to act.
- No streaks and no penalties. Missed days are fine.

## Features

| # | Feature | What it does |
|---|---------|--------------|
| 1 | **Home question** | A rotating daily question ("Wallet drained?", "How alive is your wallet?"). Tap it to log today. |
| 2 | **Daily entry slots** | Columns for Transport, Food, Shopping, Extra, Gifts and Donate. Enter adds a box, plus **Add more** and **Done** buttons. Food is tagged *eating myself* or *buying for others*. Shopping items get a name. Income can be logged too. Every item is saved with its date. |
| 3 | **Monthly slots** | One card per month with income, spent, saved and left over, plus spending-by-category bars. |
| 4 | **Saving pot** | SVG clay pot filled with coins. Shows balance, goal, % reached and amount still needed. Deposits drop coins in and withdrawals take them out. Shows **On track** or **Behind** by comparing my recent saving pace with what the goal date needs. |
| 5 | **Spending jar** | SVG jar with 4 states: intact → hairline → cracked → broken. It cracks when today's spending passes the safe daily limit and breaks when I've spent more than I have or owe more than I have left. |
| 6 | **Spending pace** | Average daily spend, safe daily limit for the rest of the month, projected run-out date, and **Safe / Watch out / Danger** levels with a message. |
| 7 | **Debts** | "People owe me" and "I owe" lists with name, amount, date, optional due date, repayments and balance left. Totals and net position at the top, plus overdue and paid tags. |
| 8 | **Money score** | −100 to +100. Saving regularly, staying under budget, tracking days and repaying debts raise it. Overspending, days over budget, and overdue or unpaid debt lower it. Each reason is listed with its points. |
| 9 | **Monthly analysis** | Rule-based summary (no AI call): where the money went, change vs. last month (compared per day), and one tip. |
| 10 | **Tiers** | Seedling → Sprout → Steady Builder → Money Keeper → Vault Master, with a checklist for reaching the next tier. |
| 11 | **Can I afford this?** | Type a price before buying. It previews today's limit, the jar before and after, money left this month and the new run-out date, then gives a verdict: **Go for it / Think twice / Skip it**. Nothing is saved. |
| 12 | **Left-today counter** | A live 🟢 / 🟡 / 🔴 bar on the entry page, e.g. "HK$84 left today (limit HK$253)". |
| 12a | **Multiple income sources** | Add each source separately (parents, allowance, side hustle, selling paintings, freelance). The entry page shows every source and the month total. |
| 13 | **Any currency** | Choose a country from a list grouped by continent: 165 countries, HKD by default. Symbols and decimals come from the browser's `Intl` API. Display only, with no conversion. |
| 14 | **Backup** | **Export backup** saves all data to a `.json` file. **Import backup** restores it on any browser or device. |
| 15 | **WhatsApp reminder** | Each "people owe me" debt has a button that opens WhatsApp with a polite, pre-written reminder. I choose the contact and press send. |
| 16 | **Monthly minimum saving** | Set the least I'll save each month, which suits irregular income. Tracks this month's progress and gives a reality check on when I'd reach my goal at that pace. Money saved before can be added as a starting balance that doesn't count as this month. |
| 17 | **Milestones** | Confetti and a message when the saving pot passes 25%, 50%, 75% and 100% of the goal. |
| 18 | **First-run setup** | After clearing demo data, 3 quick steps: currency and income, what I'm saving for, and my first spend. |

Extras: demo data on first visit, **Clear demo data** and **Load demo data** buttons, coin and crack animations, a mobile-first layout with no horizontal scroll, and support for reduced motion.

### How the numbers work

- **Left over** = income − spent − net saved (for the month).
- **Safe daily limit** = money left at the start of today ÷ days left in the month (including today).
- **Run-out date** = today + (left over ÷ average daily spend).
- **Pace level:** *Danger* if I'm projected to finish the month below zero. *Watch out* if the margin is under 5% of income or today is over the limit. Otherwise *Safe*.
- **On track (saving):** net saving per month over the last 60 days ≥ (goal − balance) ÷ months until the goal date (6 months if no date is set).

## Tech stack

- Plain **HTML, CSS and JavaScript**, with no framework and no build step
- **localStorage** for data, wrapped in `try/catch`
- Inline **SVG** for the pot, jar and mascot, and **CSS animations**
- Google Fonts: **Silkscreen** (pixel headings) and **Nunito** (body)
- Hosted as a static site on **Netlify**

```
index.html   app shell, views and bottom nav
style.css    pastel theme (CSS variables), layout, animations
app.js       data layer, calculations, rendering
```

## Architecture

Wallet Rescue is a single-page app with no server. Everything runs in the browser.

```
 user input (forms, Enter key, buttons)
        │
        ▼
 Store (app.js) ── save()/load() ──►  localStorage["walletRescue.v1"]  (one JSON object, wrapped in try/catch)
        │
        ▼
 calculations (pure functions, recomputed on every change)
   monthStats() → pace() → jarState()
   savingStatus()   debtTotals()   moneyScore() → currentTier()   monthlyAnalysis()
        │
        ▼
 renderers (one per view) → HTML + inline SVG → CSS animations
```

**Data model:** one JSON object holding these lists and values.

| Key | Shape | Used for |
|-----|-------|----------|
| `entries` | `{ id, date, category, amount, tag?, title? }` | daily spending (Food `tag`: self / others, Shopping `title`) |
| `incomes` | `{ id, date, amount, note }` | monthly income |
| `savings` | `{ id, date, amount }` (+ deposit / − withdrawal) | saving pot balance and pace |
| `goal`, `goalName`, `goalDate` | number, text, date | saving goal |
| `currency` | ISO 4217 code, e.g. `HKD` | display formatting only |
| `onboarded` | boolean | whether first-run setup was finished or skipped |
| `debts` | `{ id, kind: owedToMe \| iOwe, name, amount, date, due, repayments[] }` | debts tab, jar, score |

Nothing is stored twice. Totals, balances, score and tier are recalculated from these lists, so they can't drift out of sync. Every change calls `renderAll()`, which redraws each view from the current state.

## Live demo

Try it here: <https://wallet-rescue-aastha.netlify.app/>

## How to run

**Option A: open directly.** Double-click `index.html`. It works in any modern browser.

**Option B: local server** (recommended, closer to how it runs on Netlify):

```bash
python -m http.server 5173
# then open http://localhost:5173
```

**Deploy your own copy to Netlify:** drag the project folder onto <https://app.netlify.com/drop>, or connect the GitHub repo with no build command and publish directory `.` (the project root).

The app loads demo data on the first visit. Use **Clear demo data** at the bottom of any page to start fresh.

## Limitations

- Data lives in this browser's localStorage. There's no account or automatic sync, so I need to **Export backup** myself to protect against clearing browser data.
- One currency at a time. Changing currency changes the symbol only. Amounts aren't converted, and there are no live exchange rates.
- Pace and the jar use the **current calendar month** only. Money left from previous months isn't carried forward.
- The budget is simple: income minus savings, spread evenly over the month. Recurring bills and irregular income aren't modelled yet.
- Score weights and tier thresholds are hand-tuned rules, not validated financial advice.
- Demo data is generated relative to today's date, so the demo numbers change from day to day.
- Not a licensed financial tool. It's for awareness and habit-building only.

## Feasibility and costs

| Item | Cost | Notes |
|------|------|-------|
| Hosting | **$0** | Static files on Netlify's free tier (GitHub Pages or any static host also works) |
| Backend / database | **$0** | None. Data stays in the user's browser |
| APIs / AI calls | **$0** | None. All analysis is rule-based JavaScript, so there are no API keys and no per-user cost |
| Domain (optional) | ~US$10–15/year | Only if a custom domain is wanted |
| Maintenance | Low | Three files, no dependencies, no build step |

**Scaling:** each new user costs nothing, because all computation runs on their own device.

**Privacy:** financial data never leaves the device. Nothing to leak, and no accounts to secure.

**Risks and mitigations**
- *Data loss if browser storage is cleared:* mitigated with **Export / Import backup**. The next step is optional cloud sync with login.
- *Rules may not fit every user* (irregular income, bills): the next step is letting users set their own monthly budget and fixed costs.
- *Users may stop tracking:* no streaks or penalties by design, plus a daily question to invite them back.

## Built during the event

Everything in this repository was built during the hackathon, starting from an empty folder (online build period from 19 Nov 2026). That includes the data layer, daily entry slots, monthly slots, spending pace, saving pot, spending jar, debts, money score, monthly analysis, tiers, "Can I afford this?", the left-today counter, multi-currency support, backup export and import, WhatsApp reminders, milestones, first-run setup, animations, demo data and this README.

**Pre-existing components:** none in code. The only external resources are the **Google Fonts** *Silkscreen* and *Nunito*, loaded by link. There are no libraries, frameworks or templates. All SVG artwork (pot, jar, mascot) was drawn in code for this project.

**Demo data** is synthetic, generated by a seeded random function. It contains no real people or transactions.

## AI tools used

- **Claude Code (Anthropic):** helped with the app's JavaScript logic and debugging. I wrote the formulas, the feature list, the UI direction, the testing and this documentation. **The app makes no AI or API calls** and contains no API keys.
