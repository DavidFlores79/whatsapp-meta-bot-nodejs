# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

WhatsApp bot with AI-powered responses and CRM system. Processes WhatsApp Cloud webhook events and integrates with the OpenAI Responses API for intelligent conversations. Includes Angular frontend for agent management.

**Production branch**: `feat/universal-ticket-system`. Branch from it and open PRs against it; `main` and `develop` are outdated.

**Tech Stack**: Node.js (≥22.0.0) + Express + MongoDB + Socket.io + OpenAI Responses API | Angular 21 + Tailwind CSS

## Development Commands

```bash
pnpm install --frozen-lockfile   # Backend and frontend dependencies (pnpm workspace)
pnpm run dev                     # Backend with nodemon
pnpm start                       # Production
pnpm test                        # Backend unit tests
pnpm run create-admin            # Create admin agent
pnpm run reset-admin             # Reset an agent password
pnpm -C frontend run build       # Build the frontend into frontend/dist/frontend/browser/
```

`pnpm run build` does nothing on purpose: the server uses the built files committed in `public/`.

### Deployment
Production runs on Hostinger, which **deploys every push or merge to `feat/universal-ticket-system`**. Environment variables are set in hPanel.

On Windows, `pnpm run deploy:prepare` builds the frontend, copies it to `public/` and stages it. `deploy.sh` (also run by `deploy:prepare:unix`) is only for an Ubuntu server with PM2, which production does not use. See `docs/DEPLOYMENT_GUIDE.md`.

## High-Level Architecture

### Request Flow
1. **WhatsApp webhook** → `POST /api/v2/` → `whatsappController.js`
2. **Message routing** → `messageHandlers.js` → `queueService.js` (deduplicates, batches)
3. **Queue processing** → checks conversation status → routes to AI or agent
4. **AI path**: `openaiService.js` (one OpenAI conversation per user) → WhatsApp API
5. **Agent path**: Stored in DB → Socket.io → Frontend → Agent response → WhatsApp API

### Critical Components

**Server Initialization** (`src/models/server.js`):
- Constructor immediately starts HTTP server and Socket.io (listen() is a no-op)
- Attaches `req.io` to all requests for Socket.io emission
- Serves Angular static files from `public/` first, then `frontend/dist/frontend/browser/`
- `autoTimeoutService` starts paused; `socket.js` resumes it while agents are connected
- Initializes ticket system with LUXFREE defaults on first run (`initializeTicketSystem()`)
- **Route structure**: `/api/v2/*` (WhatsApp, agents, conversations, customers, templates, tickets, config) + `/health` + `/info`

**OpenAI Conversations** (`src/services/openaiService.js`):
- **Responses API**: replaced the Assistants API. Instructions and tools are sent with each request, not stored in OpenAI
- **Per-user conversations**: Phone number = userId, kept in an in-memory Map + MongoDB (UserThread model)
- **Long conversations**: shortened by OpenAI (`truncation: 'auto'`)
- **Tools by preset** (`shared/toolDefinitions.js`): luxfree = tickets, ecommerce = orders + tickets, restaurant = orders, healthcare = clinical analysis
- **Safety** (`shared/botSafety.js`): fixed rules that CRM settings can't remove; tool results are marked as data and long texts are shortened
- **Reply limits** (`aiUsageService.js`): 30 per hour and 100 per day per customer

**Message Queue System** (`src/services/queueService.js`):
- Batches messages per user with a short wait (2 seconds, `QUEUE_WAIT_TIME`)
- Messages that arrive while the AI is answering are saved at once and answered next, in order
- Duplicate webhooks are dropped earlier, by `deduplicationService.js` (5-minute cache)
- Checks conversation assignment before routing to AI or agent
- Prevents message fragmentation during rapid user input (burst detection)

**CRM Integration**:
- **Agent authentication**: JWT-based (`authService.js`, `authMiddleware.js`)
- **Conversation lifecycle**: open → assigned → resolved → closed
- **Agent takeover**: `takeoverSuggestionService.js` monitors keywords, suggests agent assignment
- **Auto-timeout**: `autoTimeoutService.js` auto-resolves inactive conversations (default 24h, configurable per conversation)
- **Assignment**: `agentAssignmentService.js` assigns conversations to online agents (round-robin)
- **Message relay**: `agentMessageRelayService.js` sends agent messages to WhatsApp
- **Background jobs**: Auto-timeout only runs while at least one agent is connected

