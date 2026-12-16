# Trick

Trick is a play bank. Every user gets an account and a daily **Uitkering**. They pay
each other, save in vaults, play blackjack, slots and roulette, and **book their own
transactions**: purchases, salaries and subscriptions from well-known brands, incoming
or outgoing, and they can set their own balance. The admins run the bank from an
**admin dashboard (CMS)**: they manage users, book transactions onto anyone's account,
answer **support tickets**, publish news, and send notifications and newsletters.

> Trick money is play money. It can't be bought, deposited or cashed out, and Trick
> is not a real bank. The app says this in one footer line, on the sign-in page, in
> the FAQ and with the "Specimen" mark on the card. Keep those: users can make any
> statement they like with real brand logos, so without them a screenshot could pass
> for a real bank statement.

**Domain:** `trick.wtf`, with the demo on `demo.trick.wtf`.

## Two sites from one codebase

| Site | Build | What it is |
| --- | --- | --- |
| **Main**: `trick.wtf` | `dist/` | Real accounts in the database, landing page, admin dashboard, support, news |
| **Demo**: `demo.trick.wtf` | `dist-demo/` | A sandbox with sample data that lives only in the visitor's browser. It has no sign-up, no admin area, and never touches the bank's API or database |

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

## Hosting on your own server (VPS)

One `npm start` process serves the site, the API and the database. Requests for
`demo.*` get the demo build, and the bank API answers them with 404.

1. Install Node.js 22.13 or newer and git, then:
   ```bash
   git clone https://github.com/BeatsByTrobi/Banking.git /opt/trick
   cd /opt/trick && npm ci && npm run build
   ```
2. Run it as a service, for example with systemd in `/etc/systemd/system/trick.service`:
   ```ini
   [Unit]
   Description=Trick
   After=network.target

   [Service]
   WorkingDirectory=/opt/trick
   ExecStart=/usr/bin/node server/index.mjs
   Environment=PORT=3000
   Environment=TRICK_ADMIN_EMAIL=you@example.com
   Environment=TRICK_ADMIN_PASSWORD=a-long-password-of-your-own
   Restart=always
   User=trick

   [Install]
   WantedBy=multi-user.target
   ```
   Then `sudo systemctl enable --now trick`. The `trick` user must own `/opt/trick/data`.
3. Point the DNS A records of `trick.wtf` and `demo.trick.wtf` at the server, and put
   a reverse proxy with HTTPS in front. With Caddy that is the whole `Caddyfile`:
   ```
   trick.wtf, demo.trick.wtf {
       reverse_proxy localhost:3000
   }
   ```
4. To update: `git pull && npm ci && npm run build && sudo systemctl restart trick`.
   The database is left alone.

### First run and admin access

The first start creates an admin account and prints its credentials in the terminal
(`journalctl -u trick`). To choose them up front, set `TRICK_ADMIN_EMAIL` and
`TRICK_ADMIN_PASSWORD`; they are only used while no admin exists. To reset a password
later: `npm run admin:password -- admin@trick.wtf "a new long password"`.

## Data and security

All data lives in a **SQLite database** on disk, `data/trick.db` (or set `TRICK_DB`),
so accounts, balances and transactions survive restarts and updates. If an older
`data/groat.db` exists and `data/trick.db` does not, that file is used. The server
queries the database with prepared statements only and writes in WAL mode. The older
`GROAT_*` and `LARP_*` variable names still work.

| What | How it's stored |
| --- | --- |
| **Passwords and passcodes** | scrypt over *server secret + password*, with a per-user salt. Without the server secret, even a stolen database can't be brute-forced offline |
| **Email addresses** | Never stored. An HMAC-SHA256 "blind index" (keyed with the server secret) finds the account at login, and admins only see a masked hint like `s•••@example.com` |
| **Session tokens** | Stored as SHA-256 hashes |
| Everything else | Stored as-is: names, balances, transactions, news, tickets |

- **The server secret** is `TRICK_SECRET`, or `data/secret.key`, which is generated
  on first run. **Back up the whole `data/` folder: the database and the secret
  belong together. Without the secret nobody can log in.** Both files are created
  readable by the server only (mode 600). A copy taken while the server runs can be
  made safely with `sqlite3 data/trick.db ".backup backup.db"`.
