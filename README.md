# WhatsApp Meta Bot

A WhatsApp Cloud API bot that answers customers with OpenAI, plus an Angular CRM where agents can take over conversations, manage customers and follow up on support tickets and orders.

> **Production branch:** `feat/universal-ticket-system`, which is also the default branch. Open pull requests against it: every push or merge deploys to production. `main` and `develop` hold older versions.

## Features

- **AI replies:** uses the OpenAI Responses API and remembers each customer's conversation. Messages sent in quick succession are answered together.
- **Safeguards:** fixed safety rules that CRM settings can't remove, limits on AI replies per customer, and ticket and order lookups restricted to the customer who is writing.
- **CRM:** live conversations, agent assignment and takeover, customers with import and export, WhatsApp templates, and reports. Available in Spanish and English.
- **Tickets:** created by the AI or by agents, with categories, priorities, notes, escalation and reopening.
- **E-commerce:** product search, order creation and order tracking through an external store API.
- **Message types:** text, images (Cloudinary), locations, buttons and lists.

### Business presets

An admin chooses the preset in the CRM. It sets the ticket categories and wording, and what the AI can do:

| Preset | AI can handle |
|---|---|
| `luxfree` (default) | Support tickets |
| `ecommerce` | Products, orders and support tickets |
| `restaurant` | Products and orders |
| `healthcare` | Clinical analysis requests and results |

## Quick start

You need Node.js 22 or later, pnpm 11, MongoDB, a WhatsApp Cloud API app and an OpenAI API key.

```bash
git clone https://github.com/DavidFlores79/whatsapp-meta-bot-nodejs.git
cd whatsapp-meta-bot-nodejs
pnpm install --frozen-lockfile
cp .env.example .env      # fill in the values below
ADMIN_PHONE=529991234567 pnpm run create-admin   # first CRM user, with your WhatsApp number
pnpm run dev
```

Open `http://localhost:<PORT>` and sign in with the email and password printed by `create-admin`. **Change that password right away:** it is the same for every installation.

To receive messages, register `https://your-domain.com/api/v2/` as the webhook URL in Meta. For local work, use a tunnel such as ngrok.

## Configuration

[.env.example](.env.example) lists every variable.

### Required

| Variable | Purpose |
|---|---|
| `PORT` | Server port. Default: `5001` |
| `NODE_ENV` | `production` on servers. Otherwise, error responses can include internal details |
| `MONGODB` | MongoDB connection string |
| `JWT_SECRET` | Signs CRM sessions |
| `WHATSAPP_URI` | `graph.facebook.com` |
| `WHATSAPP_VERSION` | Graph API version, such as `v20.0` |
| `WHATSAPP_PHONE_NUMBER_ID` | Number that sends the messages |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | Needed to sync templates |
| `WHATSAPP_API_TOKEN` | Token used to call the WhatsApp API |
| `WHATSAPP_ACCESS_TOKEN` | Verify token you choose and enter in Meta when registering the webhook |
| `WHATSAPP_APP_SECRET` | App secret from Meta. **Without it, the app accepts webhook events without checking who sent them** |
| `OPENAI_API_KEY` | OpenAI key |
| `OPENAI_MODEL` | Model for customer replies, such as `gpt-4o-mini` |

### Optional

| Variable | Purpose |
|---|---|
| `ALLOWED_ORIGIN` | Other site allowed to call the API. Leave empty when the CRM is served by this app |
| `COMPANY_NAME` | Name used in messages. Default: `Luxfree` |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Image storage |
| `GOOGLE_MAPS_API_KEY` or `OPENCAGE_API_KEY` | Address lookup for locations. Map previews need Google Maps |
| `ECOMMERCE_API_URL` | Store API |
| `ECOMMERCE_SERVICE_EMAIL` and `ECOMMERCE_SERVICE_PASSWORD`, or `ECOMMERCE_API_KEY` | Store API access |

## Commands

| Command | What it does |
|---|---|
| `pnpm run dev` | Starts the server and restarts it on changes |
| `pnpm start` | Starts the server |
| `pnpm test` | Runs the backend unit tests |
| `pnpm run test:jailbreak` | Checks the AI safety rules against the real OpenAI API |
| `pnpm -C frontend run build` | Builds the CRM |
| `pnpm run create-admin` | Creates the first admin. Needs `ADMIN_PHONE` |
| `pnpm run reset-admin` | Asks for a new password for an agent |
| `pnpm run migrate:business-type` | Adds the business type to tickets created before version 2.0.0 |

The server uses the built CRM in `public/`. After changing `frontend/src/`, build it and copy the result:

```bash
pnpm -C frontend run build
cp -r frontend/dist/frontend/browser/* public/
```

## How it works

1. Meta sends each message to `POST /api/v2/`. The app checks the signature and ignores repeated events.
2. Messages from the same customer are grouped for two seconds.
3. If an agent has the conversation, the message appears in the CRM. Otherwise, the AI answers.

```
src/
├── controllers/   HTTP requests
├── handlers/      WhatsApp message types and e-commerce actions
├── middleware/    Sessions, rate limits and webhook signature
├── models/        MongoDB models and server setup
├── routes/        API routes
├── services/      AI, message queue, tickets, templates and other logic
└── shared/        AI tools, safety rules and message builders
frontend/          Angular CRM source
public/            Built CRM, served in production
tests/             Unit tests and manual test scripts
```

### API

| Path | Purpose |
|---|---|
| `/api/v2/` | WhatsApp webhook |
| `/api/v2/agents` | Sign-in and agents |
| `/api/v2/conversations` | Conversations and replies |
| `/api/v2/customers` | Customers, import and export |
| `/api/v2/tickets` | Tickets |
| `/api/v2/templates` | WhatsApp templates |
| `/api/v2/ecommerce` | Products and orders |
| `/api/v2/config` | Presets, ticket settings and AI instructions |
| `/api/v2/crm-settings` | CRM settings |
| `/health`, `/health/ready`, `/health/live` | Health checks |

## Documentation

- [Deployment guide](docs/DEPLOYMENT_GUIDE.md) and [checklist](DEPLOYMENT_CHECKLIST.md)
- [API reference](docs/API_DOCUMENTATION.md)
- [Database design notes](docs/DATABASE_SCHEMA.md) (the current models are in `src/models/`)
- [E-commerce workflow](docs/ECOMMERCE_WORKFLOW.md)
- [Business type isolation](docs/BUSINESS_TYPE_ISOLATION.md)
- [Changelog](docs/CHANGELOG.md)
- [Contributing](docs/CONTRIBUTING.md)

Guides in `docs/archive/` describe older versions.
