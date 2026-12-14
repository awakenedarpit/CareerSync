# CarrerSync — Full-Stack Vercel Deployment Guide

CarrerSync is configured for **single-project full-stack deployment on Vercel**, hosting both:
1. **Frontend**: React 19 + TypeScript + Vite SPA (`client/dist`) served via Vercel's Global Edge CDN.
2. **Backend API**: Express 5 + Drizzle ORM + Neon Serverless PostgreSQL (`api/index.ts` → `server/src/app.ts`) running as a Vercel Serverless Function.

---

## 1. What Was Customized for Vercel

| Component | File | Purpose |
| :--- | :--- | :--- |
| **Serverless API Entrypoint** | `api/index.ts` | Exports the Express 5 `app` from `server/src/app.ts` as a Vercel Serverless Function. |
| **Vercel Routing & Build** | `vercel.json` | Installs both `client` and `server` dependencies, builds `client/dist`, rewrites `/api/(.*)` and `/health` to `/api`, and falls back `/(.*)` to `/index.html` for React Router SPA routes. |
| **Read-Only FS Protection** | `server/src/storage/local.storage.ts` | Automatically maps relative `LocalStorageEngine` directories to `/tmp` when `VERCEL=1` so temporary local storage never fails with `EROFS`. |
| **WebSocket Fallback** | `client/src/services/realtimeClient.js` | Automatically enters HTTP/simulation fallback off-localhost when `VITE_WS_URL` is unset (since Vercel Serverless Functions do not host persistent WebSockets on `:5050`). |

---

## 2. Vercel Project Settings

When importing this repository into Vercel:
- **Framework Preset**: `Vite` (auto-detected from `vercel.json`)
- **Root Directory**: `.` (repository root — **do not** set to `client`, otherwise `api/index.ts` will not be deployed)
- **Install Command**: `npm install --prefix client && npm install --prefix server` (configured in `vercel.json`)
- **Build Command**: `npm run build --prefix client` (configured in `vercel.json`)
- **Output Directory**: `client/dist` (configured in `vercel.json`)

---

## 3. Required Environment Variables on Vercel

Add these in **Vercel Dashboard → Project → Settings → Environment Variables**:

### Core & Database (Required)
| Variable | Description |
| :--- | :--- |
| `NODE_ENV` | `production` |
| `ENVIRONMENT` | `production` |
| `DATABASE_URL` | Neon PostgreSQL **pooled** connection string (`postgresql://...`) |
| `DATABASE_URL_UNPOOLED` | Neon PostgreSQL **direct** connection string (used for migrations) |
| `JWT_SECRET` | Cryptographically random secret (min 32 chars) |
| `JWT_EXPIRES_IN` | `7200` (2 hours) |

### Storage (Recommended: AWS S3 for persistent documents)
> **Note**: Vercel `/tmp` storage is ephemeral across serverless invocations. Set `STORAGE_PROVIDER=s3` for persistent resumes, certificates, and evidence.
| Variable | Description |
| :--- | :--- |
| `STORAGE_PROVIDER` | `s3` (or `local` for ephemeral `/tmp` testing) |
| `AWS_ACCESS_KEY_ID` | IAM User Access Key ID |
| `AWS_SECRET_ACCESS_KEY` | IAM User Secret Access Key |
| `AWS_REGION` | e.g. `ap-south-1` |
| `AWS_S3_BUCKET` | Private S3 bucket name |

### Optional
| Variable | Description |
| :--- | :--- |
| `GEMINI_API_KEY` | Google Gemini API key (optional; deterministic rule-based fallback is active if omitted) |
| `VITE_API_URL` | Optional; defaults to `/api/v1` (same-origin rewrite, no CORS issues) |
| `VITE_WS_URL` | Optional; set only if connecting to an external WebSocket server |
| `ALLOWED_ORIGINS` | Optional comma-separated custom domain origins (`*.vercel.app` is already allowed) |

---

## 4. Deploy via Vercel CLI (Optional)

```bash
npm i -g vercel
vercel --prod
```