- **Several windows.** Every save names the revision it started from. A window that
  saves over a newer revision is refused and loads the latest state instead, and
  windows in the same browser follow each other right away. A save that replaces a
  bank of another state version keeps the old one in the `bank_backups` table.
- **Logins** are rate-limited per account, and every admin action is written to an
  audit log.
- **Old data:** a `data/db.json` from the first version is imported automatically on
  first start, with emails hashed. Saved banks and landing texts from before the
  rename to Trick are updated on load.

## Features

- **Starting balance.** €1,000 by default (admin setting). New users get one euro
  account and a card.
- **Uitkering.** €100 a day by default (admin setting). Missed days are back-paid,
  up to 7.
- **Your own transactions.** Under **Transactions › New transaction** (or **Add** on
  the home screen) users book a purchase, subscription, salary or refund from one of
  about 90 brands or any custom name, incoming or outgoing, with category, description,
  date (backdating allowed), status and card. **Set your balance** books the difference
  to any amount as one transaction. Transactions a user made themselves can be deleted
  again, which reverses the balance.
- **Casino.**
  - Blackjack pays 3:2 and the dealer stands on 17.
  - Slots return about 96%.
  - Roulette is European.
- **Analytics.** Circle diagrams for where money went, where it came from, in versus
  out, and the monthly budget.
- **Support.** Users open tickets by topic and chat with the bank. Admins answer
  from **Admin › Support**, and users get a notification for every reply.

## Admin dashboard

| Section | What admins can do |
| --- | --- |
| Overview | Users, activity, money in circulation, casino result, open tickets, audit log |
| Players | Balances, transactions. Pay or charge, message, suspend, reset passcode, delete |
| Transactions | The same transaction form users have, for one, some or all users, plus a notify switch. See what was booked, and cancel one the user's app hasn't picked up yet |
| Support | Ticket inbox with an unread badge. Reply, reply and close, reopen |
| News | Drafts, publish, pin, notify everyone on publish |
| Notifications | To all users or specific users, with read counts |
| Newsletters | Letters to all users, with a live preview |
| Landing page | Headline, introduction, buttons, features, FAQ |
| Settings | Uitkering, starting balance, casino and sign-ups switches, demo link, announcement banner, admin password |

### How admin transactions reach a user

Each user's bank is saved in the database as one state per user, written by their own
app. Admins don't edit it directly: **Admin › Transactions** queues one entry per user
(the `grants` table) with the amount and how it should look on the statement. The
user's app picks it up on its next sync (every 20 seconds while open, and on load),
adds it to the history in date order, changes the balance and saves. Declined
transactions are booked in the history without moving money. Delivered entries are
kept, so the admin page shows what was booked.

Brand logos are the CC0 glyphs from [simple-icons](https://simpleicons.org); brands
it doesn't carry get a monogram in their brand colour. Add or change brands in
`src/lib/brands.ts`. The names and logos are trademarks of their owners.

## Project layout

```
server/      SQLite database + security (db.mjs), API (api.mjs), dev-server plugin,
             production server, admin password CLI
src/
  admin/       admin dashboard: overview, players, transactions, support, CMS, settings
  auth/        sign-in, route guard, lock screen
  store/       site settings, per-user bank, server sync
  lib/         API client, brands, casino rules, formatting
  components/  layout, charts (donut, ring), card, transaction form, UI
  pages/       Landing, Home, Payments, Transactions, Cards, Casino, Support, …
  edition.ts   main vs demo build switch
```

React 19, TypeScript, Vite and React Router. The server is plain Node.js with no
runtime dependencies. The design follows the
[unslop](https://github.com/heydamir/unslop) skill by Damir Sokolovsky
([@heydamir](https://x.com/heydamir)) (CC BY 4.0).

## Disclaimer

Trick is a play bank for entertainment. It is not a financial product or gambling
service, and no real money is involved at any point. Brand names and logos belong to
their owners; no real company is involved in any transaction in Trick.