**Universal Ticket System** (`ticketService.js`, `configurationService.js`):
- **Multi-industry support**: Same codebase serves any business via database configuration
- **Ticket lifecycle**: new → open → in_progress → pending_customer → resolved → closed
- **AI integration**: Assistant creates/retrieves tickets using `create_ticket_report()` and `get_ticket_information()`
- **Configurable categories**: Stored in SystemSettings, validated dynamically (default: LUXFREE solar/lighting)
- **Configurable terminology**: Ticket noun, verbs, customer/agent names adapt to industry
- **Ticket ID generation**: Atomic sequential with format: `{PREFIX}-{YEAR}-{SEQUENCE}` (e.g., LUX-2025-000001)
- **Real-time updates**: Socket.io events for ticket_created, ticket_updated, ticket_assigned, ticket_resolved
- **Priority-based SLA**: Fields for tracking (storage only, no automated monitoring yet)
- **Notes system**: Internal (agent-only) and external notes
- **Status history**: Tracks all status changes with agent, timestamp, and reason
- **Escalation**: Manual escalation flag with reason and target agent
- **Statistics**: Aggregated metrics by status, category, priority, agent, customer

### Data Models

**Core collections**:
- `UserThread`: OpenAI conversation per user (userId=phone, conversationId, messageCount; `threadId` is legacy)
- `Customer`: WhatsApp user profiles (phoneNumber unique, firstName, tags, totalConversations)
- `Conversation`: Chat sessions (customerId, assignedAgent, status, priority, isAIEnabled)
- `Message`: Individual messages (conversationId, customerId, agentId, content, messageType)
- `Agent`: CRM agents (email unique, role, status, permissions, assignedConversations)
- `Template`: WhatsApp approved templates (name unique, status, category, language, components, parameters)
- `Ticket`: Support tickets (ticketId unique, customerId, conversationId, status, priority, category, notes)
- `TicketCounter`: Atomic sequential ID generation (year-based reset)
- `SystemSettings`: Multi-document configuration store (key-value pairs for ticket system)

**Key relationships**:
- Customer ↔ Conversation (1:many)
- Conversation ↔ Message (1:many)
- Agent ↔ Conversation (many:many via assignedAgent/assignedConversations)
- Customer ↔ Ticket (1:many)
- Conversation ↔ Ticket (1:many)
- Agent ↔ Ticket (1:many via assignedAgent)
- UserThread references conversationId and customerId
- Template usage tracked in Message.template field

## Project-Specific Conventions

### Phone Number Format (Mexico-Centric)
- **Input**: 13-digit (5219991234567) → **Output**: 12-digit (529991234567)
- Use `formatNumber()` from `src/shared/processMessage.js`
- Phone number serves as `userId` for OpenAI conversations and Customer lookup

### Message Builders Return JSON Strings
```javascript
// ✅ Correct
const data = buildTextJSON(phoneNumber, "Hello");
whatsappService.sendWhatsappResponse(data);

// ❌ Wrong - don't parse, builders return strings
const obj = JSON.parse(buildTextJSON(...));
```

### Socket.io Patterns
- `req.io` is attached in server middleware - **never remove**
- Emit from controllers: `req.io.emit('incoming_messages', payload)`
- Frontend listens to: `incoming_messages`, `agent_status_changed`, `conversation_updated`, `new_message`

### Error Handling Pattern
```javascript
try {
  // Operation
} catch (error) {
  console.error("Error:", error);
  const errorPayload = buildTextJSON(phoneNumber, "User-friendly error message");
  whatsappService.sendWhatsappResponse(errorPayload);
}
```

### Route Prefix Preservation
- WhatsApp webhooks depend on `/api/v2` prefix - **never change**
- Agent routes: `/api/v2/agents/*`
- Conversation routes: `/api/v2/conversations/*`
- Angular catch-all: `app.get('*')` returns index.html (handles frontend routing)

### Webhook Response Time Requirements
- WhatsApp Cloud API requires webhook response within **20 seconds** or it will timeout and retry
- Current architecture responds immediately (200 OK) and processes messages asynchronously via queue
- **Critical**: Never block webhook response with slow operations (AI calls, DB writes, etc.)
- Message processing happens in `queueService` after webhook acknowledgment

## Important Rules

1. **NO AI Attribution in Commits**: Never include "Generated with Claude Code", "Co-Authored-By: Claude", emojis (🤖), or any AI tool references in commit messages. All commits must appear human-authored.

