# CareerSync — AWS S3 Document Storage Integration & Deployment Guide

## 1. Executive Summary & Architecture Overview

CareerSync utilizes an enterprise-grade, provider-independent storage architecture designed to support persistent, secure, and multi-tenant document management. The platform natively integrates with **Amazon Web Services (AWS) Simple Storage Service (Amazon S3)** via the official **AWS SDK for JavaScript v3** (`@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`).

### Key Capabilities
- **Strict Data Isolation**: Documents are organized in hierarchical, tenant-partitioned object keys (`<tenantId>/<documentType>/<uuid>.<ext>`).
- **Cryptographic Integrity**: Uploads compute a streaming SHA-256 digest stored both in AWS object metadata (`x-amz-meta-sha256-checksum`) and PostgreSQL (`documents.checksum`).
- **Zero Public Exposure**: The S3 bucket remains 100% private. All external access is gated by short-lived, pre-authenticated **AWS SigV4 presigned URLs** with customizable Time-To-Live (TTL).
- **MIME & Magic-Byte Validation**: Binary file headers (magic numbers) are checked on every upload to prevent disguised or executable payloads (.exe, scripts, macros).
- **Zero-Cost & Local Fallback**: Maintains complete dual-provider support (`STORAGE_PROVIDER=local` or `STORAGE_PROVIDER=s3`), allowing offline development and testing with zero cloud charges (strict ₹0 development budget).

```
                      +------------------------------------------+
                      |         CareerSync Web Frontend          |
                      |          (React 19 + TypeScript)         |
                      +--------------------+---------------------+
                                           |
                            1. Authenticated Upload /
                            Signed URL Request (JWT + Tenant ID)
                                           |
                                           v
+----------------------------------------------------------------------------------+
|                    CareerSync Backend API (Node.js + Express 5)                  |
|                                                                                  |
|   +-----------------------+     +--------------------+     +-----------------+   |
|   | File Validator        |     | Tenant & RBAC Gate |     | Audit Logger    |   |
|   | - Magic Bytes         | --> | - Tenant Matching  | --> | - auditEvents   |   |
|   | - 5 MB Size Limit     |     | - Role Permissions |     |   PostgreSQL    |   |
|   | - Whitelist MIME/ext  |     |   (Student/TPO/etc)|     |   Logging       |   |
|   +-----------------------+     +--------------------+     +-----------------+   |
|                                          |                                       |
|                                          v                                       |
|                            +---------------------------+                         |
|                            |      StorageFactory       |                         |
|                            +-------------+-------------+                         |
|                                          |                                       |
|                     +--------------------+--------------------+                  |
|                     |                                         |                  |
|         STORAGE_PROVIDER=s3                      STORAGE_PROVIDER=local          |
|                     v                                         v                  |
|       +----------------------------+             +--------------------------+    |
|       | S3CompatibleStorageEngine  |             |    LocalStorageEngine    |    |
|       | (AWS SDK v3 S3Client)      |             |    (Local Disk /tmp)     |    |
|       +--------------+-------------+             +--------------------------+    |
+----------------------|-----------------------------------------------------------+
                       |
                       | 2. SigV4 PutObject / GetObject / Signed URL
                       v
         +----------------------------+
         |     Amazon S3 Private      |
         |        Bucket              |
         |  - Block Public Access: ON |
         |  - SSE: AES256             |
         |  - Tenant-Prefixed Keys    |
         +----------------------------+
```

---

## 2. AWS S3 Bucket Setup & Hardening

### A. Bucket Creation
1. Sign in to the **AWS Management Console** and navigate to **Amazon S3**.
2. Click **Create bucket**.
3. **Bucket name**: e.g. `carrersync-documents` (must be globally unique across AWS).
4. **AWS Region**: Select the region closest to your application deployment (e.g., `ap-south-1` for Mumbai / India, or `us-east-1`).
5. **Object Ownership**: Select **ACLs disabled (recommended)**. All objects are owned by the bucket owner.

### B. Security & Access Hardening
1. **Block Public Access (bucket settings)**:
   - Check **Block *all* public access**.
   - Verify all 4 sub-options are enabled:
     - [x] Block public access to buckets and objects granted through *new* access control lists (ACLs)
     - [x] Block public access to buckets and objects granted through *any* access control lists (ACLs)
     - [x] Block public access to buckets and objects granted through *new* public bucket or access point policies
     - [x] Block public and cross-account access to buckets and objects through *any* public bucket or access point policies
