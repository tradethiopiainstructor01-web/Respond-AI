# TradeEthiopia Staff Assistant

Each TradeEthiopia Group staff member gets a personal AI assistant that replies to their incoming messages using the shared company knowledge base plus their own profile, while never replying to anyone on their exception list.

**Status: Phase 1 (core app) and Phase 2 (Telegram).** Email and Meta channels come in Phases 3–4.

## Tech stack

Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · MongoDB Atlas + Mongoose · Auth.js v5 (email + password) · Google Gemini or OpenAI (switchable) · Vercel

## What's in Phase 1

| Who | Feature | Where |
|---|---|---|
| Everyone | Log in with email and password | `/login` |
| Everyone | Sign up (name, email, department, password). The account stays *pending* until an admin approves it. | `/signup` |
| Admin | Pending approvals on the dashboard (approve, correct the department, or reject; rejected emails stay blocked) | `/dashboard` |
| Admin | Departments: add, rename, hide from sign-up | `/admin/departments` |
| Staff | Dashboard: pause/resume my assistant, weekly stats, items that need follow-up | `/dashboard` |
| Staff | Profile: responsibilities, writing tone, email signature, language, change password | `/profile` |
| Staff | Tasks: add, edit, change status, delete | `/tasks` |
| Staff | Exception list: contacts the AI must never reply to | `/exceptions` |
| Staff | Message history with filters; mark follow-ups as done | `/messages` |
| Staff | **Test my assistant**: see the exact reply, or that a sender would be skipped | `/test` |
| Admin | Create, edit, deactivate and reactivate staff; reset passwords | `/admin/staff` |
| Admin | AI Knowledge Sources: upload PDF/Word/text documents or write guides (live, no redeploy) | `/admin/knowledge` |
| Admin | Global AI on/off switch | `/admin/settings` |
| Admin | Activity log | `/admin/logs` |
| Staff | Connected apps (App Catalog): connect Telegram; other apps shown as coming soon or managed by admin | `/connections` |
| Admin | Telegram bot status and webhook registration (Phase 2) | `/admin/telegram` |

Staff can only ever read or change their own data. Every page and Server Action looks the user up in the database and filters by their id on the server. Admins also have their own assistant and staff pages.

## 1. Set up MongoDB Atlas

1. Create a free account at <https://www.mongodb.com/cloud/atlas> and create a cluster. M0 (free) is fine to start; M10 or higher is recommended for production backups.
2. **Database Access** → *Add New Database User* → username + strong password, role *Read and write to any database*.
3. **Network Access** → *Add IP Address*:
   - For local development: *Add Current IP Address*.
   - For **Vercel**: Vercel functions don't have fixed IP addresses, so add **`0.0.0.0/0`** (allow from anywhere). Access is still protected by the database username and password. Alternatively, install the official *MongoDB Atlas* integration from the Vercel Marketplace, which configures this for you.
4. **Database** → *Connect* → *Drivers* → copy the connection string. Insert your password and add a database name before the `?`, e.g.
   `mongodb+srv://appuser:PASSWORD@cluster0.abcde.mongodb.net/tradeethiopia-assistant?retryWrites=true&w=majority`

## 2. Environment variables

Copy `.env.example` to `.env.local` and fill it in:

| Variable | What it is | How to get it |
|---|---|---|
| `MONGODB_URI` | Atlas connection string | Step 1 above |
| `AUTH_SECRET` | Signs login sessions | `npx auth secret` or `openssl rand -base64 32` |
| `AUTH_TRUST_HOST` | Lets Auth.js work behind Vercel's proxy | `true` |
| `AI_PROVIDER` | Which AI writes replies: `gemini` or `openai` | Switch anytime by changing this one setting |
| `GEMINI_API_KEY` | Google Gemini API key | <https://aistudio.google.com> → Get API key. Enable billing so customer messages aren't used for training. |
| `GEMINI_MODEL` | Gemini model | Default `gemini-3.8-flash` (older models such as `gemini-2.5-flash` are closed to new users) |
| `OPENAI_API_KEY` | OpenAI API key | <https://platform.openai.com> → API keys (billing must be set up) |
| `OPENAI_MODEL` | Model used for replies | Default `gpt-5.5`. Any model your account can use. |
| `OPENAI_REASONING_EFFORT` | Optional, reasoning models only: `none`, `minimal`, `low`, `medium`, `high` | Default `low` (fast, cheap, fine for short replies). Leave empty if your model rejects it. |
| `ENCRYPTION_KEY` | 32-byte key that encrypts channel tokens (AES-256-GCM) | `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`. **Back it up and never change it** once channels are connected. |
| `SEED_ADMIN_NAME`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | First admin account (seed script only) | Your choice; password at least 10 characters. Remove after seeding. |

