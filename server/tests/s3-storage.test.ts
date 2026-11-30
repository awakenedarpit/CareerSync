/**
 * CarrerSync AWS S3 Storage & Document Lifecycle Test Suite
 * Automated Quality Gate for AWS S3 Integration
 *
 * Verifies:
 * 1. Storage engine initialization & environment variable fallback hierarchy
 * 2. StorageFactory provider resolution (s3 vs local)
 * 3. Secure upload with AES256 server-side encryption, checksum & tenant isolation
 * 4. Document streaming & download handling
 * 5. Document deletion & cleanup
 * 6. S3 metadata inspection & existence checks
 * 7. AWS SigV4 presigned URL generation with TTL and disposition options
 * 8. Full REST API integration (/upload, /:id/signed-url, /:id/download, DELETE /:id)
 * 9. Multi-tenant isolation and role-based access control
 * 10. Error handling for missing credentials and non-existent objects
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import { Readable } from 'stream';
import app from '../src/app';
import { createJwtToken } from '../src/utils/crypto';
import { S3CompatibleStorageEngine } from '../src/storage/s3-compatible.storage';
import { StorageFactory } from '../src/storage/storage.factory';
import { clearInMemoryDocuments } from '../src/routes/file.routes';
import {
  StorageConfigurationError,
  FileNotFoundError,
  StorageOperationError
} from '../src/storage/storage.errors';

// Mocks for AWS SDK v3
const mockSend = vi.fn();
const mockGetSignedUrl = vi.fn();

vi.mock('@aws-sdk/client-s3', async () => {
  const actual = await vi.importActual<typeof import('@aws-sdk/client-s3')>('@aws-sdk/client-s3');
  return {
    ...actual,
    S3Client: vi.fn().mockImplementation((config) => ({
      config,
      send: mockSend
    }))
  };
});

vi.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: (...args: unknown[]) => mockGetSignedUrl(...args)
}));

// Standard test constants
const TEST_JWT_SECRET = 'carrersync_jwt_default_secret_dev_key_32_chars';
const TENANT_A_ID = '11111111-1111-4111-8111-111111111111';
const TENANT_B_ID = '22222222-2222-4222-8222-222222222222';
const STUDENT_A_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const STUDENT_B_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const TPO_A_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const RECRUITER_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const SUPERADMIN_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

describe('AWS S3 Document Storage & Enterprise Security Integration', () => {
  const validPdfBuffer = Buffer.from('%PDF-1.4\n%âãÏÓ\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');
  const validDocxBuffer = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00]);

  let tokenStudentA: string;
  let tokenStudentB: string;
  let tokenTpoA: string;
  let tokenRecruiter: string;
  let tokenSuperAdmin: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    StorageFactory.resetInstance();
    clearInMemoryDocuments();

    // Default AWS environment
    process.env.STORAGE_PROVIDER = 's3';
    process.env.AWS_ACCESS_KEY_ID = 'AKIA_TEST_KEY_ID_12345';
    process.env.AWS_SECRET_ACCESS_KEY = 'TEST_SECRET_KEY_abc123xyz456';
    process.env.AWS_S3_BUCKET = 'carrersync-test-bucket';
    process.env.AWS_REGION = 'ap-south-1';
    delete process.env.AWS_ENDPOINT_URL_S3;
    delete process.env.AWS_S3_FORCE_PATH_STYLE;
    delete process.env.STORAGE_ACCESS_KEY;
    delete process.env.STORAGE_SECRET_KEY;
    delete process.env.STORAGE_BUCKET;

    // Standard mock implementations
    mockSend.mockImplementation(async (command: { constructor: { name: string } }) => {
      const name = command.constructor.name;
      if (name === 'PutObjectCommand') {
        return { ETag: '"mock-etag-12345"' };
      }
      if (name === 'GetObjectCommand') {
        const stream = new Readable();
        stream.push(validPdfBuffer);
        stream.push(null);
        return {
          Body: stream,
          ContentType: 'application/pdf',
          ContentLength: validPdfBuffer.length,
          Metadata: {
            'tenant-id': TENANT_A_ID,
            'owner-id': STUDENT_A_ID,
            'doc-type': 'resume',
            'original-filename': encodeURIComponent('Resume_Aditya_Sharma.pdf')
          }
        };
      }
      if (name === 'HeadObjectCommand') {
        return {
          ContentLength: validPdfBuffer.length,
          ContentType: 'application/pdf',
          LastModified: new Date('2026-11-30T12:00:00Z'),
          ETag: '"mock-etag-12345"',
          Metadata: {
            'sha256-checksum': 'abc123sha256'
          }
        };
      }
      if (name === 'DeleteObjectCommand') {
        return {};
      }
      return {};
    });

    mockGetSignedUrl.mockImplementation(async (_client, command, options) => {
      const expiresIn = options?.expiresIn || 3600;
      return `https://carrersync-test-bucket.s3.ap-south-1.amazonaws.com/test-key?X-Amz-Expires=${expiresIn}&X-Amz-Signature=mock_sig_v4`;
    });

    // Generate JWT tokens
    tokenStudentA = await createJwtToken(
      { sub: STUDENT_A_ID, tenant_id: TENANT_A_ID, role: 'student', email: 'aditya@apex.edu' },
      TEST_JWT_SECRET
    );
    tokenStudentB = await createJwtToken(
      { sub: STUDENT_B_ID, tenant_id: TENANT_B_ID, role: 'student', email: 'other@other.edu' },
      TEST_JWT_SECRET
    );
    tokenTpoA = await createJwtToken(
      { sub: TPO_A_ID, tenant_id: TENANT_A_ID, role: 'tpo_admin', email: 'tpo@apex.edu' },
      TEST_JWT_SECRET
    );
    tokenRecruiter = await createJwtToken(
      { sub: RECRUITER_ID, tenant_id: TENANT_A_ID, role: 'recruiter', email: 'recruiter@tech.com' },
      TEST_JWT_SECRET
    );
    tokenSuperAdmin = await createJwtToken(
      { sub: SUPERADMIN_ID, tenant_id: '00000000-0000-4000-8000-000000000000', role: 'superadmin', email: 'superadmin@carrersync.com' },
      TEST_JWT_SECRET
    );
  });

  afterEach(() => {
    StorageFactory.resetInstance();
    clearInMemoryDocuments();
  });

  // ============================================================================
  // 1. Engine Configuration & Validation
  // ============================================================================
  describe('1. Engine Configuration & Validation', () => {
    it('throws StorageConfigurationError if access key is completely missing', () => {
      delete process.env.AWS_ACCESS_KEY_ID;
      delete process.env.STORAGE_ACCESS_KEY;

      expect(() => new S3CompatibleStorageEngine()).toThrow(StorageConfigurationError);
    });

    it('throws StorageConfigurationError if secret key is missing', () => {
      delete process.env.AWS_SECRET_ACCESS_KEY;
      delete process.env.STORAGE_SECRET_KEY;

      expect(() => new S3CompatibleStorageEngine()).toThrow(StorageConfigurationError);
    });

    it('throws StorageConfigurationError if bucket name is missing', () => {
      delete process.env.AWS_S3_BUCKET;
      delete process.env.STORAGE_BUCKET;
      delete process.env.S3_BUCKET_NAME;

      expect(() => new S3CompatibleStorageEngine()).toThrow(StorageConfigurationError);
    });

    it('successfully initializes when standard AWS variables are provided', () => {
      const engine = new S3CompatibleStorageEngine();
      expect(engine.getBucket()).toBe('carrersync-test-bucket');
      expect(engine.getRegion()).toBe('ap-south-1');
    });

    it('supports fallback STORAGE_* environment variables', () => {
      delete process.env.AWS_ACCESS_KEY_ID;
      delete process.env.AWS_SECRET_ACCESS_KEY;
      delete process.env.AWS_S3_BUCKET;
      delete process.env.AWS_REGION;

      process.env.STORAGE_ACCESS_KEY = 'STORAGE_FALLBACK_KEY';
      process.env.STORAGE_SECRET_KEY = 'STORAGE_FALLBACK_SECRET';
      process.env.STORAGE_BUCKET = 'fallback-bucket-name';
      process.env.STORAGE_REGION = 'us-east-1';

      const engine = new S3CompatibleStorageEngine();
      expect(engine.getBucket()).toBe('fallback-bucket-name');
      expect(engine.getRegion()).toBe('us-east-1');
    });

    it('supports customConfig override options', () => {
      const engine = new S3CompatibleStorageEngine({
        accessKeyId: 'CUSTOM_KEY',
        secretAccessKey: 'CUSTOM_SECRET',
        bucket: 'custom-override-bucket',
        region: 'eu-west-1'
      });

      expect(engine.getBucket()).toBe('custom-override-bucket');
      expect(engine.getRegion()).toBe('eu-west-1');
    });
  });

  // ============================================================================
  // 2. StorageFactory Provider Resolution
  // ============================================================================
  describe('2. StorageFactory Provider Resolution', () => {
    it('instantiates S3CompatibleStorageEngine when STORAGE_PROVIDER=s3', () => {
      process.env.STORAGE_PROVIDER = 's3';
      const storage = StorageFactory.getInstance();
      expect(storage).toBeInstanceOf(S3CompatibleStorageEngine);
    });

    it('instantiates S3CompatibleStorageEngine when STORAGE_PROVIDER=aws', () => {
      StorageFactory.resetInstance();
      process.env.STORAGE_PROVIDER = 'aws';
      const storage = StorageFactory.getInstance();
      expect(storage).toBeInstanceOf(S3CompatibleStorageEngine);
    });

    it('defaults to LocalStorageEngine when STORAGE_PROVIDER is local or undefined', () => {
      StorageFactory.resetInstance();
      process.env.STORAGE_PROVIDER = 'local';
      const storage = StorageFactory.getInstance();
      expect(storage.constructor.name).toBe('LocalStorageEngine');
    });
  });

  // ============================================================================
  // 3. S3 Upload Operations & Tenant Key Structure
  // ============================================================================
  describe('3. S3 Upload Operations & Tenant Isolation', () => {
    it('uploads a file to S3 with AES256 encryption and tenant-prefixed key', async () => {
      const engine = new S3CompatibleStorageEngine();
      const result = await engine.upload(validPdfBuffer, {
        tenantId: TENANT_A_ID,
        ownerUserId: STUDENT_A_ID,
        documentType: 'resume',
        originalFilename: 'Aditya_Resume_2026.pdf',
        mimeType: 'application/pdf'
      });

      expect(result.storageKey).toMatch(new RegExp(`^${TENANT_A_ID}/resume/[a-f0-9-]+\\.pdf$`));
      expect(result.size).toBe(validPdfBuffer.length);
      expect(result.mimeType).toBe('application/pdf');
      expect(result.checksum).toHaveLength(64);

      // Verify PutObjectCommand was called
      expect(mockSend).toHaveBeenCalledTimes(1);
      const command = mockSend.mock.calls[0][0];
      expect(command.input.Bucket).toBe('carrersync-test-bucket');
      expect(command.input.Key).toBe(result.storageKey);
      expect(command.input.ServerSideEncryption).toBe('AES256');
      expect(command.input.Metadata['tenant-id']).toBe(TENANT_A_ID);
      expect(command.input.Metadata['owner-id']).toBe(STUDENT_A_ID);
      expect(command.input.Metadata['doc-type']).toBe('resume');
      expect(command.input.Metadata['sha256-checksum']).toBe(result.checksum);
    });

    it('supports customPrefix in storageKey generation', async () => {
      const engine = new S3CompatibleStorageEngine();
      const result = await engine.upload(validDocxBuffer, {
        tenantId: TENANT_A_ID,
        ownerUserId: STUDENT_A_ID,
        documentType: 'project_evidence',
        originalFilename: 'Final_Year_Project_Docs.docx',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        customPrefix: 'cohort-2026'
      });

      expect(result.storageKey).toMatch(new RegExp(`^${TENANT_A_ID}/project_evidence/cohort-2026/[a-f0-9-]+\\.docx$`));
    });

    it('throws StorageOperationError if S3 client fails during upload', async () => {
      mockSend.mockRejectedValueOnce(new Error('S3 Access Denied: 403 Forbidden'));
      const engine = new S3CompatibleStorageEngine();

      await expect(
        engine.upload(validPdfBuffer, {
          tenantId: TENANT_A_ID,
          ownerUserId: STUDENT_A_ID,
          documentType: 'resume',
          originalFilename: 'test.pdf',
          mimeType: 'application/pdf'
        })
      ).rejects.toThrow(StorageOperationError);
    });
  });

  // ============================================================================
  // 4. S3 Download Operations
  // ============================================================================
  describe('4. S3 Download Operations', () => {
    it('downloads an object from S3 and returns a readable stream and metadata', async () => {
      const engine = new S3CompatibleStorageEngine();
      const storageKey = `${TENANT_A_ID}/resume/unique-doc-123.pdf`;

      const result = await engine.download(storageKey);
      expect(result.mimeType).toBe('application/pdf');
      expect(result.size).toBe(validPdfBuffer.length);
      expect(result.originalFilename).toBe('Resume_Aditya_Sharma.pdf');
      expect(result.stream).toBeDefined();

      const command = mockSend.mock.calls[0][0];
      expect(command.input.Bucket).toBe('carrersync-test-bucket');
      expect(command.input.Key).toBe(storageKey);
    });

    it('throws FileNotFoundError when S3 returns NoSuchKey error', async () => {
      const noSuchKeyErr = new Error('The specified key does not exist.');
      noSuchKeyErr.name = 'NoSuchKey';
      mockSend.mockRejectedValueOnce(noSuchKeyErr);

      const engine = new S3CompatibleStorageEngine();
      await expect(engine.download('missing-key.pdf')).rejects.toThrow(FileNotFoundError);
    });
  });

  // ============================================================================
  // 5. S3 Deletion, Metadata & Existence
  // ============================================================================
  describe('5. S3 Deletion, Metadata & Existence', () => {
    it('deletes an object from S3', async () => {
      const engine = new S3CompatibleStorageEngine();
      const storageKey = `${TENANT_A_ID}/resume/doc-to-delete.pdf`;

      const deleted = await engine.delete(storageKey);
      expect(deleted).toBe(true);

      const command = mockSend.mock.calls[0][0];
      expect(command.input.Bucket).toBe('carrersync-test-bucket');
      expect(command.input.Key).toBe(storageKey);
    });

    it('retrieves object metadata from HeadObjectCommand', async () => {
      const engine = new S3CompatibleStorageEngine();
      const meta = await engine.getMetadata('some-doc-key.pdf');

      expect(meta.size).toBe(validPdfBuffer.length);
      expect(meta.mimeType).toBe('application/pdf');
      expect(meta.eTag).toBe('"mock-etag-12345"');
      expect(meta.checksum).toBe('abc123sha256');
    });

    it('exists returns true when object is found, false when S3 throws', async () => {
      const engine = new S3CompatibleStorageEngine();
      expect(await engine.exists('existing-key.pdf')).toBe(true);

      mockSend.mockRejectedValueOnce(new Error('NotFound'));
      expect(await engine.exists('missing-key.pdf')).toBe(false);
    });
  });

  // ============================================================================
  // 6. Presigned URL Generation (AWS SigV4)
  // ============================================================================
  describe('6. AWS SigV4 Presigned URL Generation', () => {
    it('generates a presigned GET URL with default 3600s TTL and attachment disposition', async () => {
      const engine = new S3CompatibleStorageEngine();
      const url = await engine.generateSignedUrl('test-key.pdf', {
        downloadFilename: 'Resume.pdf'
      });

      expect(url).toContain('https://carrersync-test-bucket.s3.ap-south-1.amazonaws.com');
      expect(url).toContain('X-Amz-Expires=3600');
      expect(mockGetSignedUrl).toHaveBeenCalledTimes(1);

      const command = mockGetSignedUrl.mock.calls[0][1];
      expect(command.input.Bucket).toBe('carrersync-test-bucket');
      expect(command.input.Key).toBe('test-key.pdf');
      expect(command.input.ResponseContentDisposition).toBe('attachment; filename="Resume.pdf"');
    });

    it('generates an inline presigned URL for in-browser PDF preview', async () => {
      const engine = new S3CompatibleStorageEngine();
      await engine.generateSignedUrl('test-key.pdf', {
        disposition: 'inline',
        expiresInSeconds: 900
      });

      const options = mockGetSignedUrl.mock.calls[0][2];
      expect(options.expiresIn).toBe(900);

      const command = mockGetSignedUrl.mock.calls[0][1];
      expect(command.input.ResponseContentDisposition).toBe('inline');
    });
  });

  // ============================================================================
  // 7. Full REST API End-to-End Integration
  // ============================================================================
  describe('7. Full REST API End-to-End Integration with S3', () => {
    it('POST /api/v1/files/upload uploads PDF to S3 and registers metadata', async () => {
      const res = await request(app)
        .post('/api/v1/files/upload')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .set('X-Tenant-ID', TENANT_A_ID)
        .field('document_type', 'resume')
        .attach('file', validPdfBuffer, 'Aditya_Resume.pdf');

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.document).toBeDefined();
      expect(res.body.document.id).toBeDefined();
      expect(res.body.document.original_filename).toBe('Aditya_Resume.pdf');
      expect(res.body.document.document_type).toBe('resume');
      expect(res.body.document.tenant_id).toBe(TENANT_A_ID);
      expect(res.body.document.owner_user_id).toBe(STUDENT_A_ID);
    });

    it('GET /api/v1/files/:id/signed-url returns a time-limited AWS S3 presigned URL', async () => {
      // 1. Upload first
      const uploadRes = await request(app)
        .post('/api/v1/files/upload')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .set('X-Tenant-ID', TENANT_A_ID)
        .field('document_type', 'resume')
        .attach('file', validPdfBuffer, 'Aditya_Resume.pdf');

      const docId = uploadRes.body.document.id;

      // 2. Request signed URL
      const signedRes = await request(app)
        .get(`/api/v1/files/${docId}/signed-url?expires_in=600&disposition=inline`)
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .set('X-Tenant-ID', TENANT_A_ID);

      expect(signedRes.status).toBe(200);
      expect(signedRes.body.success).toBe(true);
      expect(signedRes.body.document_id).toBe(docId);
      expect(signedRes.body.signed_url).toContain('carrersync-test-bucket');
      expect(signedRes.body.expires_in_seconds).toBe(600);
      expect(signedRes.body.expires_at).toBeDefined();
    });

    it('GET /api/v1/files/:id/download streams document from S3 with secure headers', async () => {
      // 1. Upload
      const uploadRes = await request(app)
        .post('/api/v1/files/upload')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .set('X-Tenant-ID', TENANT_A_ID)
        .field('document_type', 'resume')
        .attach('file', validPdfBuffer, 'Aditya_Resume.pdf');

      const docId = uploadRes.body.document.id;

      // 2. Download
      const dlRes = await request(app)
        .get(`/api/v1/files/${docId}/download`)
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .set('X-Tenant-ID', TENANT_A_ID);

      expect(dlRes.status).toBe(200);
      expect(dlRes.headers['content-type']).toContain('application/pdf');
      expect(dlRes.headers['content-disposition']).toContain('attachment; filename="Aditya_Resume.pdf"');
      expect(dlRes.headers['x-content-type-options']).toBe('nosniff');
      expect(dlRes.headers['cache-control']).toBe('private, no-cache, no-store, must-revalidate');
    });

    it('DELETE /api/v1/files/:id deletes document from S3 and removes metadata record', async () => {
      // 1. Upload
      const uploadRes = await request(app)
        .post('/api/v1/files/upload')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .set('X-Tenant-ID', TENANT_A_ID)
        .field('document_type', 'resume')
        .attach('file', validPdfBuffer, 'Aditya_Resume.pdf');

      const docId = uploadRes.body.document.id;

      // 2. Delete
      const delRes = await request(app)
        .delete(`/api/v1/files/${docId}`)
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .set('X-Tenant-ID', TENANT_A_ID);

      expect(delRes.status).toBe(200);
      expect(delRes.body.success).toBe(true);

      // 3. Confirm 404 on subsequent get
      const getRes = await request(app)
        .get(`/api/v1/files/${docId}`)
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .set('X-Tenant-ID', TENANT_A_ID);

      expect(getRes.status).toBe(404);
    });
  });

  // ============================================================================
  // 8. Multi-Tenant Isolation & Role-Based Security Gates
  // ============================================================================
  describe('8. Multi-Tenant Isolation & Role-Based Security Gates', () => {
    it('blocks cross-tenant access to signed URLs (Tenant B cannot access Tenant A docs)', async () => {
      // Student A from Tenant A uploads resume
      const uploadRes = await request(app)
        .post('/api/v1/files/upload')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .set('X-Tenant-ID', TENANT_A_ID)
        .field('document_type', 'resume')
        .attach('file', validPdfBuffer, 'TenantA_Doc.pdf');

      const docId = uploadRes.body.document.id;

      // Student B from Tenant B attempts to get signed URL
      const leakAttempt = await request(app)
        .get(`/api/v1/files/${docId}/signed-url`)
        .set('Authorization', `Bearer ${tokenStudentB}`)
        .set('X-Tenant-ID', TENANT_B_ID);

      expect(leakAttempt.status).toBe(403);
      expect(leakAttempt.body.error).toBe('FORBIDDEN_DOCUMENT_ACCESS');
    });

    it('blocks student from downloading another student document within same tenant', async () => {
      // Student A uploads document
      const uploadRes = await request(app)
        .post('/api/v1/files/upload')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .set('X-Tenant-ID', TENANT_A_ID)
        .field('document_type', 'academic_certificate')
        .attach('file', validPdfBuffer, 'Degree_Cert.pdf');

      const docId = uploadRes.body.document.id;

      // Another student in Tenant A
      const otherStudentToken = await createJwtToken(
        { sub: 'ffffffff-ffff-4fff-8fff-ffffffffffff', tenant_id: TENANT_A_ID, role: 'student', email: 'other@apex.edu' },
        TEST_JWT_SECRET
      );

      const downloadAttempt = await request(app)
        .get(`/api/v1/files/${docId}/download`)
        .set('Authorization', `Bearer ${otherStudentToken}`)
        .set('X-Tenant-ID', TENANT_A_ID);

      expect(downloadAttempt.status).toBe(403);
    });

    it('allows TPO Admin and Super Admin to access student documents within authorized scope', async () => {
      const uploadRes = await request(app)
        .post('/api/v1/files/upload')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .set('X-Tenant-ID', TENANT_A_ID)
        .field('document_type', 'resume')
        .attach('file', validPdfBuffer, 'Aditya_Resume.pdf');

      const docId = uploadRes.body.document.id;

      // TPO within Tenant A
      const tpoRes = await request(app)
        .get(`/api/v1/files/${docId}/signed-url`)
        .set('Authorization', `Bearer ${tokenTpoA}`)
        .set('X-Tenant-ID', TENANT_A_ID);

      expect(tpoRes.status).toBe(200);
      expect(tpoRes.body.success).toBe(true);

      // Super Admin across platform
      const superAdminRes = await request(app)
        .get(`/api/v1/files/${docId}/signed-url`)
        .set('Authorization', `Bearer ${tokenSuperAdmin}`)
        .set('X-Tenant-ID', '00000000-0000-4000-8000-000000000000');

      expect(superAdminRes.status).toBe(200);
      expect(superAdminRes.body.success).toBe(true);
    });

    it('allows Recruiter to access resumes but forbids non-placement sensitive certificates', async () => {
      // 1. Resume upload -> permitted for recruiter
      const resumeRes = await request(app)
        .post('/api/v1/files/upload')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .set('X-Tenant-ID', TENANT_A_ID)
        .field('document_type', 'resume')
        .attach('file', validPdfBuffer, 'Aditya_Resume.pdf');

      const recruiterResumeAccess = await request(app)
        .get(`/api/v1/files/${resumeRes.body.document.id}/signed-url`)
        .set('Authorization', `Bearer ${tokenRecruiter}`)
        .set('X-Tenant-ID', TENANT_A_ID);

      expect(recruiterResumeAccess.status).toBe(200);

      // 2. Academic Certificate upload -> restricted from recruiter
      const certRes = await request(app)
        .post('/api/v1/files/upload')
        .set('Authorization', `Bearer ${tokenStudentA}`)
        .set('X-Tenant-ID', TENANT_A_ID)
        .field('document_type', 'academic_certificate')
        .attach('file', validPdfBuffer, 'Marksheet_Sem7.pdf');

      const recruiterCertAccess = await request(app)
        .get(`/api/v1/files/${certRes.body.document.id}/signed-url`)
        .set('Authorization', `Bearer ${tokenRecruiter}`)
        .set('X-Tenant-ID', TENANT_A_ID);

      expect(recruiterCertAccess.status).toBe(403);
    });
  });
});