2. **Bucket Versioning**: (Optional, recommended for disaster recovery) Enable Bucket Versioning.
3. **Default Encryption**:
   - Encryption type: **Server-side encryption with Amazon S3 managed keys (SSE-S3)**.
   - Bucket Key: **Enable**.
   - Note: CareerSync's `S3CompatibleStorageEngine` explicitly sends `ServerSideEncryption: 'AES256'` on every upload for compliance validation.

### C. CORS Configuration (Cross-Origin Resource Sharing)
If users download or view files directly from the browser using AWS presigned URLs, configure S3 CORS to allow safe cross-origin GET requests:

```json
[
  {
    "AllowedHeaders": [
      "*"
    ],
    "AllowedMethods": [
      "GET",
      "HEAD"
    ],
    "AllowedOrigins": [
      "https://carrersync.vercel.app",
      "http://localhost:5173",
      "http://localhost:3000"
    ],
    "ExposeHeaders": [
      "ETag",
      "x-amz-meta-sha256-checksum",
      "Content-Disposition",
      "Content-Type",
      "Content-Length"
    ],
    "MaxAgeSeconds": 3600
  }
]
```

---

## 3. IAM Least-Privilege Policy

Create an IAM User or Role for CareerSync with the minimal set of permissions required.

### IAM Policy JSON (`CareerSyncS3AccessPolicy`)
Replace `carrersync-documents` with your actual bucket name:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "CareerSyncS3BucketLevelPermissions",
      "Effect": "Allow",
      "Action": [
        "s3:ListBucket",
        "s3:GetBucketLocation"
      ],
      "Resource": "arn:aws:s3:::carrersync-documents"
    },
    {
      "Sid": "CareerSyncS3ObjectOperations",
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject",
        "s3:DeleteObject",
        "s3:HeadObject"
      ],
      "Resource": "arn:aws:s3:::carrersync-documents/*"
    }
  ]
}
```

> [!IMPORTANT]
> Never grant `s3:*` or bucket deletion permissions. CareerSync only requires `PutObject`, `GetObject`, `DeleteObject`, and `HeadObject` on the bucket objects.

---

## 4. Key Hierarchy & Multi-Tenant Isolation

CareerSync generates all storage keys server-side using cryptographically secure random UUIDs. The client can never specify or manipulate the object key.

### Key Structure
```
<tenantId>/<documentType>/[customPrefix/]<uuid>.<ext>
```

### Examples
- **Student Resume**:
  `11111111-1111-4111-8111-111111111111/resume/a7f34c21-9876-4d1a-bc01-e73456789abc.pdf`
- **Academic Transcript**:
  `11111111-1111-4111-8111-111111111111/academic_certificate/d9b1e847-1234-4567-89ab-cdef01234567.pdf`
- **Project Documentation / Code Evidence**:
  `11111111-1111-4111-8111-111111111111/project_evidence/cohort-2026/f4e2d1c0-5678-4901-2345-6789abcdef01.docx`

### Security Benefits
1. **Tenant Segregation**: S3 prefixes align with institutional boundaries. If an institution leaves the platform, all its objects can be targeted or archived atomically.
2. **Category Segregation**: Resumes, transcripts, and evidence are separated, simplifying S3 lifecycle rules (e.g. archiving old applications after 2 years).
3. **No Key Traversal**: Filenames are sanitized, and the UUID is generated by `crypto.randomUUID()`. Directory traversal attacks (`../../`) are mathematically impossible.

---

## 5. Presigned URL Workflow

Instead of proxying high-bandwidth file downloads through the application server, CareerSync leverages **AWS SigV4 Presigned URLs** via `@aws-sdk/s3-request-presigner`.

### Flow:
1. Client requests a download or preview link via `GET /api/v1/files/:id/signed-url?expires_in=900&disposition=inline`.
2. Backend verifies JWT authentication, tenant isolation (`user.tenantId === doc.tenantId`), and RBAC permission.
3. Backend calls `storageService.generateSignedUrl(storageKey, options)`.
4. Backend returns `{ success: true, signed_url, expires_in_seconds, expires_at }`.
5. Frontend opens the signed URL in a new tab or triggers the browser download directly against Amazon S3.

### Presigned URL Security Controls
- **Default TTL**: 900 seconds (15 minutes).
- **Max TTL Clamping**: 86400 seconds (24 hours).
- **Disposition Control**: Supports `inline` (for PDF resumes rendered in browser tabs) and `attachment` (with encoded RFC 5987 filename).
- **Audit Logging**: Every presigned URL generation writes a record to `auditEvents` in PostgreSQL.

---

## 6. Document Metadata & PostgreSQL Synchronization

Every uploaded file is recorded in PostgreSQL in the `documents` table:

```sql
CREATE TABLE documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  original_filename VARCHAR(255) NOT NULL,
  storage_key VARCHAR(512) NOT NULL UNIQUE,
  mime_type VARCHAR(127) NOT NULL,
  file_size INTEGER NOT NULL,
  checksum VARCHAR(64) NOT NULL,
  document_type VARCHAR(50) NOT NULL,
  upload_status VARCHAR(20) NOT NULL DEFAULT 'completed',
  is_private BOOLEAN NOT NULL DEFAULT true,
  metadata JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);
