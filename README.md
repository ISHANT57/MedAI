# MedAI

AI-assisted clinical decision support for first-contact health workers: turn free-text symptoms into a SOAP note and triage decision, check prescriptions for safety issues, and keep a simple patient registry.

![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Drizzle-4169E1?logo=postgresql&logoColor=white)

**Live demo:** https://health-triage-ai--ishantbhoyar59.replit.app

![MedAI clinical dashboard](attached_assets/image_1777781336293.png)

## Overview

Health workers in places with few specialists often have to decide alone whether a patient can be managed locally or needs urgent referral, and whether a prescription is safe. MedAI takes a plain-language case description, runs it through a rule-based danger-sign check, and then asks an LLM (Google Gemini, called through the OpenAI SDK) for a structured SOAP note, a triage decision, red flags and a confidence score. The server validates and normalises the model output before storing it, and every analysis and prescription check is saved to PostgreSQL so it shows up in patient history and on the dashboard.

## Features

- **AI Case Builder**: free-text symptoms (typed or dictated with browser voice input) plus optional vitals produce a SOAP note, a "Manage locally" / "Refer urgently" decision, severity, red flags and a confidence score. The model's commentary streams to the page while it works (Server-Sent Events).
- **Safety layers around the model**: an LLM input check that rejects non-medical input, a regex "triage booster" that flags danger signs (SpO2 < 92%, breathlessness, altered consciousness, seizures, shock, chest pain with radiation, severe dehydration, heart rate extremes) before the AI call, and checks that keep severity and decision consistent. Numbers in the output that are not in the input are flagged as possible hallucinations.
- **Explainability**: a "Why this decision?" panel and a low-confidence warning.
- **Urgent-case actions**: download a referral letter as a PDF (jsPDF), a call link for ambulance number 108, and a "find nearest hospital" Google Maps search.
- **English / Hindi** toggle on the Case Builder, plus four built-in demo cases.
- **Vitals panel**: BP, heart rate, SpO2, temperature and respiratory rate, flagged against fixed thresholds.
- **Prescription Safety Checker**: flags duplicates, overdose risk, drug-drug interactions and contraindications/allergy conflicts, with severity and a suggested safer alternative where the model gives one.
- **Patient Registry**: create, view, edit and delete patients (age, gender, blood group, conditions, allergies, current medications, emergency contact). Each patient has an Emergency Summary Card with rule-based precautions.
- **History & Records**: case analyses and prescription checks in tabs, with search plus severity (cases) and safe/unsafe (prescriptions) filters.
- **Dashboard**: patient/case/prescription counts, referrals today, average confidence, a 12-week case heatmap, and charts for cases over the last 7 days, severity distribution and risk types.
- Light and dark theme.

## Tech stack

- **Frontend:** React 19, Vite 7, Tailwind CSS 4, shadcn/ui (Radix), TanStack Query, wouter, Recharts, jsPDF
- **Backend:** Node.js 24, Express 5, pino logging, esbuild bundle
- **Database:** PostgreSQL with Drizzle ORM (`drizzle-kit push` for schema sync)
- **AI:** `gemini-2.0-flash` and `gemini-2.0-flash-lite` through Gemini's OpenAI-compatible endpoint, using the `openai` npm SDK
- **API contract:** OpenAPI 3 spec, with Orval generating Zod schemas (server validation) and React Query hooks (client)
- **Tooling:** pnpm workspaces monorepo, TypeScript 5.9

## How it works

```mermaid
flowchart LR
    UI[React app] -->|/api/medai/*| API[Express API]
    API --> RB[Rule-based danger-sign check]
    RB --> LLM[Gemini via OpenAI SDK]
    LLM --> V[Output validation and normalisation]
    V --> DB[(PostgreSQL)]
    DB --> API
```

1. The Case Builder posts symptoms (plus any vitals) to `POST /api/medai/analyze-symptoms/stream`.
2. The server runs the regex danger-sign check and, if anything matches, prepends a "do not downgrade" warning to the prompt.
3. It streams a short clinical commentary from the model, then makes a second call that must return JSON (`S`, `O`, `A`, `P`, `red_flags`, `decision`, `confidence`, `severity`).
4. The output is capped, mapped to the internal triage values, made consistent (high severity always means referral), checked for invented numbers, and saved as a case record.
5. Prescription checks follow the same pattern via `POST /api/medai/check-prescription`.

The dashboard reads aggregates from `GET /api/medai/stats`. In production the Express server also serves the built frontend, so the whole app runs as one process.

