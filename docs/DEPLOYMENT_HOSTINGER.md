# Deploying PEAJEG CMS to Hostinger (hPanel)

This guide assumes no server experience. It uses Hostinger's managed **Node.js Web App** hosting, which is available on the **Business** and **Cloud** web hosting plans. Single and Premium plans cannot run Node.js apps; on a VPS you would deploy like on any Linux server (see the end of this guide).

> hPanel is updated regularly, so button labels may differ slightly from the ones below. Hostinger's own guides:
> - Node.js overview: https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/
> - Node.js docs: https://docs.hostinger.com/node.js/overview
> - Express apps: https://docs.hostinger.com/node.js/overview-1/express

---

## 1. What you need

| Item | Where to get it |
|---|---|
| Hostinger Business or Cloud plan with the domain `peajegconsults.com` | hPanel |
| A MySQL database | hPanel → Databases → MySQL Databases |
| The code | This GitHub repository (recommended) or a ZIP of it |
| An email mailbox for sending (e.g. `info@peajegconsults.com`) | hPanel → Emails |

App settings at a glance:

| Setting | Value |
|---|---|
| Framework / app type | **Express** |
| Node.js version | **20 or 22** (18.18+ works) |
| Entry file | **`server.js`** |
| Install command | `npm install` (default) |
| Build command | *none needed*: the CSS is pre-compiled and committed |
| Start command | `npm start` (runs `node server.js`) |

## 2. Back up the current static website

Before replacing the live site, download a copy of the current files (hPanel → File Manager → `public_html` → select all → **Compress** → download the ZIP). Every piece of content is already imported into the CMS, but keep the backup anyway.

## 3. Create the MySQL database

1. hPanel → **Databases → MySQL Databases**.
2. Create a database (e.g. `u123456789_peajeg`), a user (e.g. `u123456789_cms`) and a **strong password**.
3. Note the **database name, user, password and host**. The host is usually `localhost`; hPanel shows it on that page.

## 4. Create the Node.js app

1. hPanel → **Websites → Add Website → Node.js Apps** (or, on an existing site, **Node.js** in the left menu).
2. Choose **Import Git repository** and connect GitHub, then pick this repository and the branch to deploy. Alternatively, choose **Upload your website files** and upload a ZIP of the project. Leave `node_modules` out of the ZIP.
3. On the build settings screen, enter:
   - Framework: **Express**
   - Node version: **22.x** (required: some dependencies need Node 22; 18.x and 20.x will not start)
   - Entry file: **server.js**
   - Build command: leave empty, or keep `npm run build:css` (it uses the precompiled CSS when Tailwind is not installed).
4. Open **Environment variables** and add the values below, copied from `.env.example`. Do **not** upload a `.env` file containing real secrets.

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `APP_URL` | `https://peajegconsults.com` |
| `TRUST_PROXY` | `1` |
| `SECURE_COOKIES` | `true` |
| `SESSION_SECRET` | a long random string, 48+ characters. To make one, run `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` on any computer, or use a password manager. |
| `DB_HOST` | `localhost` (or the host shown in hPanel) |
| `DB_PORT` | `3306` |
| `DB_NAME` / `DB_USER` / `DB_PASSWORD` | from step 3 |
| `MAIL_TRANSPORT` | `smtp` |
| `SMTP_HOST` | `smtp.hostinger.com` |
| `SMTP_PORT` | `465` |
| `SMTP_SECURE` | `true` |
| `SMTP_USER` | `info@peajegconsults.com` |
| `SMTP_PASSWORD` | that mailbox's password |
| `MAIL_FROM` | `PEAJEG Consults <info@peajegconsults.com>` |
| `CRON_TOKEN` | another long random string |

5. Click **Deploy**. Hostinger installs the dependencies and starts `server.js`.

The app will not finish starting until the database tables exist, which is the next step.

## 5. Create the tables and import the content (one time)

