# SplitFair

[![CI](https://github.com/YousefxHazem/splitfair/actions/workflows/ci.yml/badge.svg)](https://github.com/YousefxHazem/splitfair/actions/workflows/ci.yml)

Splitting a restaurant bill is easy when everyone pays the same. It gets awkward when people ordered different things, a few of them shared a dish, and there's VAT and a service charge on top. SplitFair fixes that. Take a photo of the receipt, tap who had what, and everyone sees exactly what they owe.

Designed and built by **Yousef Hazem Abdulwahed**.

## Skills this project shows

- **Multimodal AI.** Uses the Claude API's vision to read a photo of a receipt and turn it into structured data (items, prices, VAT, service charge and total), then checks the AI's answer against the printed total.
- **Getting money right.** Stores every amount in whole fils and splits it with the largest remainder method, tested on 10,000 random bills that all came out exact.
- **Modern full stack.** React 19 and Vite 8, Node.js and Express, MongoDB with Mongoose, and REST APIs that answer in under 40 milliseconds.
- **Installable web app (PWA).** Works on phones like a native app, with a camera upload and sharing straight to WhatsApp.
- **Security.** JWT sign in, bcrypt, rate limiting, input validation and secure headers with helmet.
- **Testing.** Automated API and logic tests, plus 54 end to end browser runs on a desktop and two phone sizes.
- **DevOps.** Runs anywhere with Docker and docker compose, and GitHub Actions runs the tests and builds the Docker image on every push.
- **Easy to run.** One click start on Mac and Windows that downloads Node.js and the database by itself.

![Bill summary](docs/screenshots/summary.png)

## How it works

1. **Take a photo of the receipt.** The Claude API reads every item, the quantities, the prices, the VAT, the service charge and the total, and puts them in a table you can edit. If the lines don't add up to the printed total, SplitFair tells you.
2. **Pick who was there.** Choose a saved group, like "Friday Dinner Crew", and add or remove people for this one outing without changing the group.
3. **Tap who had what.** A dish shared by three people is split between those three only. VAT and service charge are split by how much each person ordered, not evenly.
4. **See the result.** Everyone's total, who owes whom, and who has already paid you back. Share it to WhatsApp as text or as a picture.

SplitFair doesn't move any money. The group settles up with BenefitPay or however they like.

| Reading the receipt | Sign in |
|---|---|
| ![Receipt items](docs/screenshots/items.png) | ![Sign in](docs/screenshots/login.png) |

## Getting the money right

Money is stored in whole fils, never as decimals, and split with the largest remainder method. That means the shares always add up to the bill exactly, with no fils lost or invented. I checked this with 10,000 randomly generated bills, and every one came out exact.

All 24 automated tests and all 54 end to end browser runs pass, on a computer screen and two phone sizes. Every API call except sign in answers in under 40 milliseconds. It also installs on a phone like an app.

## Built with

React 19 and Vite on the front end, Node.js and Express on the server, MongoDB with Mongoose, Chart.js for the charts, JSON Web Tokens for sign in, and the Claude API for reading receipts.

## Run it

Open the **Start Here** folder and double click **Start on Mac** or **Start on Windows**. You don't need to install anything or type any commands.

The first start needs internet and can take a minute or two. If the computer has no Node.js, a private copy is downloaded into the `runtime` folder, and the built in database is downloaded too. After that it starts in seconds and works offline. The browser opens http://localhost:5000 on its own. Keep the window open while you use it and close it to stop.

Sign in with **yousef@splitfair.bh** and **SplitFair2026**, or press the demo account button.

If your Mac says the file can't be opened, go to System Settings, then Privacy and Security, and click Open Anyway. On Windows, if you see "Windows protected your PC", click More info, then Run anyway.

To use it from a phone on the same Wi-Fi, open `http://<your computer's IP address>:5000` on the phone. There are sample receipts to try in `server/demo`.

**Seeing the AI without a key.** The three sample receipts in `server/demo` come with the reading Claude made of them, saved, so you can see exactly what the AI extracted even with no key. The demo account also starts with one finished bill made from that reading. Any other receipt can be typed in by hand.

**Reading any receipt.** To read real receipts, get a key at https://console.anthropic.com, double click **Add Claude Key** in the Start Here folder, paste it and start SplitFair again. The key is saved only in `server/.env` on your computer and is never uploaded.

### With Docker

If you have Docker, run this in the project folder:

```bash
docker compose up --build
```

Then open http://localhost:5000. Sign in with **yousef@splitfair.bh** and **SplitFair2026**. Your data is kept in a Docker volume between runs. To use the AI, put your key in a `.env` file next to `docker-compose.yml` (for example `ANTHROPIC_API_KEY=...`). The file is never uploaded.

## For developers

```bash
cd server && npm install && npm test          # 24 tests
cd client && npm install && npm run build     # rebuild the website after changes
```

To use your own MongoDB, copy `server/.env.example` to `server/.env`, set `MONGODB_URI` and a long random `JWT_SECRET`, then run `npm start` in `server`.

```
server/src/models     User, Group, GroupMember, Bill, Item, Assignment
server/src/routes     REST API: auth, receipts, groups, bills
server/src/services   receipt reader (Claude API), split engine, demo receipts
client/src/pages      Login, Home, New bill (4 steps), Bill summary, Bills, Groups
```

## Licence

MIT, see [LICENSE](LICENSE).