```

### Automatic Student Profile Synchronization
When a student uploads a document of type `resume`, the backend automatically synchronizes the student's profile:
- Updates `students.resumeUrl` with the S3 `storageKey`.
- Prepares the document for the AI Profiling Engine (`/api/v1/profiling/extract-skills`).

---

## 7. Render Environment Configuration & Deployment

To deploy CareerSync with AWS S3 on Render (or any Docker/Node.js host), configure the following environment variables:

### Required Production Environment Variables
| Variable | Value / Description | Example |
| :--- | :--- | :--- |
| `STORAGE_PROVIDER` | Must be set to `s3` | `s3` |
| `AWS_ACCESS_KEY_ID` | IAM User Access Key ID | `AKIAIOSFODNN7EXAMPLE` |
| `AWS_SECRET_ACCESS_KEY` | IAM User Secret Access Key | `wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY` |
| `AWS_REGION` | AWS Region where the bucket is hosted | `ap-south-1` |
| `AWS_S3_BUCKET` | The name of your private S3 bucket | `carrersync-documents` |

### Optional / Advanced Variables
| Variable | Description | Default |
| :--- | :--- | :--- |
| `AWS_SESSION_TOKEN` | Temporary session token (for AWS STS / assumed roles) | `undefined` |
| `AWS_ENDPOINT_URL_S3` | Custom S3 endpoint (for MinIO, LocalStack, Neon Object Storage) | `undefined` (AWS standard) |
| `AWS_S3_FORCE_PATH_STYLE` | Force path-style addressing (`true` for MinIO, `false` for AWS) | `false` |
| `STORAGE_LOCAL_DIRECTORY` | Local fallback folder (when `STORAGE_PROVIDER=local`) | `uploads` |

### Backwards-Compatible Variable Resolution
The backend automatically resolves variables in the following order:
1. Bucket: `AWS_S3_BUCKET` -> `STORAGE_BUCKET` -> `S3_BUCKET_NAME`
2. Region: `AWS_REGION` -> `STORAGE_REGION` -> `AWS_DEFAULT_REGION` -> `'ap-south-1'`
3. Access Key: `AWS_ACCESS_KEY_ID` -> `STORAGE_ACCESS_KEY`
4. Secret Key: `AWS_SECRET_ACCESS_KEY` -> `STORAGE_SECRET_KEY`
5. Endpoint: `AWS_ENDPOINT_URL_S3` -> `AWS_ENDPOINT_URL` -> `STORAGE_ENDPOINT`

---

## 8. Automated Quality Gate & Test Coverage

CareerSync includes a dedicated test suite verifying every aspect of AWS S3 document management:

### Test Suites
- **`server/tests/s3-storage.test.ts` (27 Tests)**:
  - Configuration error detection (missing keys, missing bucket).
  - AWS SDK client initialization and fallback variable support.
  - Multi-tenant S3 key generation and SHA-256 calculation.
  - PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadObjectCommand.
  - AWS SigV4 Presigned URL generation with TTL and disposition headers.
  - REST endpoints (`/upload`, `/:id/signed-url`, `/:id/download`, `DELETE /:id`).
  - Cross-tenant isolation and 5-role RBAC access checks.
- **`server/tests/files.test.ts` (22 Tests)**:
  - LocalStorageEngine unit tests, path traversal rejection, magic byte detection.
  - Total test count across backend: **997 tests passing**.

### Verification Command
```bash
npm test --prefix server -- tests/s3-storage.test.ts tests/files.test.ts
```