2. **CRITICAL: Frontend Build Workflow** (MUST FOLLOW EVERY TIME):
   - When modifying ANY files in `frontend/src/`:
     ```bash
     # Step 1: Build frontend locally
     pnpm -C frontend run build
     
     # Step 2: Copy built files to public
     cp -r frontend/dist/frontend/browser/* public/
     
     # Step 3: Commit source and built files together
     git add frontend/src public
     git commit -m "your message"
     
     # Step 4: Push to repository
     git push origin feat/universal-ticket-system
     ```
   - **WHY**: Hostinger deploys every push to this branch and serves the files committed in `public/`. It does not build the frontend.
   - **NEVER SKIP Steps 1-2** when frontend changes are made. Built files in `public/` are essential for deployment.
   - If only backend files (src/) changed, skip steps 1-2 and just commit/push.

3. **Preserve Critical Middleware**:
   - `req.io` attachment (Socket.io)
   - Trust proxy settings (required for rate limiting behind reverse proxy)
   - CORS and security headers

4. **AI safety**: `SAFETY_RULES` (`shared/botSafety.js`) and the reply limits (`aiUsageService.js`) apply to every AI reply - never remove or bypass them

5. **Message Deduplication**: `processedMessages` in `deduplicationService.js` prevents duplicate webhook processing (5-minute cache)

6. **Server Constructor Behavior**: `src/models/server.js` constructor starts server immediately - `listen()` method intentionally does nothing

## Environment Variables

`.env.example` lists every variable; `README.md` explains them. Easy to get wrong:
- `WHATSAPP_API_TOKEN` calls the WhatsApp API. `WHATSAPP_ACCESS_TOKEN` is the **verify token** typed in Meta when registering the webhook
- `WHATSAPP_APP_SECRET`: without it, webhook signatures are not checked
- `WHATSAPP_BUSINESS_ACCOUNT_ID` is required for template management
- `OPENAI_MODEL` defaults to `gpt-4o-mini`, but `/health` reports OpenAI as not configured when it is missing
- Rate limits and token lifetimes are set in code, not in `.env`

## Testing & Debugging

- **Unit tests**: `pnpm test`
- **AI safety checks**: `pnpm run test:jailbreak` (calls the real OpenAI API)
- **Webhook testing**: Use WhatsApp Business API sandbox or ngrok tunnel
- **Frontend dev**: Run Angular dev server separately (`pnpm -C frontend start`) during development
- **Socket.io debug**: Monitor browser console for real-time events
- **Health checks**:
  - `GET /health` - Full health check with MongoDB and dependency status
  - `GET /health/ready` - Readiness probe (for load balancers)
  - `GET /health/live` - Liveness probe (for container orchestration)
  - `GET /info` - Service information and statistics (requires an agent token)

## Message Type Handlers

Current implementation in `messageHandlers.js`:
- **text**: Queued → processed by AI or agent based on conversation status
- **image**: Uploaded to Cloudinary, stored in Message model
- **location**: Geocoded with Google Maps API
- **interactive**: Button/list selections, handled like text

## Key Services

- **openaiService**: AI responses, per-user conversations, tool calls
- **queueService**: Message batching, ordering, routing
- **deduplicationService**: Drops repeated webhooks
- **aiUsageService**: AI reply limits per customer
- **agentAssignmentService**: Auto-assign conversations to available agents
- **takeoverSuggestionService**: Monitors messages, suggests agent takeover
- **autoTimeoutService**: Background job to resolve stale conversations
- **agentMessageRelayService**: Sends agent messages to WhatsApp
- **templateService**: Sync templates from Meta API, manage template library
- **cloudinaryService**: Image upload and management
- **geocodingService**: Location data processing
- **authService**: JWT authentication, token refresh, session management
- **whatsappService**: HTTP client for WhatsApp Cloud API
- **ticketService**: Ticket business logic, ID generation, status workflow, Socket.io events
- **configurationService**: Multi-industry configuration with 5-min caching

## Template Management

### Overview
The system integrates with WhatsApp Business API to manage and send pre-approved message templates for marketing, utility, and authentication purposes.

### Backend Architecture
- **Model**: `Template.js` - Stores synced templates with metadata (name, status, category, language, components, parameters)
- **Service**: `templateService.js` - Fetches templates from Meta API, syncs to local DB, manages template library
- **Controller**: `templateController.js` - Handles template CRUD, sending (single/bulk)
- **Routes**: `POST /api/v2/templates/sync`, `GET /api/v2/templates`, `POST /api/v2/templates/send`, `POST /api/v2/templates/send-bulk`

