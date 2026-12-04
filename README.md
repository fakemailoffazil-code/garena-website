# Garena Resubscribe — Full Railway Deploy Guide

## What's inside this zip

```
app.py              ← Flask API + website backend
bot.py              ← Telegram bot (aiogram 3.x)
requirements.txt    ← Python dependencies
Procfile            ← Railway start command
runtime.txt         ← Python version
.env.example        ← All environment variables (copy & fill)
public/
  qr_50.jpg         ← QR code for ₹50 (1 credit)
  qr_100.jpg        ← QR code for ₹100 (3 credits)
frontend/           ← React source (Vite + Tailwind)
  src/              ← All pages, components, API lib
  package.json
  vite.config.ts
  ...
```

---

## STEP 1 — Build the React frontend FIRST (on your computer)

You need Node.js installed. Run once before uploading:

```bash
cd frontend
npm install
npm run build
```

This creates a `dist/` folder next to `app.py`. Flask serves from there.

> If you don't have Node.js: Download from https://nodejs.org (LTS version)

---

## STEP 2 — Create a Railway account

1. Go to https://railway.app — Sign up with GitHub or Google
2. Click **New Project**

---

## STEP 3 — Add PostgreSQL database

1. Inside your project click **+ Add Service**
2. Choose **Database → PostgreSQL**
3. Railway auto-creates `DATABASE_URL` — it's set automatically, you don't need to copy it

---

## STEP 4 — Deploy your code

**Option A — GitHub (recommended)**
1. Push this folder to a GitHub repo (private is fine)
2. In Railway click **+ Add Service → GitHub Repo**
3. Select your repo → Railway auto-deploys

**Option B — Railway CLI**
```bash
npm install -g @railway/cli
railway login
railway init
railway up
```

---

## STEP 5 — Set Environment Variables

In Railway → your service → **Variables** tab, click **+ Add Variable** for each:

| Variable | Value | Notes |
|---|---|---|
| `BOT_TOKEN` | `123456789:AAFxxx...` | From @BotFather |
| `OWNER_ID` | `123456789` | Your Telegram user ID (get from @userinfobot) |
| `API_KEY` | any random string | e.g. `mysecretkey123` — same in bot and app |
| `RAILWAY_URL` | `https://yourapp.up.railway.app` | Your Railway app URL (see Deployments tab) |
| `ADMIN_PASSWORD` | `HIFZALOVESFAZIL` | For admin panel login |
| `JWT_SECRET` | any long random string | e.g. `xK9mP2qR7nL4vW8` |
| `DATABASE_URL` | *auto-set by Railway* | Do NOT touch this |
| `FORCE_CHANNEL` | `your_channel` | Optional — without @ |
| `FORCE_GROUP` | `your_group` | Optional — without @ |
| `LOG_CHANNEL_ID` | `-100xxxxxxxxx` | Optional |

---

## STEP 6 — Get your RAILWAY_URL

1. Railway → Deployments tab → click **Generate Domain**
2. Copy the URL like `https://garena-xyz.up.railway.app`
3. Paste it as `RAILWAY_URL` in Variables
4. **Also set it in bot.py env** (same value)

---

## STEP 7 — Start the Telegram bot

The `Procfile` starts Flask only. Run the bot separately:

**Option A — Add a second service on Railway**
1. In your project click **+ Add Service → GitHub Repo** (same repo)
2. In that service's Settings → **Start Command**: `python bot.py`
3. Set all the same env variables on this service too

**Option B — Run bot locally**
```bash
pip install -r requirements.txt
export BOT_TOKEN=xxx OWNER_ID=xxx API_KEY=xxx RAILWAY_URL=https://... ADMIN_PASSWORD=HIFZALOVESFAZIL
python bot.py
```

---

## STEP 8 — Verify everything works

1. Open `https://yourapp.up.railway.app` → website loads
2. Register an account → login
3. Go to Buy Credits → scan QR → submit UTR
4. In Telegram you get a notification with UTR details
5. Reply `/approve UTRXXX` → credits appear on website

---

## Admin Panel

- URL: `https://yourapp.up.railway.app/admin`
- Password: `HIFZALOVESFAZIL` (or whatever you set in ADMIN_PASSWORD)
- Features: stats dashboard, ban/unban users, add credits, approve/reject UTRs

---

## Bot Commands (owner only)

```
/approve UTR123456789     ← Approve a payment, adds credits to user
/reject  UTR123456789     ← Reject a payment
/addcredits username 5    ← Manually add 5 credits to a website user
```

---

## Troubleshooting

**Website shows 500 error**
→ Check Railway logs → usually DATABASE_URL not set or wrong

**Bot not responding**
→ Check BOT_TOKEN and OWNER_ID are correct

**QR images not loading**
→ Make sure `public/qr_50.jpg` and `public/qr_100.jpg` are in the uploaded files

**Credits not added after approve**
→ Check ADMIN_PASSWORD matches between bot and app env vars

**"Build failed" on Railway**
→ Make sure you built the frontend first (`cd frontend && npm install && npm run build`)
→ The `dist/` folder must exist before deploying