**Automatic (no SSH needed).** With `AUTO_SETUP=true` (the default) the app creates the tables and imports the original site's content the first time it starts, and applies new migrations on later deploys. Add `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_NAME` and `INITIAL_ADMIN_PASSWORD` (10+ characters, letters and numbers) to create the first Super Administrator; this only happens while no Super Administrator exists, and never changes an existing account. Sign in at `/admin/login`, change the password under **My profile**, turn on two-factor authentication, then delete `INITIAL_ADMIN_PASSWORD` from hPanel and redeploy. **Locked out of admin?** Without SSH: set `INITIAL_ADMIN_EMAIL` to your admin email, `INITIAL_ADMIN_PASSWORD` to a new password (10+ characters, letters and numbers) and `ADMIN_PASSWORD_RESET=true`, then redeploy. The account gets that password, is unlocked and made a Super Administrator. Sign in, then delete `ADMIN_PASSWORD_RESET` and `INITIAL_ADMIN_PASSWORD` and redeploy, or the password is set again on every restart. If the database settings are wrong, the site shows "The website is not available yet" and the reason is in the app log.

The manual options below do the same thing.

Use **one** of the options below.

**Option A: SSH (recommended).** Turn SSH on under hPanel → Advanced → SSH Access, then connect:

```bash
ssh -p 65002 u123456789@your-server-ip
```

```bash
cd ~/domains/peajegconsults.com/nodejs
```

