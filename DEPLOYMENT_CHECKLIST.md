# Deployment Checklist

> **Quick Reference**: Steps to follow before pushing changes to ensure smooth deployment on the server

## Pre-Push Checklist (Run Locally)

### 1. Make Your Code Changes
```bash
# Edit backend files in src/
# Edit frontend files in frontend/src/
```

### 2. Build Frontend (if frontend changed)
```bash
cd frontend
pnpm run build
cd ..
```

### 3. Copy Built Files to Public
```bash
cp -r frontend/dist/frontend/browser/* public/
```

### 4. Test Locally (Optional but Recommended)
```bash
pnpm run dev
# Test on http://localhost:<PORT>, the port in your .env
```

### 5. Commit Your Changes (Including Built Files)
```bash
git add src frontend/src public   # plus any other file you changed
git commit -m "your descriptive commit message"
```

### 6. Push to Repository
```bash
git push origin feat/universal-ticket-system
```

---

## Server Deployment (Run on Ubuntu Server)

### SSH into Server
```bash
ssh ubuntu@your-server-ip
cd /var/www/whatsapp-meta-bot-nodejs
```

### Run Deploy Script
```bash
./deploy.sh
```

**That's it!** The script will:
- ✅ Pull latest changes
- ✅ Detect built files (skip rebuild)
- ✅ Install backend dependencies with pnpm
- ✅ Restart PM2 services

---

## Common Scenarios

### Frontend Changes Only
```bash
# 1. Build frontend
pnpm -C frontend run build

# 2. Copy to public
cp -r frontend/dist/frontend/browser/* public/

# 3. Commit and push
git add frontend/src public
git commit -m "feat: update frontend feature"
git push origin feat/universal-ticket-system

# 4. On server
./deploy.sh
```

### Backend Changes Only
```bash
# 1. Make changes in src/

# 2. Commit and push
git add src
git commit -m "fix: update backend logic"
git push origin feat/universal-ticket-system

# 3. On server
./deploy.sh
```

### Both Frontend & Backend Changes
```bash
# 1. Make all changes

# 2. Build frontend
pnpm -C frontend run build

# 3. Copy to public
cp -r frontend/dist/frontend/browser/* public/

# 4. Commit and push
git add src frontend/src public
git commit -m "feat: update both frontend and backend"
git push origin feat/universal-ticket-system

# 5. On server
./deploy.sh
```

---

## Quick One-Liner (Frontend + Deploy)

For rapid frontend changes, use this one-liner:
```bash
pnpm -C frontend run build && cp -r frontend/dist/frontend/browser/* public/ && git add frontend/src public && git commit -m "feat: your message" && git push origin feat/universal-ticket-system
```

Then on server:
```bash
./deploy.sh
```

---

## Troubleshooting

### Deploy script says "Permission denied"
```bash
chmod +x deploy.sh
```

### Git conflicts on server
The deploy script stashes changes made on the server and then **deletes them**, including new files that git doesn't ignore. If issues persist:
```bash
git reset --hard origin/feat/universal-ticket-system
./deploy.sh
```

### PM2 services not restarting
```bash
pm2 restart all
pm2 logs whatsapp --lines 50
```

### Frontend not updating
Verify built files were committed:
```bash
git log --stat -1 | grep "public/"
```

If missing, rebuild and commit:
```bash
pnpm -C frontend run build
cp -r frontend/dist/frontend/browser/* public/
git add public/ && git commit --amend --no-edit
git push origin feat/universal-ticket-system --force-with-lease
```

---

## Important Notes

⚠️ **Always build frontend locally** - The server has limited resources

✅ **Commit built files** - Include `public/` directory changes

🔄 **Deploy script is smart** - Detects built files and skips rebuild

📦 **Dependencies** - Checked on every deployment. The server needs pnpm

🚀 **Fast deployments** - Usually takes < 10 seconds when following this workflow