### Frontend Components
- **TemplateListComponent**: Browse, filter, search templates; sync from Meta
- **TemplateSenderComponent**: Select template, fill parameters, preview, send to customer
- **Integration**: Template sender button in chat window header (requires saved customer)

### Template Workflow
1. **Sync**: Click "Sync from Meta" → Fetches approved templates from WhatsApp Business API → Stores in MongoDB
2. **Browse**: View templates by status (APPROVED/PENDING/REJECTED), category (MARKETING/UTILITY/AUTHENTICATION), language
3. **Send Single**: Chat window → Template button → Select template → Fill parameters → Preview → Send
4. **Send Bulk**: Templates page → Select template → Choose customers (by ID or filters) → Send to multiple recipients
5. **Tracking**: Template usage count and last used timestamp updated automatically

### Important Notes
- Only APPROVED templates can be sent via API
- Templates must be created and approved in Meta Business Manager first
- Template parameters support text, currency, date_time types
- Parameters are validated before sending (all required fields must be filled)
- Bulk sending includes 1-second delay between messages to prevent rate limiting
- Messages saved to DB with `type: 'template'` and full template metadata

## Ticket System Management

### Overview
Universal ticket system with multi-industry support. AI can create tickets via WhatsApp, agents can manage them via CRM. Configuration adapts terminology, categories, and behavior to any business type without code changes.

### Backend Architecture
- **Models**: `Ticket.js` (full schema), `TicketCounter.js` (atomic ID generation), `SystemSettings.js` (configuration store)
- **Services**: `ticketService.js` (business logic), `configurationService.js` (multi-industry config with caching)
- **Controllers**: `ticketController.js` (HTTP handlers), `configurationController.js` (admin settings)
- **Routes**: `POST /api/v2/tickets`, `GET /api/v2/tickets/:id`, `PUT /api/v2/tickets/:id/status`, etc.

### Configuration System
All configurations stored in SystemSettings collection with 5-minute cache:

**Ticket Categories** (key: `ticket_categories`):
```javascript
{
  id: 'solar_installation',
  label: 'Instalación Solar',
  labelEn: 'Solar Installation',
  icon: 'sun',
  color: '#F59E0B',
  description: 'Instalación de paneles solares y sistemas fotovoltaicos'
}
```

**Assistant Configuration** (key: `assistant_configuration`):
- assistantName, companyName, primaryServiceIssue, serviceType, ticketNoun, ticketNounPlural, language

**Ticket Terminology** (key: `ticket_terminology`):
- ticketSingular, ticketPlural, createVerb, customerNoun, agentNoun, resolveVerb

**Ticket ID Format** (key: `ticket_id_format`):
- prefix (e.g., 'LUX'), includeYear (boolean), padLength (6), separator ('-')
- Result: LUX-2025-000001

**Ticket Behavior** (key: `ticket_behavior`):
- autoReopenWindowHours: Time window to allow auto-reopening (default: 72 hours)
- allowReopenClosed: Whether to allow reopening closed tickets (default: false)
- allowReopenEscalated: Whether to allow reopening escalated tickets (default: false)
- maxReopenCount: Maximum reopens allowed (default: 3)
- attachmentHoursLimit: Time limit for showing conversation attachments in hours (default: 48)

### Industry Presets
4 built-in presets (LUXFREE, Restaurant, E-commerce, Healthcare) with one-click loading.
Each preset includes categories, terminology, ID format, and assistant config tailored to the industry.

### AI Integration (OpenAI Tool Calls)
**create_ticket_report** - Creates ticket from customer WhatsApp message:
- Validates category against configured categories (fallback to 'other')
- Links to customer and conversation
- Returns ticketId and success message using configured terminology

**get_ticket_information** - Retrieves ticket info:
- By specific ticketId or recent tickets for customer
- Security: lookups always use the current customer's WhatsApp number, never one supplied by the AI

### Ticket Lifecycle
**Statuses**: new → open → in_progress → pending_customer → waiting_internal → resolved → closed

**Status History**: Every status change tracked with agent, timestamp, and reason

**Priority Levels**: low, medium, high, urgent (affects SLA targets)

**Notes System**: Internal (agent-only) and external notes with timestamps

**Escalation**: Manual escalation flag with reason and target agent

