# CarrerSync Phase 21.2 — Portal Panel Loading & Navigation Audit

**Date:** November 23, 2026  
**Environment:** macOS Development (Antigravity)  
**Budget:** Strict ₹0 (No paid services, No billing activation, No Cloudflare)  
**Architecture:** React 18, TypeScript, Vite, Node.js + Express, Neon PostgreSQL, Drizzle ORM  

---

## 1. Executive Summary

Phase 21.2 conducted a rigorous audit of all functional panels across the four primary CarrerSync portals:
1. **Student Portal**
2. **Super Admin Portal**
3. **Recruiter Portal**
4. **T&P Admin Portal**

Prior to Phase 21.2, multiple panels suffered from navigation failures, broken route parameter bindings, missing client services, unhandled null references, unpersisted local component state, or decoupled mock data that did not interact with the underlying PostgreSQL database.

---

## 2. Panel Inventory & Initial Audit Findings

| Index | Portal | Panel Name | Route Path | Initial Failure Symptom | Pre-Repair Status |
|---|---|---|---|---|---|
| **01** | Student | Mock Drives & Diagnostics | `/student/mock-drives` | Navigating to child diagnostic reports or assessment arenas resulted in 404 `NotFoundPage`. History table crashed on null score values. | ❌ Broken Routes & Null Render Failure |
| **02** | Student | Privacy, Data Consent & Ethical Controls | `/student/privacy` | Consent toggles and data sharing revocation updated local component state only; changes were never persisted to PostgreSQL `students.profile_visibility`. | ❌ Ephemeral State / Zero DB Persistence |
| **03** | Super Admin | College Management | `/super-admin/colleges` | Rendered static mock array. Status toggles (Active/Suspended) and updates never hit backend REST endpoints. | ❌ Static Mock State / Decoupled API |
| **04** | Super Admin | Register College | `/super-admin/colleges/new` | Failed on render with `ReferenceError: useNavigate is not defined`. Form submission executed a simulated `setTimeout` without calling `POST /api/v1/super-admin/colleges`. | ❌ Hard Crash / Fake Submission |
| **05** | Super Admin | User Management | `/super-admin/users` | Hardcoded mock identity list. Role modification and status changes did not call `/api/v1/super-admin/users/:id`. | ❌ Static Mock State / Decoupled API |
| **06** | Super Admin | Invitations Management | `/super-admin/invitations` | Rendered hardcoded tokens; revoking or issuing invitations had zero backend persistence. | ❌ Static Mock State / Decoupled API |
| **07** | Super Admin | Platform Audit Trail | `/super-admin/audit-logs` | Displayed hardcoded audit logs; actual security audit events written to PostgreSQL `audit_events` were never queried. | ❌ Hardcoded Static Telemetry |
| **08** | Recruiter | Candidate Shortlists | `/recruiter/shortlists` | Relied on hardcoded list; failed to query PostgreSQL `candidate_shortlists`; candidate data sharing consent was unverified. | ❌ Hardcoded State / No Consent Verification |
| **09** | T&P Admin | Student Directory | `/admin/students` | Static list of 12 hardcoded students; lacked tenant scoping enforcement for newly registered colleges. | ❌ Static Mock State / Incomplete Tenant Scoping |
| **10** | T&P Admin | Placement Drives | `/admin/drives` | New drives created via modal only added to local React state; reloads destroyed created drives. | ❌ Ephemeral Local State |
| **11** | T&P Admin | Mock Drive Control | `/admin/mock-drives` | Admin panel had hardcoded tests disconnected from `/api/v1/tpo/mock-drives` and `TpoMockDrives.jsx`. | ❌ Disconnected from Assessment Engine |
| **12** | T&P Admin | Recruiter Directory | `/admin/recruiters` | Showed mock corporate records; invitations never persisted to `companies` table. | ❌ Mock State / No DB Persistence |
| **13** | T&P Admin | Institutional Audit Trail | `/admin/audit` | Static mock logs; actual institutional actions were not fetched from backend. | ❌ Static Telemetry |

---

## 3. Detailed Component Breakdown

### 3.1 Student Portal
- **Mock Drives (`MockDrives.jsx`):** 
  - `client/src/routes/AppRoutes.jsx` only registered `/student/mock-drives` and `/student/assessment/report`. Subroutes `/student/mock-drives/reports`, `/student/mock-drives/reports/:reportId`, `/student/mock-drives/aptitude`, and `/student/mock-drives/technical` were absent, directing users to the 404 fallback page.
  - History table expected `row.overallScore`, while the assessment service returned `row.overallCompositeScore`, leading to empty score renderings.
- **Privacy & Consent (`PrivacyConsent.jsx`):**
  - Component lacked any API calls to `studentProfileService`. Toggling recruiter sharing or repository extraction had zero effect on PostgreSQL. Reloading the page restored default values.

### 3.2 Super Admin Portal
- **Client Service Deficit:** `client/src/services` lacked `superAdminService.js`. Although Express routes in `server/src/routes/superadmin.routes.ts` were fully implemented, the frontend had no interface to communicate with them.
- **`CreateCollege.jsx`:** Missing import `import { useNavigate } from 'react-router-dom'`, causing an immediate uncaught runtime crash upon navigating to `/super-admin/colleges/new`.

### 3.3 Recruiter Portal
- **`Shortlists.jsx`:** The page did not call `recruiterService.getShortlists()`. In addition, backend `listShortlists` in `server/src/recruiter/recruiter.service.ts` queried an in-memory map rather than the PostgreSQL `candidate_shortlists` table.

### 3.4 T&P Admin Portal
- **`Students.jsx`, `PlacementDrives.jsx`, `MockDriveManagement.jsx`, `RecruiterManagement.jsx`, `AuditLogs.jsx`:**
  - All five panels operated on in-memory mock datasets.
  - Creation actions (adding a drive, creating a mock test, inviting a recruiter) were ephemeral, failing the release candidate persistence criteria.

---

## 4. Conclusion

All 13 panels required systematic remediation across routing, API client architecture, state persistence, error boundaries, and PostgreSQL database queries.
