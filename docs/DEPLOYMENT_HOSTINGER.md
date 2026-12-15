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
| Paystack account with API keys | https://dashboard.paystack.com → Settings → API Keys & Webhooks |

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
   - Node version: **22.x** (or 20.x)
   - Entry file: **server.js**
   - Leave the build command empty (or `npm install`).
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
| `PAYSTACK_SECRET_KEY` | `sk_test_…` first, `sk_live_…` after testing |
| `PAYSTACK_PUBLIC_KEY` | `pk_test_…` / `pk_live_…` |
| `CRON_TOKEN` | another long random string |

5. Click **Deploy**. Hostinger installs the dependencies and starts `server.js`.

The app will not finish starting until the database tables exist, which is the next step.

## 5. Create the tables and import the content (one time)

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

## 7. Configure Paystack

1. In the Paystack dashboard, go to **Settings → API Keys & Webhooks**:
   - **Test/Live Webhook URL:** `https://peajegconsults.com/webhooks/paystack`
   - **Callback URL:** `https://peajegconsults.com/payments/callback`
2. The keys belong in the environment variables (step 4) and nowhere else. **Admin → Settings → Payments** shows whether they are detected.
3. Create a plan under **Admin → Commerce → Plans**. For automatic recurring card billing, also create the matching plan in Paystack (Products → Plans) and paste its `PLN_…` code into the plan. Without a code, customers pay each period through an emailed renewal link.
4. Run a test purchase with Paystack's test card. Confirm that:
   - the payment shows as **success** under Admin → Payments;
   - the subscription is **active**;
   - the Webhook log shows a valid-signature event.
5. Switch to live keys and restart the app.

Payments are only marked successful after the server verifies them with Paystack. The browser redirect alone never activates anything.

## 8. Email

- **Admin → Settings → Email → Send a test email**. If it fails, re-check the SMTP_* variables. **Admin → Notifications → Email log** shows the exact error.
- Set **Staff notification recipients** (comma-separated) to choose who receives new-enquiry and payment alerts.
- Edit the wording of each email under **Admin → Email templates**.

## 9. Scheduled jobs (cron)

The app runs its scheduled jobs every 10 minutes while it is running: expiring subscriptions, renewal reminders and email retries. Because a hosting platform may restart or idle an app, also add a cron job as a backup:

hPanel → **Advanced → Cron Jobs** → *Custom*, every hour:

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
| Paystack checkout says "not configured" | `PAYSTACK_SECRET_KEY` is missing. Restart after adding it. |
| Payment stuck as pending | Open it in Admin → Payments → **Verify with Paystack**. Check the webhook URL in the Paystack dashboard. |
| Locked out of admin | Wait 15 minutes, or run `node scripts/create-admin.js --email … --password …` over SSH to reset. |

## Deploying on a VPS instead

Install Node 22 and MySQL 8, clone the repo, create `.env` from `.env.example`, then run:

```bash
npm ci && npm run setup
```

Run `node server.js` under a process manager such as pm2 or systemd, behind Nginx with HTTPS (Let's Encrypt), proxying to `PORT`. Add the cron line from step 9.