### API Endpoints
```
GET    /api/v2/tickets                     # List with filters (status, category, priority, search)
GET    /api/v2/tickets/statistics          # Aggregated stats
GET    /api/v2/tickets/:id                 # Get single ticket
POST   /api/v2/tickets                     # Create ticket (agent)
PUT    /api/v2/tickets/:id                 # Update ticket
PUT    /api/v2/tickets/:id/status          # Change status
PUT    /api/v2/tickets/:id/assign          # Assign to agent
POST   /api/v2/tickets/:id/notes           # Add note
PUT    /api/v2/tickets/:id/resolve         # Resolve ticket
PUT    /api/v2/tickets/:id/escalate        # Escalate ticket
GET    /api/v2/customers/:id/tickets       # Customer's tickets
GET    /api/v2/conversations/:id/tickets   # Conversation's tickets
```

### Configuration API (Admin Only)
```
GET    /api/v2/config                      # Get all configurations
GET    /api/v2/config/ticket-categories    # Get categories
PUT    /api/v2/config/ticket-categories    # Update categories
GET    /api/v2/config/assistant            # Get assistant config
PUT    /api/v2/config/assistant            # Update assistant config
GET    /api/v2/config/terminology          # Get terminology
PUT    /api/v2/config/terminology          # Update terminology
GET    /api/v2/config/ticket-id-format     # Get ID format
PUT    /api/v2/config/ticket-id-format     # Update ID format
GET    /api/v2/config/presets              # Get industry presets
POST   /api/v2/config/presets/load         # Load preset
POST   /api/v2/config/reset                # Reset to defaults (LUXFREE)
```

### Socket.io Events
- `ticket_created` - New ticket created (by AI or agent)
- `ticket_updated` - Ticket fields updated
- `ticket_status_changed` - Status transition
- `ticket_assigned` - Ticket assigned to agent
- `ticket_note_added` - New note added
- `ticket_resolved` - Ticket marked as resolved
- `ticket_escalated` - Ticket escalated

### Frontend Components
- TicketListComponent - Browse, filter, search tickets
- TicketDetailComponent - View ticket with tabs (overview, notes, related)
- TicketFormComponent - Create/edit ticket
- TicketNotesComponent - Timeline of notes and activity
- TicketStatusBadgeComponent - Visual status indicator

### Default Configuration (LUXFREE)
- **Company**: LUXFREE (solar panel and lighting installation)
- **Categories**: Solar Installation, Light Malfunction, Maintenance, Electrical Issue, Billing, Other
- **Terminology**: reporte/reportes (Spanish), usuario (customer), agente (agent)
- **Ticket ID**: LUX-2025-000001
- **Language**: Spanish (es)

### Important Notes
- Configuration changes take effect immediately (cache invalidation)
- Ticket ID counter is atomic (no race conditions) and resets yearly
- Categories must have: id, label, icon, color, description
- AI validates category before creating ticket, uses fallback if invalid
- Status transitions are tracked in statusHistory array
- SLA fields present for future monitoring implementation
- All ticket operations emit Socket.io events for real-time UI updates

## Frontend Integration

- **Framework**: Angular 21 standalone components
- **Styling**: Tailwind CSS
- **Real-time**: Socket.io client connects to backend
- **Auth**: JWT stored in localStorage, attached via HTTP interceptor
- **Build output**: `frontend/dist/frontend/browser/` (ignored by git), copied to `public/`, which Express serves
- **Routing**: Angular Router handles client-side routes; Express catch-all serves index.html
- **Pages**: Login, Conversations (chat), Customers, Agents, Tickets, Templates, Reports, Settings
- **Build compatibility**: Build scripts work cross-platform (Windows/Mac/Linux)

## Documentation Structure

**Root directory files** (user-facing):
- `README.md` - Project overview and quick start
- `CLAUDE.md` - AI assistant guidance (this file)

**docs/ directory** (technical documentation):
- `CONTRIBUTING.md` - Contribution guidelines
- `CHANGELOG.md` - Version history
- `DEPLOYMENT_GUIDE.md` - Deployment instructions
- `archive/` - Old guides, including the retired OpenAI Assistant setup
- API documentation, implementation guides, testing guides
- Database schema
- Migration guides, bug fix summaries

**tests/ directory** (test files):
- `*.test.js` - Unit tests run by `pnpm test`
- `jailbreak.eval.js` - AI safety checks
- `test-*.js` - Manual scripts
