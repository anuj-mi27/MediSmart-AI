# MediSmart AI

AI-powered digital healthcare SaaS platform supporting **Patients**, **Doctors**, and **Administrators**.

## Implemented Phases

- **Phase 1 — Public Website & Design System:** Responsive landing experience, clinical design system (Teal/Emerald & Deep Navy), About, Services, Doctor Directory preview, Contact page, reusable UI primitives, and error boundaries.
- **Phase 2 — Authentication, Verification & RBAC:** Server-managed sessions (`HttpOnly`, `SameSite` cookies with rotation), Argon2id password hashing, transactional email verification & password reset, SMS OTP verification, CSRF protection, rate limiting, audit logging, and strict role-based access control (`PATIENT`, `DOCTOR`, `ADMIN`).
- **Phase 3 — Patient Portal:** Patient dashboard overview, profile completion & health metadata, active session & password controls, notifications, reminders CRUD, and patient navigation shell.
- **Phase 4 — Doctor Portal & Verification Gate:** Doctor dashboard, professional profile & completion tracking, verification status & credential resubmission workflow (`PENDING` / `VERIFIED` / `REJECTED` / `NEEDS_ADDITIONAL_INFO`), clinician-scoped consultations & authorized patients views, and clinician settings.
- **Phase 5 — Admin Dashboard & Platform Governance:** System analytics computed from PostgreSQL, user directory with suspension/reactivation & session revocation, doctor verification review & document inspection, platform appointment oversight, sanitized audit log viewer, and admin notifications/settings.
- **Phase 6 — Appointment Booking & Scheduling Engine:** Live verified-doctor discovery (`/patient/doctors`) with search/filters/sorting, backend slot calculation respecting timezone/duration/buffer/overrides/existing bookings, doctor weekly availability & holiday management (`/doctor/availability`), concurrency-safe atomic booking & rescheduling (`pg_advisory_xact_lock`), cancellation, and doctor confirm/reject/complete lifecycle actions.
- **Phase 7 — Medical Records & Secure Document Management:** Multi-step upload workflow (`/patient/records`) with Multer, 10 MB cap, filename sanitization, and magic-byte validation (`PDF`, `JPEG`, `PNG`), isolated private server storage (`rec_<uuid>.bin` outside public folders), in-memory authenticated PDF/image preview & download, metadata editing, retention-safe deletion, patient-controlled doctor sharing consent (`RecordAccessPermission`), clinician record viewer & consultation document uploads (`/doctor/patients`, `/doctor/consultations`), and admin aggregate storage metrics (`/admin/analytics`).
- **Phase 8 — AI Health Assistant:** Dedicated educational AI chat workspace (`/patient/assistant`) backed by `/api/ai/*`, configurable backend AI provider abstraction (`gemini`, `openai`, `anthropic`), strict healthcare educational system instructions, deterministic pre-LLM emergency symptom safety detection, private per-patient conversation persistence (`AIConversation` / `AIMessage`), follow-up context scoped only to the active conversation (never auto-loading records/appointments), safe Markdown rendering, per-user rate limiting, and explicit error/retry states.

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router v7, Lucide Icons, `react-markdown` + `remark-gfm`
- **Backend:** Node.js, Express 5, TypeScript, Zod, Multer
- **Database & ORM:** PostgreSQL + Prisma
- **Security:** Argon2id password hashing, `HttpOnly` `SameSite` session cookies with rotation, double-submit/session-bound CSRF tokens, Helmet CSP headers, strict CORS origin checks, magic-byte file signature checks, advisory-lock booking serialization, and `express-rate-limit`
- **Testing:** Vitest + Supertest (`33` integration/security tests across `7` suites)

---

## Project Structure

```text
├── prisma/
│   ├── schema.prisma          # Database models, enums & indexes
│   ├── migrations/            # Prisma SQL migrations (Phases 2–8)
│   └── seed.ts                # Development-only admin seed script
├── scripts/
│   └── dev-db.ts              # Local embedded PostgreSQL runner (dev convenience)
├── server/
│   ├── src/
│   │   ├── config/            # Zod-validated env config & Prisma client
│   │   ├── middleware/        # Helmet, CORS, CSRF, upload, rate limiters, RBAC guards
│   │   ├── routes/            # /api/{auth,ai,doctors,appointments,patient,doctor,admin,protected}
│   │   ├── services/          # Auth, booking, availability, records, storage, AI provider & safety
│   │   ├── utils/             # Crypto, magic-byte file validation, error helpers, normalization
│   │   └── validation/        # Zod request/query validation schemas
│   └── tests/                 # Integration & security suites (auth, patient, doctor, admin, booking, records, ai)
└── src/
    ├── assets/                # Brand logo & illustrations
    ├── components/            # UI primitives & patient/doctor/admin/records/assistant modules
    ├── context/               # AuthContext (/api/auth/me)
    ├── layouts/               # MainLayout, AuthLayout, PatientLayout, DoctorLayout, AdminLayout
    ├── pages/                 # Public, auth, Patient, Doctor, and Admin portal routes
    └── services/              # Typed frontend API clients (authApi, bookingApi, recordsApi, aiApi, etc.)
```

---

## Environment Variables