Secrets are only read on the server (`src/lib/env.ts` uses `server-only`), and no variable has the `NEXT_PUBLIC_` prefix, so nothing reaches the browser.

## 3. Run locally

Requires Node.js 20 or newer.

```bash
npm install
npm run seed:admin     # creates the first admin + database indexes
npm run dev            # http://localhost:3000
```

Log in with the `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` you set, then delete `SEED_ADMIN_PASSWORD` from `.env.local`.

Other scripts: `npm run build`, `npm run lint`, `npm run typecheck`.

## 4. Deploy to Vercel

1. Push this folder to a private GitHub repository.
2. In Vercel: *Add New → Project*, import the repository. The framework is detected as Next.js automatically.
3. *Settings → Environment Variables*: add every variable from `.env.example` except the `SEED_*` ones.
4. Deploy. Run the seed script once from your computer against the same `MONGODB_URI` if you haven't already.
5. Optional: add a custom domain such as `assistant.tradeethiopia.com` under *Settings → Domains*.

## 5. How to test Phase 1

1. **Login and roles.** Log in as the admin. Create a staff account under *Staff*. Log out, log in as the staff member, and confirm the *Admin* menu is missing and that opening `/admin/staff` sends you back to the dashboard.
2. **Deactivation.** As admin, deactivate the staff account while they're logged in elsewhere. Their next click sends them to the login page, and they can't log back in.
3. **Knowledge base.** As admin, add a few entries (company overview, office address and hours, upcoming events).
4. **Profile.** As staff, fill in responsibilities, tone and tasks.
5. **Test my assistant:**
   - Ask something answered in the knowledge base (e.g. "Where is your office?"). Expect a short, warm, confident reply.
   - Ask for a price, discount or deadline. Expect the "Let me confirm and get back to you shortly" reply, marked *Needs human follow-up*.
   - Write in Amharic. Expect the reply in Amharic.
   - Ask "Are you a bot?" Expect an honest answer that it's an AI assistant.
   - Add `@ceo_test` to your exception list, then test with sender `@CEO_Test`. Expect *Skipped: exception list*, with no reply generated.
   - Pause your assistant on the dashboard and test again. The preview is shown, labelled *Would not send*.
6. **Global switch.** As admin, pause AI replies under *Global settings*. Everyone sees a banner.
7. **Activity log.** Everything above appears under *Activity log*.

The *Messages* page stays empty until a channel is connected (Phase 2 below).

## 6. Phase 2: Telegram

One company bot answers on behalf of each staff member, using **Telegram Business** chatbots. Staff need **Telegram Premium**. The bot only answers private 1-to-1 chats, never groups.

### 6.1 Add the company bot (once, by an admin, in the dashboard)

Go to **Connected apps → Telegram**. As an admin you'll see **Create a new bot** and **Connect an existing bot**:

- **Create a new bot** walks you through @BotFather: `/newbot`, copy the token, then `/mybots` → your bot → **Bot Settings** → **Business Mode** → **Turn on**.
- **Connect an existing bot**: paste the token. The app checks it with Telegram (including that Business Mode is on), stores it **encrypted**, creates a webhook secret, and registers the webhook automatically when the site runs on HTTPS.

Replace or remove the bot later under **Admin → Telegram bot**.

### 6.2 Environment variables (optional)

Setting up the bot in the dashboard is enough. The env vars below are only a fallback when no bot was added in the dashboard:

| Variable | Value |
|---|---|
| `TELEGRAM_BOT_TOKEN` | The token from @BotFather |
| `TELEGRAM_BOT_USERNAME` | The bot username without `@` |
| `TELEGRAM_WEBHOOK_SECRET` | Random string: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `APP_URL` | Optional. Public URL, e.g. `https://assistant.tradeethiopia.com`. If empty, the URL you open the admin page from is used. |

### 6.3 Register the webhook