(The app folder can differ; hPanel's Node.js page shows it.)

```bash
npm run setup
```

```bash
node scripts/create-admin.js --email you@peajegconsults.com --name "Your Name"
```

The last command prints a **temporary password once**. Sign in at `https://peajegconsults.com/admin/login`, then change the password and turn on two-factor authentication under **My profile**.

If `npm` is not found over SSH, use the full path to the Node version that hPanel shows (e.g. `/opt/alt/alt-nodejs22/root/usr/bin/npm`). The app's environment variables are not loaded in an SSH shell, so either `export` the DB_* variables first or create a private `.env` file in the app folder. `.env` is git-ignored and must never be committed.

**Option B: no SSH.** Import the schema through phpMyAdmin:

1. On your own computer, with a local MySQL running, run `npm run setup`.
2. Export that database, structure and data, to a `.sql` file.
3. In hPanel → Databases → phpMyAdmin, open the production database and **Import** the file.
4. Create the admin account locally (`node scripts/create-admin.js …`) before exporting, so the account is included in the import.

Then restart the app from the Node.js page in hPanel.

## 6. Point the domain and enable SSL

- If the static site was in `public_html`, the Node.js app replaces it once the domain is attached to the app. Follow hPanel's prompt to connect the domain.
- hPanel → **Security → SSL**: make sure the free SSL certificate is active. Turn on **Force HTTPS**.

Check:
- `https://peajegconsults.com/healthz` returns `{"ok":true}`.
- The home page, `/sitemap.xml` and `/robots.txt` load.

## 7. Blog subscriptions and chat widgets

- **Blog email subscriptions** need working email (step 8). Visitors subscribe on the blog, under every article and in the footer. With double opt-in (on by default), they confirm by email first. When you publish a post, every confirmed subscriber is emailed once. Settings: **Admin → Settings → Blog subscriptions**. List and CSV export: **Admin → Blog Subscribers**.
- Hostinger mailboxes have a daily sending limit that depends on your plan. New-article emails are sent in batches (40 every 5 minutes by default) to stay within it. If your list grows large, lower the batch size or use a transactional email service (any SMTP provider works through the `SMTP_*` variables).
- **Live chat**: create an account with a chat provider (Tawk.to, Tidio, Crisp …), copy its widget code and paste it in **Admin → Scripts & Chat Widgets**. The SkillyChat widget from the old website is already there and can be switched off.

### Online payments (Paystack)

1. Create or sign in to your Paystack account and finish business verification so you can take live payments.
2. In hPanel → your Node.js app → **Environment variables**, add `PAYSTACK_SECRET_KEY` (starts with `sk_live_` or `sk_test_`) and `PAYSTACK_PUBLIC_KEY`, then restart the app. Start with the **test** keys, make a test payment with a Paystack test card, then switch to the live keys.
3. In Paystack → *Settings → API Keys & Webhooks*, set the **Webhook URL** to `https://your-domain/webhooks/paystack` (also shown in **Admin → Settings → Online payments**). The callback URL is set automatically for each payment, so you do not need to enter it.
4. `APP_URL` must be your real `https://` domain, because Paystack sends clients back to it.
5. Add fees in **Admin → Fees** and switch payments on in **Admin → Settings → Online payments**.
6. The cron job (step 9) also re-checks payments whose client never came back from Paystack.

Never put the secret key in the admin, in a page or in Git. If it leaks, roll it in the Paystack dashboard and update the environment variable.

## 8. Email

- **Admin → Settings → Email → Send a test email**. If it fails, re-check the SMTP_* variables. **Admin → Notifications → Email log** shows the exact error.
- Set **Staff notification recipients** (comma-separated) to choose who receives new-enquiry alerts.
- Edit the wording of each email under **Admin → Email templates**.

## 9. Scheduled jobs (cron)

The app runs its scheduled jobs every 5 minutes while it is running: emailing scheduled blog posts to subscribers when they go live, sending queued newsletter batches, retrying failed emails, sending consultation reminders and releasing unpaid booking holds. Because a hosting platform may restart or idle an app, also add a cron job as a backup:

hPanel → **Advanced → Cron Jobs** → *Custom*, every 15 minutes:

```bash
curl -fsS "https://peajegconsults.com/cron/run?token=YOUR_CRON_TOKEN" > /dev/null
```

The jobs are safe to run more than once.

## 10. Backups

| What | How |
|---|---|
| Database | hPanel → Files → Backups (daily on Business/Cloud), plus a monthly manual phpMyAdmin export |
| Uploaded media `storage/uploads` and private documents `storage/private` | Included in hPanel file backups. Download a copy before major updates. |
| Code | GitHub |

## 11. Updating the site

1. Push the changes to the deployed branch, or upload the new files.
2. In hPanel → Node.js → **Redeploy**.
3. If the update includes new migrations, run `npm run migrate` (over SSH) once. Migrations are versioned and never re-run.
4. Never edit `src/db/schema-v1.js` once deployed. Schema changes go in a new file in `src/db/migrations/`.

## 12. Troubleshooting

| Symptom | Fix |
|---|---|
| 503 / app not starting | hPanel → Node.js → **Logs**. Usually a missing `SESSION_SECRET` (required in production) or wrong DB_* values. |
| "Your form expired" on admin forms | Make sure `APP_URL` uses `https://`, `SECURE_COOKIES=true` and `TRUST_PROXY=1`. Clear cookies and sign in again. |
| Images upload but no thumbnails | `sharp` could not install for the server's platform. Uploads still work (originals are used). Redeploy with Node 20/22. |
| Emails show "skipped" | `SMTP_HOST` is not set. |
| New-article emails stay "waiting to send" | The app was idle. Check the cron job (step 9), or click **Send next batch now** on Admin → Blog Subscribers. |
| Chat bubble does not appear | Check the widget is **live** in Admin → Scripts & Chat Widgets and that only one chat widget is switched on. Open the site in a private window (ad blockers can hide chat widgets). |
| Locked out of admin | Wait 15 minutes, or run `node scripts/create-admin.js --email … --password …` over SSH to reset. |

## Deploying on a VPS instead

Install Node 22 and MySQL 8, clone the repo, create `.env` from `.env.example`, then run:

```bash
npm ci && npm run setup
```

Run `node server.js` under a process manager such as pm2 or systemd, behind Nginx with HTTPS (Let's Encrypt), proxying to `PORT`. Add the cron line from step 9.
