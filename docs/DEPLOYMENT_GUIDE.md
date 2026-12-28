# Deployment Guide

The Angular frontend is built locally and committed in `public/`, so the server only has to pull, install backend dependencies and restart.

**Production branch:** `feat/universal-ticket-system`. `main` and `develop` are outdated: don't deploy them.

These steps are for an Ubuntu server with PM2, which is what `deploy.sh` expects (app in `/var/www/whatsapp-meta-bot-nodejs`, user `ubuntu`, PM2 process `whatsapp`).

## Before pushing

If you changed anything in `frontend/src/`, build it and commit the result with the source:

```bash
pnpm install --frozen-lockfile
pnpm -C frontend run build
cp -r frontend/dist/frontend/browser/* public/
git add frontend/src public
```

On Windows, `pnpm run deploy:prepare` builds, copies and stages the files for you.

Then run the tests, commit and push:

```bash
pnpm test
git commit -m "feat: describe the change"
git push origin feat/universal-ticket-system
```

Two script names are misleading:

- `pnpm run build` does nothing on purpose, so hosts that always run a build step use the files in `public/`.
- `pnpm run deploy:prepare:unix` runs `deploy.sh`, the **server** script. Don't run it on your computer.

## Deploying

```bash
cd /var/www/whatsapp-meta-bot-nodejs
./deploy.sh
```

The script:

1. Makes the `ubuntu` user the owner of the files.
2. If a tracked file was edited on the server, stashes all local changes and **deletes them** at the end, including new files that git doesn't ignore. `.env` is ignored, so it is safe. Keep other server files outside the project.
3. Pulls the production branch.
4. Builds the frontend only if its source changed and the built files were not committed.
5. Installs backend dependencies with pnpm.
6. Restarts the `whatsapp` PM2 process.

If a step fails, the script stops before the restart. Fix the problem and run it again. The exception is a failed frontend build: a second run finds nothing new to pull and skips it, so build the frontend locally, commit `public/` and deploy again.

Don't rely on building on the server: that build is not committed, so the next deployment discards it.

### Updating from a version that used npm

Older copies of `deploy.sh` run `npm ci`, which fails because the project no longer has a `package-lock.json`. Install pnpm and pull once by hand before running the script:

```bash
npm install -g pnpm@11.4.0
git fetch origin
git checkout feat/universal-ticket-system
git pull origin feat/universal-ticket-system
./deploy.sh
```

## Checking the result

```bash
curl http://localhost:<PORT>/health
pm2 logs whatsapp --lines 50
```

Then reload the CRM with Ctrl+Shift+R (Cmd+Shift+R on Mac).

## First-time setup

Requirements: Node.js 22 or later, pnpm 11, PM2 and a MongoDB database.

```bash
git clone --branch feat/universal-ticket-system https://github.com/DavidFlores79/whatsapp-meta-bot-nodejs.git
cd whatsapp-meta-bot-nodejs
pnpm install --prod --frozen-lockfile --filter whatsapp-api-bot
cp .env.example .env
nano .env                 # see "Configuration" in the README. Keep NODE_ENV=production
ADMIN_PHONE=529991234567 pnpm run create-admin   # your number; then change the default password
pm2 start src/app.js --name whatsapp
pm2 save
```

Keep the PM2 name `whatsapp`: with another name, `deploy.sh` starts a second copy of the app.

In Meta, set the webhook URL to `https://your-domain.com/api/v2/` and use the value of `WHATSAPP_ACCESS_TOKEN` as the verify token.

## Rolling back

```bash
git log --oneline -10
git reset --hard <commit>
CI=true pnpm install --prod --frozen-lockfile --filter whatsapp-api-bot
pm2 restart whatsapp
```

The next `./deploy.sh` pulls the latest version again, so revert the bad commit on GitHub too.

## Troubleshooting

**The frontend did not change.** Check that the last commits include files in `public/`, then reload without cache.

**Permission errors.** Run `sudo chown -R ubuntu:ubuntu /var/www/whatsapp-meta-bot-nodejs`.

**`pnpm: command not found`.** Run `npm install -g pnpm@11.4.0`.

**Webhook events return 401.** `WHATSAPP_APP_SECRET` does not match the app secret in Meta (App settings > Basic).
