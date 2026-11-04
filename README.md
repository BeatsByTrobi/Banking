# Lumo, the Larp Bank

A banking app for **live-action roleplay**. Every character gets an account,
collects a daily **Uitkering**, plays blackjack, slots and roulette, and invests in
**real stocks at live prices**, all with in-game money. The organisers run the bank
from an **admin dashboard (CMS)**: they manage players, publish news, send
notifications and newsletters, and edit the public landing page.

> ⚠️ Larp Bank money only exists in the game. It can't be bought, deposited or
> cashed out, and Lumo is not a real bank. Never enter real banking details or a
> real PIN.

## Run it

```bash
npm install
npm run dev                  # http://localhost:5173 (app, API and live prices)
npm run build && npm start   # production server on PORT (default 3000)
```

The first time the server starts, it creates an admin account and prints the
credentials in the terminal:

```
┌──────────────────────────────────────────────────────────┐
│ Larp Bank admin account created                          │
│ Email:    admin@larp.bank                                │
│ Password: …                                              │
└──────────────────────────────────────────────────────────┘
```

- To choose the credentials up front, set `LARP_ADMIN_EMAIL` and
  `LARP_ADMIN_PASSWORD` before the first start.
- To reset a password later: `npm run admin:password -- admin@larp.bank "a new long password"`.
- Data is stored in `data/db.json` (git-ignored). Set `LARP_DB` to store it
  elsewhere. Back this file up: it holds every account.

## Where things are

| URL | What |
| --- | --- |
| `/#/welcome` | Public landing page, with content from the CMS, the live market graph and the latest news |
| `/#/signup`, `/#/login` | Players create an account (name, email, 4-digit passcode) or log in |
| `/#/` | The player's app: Home, Payments, Cards, Casino, Markets, News, Inbox, Analytics, Profile |
| `/#/admin` | Admin dashboard (sign in at `/#/admin/login`) |

## The game

- **Starting balance.** New players get one euro account, €1,000 by default
  (admins can change it), and a debit card. There is no sample data.
- **Uitkering.** A daily payout, €100 by default and set by admins. It's paid on the
  first visit after midnight, and missed days are back-paid up to 7 days.
- **Casino.**
  - Blackjack pays 3:2, the dealer stands on 17, and you can double down.
  - Slots return about 96%.
  - Roulette is European (single zero).
  - Randomness comes from `crypto.getRandomValues`. Stakes leave the balance when a
    round starts.
- **Markets.** Real stocks and ETFs, with quotes every 15 seconds, live EUR exchange
  rates, charts from 1D to 5Y, and fractional shares.
- **Live market graph.** Shows the S&P 500, Nasdaq, AEX or Euro Stoxx 50 today,
  redrawn every 15 seconds. It's on Markets, Home, the landing page and the admin
  overview.
- **No top-ups.** Money comes only from the Uitkering, winnings and the bank's admins.

## Admin dashboard (CMS)

| Section | What admins can do |
| --- | --- |
| **Overview** | Players, active players, money in circulation, casino result, the live market graph, newest players and an admin audit log |
| **Players** | Search, see each balance, holdings and recent transactions. **Pay or charge** a player with a reason they see, message them directly, suspend or reactivate, reset a passcode, delete |
| **News** | Write, save as draft, publish, pin and delete articles. Optionally notify every player on publish. News shows on the dashboard, `/news` and the landing page |
| **Notifications** | Send to **all players** or **specific players**, with an optional link. See read counts |
| **Newsletters** | Write longer letters to **all players**, with a live preview. They land in each inbox and ring the bell |
| **Landing page** | Edit the headline, introduction, buttons, features (icon, reorder) and FAQ |
| **Settings** | Uitkering amount, starting balance, open or close the casino, markets and sign-ups, a site-wide announcement banner, and your admin password |

Players see notifications in the bell and in **Inbox**, with newsletters in their
own tab. The app checks for new messages every 20 seconds and whenever the tab gets
focus.

## How it fits together

- `server/api.mjs` is the Larp Bank API: accounts, sessions, CMS content,
  notifications, newsletters and balance adjustments ("grants"). Player passcodes and
  admin passwords are hashed with scrypt, logins are rate-limited, and every admin
  action is audited.
- Each player's bank lives on the server. Their own app is the only writer; admins
  never edit it directly. A grant is queued and the player's app books it as a
  transaction on its next sync, and it can never be paid twice.
- `server/market-proxy.mjs` forwards three read-only Yahoo Finance endpoints, which
  is why live prices need the server.
- The **demo account** (`demo@example.com` / `1234`) is a local sandbox with sample
  data. It never touches the server, so it doesn't receive messages from the bank.

```
server/      API + JSON database, market proxy, production server, admin CLI
src/
  admin/       admin dashboard (overview, players, CMS for news, notifications,
               newsletters, landing page, settings)
  auth/        player/admin sign-in, route guard, lock screen
  store/       site settings, per-player bank state, server sync, live market feed
  lib/         API client, formatting, casino rules, market data
  components/  layout, live market graph, charts, card, shared UI
  pages/       Landing, Home, Payments, Cards, Casino, Markets, News, Inbox, …
```

## Tech

React 19, TypeScript, Vite, React Router and `lucide-react`, with hand-built SVG
charts. The server is plain Node.js with no runtime dependencies. The design follows
the [unslop](https://github.com/heydamir/unslop) skill by Damir Sokolovsky
([@heydamir](https://x.com/heydamir)) (CC BY 4.0).

## Disclaimer

For entertainment and roleplay only. It is not a financial product, gambling service
or investment advice. No real money is involved at any point. Market data comes from
Yahoo Finance, may be delayed, and is used for a non-commercial game.
