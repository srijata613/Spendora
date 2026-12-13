 <div align="center">
  <h1>Spendora</h1>
  <p><strong>Your personal finance workspace.</strong></p>
  <p>Bring accounts, transactions, budgets, bills, goals, and financial insights together in one place.</p>
  <p>
    <a href="https://spendora-omega.vercel.app">Live application</a>
    ·
    <a href="https://github.com/srijata613/Spendora">Source repository</a>
  </p>
</div>

<p align="center">
  <img src="public/banner.png" alt="Spendora personal finance workspace banner" width="100%" />
</p>

---

## Overview

Spendora is an AI-assisted personal finance application built to make everyday money management easier to understand and maintain. It gives users a central place to record income and expenses, organize financial accounts, plan budgets, monitor recurring payments, and review their overall financial position.

The application combines a Next.js interface with server-side actions, PostgreSQL persistence, scheduled workflows, and optional AI and email integrations. Financial information is organized around the user's selected base currency, while individual accounts and financial records can retain their own currencies.

## Features

### Accounts and transactions

- Create and manage multiple financial accounts.
- Set a default account and maintain account-specific currencies and balances.
- Share accounts with other Spendora users and manage membership.
- Record, edit, filter, search, and bulk-delete income and expense transactions.
- Track recurring transactions and review transaction history across accounts.
- Scan a receipt with Gemini to extract transaction details for review.

### Budgets and spending insights

- Set an overall monthly budget.
- Create category-level budgets and configure rollover behavior.
- Review budget progress and threshold alerts.
- Explore spending summaries, category breakdowns, financial-health indicators, and anomaly insights.
- View supported multi-currency summaries in the configured base currency.

### Bills, subscriptions, and debt

- Maintain bill records, due dates, payment history, and reminders.
- Track recurring transactions as expected recurring income or payments, including subscription-style expenses.
- Manage debts, balances, interest rates, minimum payments, and payment due days.
- Configure a debt repayment strategy and record payments.

### Financial workspace

- **Financial Calendar:** month, week, day, and agenda views for relevant financial events, with filters and links back to the related Spendora area.
- **Savings Goals:** create goals, set targets and dates, record contributions, and review progress.
- **Net Worth:** combine financial account balances, debt, manually tracked assets, and manually tracked liabilities; review recorded history.
- **Notification Center:** view in-app alerts, manage read status, and configure reminder preferences.

### AI and automation

- Ask the Spendora AI assistant questions about recorded financial activity.
- Keep conversations available through saved chat history.
- Use AI-assisted intent parsing for supported finance questions.
- Run recurring and scheduled workflows through Inngest, including recurring transaction processing, budget alerts, bill reminders, monthly reports, financial notifications, net-worth snapshots, and account-deletion processing.
- Send configured email notifications through Resend.

### Security and access

- Clerk authentication for sign-up, sign-in, and protected application routes.
- Server-side data access and account-membership checks.
- Arcjet protection for configured rate-limited and security-sensitive actions.

> Spendora is a personal finance tracking tool, not a bank, payment processor, tax service, or investment adviser. It does not connect to bank accounts or execute external transfers. Users are responsible for the accuracy of information they enter.

## Technology

| Area | Tools |
| --- | --- |
| Web application | Next.js 16 (App Router), React 19 |
| Styling and UI | Tailwind CSS 4, Radix UI, shadcn/ui components, Lucide icons |
| Authentication | Clerk |
| Database | PostgreSQL |
| ORM and database client | Prisma 7 with `@prisma/adapter-pg` |
| AI | Google Gemini (`@google/generative-ai`) |
| Background jobs | Inngest |
| Email | Resend and React Email |
| Application protection | Arcjet |
| Charts and visualizations | Recharts |
| Validation and forms | Zod, React Hook Form |
| Hosting | Vercel |

## Application architecture

```text
Browser
  │
  ▼
Next.js App Router
  ├── Pages and React components
  ├── Clerk authentication
  ├── Server Actions
  │     ├── User and account access
  │     ├── Financial calculations
  │     └── Transaction and workspace operations
  └── API Routes
        └── /api/inngest
              │
              ▼
        Inngest workflows
        ├── Recurring transactions
        ├── Budget and bill reminders
        ├── Monthly reports
        ├── Financial notifications
        └── Net-worth snapshots

Server-side application code
  ├── Prisma 7 + PostgreSQL
  ├── Gemini AI services
  ├── Resend email service
  └── Arcjet security rules
```

## Repository layout

```text
Spendora/
├── actions/                 # Server Actions and financial operations
├── app/
│   ├── (auth)/              # Sign-in and sign-up routes
│   ├── (main)/              # Dashboard and authenticated workspace pages
│   ├── api/inngest/         # Inngest webhook and function registration
│   ├── icon.png             # Next.js application icon
│   ├── apple-icon.png       # Apple touch icon
│   └── favicon.ico          # Browser favicon
├── components/              # Feature components and reusable UI
├── data/                    # Static application data
├── emails/                  # React Email templates
├── hooks/                   # Shared React hooks
├── lib/
│   ├── ai/                  # AI intent parsing
│   ├── email/               # Email delivery helpers
│   ├── inngest/             # Background functions and schedules
│   ├── security/            # Security integrations
│   └── ...                  # Database, currency, and finance utilities
├── prisma/
│   ├── migrations/          # Versioned database migrations
│   └── schema.prisma        # Database schema
├── public/                  # Static assets, logo, banner, and app icon
├── prisma.config.ts
├── next.config.mjs
└── package.json
```