This happens automatically when you connect the bot on the deployed (HTTPS) site. If you connected it locally, or the domain changes, open **Admin → Telegram bot** on the deployed site and press **Register webhook**. That page shows *Registered*, the bot's name, and any delivery errors Telegram reports.

Telegram can't reach `localhost`. To try it before deploying, use a tunnel such as `ngrok http 3000` and set `APP_URL` to the tunnel's https address.

### 6.4 Each staff member connects (about 2 minutes)

Step-by-step instructions are also shown in the app under **Connected apps → Telegram**:

1. **Connected apps → Telegram → Connect → Get my link.** Open the one-time link in Telegram and press **Start**. The bot confirms "Linked to …". This proves the Telegram account belongs to them; the link expires after 30 minutes.
2. Telegram → **Settings → Telegram Business → Chatbots** → enter the bot's @username → choose which chats it may answer → allow it to **reply to messages**.
3. The bot confirms "Your assistant is connected ✅" and the Telegram card in **Connected apps** shows *Connected*.

Remind everyone to add their CEO/COO to the **exception list** using their Telegram @username **or** numeric user ID (adding both is safest).

### 6.5 How it works

- `POST /api/telegram/webhook` checks the `X-Telegram-Bot-Api-Secret-Token` header, returns 200 immediately, and handles the update with `after()`.
- `business_connection` updates switch a staff member's connection on or off. If the bot isn't allowed to reply, the status becomes *Needs attention*.
- `business_message` from a contact goes through the normal 8-step pipeline. The reply is sent with `business_connection_id`, so it appears in the staff member's own chat.
- Messages the staff member writes themselves are saved as conversation history and never answered.
- Photos, voice notes and other attachments without text get the polite "let me confirm" reply and are flagged for follow-up.
- Duplicate deliveries are ignored (message key = business connection + chat + message id).
- Each contact is limited to 20 AI replies per 10 minutes, so a spammer can't run up the AI bill.

### 6.6 How to test Phase 2

1. Admin → Telegram bot shows the bot name and *Registered*.
2. As a staff member with Telegram Premium, complete 6.4. Check the bot's confirmation messages and the *Connected* status.
3. From a **second** Telegram account, message the staff member:
   - "Hello, where is your office?" → an AI reply appears in the chat within a few seconds and in **Messages** as *AI replied*.
   - "What's the price for a stand?" → the "let me confirm" reply, marked *Needs follow-up* on the dashboard.
   - Send a voice note → "let me confirm" + *Needs follow-up*.
4. Add the second account's @username to the exception list and message again → **no reply**; Messages shows *Exception – not replied*.
5. Pause the assistant on the dashboard → no reply. Turn on the global pause → no reply for anyone.
6. In Telegram Business settings, remove the bot → the Telegram page shows step 2 again, and the bot says it was disconnected.
7. Message the bot directly with plain text → it explains how staff connect. An old or used link → "invalid or has expired".

### 6.7 Staff bots (no Premium needed)

Staff don't use the company bot. Each staff member connects **their own bot** under **Connected apps → Telegram**: create it with @BotFather (step-by-step guide in the app), then paste the token.

- **Direct mode (everyone):** customers open `t.me/<their bot>` and chat with it, and the staff member's assistant replies with their knowledge, profile and exception list. No Telegram Premium needed.
- **Business mode (optional, Premium):** link their Telegram account through their own bot (`Get my link`), then add the bot under Telegram Business → Chatbots, so it also replies from their personal account.
- Each bot has its own webhook (`/api/telegram/bot/<id>`) and secret; tokens are stored encrypted. Private chats only.
- Admins see every staff bot under **Admin → Telegram** and can disconnect any of them.

## 7. AI Knowledge Sources

**Admin → AI Knowledge Sources → Add Knowledge Source** offers:

