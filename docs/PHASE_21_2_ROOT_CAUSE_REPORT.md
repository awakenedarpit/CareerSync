# CarrerSync Phase 21.2 — Root Cause Investigation Report

**Document Version:** 1.0.0  
**Phase:** 21.2 Functional Reliability & Panel Loading  
**Date:** November 23, 2026  

---

## 1. Root Cause Taxonomy

The audit revealed three primary root-cause classes:
1. **Routing & Parameter Binding Gaps (Class A)**
2. **Missing Client-Service Layer & Decoupled Frontend Components (Class B)**
3. **Database Schema & ORM Query Omissions (Class C)**

---

## 2. Deep Dive by Root Cause Class

### Class A: Routing & Parameter Binding Gaps
- **Student Mock Drive Subroutes:**
  - *Location:* `client/src/routes/AppRoutes.jsx`
  - *Root Cause:* In Phase 12, routes were mapped as `/student/assessment/aptitude`, `/student/assessment/coding`, and `/student/assessment/report`. In Phase 18 and Phase 20, the UI was restructured to link under `/student/mock-drives/aptitude`, `/student/mock-drives/reports`, and `/student/mock-drives/reports/:reportId`. The route declarations in `AppRoutes.jsx` were never updated with aliases for these paths.
  - *Impact:* Clicking "View Diagnostics" in `MockDrives.jsx` or "View Gap Evidence" in `LearningPath.jsx` triggered React Router's `*` fallback, displaying `NotFoundPage`.

### Class B: Missing Client-Service Layer & Decoupled State
- **Absence of `superAdminService.js`:**
  - *Location:* `client/src/services/`
  - *Root Cause:* While the backend team had constructed comprehensive endpoints in `server/src/routes/superadmin.routes.ts` (`/stats`, `/colleges`, `/users`, `/invitations`, `/audit-logs`), no frontend service had been written to communicate with them.
  - *Impact:* The Super Admin pages (`CollegeManagement.jsx`, `UserManagement.jsx`, `InvitationManagement.jsx`, `AuditLogs.jsx`, `Overview.jsx`) had resorted to static mockup data stored directly in React `useState` hooks.
- **Uncaught `ReferenceError` in `CreateCollege.jsx`:**
  - *Location:* `client/src/pages/superadmin/CreateCollege.jsx:19`
  - *Root Cause:* The developer invoked `const navigate = useNavigate();` without adding `useNavigate` to the `react-router-dom` import statement on line 1.
  - *Impact:* Any navigation to `/super-admin/colleges/new` threw an uncaught error on component mount, resulting in a blank screen.
- **Client-Only Consent Controls in `PrivacyConsent.jsx`:**
  - *Location:* `client/src/pages/student/PrivacyConsent.jsx`
  - *Root Cause:* The toggles for "Share Verified Code Evidence", "Continuous Repository Extraction", and "Anonymized Cohort Benchmarks" mutated local component boolean state only. No call to `studentProfileService.updatePreferences()` was wired up.
  - *Impact:* Reloading the browser or logging in on another device wiped the student's privacy decisions, violating ethical AI and user privacy policies.

### Class C: Database Schema & ORM Query Omissions
- **Backend Schema Gap for Privacy Flags:**
  - *Location:* `server/src/routes/student-profile.routes.ts` & `server/src/services/student-profile.service.ts`
  - *Root Cause:* `ProfileVisibilitySchema` in `student-profile.routes.ts` validated only `{ tpoTeam, recruitersOnShare, professionalLinksVisible, contactDetailsHidden, portfolioOnShare }`. When the frontend attempted to pass `recruiterSharing`, `repoExtraction`, or `anonymizedReporting`, Zod stripped or rejected these attributes.
  - *Impact:* Even if the frontend dispatched preferences, the backend refused to store the new flags in `students.profile_visibility`.
- **In-Memory Query in Recruiter Shortlists:**
  - *Location:* `server/src/recruiter/recruiter.service.ts:1046`
  - *Root Cause:* Method `listShortlists` filtered `this.inMemoryShortlists` rather than executing a `db.select().from(candidateShortlists).where(...)` query.
  - *Impact:* Candidates saved to PostgreSQL were never loaded into the recruiter's shortlist view after server reboot.

---

## 3. Structural Summary Matrix

| Root Cause Category | Affected Panels | Impact Severity | Remediation Strategy |
|---|---|---|---|
| Route Registration | Student Mock Drives | High (404 Error) | Add route aliases in `AppRoutes.jsx` for all `mock-drives/*` paths |
| Missing Import | Super Admin Register College | Critical (Crash) | Import `useNavigate` in `CreateCollege.jsx` |
| Missing Client Service | All 5 Super Admin Panels | High (Zero DB Sync) | Author `superAdminService.js` and wire to all panels |
| Schema Validation Omission | Student Privacy & Consent | High (Consent Loss) | Expand `ProfileVisibilitySchema` and DTO interfaces |
| In-Memory Cache Trap | Recruiter Shortlists | Medium (Data Desync) | Query PostgreSQL `candidate_shortlists` before in-memory fallback |
| Unpersisted Mock State | T&P Admin Drives & Mock Drives | Medium (Loss on Reload) | Wire components to `recruiterService` and `assessmentService` |
