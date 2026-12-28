# Deployment Checklist

Merging or pushing to `feat/universal-ticket-system` deploys to production on Hostinger. The [deployment guide](docs/DEPLOYMENT_GUIDE.md) has the details.

## Before merging

- [ ] The tests pass: `pnpm test`
- [ ] If `frontend/src/` changed, the built files are in the same commit:

  ```bash
  pnpm -C frontend run build
  cp -r frontend/dist/frontend/browser/* public/
  git add frontend/src public
  ```

- [ ] If dependencies changed, `pnpm-lock.yaml` is committed
- [ ] New environment variables are in `.env.example` with example values, and in hPanel with the real ones
- [ ] The staged changes have no passwords or keys: `git diff --cached`

## After merging

- [ ] The build is **Completed** in hPanel > **Deployments**
- [ ] `https://your-domain.com/health` returns `"status":"ok"`
- [ ] The CRM opens, and a test WhatsApp message gets an answer
- [ ] **Runtime Logs** has no new errors

If something is wrong, use **Roll back** in **Deployments** and revert the commit on GitHub.