Copy `.env.example` to `.env` and set strong random secrets before running:

```bash
cp .env.example .env
```

Key environment variables:
- `DATABASE_URL`: PostgreSQL connection string (defaults to local `127.0.0.1:5432/medismart_ai`).
- `SESSION_SECRET`, `TOKEN_HMAC_SECRET`, `OTP_HMAC_SECRET`: Minimum 32-character secrets for session cookies, verification/reset tokens, and OTP HMAC hashing.
- `APP_ORIGIN` / `CORS_ORIGINS`: Allowed frontend origin(s), e.g., `http://localhost:5173`.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`: Transactional email config. Leave `SMTP_HOST` empty in development to use the **Development-Only Email Outbox**.
- `SMS_PROVIDER`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`: Set `SMS_PROVIDER="twilio"` in production; `"dev-mock"` enables the **Development-Only Mock OTP Provider** locally.
- `AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY`, `AI_BASE_URL`, `AI_TIMEOUT_MS`, `AI_MAX_OUTPUT_TOKENS`: Backend-only configuration for the Phase 8 AI Health Assistant (`gemini`, `openai`, or `anthropic`). Never expose `AI_API_KEY` to Vite/React. When unset, `/api/ai/status` reports unconfigured and chat returns `503 AI_PROVIDER_NOT_CONFIGURED` rather than fabricating responses.
- `PRIVATE_STORAGE_DIR` *(optional)*: Custom directory path for Phase 7 private file storage (defaults to `.private_storage/` in dev and `.private_storage_test/` in test, isolated outside public web directories).
- `DEV_ADMIN_EMAIL`, `DEV_ADMIN_PASSWORD`, `DEV_ADMIN_PHONE`: Optional environment variables used by `npm run prisma:seed` in non-production environments.

---

## Running Locally

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Start PostgreSQL:**
   Ensure local PostgreSQL matches `DATABASE_URL` in `.env`, or run the built-in local Postgres runner:
   ```bash
   npm run dev:db
   ```

3. **Apply migrations & generate Prisma Client:**
   ```bash
   npx prisma migrate deploy && npx prisma generate
   ```

4. **(Optional) Seed a development-only Admin account:**
   ```bash
   DEV_ADMIN_EMAIL="admin@medismart-ai.example" DEV_ADMIN_PASSWORD="StrongDevPassword!2026" npm run prisma:seed
   ```

5. **Run Express API (`:4000`) and Vite frontend (`:5173`):**
   ```bash
   npm run dev
   ```
   Open `http://localhost:5173`.

---

## Testing & Production Build

Ensure PostgreSQL is running (e.g., via `npm run dev:db`), then run:

```bash
npm test
```

Build both frontend and server TypeScript bundles:

```bash
npm run build
```

---

## Deploying to Vercel

MediSmart AI includes both [vercel.json](vercel.json) and the Express serverless adapter [api/[...all].js](api/[...all].js), so both the Vite React frontend (`/`) and backend REST API (`/api/*`) deploy together on Vercel with SPA fallback routing enabled.

### Required Vercel Environment Variables (Production & Preview)

Configure these in **Vercel Project → Settings → Environment Variables**:

- **Database (Required):**
  - `DATABASE_URL`: Production PostgreSQL connection string (e.g., Neon, Supabase, or Vercel Postgres with SSL `?sslmode=require`). Run `npx prisma migrate deploy` once against the production DB before first login/registration.
- **Session & Crypto Secrets (Required — 32+ random characters each):**
  - `SESSION_SECRET`
  - `TOKEN_HMAC_SECRET`
  - `OTP_HMAC_SECRET`
- **Origin & Cookie Settings (Optional on same-origin Vercel, required if splitting frontend/backend):**
  - `APP_ORIGIN`: `https://mediismartai.vercel.app` (auto-inferred from Vercel system env vars when omitted)
  - `CORS_ORIGINS`: `https://mediismartai.vercel.app`
  - `CROSS_SITE_COOKIES`: `false` for same-origin Vercel deployment (`true` only if hosting frontend and backend on separate domains via `VITE_API_URL`)
  - `VITE_API_URL`: Leave empty when using Vercel's built-in `/api/*` serverless routes; set to `<BACKEND_ORIGIN>/api` if deploying Express separately.
- **Email Verification Provider (Required for registration & password reset in production):**
  - `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`
- **SMS OTP Provider (Required for phone verification in production):**
  - `SMS_PROVIDER`: `"twilio"`
  - `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`
- **AI Health Assistant (Required for live `/patient/assistant` completions):**
  - `AI_PROVIDER` (`gemini` | `openai` | `anthropic`), `AI_MODEL`, `AI_API_KEY`

---

## Production Notes

- **Private Document Storage:** [storageService.ts](server/src/services/storageService.ts) defines a `PrivateStorageProvider` abstraction (`saveFile`, `readFile`, `deleteFile`) intended to be backed by encrypted private cloud object storage (e.g., S3, GCS, or Azure Blob Storage with Block Public Access) in production deployments.
- **Medical Disclaimer:** The MediSmart AI Health Assistant provides educational health information only and is not a substitute for professional medical diagnosis, prescribing, or emergency care.
