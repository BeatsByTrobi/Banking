# Lumo: a pretend bank you can play

A banking app with **pretend money only**. Sign up, start with €1,000, collect a
daily **Uitkering**, play blackjack, slots and roulette, and invest in **real
stocks at live market prices**. It's built as a UI/UX showcase and for fun.
Nothing can be bought, deposited or cashed out.

> ⚠️ Lumo is not a bank and holds no real money. Accounts live only in your browser.
> Never enter real banking details or a real PIN.

## How the game works

| | |
| --- | --- |
| **Starting balance** | Every new player gets one euro account with €1,000 and a debit card. There is no sample data and no other currencies. |
| **Uitkering** | €100 is paid into your account every day, on your first visit after local midnight. Missed days are back-paid, up to 7 days. |
| **Casino** | Blackjack (pays 3:2, dealer stands on 17, double down), slots (3 reels, about 96% return), and European roulette (single zero; numbers, colours, odd/even, low/high, dozens). |
| **Markets** | Real stocks and ETFs from any exchange Yahoo Finance covers. Prices refresh every 15 seconds, and you can buy fractional shares with your euros at the live price and live exchange rate. |
| **No top-ups** | You can't add money. You earn it from the Uitkering and your winnings. |

Randomness comes from `crypto.getRandomValues`. A casino stake leaves your balance
when the round starts, so reloading mid-hand can't dodge a loss.

## Demo account

The demo account keeps all the sample data: multi-currency accounts, a transaction
history, contacts, vaults and a few real-stock positions.

| Field    | Value              |
| -------- | ------------------ |
| Email    | `demo@example.com` |
| Passcode | `1234`             |

## Run it

Live prices need the small server in this repo, because browsers can't call Yahoo
Finance directly.

```bash
npm install
npm run dev              # http://localhost:5173, with live prices
npm run build && npm start   # production server on PORT (default 3000)
```

`npm start` serves `dist/` and the market proxy from one Node process
(`server/index.mjs`), so any Node host works (Render, Railway, Fly, a VPS…). On a
purely static host the whole app still works except live prices. To use your own
proxy instead, set `VITE_MARKET_PROXY` to its URL at build time.

The proxy (`server/market-proxy.mjs`) forwards only three read-only Yahoo Finance
endpoints (quotes, charts and symbol search). It also shares identical requests
for a few seconds, so many players don't multiply upstream calls.

## Accounts and data

- Sign-up is local to the browser. Passcodes are stored as salted SHA-256 hashes,
  and balances and history live in `localStorage` under each player's own key.
- This is fine for a game, but it is not real security. Accounts don't sync between
  devices, and there's no shared leaderboard. Those would need a real backend.
- The demo account can reset its data. Regular players can delete their account
  from Profile.

## Tech

React 19, TypeScript, Vite and React Router, with `lucide-react` icons and
hand-built SVG charts. The design follows the
[unslop](https://github.com/heydamir/unslop) skill by Damir Sokolovsky
([@heydamir](https://x.com/heydamir)) (CC BY 4.0). `unslop-story/` holds the
before-and-after video of the redesign.

```
server/      market proxy + production server
src/
  auth/        local accounts, sign-up, route guard, lock screen
  store/       per-player bank state, live market feed, preferences
  lib/         formatting, casino rules, market API
  data/        types, demo data, fresh-player state
  components/  layout, charts, card, flows, shared UI
  pages/       Home, Payments, Cards, Casino, Markets, Analytics, Profile, Login
```

## Disclaimer

For entertainment and design purposes only. It is not a financial product,
gambling service or investment advice. No real money is involved at any point.
Market data comes from Yahoo Finance, may be delayed, and is used here for a
non-commercial game.
