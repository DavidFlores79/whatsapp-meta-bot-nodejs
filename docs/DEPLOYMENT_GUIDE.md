# Deployment Guide

Production runs on **Hostinger's Node.js hosting**, connected to this GitHub repository.

> **Every push or merge to `feat/universal-ticket-system` deploys to production.** `main` and `develop` are outdated: don't deploy them.

The Angular frontend is built locally and committed in `public/`. Hostinger only installs the dependencies and restarts the app.

## Before pushing

If you changed anything in `frontend/src/`, build it and commit the result with the source:

```bash
pnpm install --frozen-lockfile
pnpm -C frontend run build
cp -r frontend/dist/frontend/browser/* public/
git add frontend/src public
```

On Windows, `pnpm run deploy:prepare` builds, copies and stages the files for you.

Then run the tests, commit and push. Work on a branch and open a pull request when you can, because pushing to the production branch deploys it:

```bash
pnpm test
git commit -m "feat: describe the change"
git push origin feat/universal-ticket-system
```

Two script names are misleading:

- `pnpm run build` does nothing on purpose, so Hostinger uses the files in `public/`.
- `pnpm run deploy:prepare:unix` runs `deploy.sh`, a script for Ubuntu servers. Don't run it on your computer.

## Deploying

1. Push or merge to `feat/universal-ticket-system`.
2. In hPanel, open the website and go to **Deployments** to follow the build.
3. Check the result:

```bash
curl https://your-domain.com/health
```

`status` should be `ok`. A low `uptime` is normal: Hostinger stops the app when it has no traffic and starts it again with the next request.

To deploy again without a new commit, use **Redeploy**. To stop deploying on every push, use **Auto-deployment** on the website dashboard.

### Pull request previews

Hostinger can also build each pull request on a temporary public address, and adds the link as a comment. Check which environment variables a preview uses before testing on it: with the production values, it would work with real customers and data. You can turn previews off in the **More actions** menu.

## Hostinger settings

In **Deployments** > **Deployment settings**:

| Setting | Value |
|---|---|
| Framework | Express |
| Branch | `feat/universal-ticket-system` |
| Node.js version | 22 or later |
| Root directory | `/` |
| Package manager | pnpm |
| Build command | None or `build`, which does nothing |
| Entry file | `src/app.js` |

Set the variables in **Environment variables**, not in a file. The [README](../README.md#configuration) explains each one. Saving them deploys the app again. On production, check at least:

- `NODE_ENV=production`
- `WHATSAPP_APP_SECRET`: without it, webhook events are accepted without checking who sent them
- `OPENAI_MODEL`

Hostinger manages the process, so don't use PM2 or `deploy.sh` there.

## First-time setup

1. In hPanel, add a website, connect this GitHub repository and use the settings above.
2. Add the environment variables and deploy.
3. Create the first admin from your computer, with `MONGODB` in your local `.env` pointing to the new database:

   ```bash
   ADMIN_PHONE=529991234567 pnpm run create-admin
   ```

4. Sign in and change the default password.
5. In Meta, set the webhook URL to `https://your-domain.com/api/v2/` and use the value of `WHATSAPP_ACCESS_TOKEN` as the verify token.

## Rolling back

In **Deployments**, choose **Roll back** and pick an earlier deployment. Then revert the bad commit on GitHub too, because the next push deploys the branch again.

## Troubleshooting

**The build failed.** Open the deployment to see its log. A common cause is a `pnpm-lock.yaml` that doesn't match `package.json`: run `pnpm install` and commit the lockfile.

**The app does not start or returns errors.** Check **Runtime Logs** in hPanel.

**The frontend did not change.** Check that the last commits include files in `public/`, then reload without cache (Ctrl+Shift+R, or Cmd+Shift+R on Mac).

**Webhook events return 401.** `WHATSAPP_APP_SECRET` does not match the app secret in Meta (App settings > Basic).

## Alternative: your own Ubuntu server

Production does not use this. `deploy.sh` supports a server with PM2, the app in `/var/www/whatsapp-meta-bot-nodejs`, the user `ubuntu` and a PM2 process called `whatsapp`.

### First-time setup

Requirements: Node.js 22 or later, pnpm 11 (`npm install -g pnpm@11.4.0`), PM2 and a MongoDB database.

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

### Deploying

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

#### Updating from a version that used npm

Older copies of `deploy.sh` run `npm ci`, which fails because the project no longer has a `package-lock.json`. Install pnpm and pull once by hand before running the script:

```bash
npm install -g pnpm@11.4.0
git fetch origin
git checkout feat/universal-ticket-system
git pull origin feat/universal-ticket-system
./deploy.sh
```

### Rolling back

```bash
git log --oneline -10
git reset --hard <commit>
CI=true pnpm install --prod --frozen-lockfile --filter whatsapp-api-bot
pm2 restart whatsapp
```

The next `./deploy.sh` pulls the latest version again, so revert the bad commit on GitHub too.
