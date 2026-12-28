#!/bin/bash
# Deployment script for an Ubuntu server with PM2
# Production runs on Hostinger, which deploys every push and does not use this script
# Run this on the server after pushing changes
#
# OPTIMIZED WORKFLOW (Recommended for low-resource servers):
# 1. Build frontend locally: pnpm -C frontend run build
# 2. Copy to public: cp -r frontend/dist/frontend/browser/* public/
# 3. Commit the source and the built files together
# 4. Push: git push origin feat/universal-ticket-system
# 5. Deploy on server: ./deploy.sh (just pulls and restarts, no rebuild needed)
#
# The script automatically detects if frontend was built locally (checks for built files in commit)
# and skips rebuilding on the server to save resources.

set -e  # Exit on error
export CI=true  # pnpm must not stop to ask questions

echo "🚀 Starting deployment..."

# Fix permissions
echo "🔧 Fixing permissions..."
sudo chown -R ubuntu:ubuntu /var/www/whatsapp-meta-bot-nodejs

# Check for uncommitted changes
if ! git diff-index --quiet HEAD --; then
    echo "💾 Stashing local changes..."
    git stash push -u -m "Auto-stash before deployment $(date '+%Y-%m-%d %H:%M:%S')"
    STASHED=true
else
    echo "✨ Working directory clean"
    STASHED=false
fi

# Pull latest changes
echo "📥 Pulling latest changes..."
BEFORE_PULL=$(git rev-parse HEAD)
git pull origin feat/universal-ticket-system
AFTER_PULL=$(git rev-parse HEAD)

# Check if there were actual changes
if [ "$BEFORE_PULL" = "$AFTER_PULL" ]; then
    echo "ℹ️  Already up to date"
else
    echo "✅ Successfully pulled changes"
    
    # Check if frontend built files are in the commit (committed from local build)
    if git diff $BEFORE_PULL $AFTER_PULL --name-only | grep -q "^public/main-.*\.js\|^public/styles-.*\.css"; then
        echo "✅ Frontend already built locally and committed, skipping rebuild"
    else
        # Only rebuild if source changed but built files weren't committed
        if git diff $BEFORE_PULL $AFTER_PULL --name-only | grep -q "frontend/src/"; then
            echo "⚠️  Frontend source changed but no built files found"
            echo "🔨 Building frontend on server (this may take time)..."
            
            pnpm install --frozen-lockfile
            pnpm -C frontend run build
            
            # Copy to public folder
            echo "📋 Copying built files to public..."
            cp -r frontend/dist/frontend/browser/* public/
        fi
    fi
fi

# Always check backend dependencies: it is quick when nothing changed, and it
# repairs a previous deployment that stopped halfway
echo "📦 Installing backend dependencies..."
pnpm install --prod --frozen-lockfile --filter whatsapp-api-bot

# Drop the stash if we created one (we don't need to keep lock file changes)
if [ "$STASHED" = true ]; then
    echo "🗑️  Cleaning up stashed changes..."
    git stash drop 2>/dev/null || echo "⚠️  Could not drop stash"
fi

# Restart services
echo "♻️  Restarting WhatsApp bot..."
pm2 restart whatsapp || pm2 start src/app.js --name whatsapp

echo ""
echo "✅ Deployment complete!"
echo "🌐 Application is now running the latest version"
echo ""