### API routes

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/healthz` | Health check |
| POST | `/api/medai/analyze-symptoms` | SOAP analysis and triage (JSON response) |
| POST | `/api/medai/analyze-symptoms/stream` | Same analysis, streamed over SSE (used by the UI) |
| POST | `/api/medai/check-prescription` | Prescription safety check |
| GET / POST | `/api/medai/patients` | List / create patients |
| GET / PUT / DELETE | `/api/medai/patients/:id` | Read / update / delete a patient |
| GET | `/api/medai/case-records` | Case history (optional `patientId`) |
| GET | `/api/medai/prescription-records` | Prescription history (optional `patientId`) |
| GET | `/api/medai/stats` | Dashboard statistics |

There is no authentication on these routes.

## Getting started

This project was built on Replit as a pnpm-workspace template. On Replit it runs as-is: the `.replit` config starts the frontend and API as separate services and routes `/` and `/api` to them. Running it elsewhere takes a few extra steps, described below.

### Prerequisites

- Node.js 24
- pnpm (the root `preinstall` script blocks npm and yarn)
- PostgreSQL
- A Google Gemini API key

**Platform note:** `pnpm-workspace.yaml` removes the native binaries of esbuild, Rollup, LightningCSS and Tailwind's Oxide engine for every platform except linux-x64, because Replit only runs on linux-x64. On linux-x64 (including WSL and Docker) install works as-is. On macOS or Windows you will need to delete the relevant entries in the `overrides` block before installing.

### Environment variables

| Name | Used by | Notes |
|---|---|---|
| `DATABASE_URL` | `lib/db` | PostgreSQL connection string |
| `AI_INTEGRATIONS_OPENAI_BASE_URL` | `lib/integrations-openai-ai-server` | OpenAI-compatible base URL. The code calls Gemini models, so use Gemini's endpoint (`render.yaml` sets `https://generativelanguage.googleapis.com/v1beta/openai/`) |
| `AI_INTEGRATIONS_OPENAI_API_KEY` | `lib/integrations-openai-ai-server` | API key for that endpoint |
| `PORT` | API server, Vite | Required by the API server. Vite defaults to 3000 |
| `NODE_ENV` | API server | When `production`, the API also serves the built frontend |
| `BASE_PATH` | Vite | Optional, defaults to `/` |
| `LOG_LEVEL` | API server | Optional, defaults to `info` |

### Install and run (single process, as on Render)

The frontend calls the API on relative `/api/...` paths and the Vite dev server has no proxy, so the easiest way to run locally is the production setup, where Express serves both.

```bash
pnpm install

export DATABASE_URL=postgres://...
export AI_INTEGRATIONS_OPENAI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/
export AI_INTEGRATIONS_OPENAI_API_KEY=your-key

# create / sync tables
pnpm --filter @workspace/db run push

# build frontend and API
pnpm --filter @workspace/medai run build
pnpm --filter @workspace/api-server run build

# run from the repo root (static files are resolved from the working directory)
NODE_ENV=production PORT=8080 node artifacts/api-server/dist/index.mjs
```

Then open http://localhost:8080.

For development with hot reload, run `pnpm --filter @workspace/api-server run dev` (with `PORT=8080`) and `pnpm --filter @workspace/medai run dev`, and put a reverse proxy in front that sends `/api` to the API and everything else to Vite.

### Other commands

- `pnpm run typecheck`: typecheck all packages
- `pnpm --filter @workspace/api-spec run codegen`: regenerate Zod schemas and React Query hooks from `lib/api-spec/openapi.yaml`

Avoid the root `pnpm run build` outside Replit: it also builds `artifacts/mockup-sandbox` (a Replit design-canvas package), which needs `PORT` and `BASE_PATH` set.

### Deploying

`render.yaml` is a Render Blueprint: a free PostgreSQL database plus a Node web service that builds the frontend and API, then runs `render-start.sh` (schema push, then start the server). You supply the API key in the Render dashboard.

## Project structure

```
artifacts/
  medai/            React + Vite frontend (pages: dashboard, analyze, prescription, patients, records)
  api-server/       Express API (routes in src/routes/medai)
  mockup-sandbox/   Replit design-canvas preview server, not part of the app
lib/
  api-spec/         OpenAPI spec + Orval codegen config
  api-zod/          Generated Zod schemas
  api-client-react/ Generated React Query hooks
  db/               Drizzle schema (patients, case_records, prescription_records)
  integrations-openai-ai-server/  OpenAI SDK client configured from env
render.yaml         Render deployment blueprint
render-start.sh     Production start script
```

## Disclaimer

MedAI is a demonstration project. It is not a medical device, has not been clinically validated, and is not a substitute for professional medical advice, diagnosis or treatment. AI output can be wrong. Do not use it to make real clinical decisions, and do not enter real patient data into the public demo.
