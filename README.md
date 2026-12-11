# Groat, the Larp Bank

*groat (n.): a medieval silver coin worth four pence.*

Groat is a banking app for **live-action roleplay**. Every character gets an account
and collects a daily **Uitkering**. They pay each other, save in vaults and play
blackjack, slots and roulette, all with in-game money. The organisers run the bank
from an **admin dashboard (CMS)**: they manage players, **book transactions from
well-known brands** straight onto a character's account, answer **support tickets**,
publish news, and send notifications and newsletters.

> ⚠️ Groat money only exists in the game. It can't be bought, deposited or cashed
> out, and Groat is not a real bank. Never enter real banking details or a real PIN.

**Domain:** `groat.wtf` and `stiver.wtf` were unregistered when they were checked
(RDAP returned 404 on 4 November 2026). Register the one you want soon; availability
and premium pricing can change.

## Two sites from one codebase

| Site | Build | What it is |
| --- | --- | --- |
| **Main**: `groat.wtf` | `dist/` | Real accounts in the database, landing page, admin dashboard, support, news |
| **Demo**: `demo.groat.wtf` | `dist-demo/` | A sandbox with sample data that lives only in the visitor's browser. It has no sign-up, no admin area, and never touches the bank's API or database |

The main landing page's **Try the demo** button links to the demo site. Set the
address with `VITE_DEMO_URL` in `.env`, or under **Admin › Settings › Demo**.

## Run it

Requires **Node.js 22.13 or newer**, for the built-in SQLite.

```bash
npm install
npm run dev          # main site  → http://localhost:5173
npm run dev:demo     # demo site  → http://localhost:5174
npm run build        # builds dist/ and dist-demo/
npm start            # main site (and demo.* hostnames) on PORT, default 3000
npm run start:demo   # demo only, no API, no database
```

**GitHub Pages:** every push to `main` publishes the demo to GitHub Pages through
`.github/workflows/pages.yml`. In the repository go to Settings › Pages and set
**Source: GitHub Actions** once. Pages only serves static files, so the main site
(accounts, admin, database) needs a Node host.

**Hosting both:** point `groat.wtf` and `demo.groat.wtf` at one `npm start` process.
Requests for `demo.*` get the demo build, and the bank API answers them with 404. Or
run `npm run start:demo` as a separate service for the demo subdomain; that process
never loads the API or opens the database.

### First run and admin access

The first start creates an admin account and prints its credentials in the terminal.
To choose them up front, set `GROAT_ADMIN_EMAIL` and `GROAT_ADMIN_PASSWORD`. To reset
a password later: `npm run admin:password -- admin@groat.wtf "a new long password"`.

## Data and security

All data lives in a **SQLite database** (`data/groat.db`, or set `GROAT_DB`). The
server queries it with prepared statements only and writes in WAL mode.

| What | How it's stored |
| --- | --- |
| **Passwords and passcodes** | scrypt over *server secret + password*, with a per-user salt. Without the server secret, even a stolen database can't be brute-forced offline |
| **Email addresses** | Never stored. An HMAC-SHA256 "blind index" (keyed with the server secret) finds the account at login, and admins only see a masked hint like `s•••@example.com` |
| **Session tokens** | Stored as SHA-256 hashes |
| Everything else | Stored as-is: names, balances, transactions, news, tickets |

- **The server secret** is `GROAT_SECRET`, or `data/secret.key`, which is generated
  on first run. **Back it up together with the database: without it nobody can log
  in.** Both files are created readable by the server only (mode 600).
- **Logins** are rate-limited per account, and every admin action is written to an
  audit log.
- **Old data:** a `data/db.json` from the previous version is imported automatically
  on first start, with emails hashed. Passwords are upgraded on each user's next
  login.

## The game

- **Starting balance.** €1,000 by default (admin setting). New players get one euro
  account and a card.
- **Uitkering.** €100 a day by default (admin setting). Missed days are back-paid,
  up to 7.
- **Casino.**
  - Blackjack pays 3:2 and the dealer stands on 17.
  - Slots return about 96%.
  - Roulette is European.
- **Transactions from the bank.** Admins book purchases, subscriptions, salaries and
  refunds from brands like Apple, Netflix, Spotify, Albert Heijn or KLM (about 90 to
  pick from, or any custom name) onto one player, a few, or everyone. They show up
  with the brand's logo and change the balance.
- **Analytics.** Circle diagrams for where money went, where it came from, in versus
  out, and the monthly budget.
- **Support.** Players open tickets by topic and chat with the bank. Admins answer
  from **Admin › Support**, and players get a notification for every reply.

## Admin dashboard

| Section | What admins can do |
| --- | --- |
| Overview | Players, activity, money in circulation, casino result, open tickets, audit log |
| Players | Balances, transactions. Pay or charge, message, suspend, reset passcode, delete |
| Transactions | Book a transaction for one, some or all players: brand or custom merchant, incoming or outgoing, amount, category, description, date (backdating allowed), status (completed, pending, declined), paid by card, notify. See what was booked, and cancel one the player's app hasn't picked up yet |
| Support | Ticket inbox with an unread badge. Reply, reply and close, reopen |
| News | Drafts, publish, pin, notify everyone on publish |
| Notifications | To all players or specific players, with read counts |
| Newsletters | Letters to all players, with a live preview |
| Landing page | Headline, introduction, buttons, features, FAQ |
| Settings | Uitkering, starting balance, casino and sign-ups switches, demo link, announcement banner, admin password |

### How admin transactions reach a player

Each player's bank lives in their own app state, so admins don't edit it directly.
**Admin › Transactions** queues one entry per player (the `grants` table) with the
amount and how it should look on the statement. The player's app picks it up on its
next sync (every 20 seconds while open, and on load), adds it to the history in date
order and changes the balance. Declined transactions are booked in the history without
moving money. Delivered entries are kept, so the admin page shows what was booked.

Brand logos are the CC0 glyphs from [simple-icons](https://simpleicons.org); brands
it doesn't carry get a monogram in their brand colour. Add or change brands in
`src/lib/brands.ts`. The names and logos are trademarks of their owners and appear
only as in-game merchants.

## Project layout

```
server/      SQLite database + security (db.mjs), API (api.mjs), dev-server plugin,
             production server, admin password CLI
src/
  admin/       admin dashboard: overview, players, transactions, support, CMS, settings
  auth/        sign-in, route guard, lock screen
  store/       site settings, per-player bank, server sync
  lib/         API client, brands, casino rules, formatting
  components/  layout, charts (donut, ring), card, UI
  pages/       Landing, Home, Payments, Cards, Casino, Support, Analytics, …
  edition.ts   main vs demo build switch
```

React 19, TypeScript, Vite and React Router. The server is plain Node.js with no
runtime dependencies. The design follows the
[unslop](https://github.com/heydamir/unslop) skill by Damir Sokolovsky
([@heydamir](https://x.com/heydamir)) (CC BY 4.0).

## Disclaimer

For entertainment and roleplay only. It is not a financial product or gambling
service. No real money is involved at any point. Brand names and logos belong to their
owners; no real company is involved in any in-game transaction.
