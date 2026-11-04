# Lumo: a demo bank (UI/UX showcase)

A login-protected banking dashboard built purely to **demonstrate how a modern
neobank app looks and feels**. Lumo is a fictional bank. It holds no real money,
connects to no bank and makes no payments. Every balance, card, contact, merchant
and asset is made up.

> ⚠️ Never enter real banking credentials. The only login that works is the demo
> account below, and nothing you type ever leaves your browser.

## Demo login

| Field    | Value              |
| -------- | ------------------ |
| Email    | `demo@example.com` |
| Passcode | `1234`             |

On the login screen, the **Use demo** button fills these in for you.

## Features

- **Login and session protection.** An email step is followed by a 4-digit passcode
  keypad. All app routes are guarded and redirect to `/login`. After 5 wrong attempts
  the passcode is blocked for 30 s. The app auto-locks after inactivity (you can
  change the timeout) and has a lock screen and a log-out option.
- **Home.** Shows a gradient balance hero with an account switcher (EUR / USD / GBP)
  and quick actions (Add money, Exchange, Send, Details). It also lists recent
  transactions grouped by day, total wealth, money requests, cards, savings vaults
  and this month's spending.
- **Transactions.** Search plus filters by account, category and direction. Each
  transaction opens a detail sheet.
- **Payments.** Favourites, contacts, send and request flows (amount → review →
  success), open requests, scheduled payments and adding a new contact.
- **Cards.** Physical and virtual cards. You can freeze or unfreeze a card. Revealing
  the card number needs the passcode, and the number hides again after 30 s. You can
  also set a monthly spending limit, change security toggles, and create or
  terminate virtual cards.
- **Analytics.** Monthly spending bars (click a bar to pick a month), a category
  donut with a legend, a budget tracker and a breakdown table.
- **Invest.** A portfolio chart with a 1W–1Y range and a hover crosshair. You can buy
  and sell fictional stocks and crypto with demo money.
- **Profile.** Dark, light or auto theme, hiding balances, auto-lock, notification
  toggles, resetting the demo data and logging out.
- Responsive layout: a sidebar on desktop, and a bottom tab bar with bottom-sheet
  modals on mobile.

All changes, such as payments, exchanges and trades, update balances and history
right away. They are saved in `localStorage`, so the demo survives a reload. To start
over, use **Profile → Reset demo data**.

## Tech

React 19, TypeScript, Vite and React Router (hash routing, so it works on any static
host), plus `lucide-react` icons. The charts are hand-built SVG. There is no backend.

## Run it

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # static site in dist/
npm run preview   # serve the production build
```

`dist/` can be deployed to any static host (GitHub Pages, Netlify, Vercel…).

## Project layout

```
src/
  auth/        demo-only auth context, route guard, lock screen
  store/       bank state (actions + persistence), user preferences
  data/        types and the deterministic demo data generator
  components/  layout, charts, card visual, flows (modals), shared UI
  pages/       Login, Home, Transactions, Payments, Cards, Analytics, Invest, Profile
  styles.css   design tokens (light/dark) and all styling
```

## Disclaimer

This project is for design and educational purposes only. It is not a financial
product and is not affiliated with, endorsed by or modelled on the branding of any
real bank or fintech company.