## Getting started

### Requirements

- Node.js **20.19.0 or newer**.
- npm.
- A PostgreSQL database that is dedicated to development.
- A Clerk application for authentication.
- API credentials for the integrations you intend to use (Gemini, Arcjet, Resend, and Inngest).

### 1. Clone the repository

```bash
git clone https://github.com/srijata613/Spendora.git
cd Spendora
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env.local` file in the project root. Do not commit this file or share its secrets.

```dotenv
# Clerk authentication
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=

# PostgreSQL
DATABASE_URL=
# Optional direct connection for Prisma CLI migrations
DIRECT_URL=

# Google Gemini: AI assistant, intent parsing, and receipt scanning
GEMINI_API_KEY=

# Arcjet: application protection and rate limiting
ARCJET_KEY=

# Resend: outbound email
RESEND_API_KEY=
RESEND_FROM_EMAIL=

# Inngest Cloud credentials (when using Inngest Cloud)
INNGEST_EVENT_KEY=
INNGEST_SIGNING_KEY=
```

| Variable | Required for | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Authentication | Clerk publishable key for the client. |
| `CLERK_SECRET_KEY` | Authentication | Clerk secret key for server-side authentication. |
| `DATABASE_URL` | Core application | PostgreSQL connection used by the application at runtime. |
| `DIRECT_URL` | Prisma CLI, when available | Optional direct database connection. `prisma.config.ts` prefers it for CLI operations and falls back to `DATABASE_URL`. |
| `GEMINI_API_KEY` | AI features | Used by the AI assistant, intent parser, receipt scanning, and AI-backed background reporting. |
| `ARCJET_KEY` | Security protection | Used by Arcjet rules for configured protection and rate limiting. |
| `RESEND_API_KEY` | Email delivery | Required when sending emails. |
| `RESEND_FROM_EMAIL` | Production email delivery | Use a sender address verified with Resend. A development fallback is configured in the email helper. |
| `INNGEST_EVENT_KEY` | Inngest Cloud | Configure with the value issued by Inngest when using its hosted service. |
| `INNGEST_SIGNING_KEY` | Inngest Cloud | Configure with the signing key issued by Inngest when using its hosted service. |

The application can be started with integrations configured as needed, but features that depend on an unconfigured provider will not work. Clerk and PostgreSQL are required for the authenticated application. Gemini, Arcjet, Resend, and Inngest credentials should be configured before enabling the corresponding production features and workflows.

### 4. Generate Prisma Client

```bash
npx prisma generate
```

### 5. Apply the existing migrations to your development database

```bash
npm run db:migrate:deploy
```

This applies the committed migration history to the database configured for this environment. For local schema development, `npm run db:migrate:dev` is available, but it must only be run against an isolated development database.

### 6. Start the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Available scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Next.js development server. |
| `npm run build` | Create a production build. |
| `npm run start` | Start the production server locally. |
| `npm run lint` | Run ESLint. |
| `npm run prisma:generate` | Generate Prisma Client. |
| `npm run db:migrate:dev` | Create/apply a development migration. Use only with a development database. |
| `npm run db:migrate:deploy` | Apply committed migrations to the configured database. |
| `npm run db:studio` | Open Prisma Studio for the configured database. |
| `npm run security:audit` | Run `npm audit` at the moderate severity threshold. |
| `npm run email` | Start the React Email development preview. |

There is currently no `test` script defined in `package.json`.

## Background workflows

Spendora registers its Inngest functions through the Next.js route at:

```text
/api/inngest
```

When deploying, configure the application URL and environment credentials in the Inngest dashboard, then sync the deployed endpoint. The registered functions handle scheduled and event-driven work such as recurring transactions, budget checks, bill reminders, monthly reports, financial notifications, net-worth snapshots, and account-deletion requests.

Email delivery is handled through Resend. In production, configure a verified sender using `RESEND_FROM_EMAIL` before relying on outbound reminders or reports.

## Database and deployment safety

Spendora stores sensitive financial records. Use a separate PostgreSQL database for local development and QA. Do not point a local development environment at a production database.

For production deployments:

1. Back up the database and review the migration being released.
2. Apply committed migrations with `npm run db:migrate:deploy`.
3. Do not run `npm run db:migrate:dev`, `prisma migrate reset`, or `prisma db push` against production.
4. Configure production environment variables in the hosting provider and verify the deployment and background workflows after release.

The project is configured for Vercel deployment. The Inngest endpoint must also be reachable by the configured Inngest environment for scheduled workflows to run.

## Contributing

1. Create a branch for your change.
2. Keep financial calculations, currency handling, ownership checks, and recurring-job behavior consistent with the existing data model.
3. Run the available checks before opening a pull request:

   ```bash
   npm run lint
   npm run build
   npx prisma validate
   ```

4. Include or update tests when changing money-critical behavior. The repository currently does not define an automated test script.

## License

This project is distributed under the MIT License. See [LICENSE](LICENSE) for details.
