# FlagLens Web Dashboard (Frontend)

React + TypeScript + TanStack Start dashboard for **FlagLens** — a static Python feature-flag dependency and interaction-risk analyzer (companion backend repository: [`SethuRam-2007/flaglens`](https://github.com/SethuRam-2007/flaglens)).

> **Static-Only Upload Guarantee**: Uploaded Python `.zip` archives are never imported or executed by FlagLens. Generated `pytest` generation and runtime execution controls are enabled exclusively when the bundled `sample_app` demo workspace is explicitly selected.

---

## Key Frontend Capabilities

- **Authenticated Multi-User Session (`AuthProvider` / `AuthGate`)**: Supports login, optional registration (`FLAGLENS_ALLOW_REGISTRATION`), logout with server-side session revocation (`POST /auth/logout`), and automatic HTTP `401` expiry cleanup.
- **Clean Initial Workspace & Explicit Sample Demo**: Opens on a clean **unselected workspace** (`No project selected`, `0` dashboard metrics, zero pre-loaded `sample_app` API calls). Users can upload their own `.zip` archive or explicitly click **Load Sample Demo** / choose `sample_app` from the project selector.
- **Synchronized Project Switching & Stale-Response Protection**: Switching or deleting projects aborts in-flight `AbortController` requests, cancels previous-project React Query keys, clears local filter/selection states and mutation banners, and prevents slow responses from overwriting the active workspace.
- **Synchronous & Asynchronous Analysis Workflows**:
  - **Analyze Project (`POST /analyze`)**: Immediate interactive analysis requiring only the FastAPI backend.
  - **Analyze Async (`POST /jobs/analyze`)**: Polls `GET /jobs/{job_id}` (`Queued` → `Running` → `Succeeded` / `Failed` / `Expired`) and fetches `GET /jobs/{job_id}/results`; requires loopback backend access, Redis, and the FlagLens worker process.
- **Eight Synchronized Routes (`src/routes/`)**:
  - **Static analysis group**: `/` (`Analysis summary`), `/flags` (`Feature discovery` + dynamic/unsupported pattern warnings), `/graph` (`Dependency graph` with interactive SVG canvas, shared variables, `Async Dispatch` filter, and dashed cyan `dispatches_async` Celery edges), `/risks` (`Risk Intelligence` pairwise scores `0–100` and AST evidence breakdown), `/explain` (`Analysis explanation` with static-inference vs. confirmed-failure status).
  - **Verification & pipeline group**: `/tests` (`Test generation`), `/results` (`Verification`), `/pipeline` (`Analysis pipeline` stage diagram + sync/async triggers). Uploaded projects display explicit static-only guard panels on `/tests` and `/results`.

---

## Prerequisites & Configuration

- **Node.js `18+` / `20+`** and **`npm`**
- Running **FlagLens FastAPI Backend** (default `http://127.0.0.1:8000`, configured with `FLAGLENS_AUTH_SECRET` >= 32 chars and matching `FLAGLENS_CORS_ORIGINS`)

### Environment Setup (`.env`)

Copy `.env.example` or create `.env` in `pixel-perfect-recreation-2453`:

```powershell
Set-Content -Path .env -Value "VITE_API_BASE_URL=http://127.0.0.1:8000"
```

---

## Local Development (Windows PowerShell)

1. **Start the FlagLens backend** (in the `flaglens` repository root):

```powershell
$env:FLAGLENS_ENV = "development"
$env:FLAGLENS_ALLOW_REGISTRATION = "true"
$env:FLAGLENS_CORS_ORIGINS = "http://localhost:8080,http://127.0.0.1:8080,http://localhost:8081,http://127.0.0.1:8081,http://localhost:5173,http://127.0.0.1:5173"
$env:FLAGLENS_AUTH_SECRET = (python -c "import secrets; print(secrets.token_hex(32))")
python backend/run_server.py
```

_(Optional for **Analyze Async** in a separate terminal from `flaglens` with Redis running on `127.0.0.1:6379`: set `$env:PYTHONPATH = "backend"`, `$env:FLAGLENS_REDIS_URL = "redis://127.0.0.1:6379/0"`, and run `python -m app.worker`.)_

2. **Start the React UI** (in `pixel-perfect-recreation-2453`):

```powershell
npm install
npm run dev
```

Open the local URL printed by Vite (typically `http://localhost:8080` or the next available port such as `8081`; confirm that exact origin is included in the backend's `FLAGLENS_CORS_ORIGINS`).

---

## ZIP Upload Constraints

The **Upload Python Project (.zip)** form validates client-side extension, non-empty size, and `5 MB` cap before sending multipart `FormData` to `POST /projects/upload`. The backend additionally enforces `10 MiB` extracted size, `200` max entries, depth `10`, `.py`-only UTF-8 text files, and rejects traversal/symlinks/binaries/encrypted archives. Deleting an uploaded project immediately resets the active workspace to `No project selected`.

---

## Verification Scripts

Run from `pixel-perfect-recreation-2453`:

```powershell
npx tsc --noEmit   # TypeScript typecheck (strict + exactOptionalPropertyTypes)
npm test           # Vitest suite (vitest run)
npm run lint       # ESLint + Prettier formatting checks
npm run build      # Vite + Nitro production build
```

Current frontend test suites (`5` files, `34` tests under `src/test/`) run in `jsdom` with mocked `fetch` responses covering API contracts, routing, auth/401 revocation, async job polling, workspace synchronization, cancellation on rapid switching, static-only upload restrictions, and `Async Dispatch` graph rendering. Live end-to-end UI testing requires starting the backend (plus Redis + worker for async jobs).

---

## Known Limitations

- `/jobs/*` async endpoints require loopback access to the backend (`127.0.0.1` / `localhost`) without forwarded reverse-proxy headers (`HTTP 403` otherwise); when Redis or the worker is offline, use **Analyze Project** (`POST /analyze`).
- On very large uploaded repositories (`7,500+` graph nodes/edges), `/graph` node and edge tables render unpaginated lists; unflagged Celery task callers appear in the **Asynchronous Celery Dispatches** summary and relationship list rather than as standalone focal-canvas columns.
- Clicking **Delete** on an uploaded project deletes it immediately without a confirmation modal.