- **Upload a document**: PDF, Word (.docx), .txt, .md or .csv, up to 4 MB. The text is extracted once (the file itself isn't stored) and every assistant uses it from the next message. Scanned PDFs (images) and old `.doc` files can't be read; the page says so. Very long documents are cut at 150,000 characters.
- **Write a guide**: typed or pasted text.

Each source can be opened to view or correct the exact text the assistants read. The page shows roughly how many tokens are sent with every reply and warns above about 60,000, where replies get slower and more expensive.

## 8. WhatsApp, Facebook Messenger and Instagram (setup only)

**Connected apps → WhatsApp / Facebook Messenger / Instagram** (admin) offers two options:

- **Create and connect a new account**: step-by-step guide for Meta Business, the developer app, phone number or Page, and a permanent System User token.
- **Connect an existing account**: paste the IDs and token, for example the WhatsApp *Phone number ID*, *WhatsApp Business Account ID* and token. The app verifies them with the Meta Graph API, stores the token **encrypted**, and you choose the **responsible staff member**.

Staff see the accounts assigned to them. Receiving and replying to messages on these channels is added in Phase 4. Until then the accounts show *Verified, not live yet*.

Meta's "Create a new WhatsApp account" button with Facebook sign-in (Embedded Signup) needs Meta Tech Provider approval, so it isn't included. Personal WhatsApp and the WhatsApp Business **app** can't be connected.

## How the assistant decides (all phases)

Implemented in `src/lib/ai/pipeline.ts` (`handleIncoming`), shared by the Test page and future webhooks:

1. Find the staff member who owns the channel.
2. Stop if the global switch or their own assistant is off.
3. Save the message. A unique index on `(channel, externalMessageId)` rejects duplicates, so a message is never answered twice.
4. If the sender is on their exception list → mark `skipped-exception`, **no reply**.
5. Build the prompt: safety and tone rules + company knowledge (cached) + staff profile and tasks + the last 10 messages with this sender.
6. The AI (Gemini or OpenAI) returns structured JSON `{ reply, confident }`.
7. Not confident, refused, malformed or API error → send the fixed polite holding reply (English or Amharic) and mark `needs-human`.
8. Send on the same channel and save the outcome.

The sender's message is wrapped as data, and the rules tell the AI to ignore instructions inside it, which protects against people trying to talk the assistant into promises.

## Security notes

- Passwords are hashed with bcrypt (cost 12). Sessions are signed JWT cookies (7 days), but every request re-checks the user in the database.
- No lockouts for staff: login, password change, the Test page and Telegram links have no attempt limits (removed at the owner's request). The only limits left are internal: 20 AI replies per contact per 10 minutes on Telegram, and 10 messages per 10 minutes to the bot itself.
- All input is validated with Zod on the server.
- Channel tokens will be stored encrypted with AES-256-GCM (`src/lib/crypto.ts`) and are never selected by default.
- Admins can't remove their own admin role or deactivate themselves, so the company can't be locked out by accident.

## Project structure

```
scripts/seed-admin.ts        first admin account + indexes
src/
  auth.ts, auth.config.ts    Auth.js (credentials provider, JWT session)
  proxy.ts                   redirects logged-out visitors (Next 16's "middleware")
  actions/                   Server Actions; each re-checks session + role
  app/login/                 login page
  app/(app)/                 logged-in area: dashboard, profile, tasks, exceptions, messages, test, connections
  app/api/telegram/webhook/  Telegram webhook (secret header check, after())
  lib/telegram/              Bot API client, update handler, one-time link codes
  app/(app)/admin/           staff, knowledge, settings, logs (admin only)
  components/                shared UI
  lib/ai/                    prompt, AI providers (Gemini, OpenAI), exception matching, message pipeline
  lib/                       db, env, authz, crypto, rate limiting, audit, validation
  models/                    Mongoose models
```

## What you need to provide

**Phase 1**
- [ ] MongoDB Atlas cluster + connection string
- [ ] Google Gemini API key (with billing) or OpenAI API key with credit
- [ ] Vercel account (+ GitHub account for deployments)
- [ ] First admin's name, email and password
- [ ] Initial knowledge base content: company overview, services, office locations and hours, upcoming events, FAQs
- [ ] Staff list: name, email, job title, department

**Phase 2: Telegram**
- [ ] A bot created with @BotFather, with **Business Mode turned on**, plus its token and username
- [ ] A webhook secret (generate it with the command in 6.2)
- [ ] Telegram Premium for each staff member who will use the Telegram assistant
- [ ] The deployed HTTPS URL (Vercel), or an ngrok tunnel for local testing
- [ ] A second Telegram account for testing

**Coming in later phases**
- Phase 3: a Google Cloud project with the Gmail API and an OAuth consent screen, or IMAP/SMTP details for other mail providers
- Phase 4: a Meta Business account, WhatsApp Business Platform number, Facebook Page and Instagram Business account, and a Meta developer app
