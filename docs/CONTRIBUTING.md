# Contributing to WhatsApp Meta Bot

Thank you for considering contributing to this project! Please follow these guidelines.

## CRITICAL: Commit Message Policy

**STRICTLY PROHIBITED**: All forms of AI attribution in commit messages.

### Forbidden Content

Never include in commit messages:
- "Generated with Claude Code" or any AI tool references
- "Co-Authored-By: Claude Sonnet" or any AI assistant names
- AI-related emojis (🤖, 🦾, etc.)
- References to LLMs, AI assistance, code generation tools, or automation
- Any text, markers, or signatures indicating AI involvement

### Required Standard

All commits must appear as human-authored work without any AI acknowledgment or attribution.

## Development Guidelines

### Getting Started

1. Clone the repository
2. Install dependencies: `pnpm install --frozen-lockfile`
3. Copy `.env.example` to `.env` and configure
4. Run development server: `pnpm run dev`

### Code Conventions

1. **Route Prefix**: Always use `/api/v2` for WhatsApp webhook routes
2. **Message Builders**: Return JSON strings, not objects
3. **Phone Numbers**: Use `formatNumber()` for Mexico-specific formatting
4. **Error Handling**: Catch all WhatsApp/OpenAI errors and send user-friendly messages
5. **Socket.io**: Use `req.io` for real-time event emissions
6. **AI safety rules**: Never remove or bypass the fixed rules in `src/shared/botSafety.js`

### Commit Message Format

Follow conventional commits:
```
feat: add user authentication
fix: resolve webhook verification issue
refactor: simplify message queue
docs: update API documentation
```

**NO AI attribution allowed** - See policy above.

### Testing

- Run the unit tests: `pnpm test`
- After changing the AI rules, instructions or model, run `pnpm run test:jailbreak` (calls the real OpenAI API)
- Test with WhatsApp Business API sandbox
- Verify Socket.io events in browser console

### Deployment

When making frontend changes:

1. **Build and copy**: `pnpm -C frontend run build && cp -r frontend/dist/frontend/browser/* public/` (on Windows: `pnpm run deploy:prepare`)
2. **Commit**: `git commit -m "Your message"`
3. **Push**: `git push origin feat/universal-ticket-system`
4. **Deploy on AWS**: `./deploy.sh`

See [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) for detailed instructions.

**Important**: Always commit the built files in `public/`: production serves them. `frontend/dist/` is ignored by git.

### Pull Request Process

1. Create a branch from `feat/universal-ticket-system`, the production branch, and open the PR against it (`main` and `develop` are outdated)
2. Make your changes following code conventions
3. Test thoroughly with actual WhatsApp webhooks
4. Commit with clean, human-authored messages (no AI attribution)
5. Submit PR with clear description of changes
6. Address review comments

### Code Review Checklist

- [ ] No breaking changes to `/api/v2` routes
- [ ] Message builders still return JSON strings
- [ ] Socket.io middleware intact
- [ ] Phone formatting logic preserved
- [ ] AI safety rules and reply limits still applied
- [ ] Commit messages contain NO AI attribution
- [ ] All tests passing

## Questions?

Open an issue for questions about:
- WhatsApp Cloud API integration
- OpenAI configuration
- Message queue
- Socket.io implementation

Thank you for contributing!
