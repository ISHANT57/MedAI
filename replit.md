# MedAI — Clinical Decision Support

## Overview

AI-powered clinical decision support platform built as a pnpm workspace monorepo. Designed for first-contact healthcare workers in resource-constrained settings.

## Features

- **AI Case Builder** — Free-text symptom input → structured SOAP note + triage decision (refer immediately / urgent care / routine care / self care) with confidence score and red flags
- **Prescription Safety Checker** — Detects duplicate ingredients, overdose risks, drug-drug interactions, and contraindications
- **Patient Registry** — Full CRUD for patient profiles with blood group, conditions, allergies, and current medications
- **Emergency Summary Card** — Per-patient view showing critical info at a glance
- **History & Records** — Tabbed audit trail for case analyses and prescription checks
- **Dashboard** — Live stats: total patients, cases analyzed, prescriptions checked, warnings issued, referrals today, avg confidence

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **Frontend**: React + Vite + Tailwind CSS (deep teal/navy clinical theme) at `/`
- **Backend**: Express 5 at `/api`
- **Database**: PostgreSQL + Drizzle ORM
- **AI**: OpenAI GPT via Replit AI Integrations (`AI_INTEGRATIONS_OPENAI_BASE_URL`, `AI_INTEGRATIONS_OPENAI_API_KEY`)
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec → React Query hooks + Zod schemas)
- **UI components**: shadcn/ui (Radix primitives)

## Architecture

```
artifacts/
  medai/          — React+Vite frontend (port $PORT, path /)
  api-server/     — Express API server (port 8080, path /api)

lib/
  api-spec/       — OpenAPI 3.0 spec (openapi.yaml) + codegen config
  api-zod/        — Generated Zod schemas from spec
  api-client-react/ — Generated React Query hooks from spec
  db/             — Drizzle schema + migrations
    schema/
      patients.ts
      case_records.ts
      prescription_records.ts
  integrations-openai-ai-server/ — OpenAI client for server use
  integrations-openai-ai-react/  — OpenAI hooks for client use
```

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)

## API Routes

| Method | Path | Description |
|--------|------|-------------|
| POST | /api/medai/analyze-symptoms | AI SOAP analysis + triage |
| POST | /api/medai/check-prescription | Prescription safety check |
| GET | /api/medai/patients | List all patients |
| POST | /api/medai/patients | Create patient |
| GET | /api/medai/patients/:id | Get patient |
| PUT | /api/medai/patients/:id | Update patient |
| DELETE | /api/medai/patients/:id | Delete patient |
| GET | /api/medai/case-records | List case records |
| GET | /api/medai/prescription-records | List prescription records |
| GET | /api/medai/stats | Dashboard stats |

## Codegen Note

Orval `mode: "split"` with `client: "zod"` overwrites `lib/api-zod/src/index.ts`. The codegen script in `lib/api-spec/package.json` rewrites it to `export * from "./generated/api"` only after generation to prevent TS2308 duplicate export errors.
