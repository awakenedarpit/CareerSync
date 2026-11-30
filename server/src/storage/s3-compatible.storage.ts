/**
 * CarrerSync AWS S3 Cloud Storage Engine
 * Phase 08 / AWS Integration — Enterprise Document Storage Subsystem
 * 
 * Secure, persistent cloud storage using AWS SDK for JavaScript v3.
 * Supports Amazon Web Services (AWS) S3 and S3-compatible endpoints.
 * 
 * Environment Configuration Hierarchy:
 * - AWS_ACCESS_KEY_ID (fallback: STORAGE_ACCESS_KEY)
 * - AWS_SECRET_ACCESS_KEY (fallback: STORAGE_SECRET_KEY)
 * - AWS_SESSION_TOKEN (fallback: STORAGE_SESSION_TOKEN)
 * - AWS_S3_BUCKET (fallback: STORAGE_BUCKET, S3_BUCKET_NAME)
 * - AWS_REGION (fallback: STORAGE_REGION, AWS_DEFAULT_REGION, default: 'ap-south-1')
 * - AWS_ENDPOINT_URL_S3 (fallback: AWS_ENDPOINT_URL, STORAGE_ENDPOINT)
 * - AWS_S3_FORCE_PATH_STYLE (boolean: true for MinIO/LocalStack/Neon, false for AWS S3)
 */

import crypto from 'crypto';
import path from 'path';
import { Readable } from 'stream';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  NotFound
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { IStorageService } from './storage.interface';
import {
  UploadOptions,
  UploadResult,
  FileMetadata,
  DownloadResult,
  SignedUrlOptions
} from './storage.types';
import {
  FileNotFoundError,
  StorageConfigurationError,
  StorageOperationError
} from './storage.errors';

export interface S3StorageConfig {
  bucket?: string;
  region?: string;
  endpoint?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  sessionToken?: string;
  forcePathStyle?: boolean;
}

export class S3CompatibleStorageEngine implements IStorageService {
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly region: string;

  constructor(customConfig?: S3StorageConfig) {
    const accessKeyId =
      customConfig?.accessKeyId ||
      process.env.AWS_ACCESS_KEY_ID ||
      process.env.STORAGE_ACCESS_KEY;

    const secretAccessKey =
      customConfig?.secretAccessKey ||
      process.env.AWS_SECRET_ACCESS_KEY ||
      process.env.STORAGE_SECRET_KEY;

    const sessionToken =
      customConfig?.sessionToken ||
      process.env.AWS_SESSION_TOKEN ||
      process.env.STORAGE_SESSION_TOKEN;

    const bucket =
      customConfig?.bucket ||
      process.env.AWS_S3_BUCKET ||
      process.env.STORAGE_BUCKET ||
      process.env.S3_BUCKET_NAME;

    const region =
      customConfig?.region ||
      process.env.AWS_REGION ||
      process.env.STORAGE_REGION ||
      process.env.AWS_DEFAULT_REGION ||
      'ap-south-1';

    const rawEndpoint =
      customConfig?.endpoint !== undefined
        ? customConfig.endpoint
        : process.env.AWS_ENDPOINT_URL_S3 ||
          process.env.AWS_ENDPOINT_URL ||
          process.env.STORAGE_ENDPOINT;

    // Normalize endpoint (trim, treat empty string as undefined)
    const endpoint = rawEndpoint && rawEndpoint.trim() ? rawEndpoint.trim() : undefined;

    if (!accessKeyId) {
      throw new StorageConfigurationError('AWS_ACCESS_KEY_ID (or STORAGE_ACCESS_KEY)');
    }
    if (!secretAccessKey) {
      throw new StorageConfigurationError('AWS_SECRET_ACCESS_KEY (or STORAGE_SECRET_KEY)');
    }
    if (!bucket) {
      throw new StorageConfigurationError('AWS_S3_BUCKET (or STORAGE_BUCKET)');
    }

    this.bucket = bucket;
    this.region = region;

    // forcePathStyle:
    // - true for custom non-AWS endpoints (MinIO, LocalStack, Neon Object Storage)
    // - false for standard AWS S3 (Virtual-Hosted Style addressing is AWS standard)
    const forcePathStyle =
      customConfig?.forcePathStyle !== undefined
        ? customConfig.forcePathStyle
        : process.env.AWS_S3_FORCE_PATH_STYLE !== undefined
        ? process.env.AWS_S3_FORCE_PATH_STYLE === 'true'
        : Boolean(endpoint);

    const credentials = sessionToken
      ? { accessKeyId, secretAccessKey, sessionToken }
      : { accessKeyId, secretAccessKey };

    this.client = new S3Client({
      region,
      ...(endpoint ? { endpoint } : {}),
      credentials,
      forcePathStyle
    });
  }

  /**
   * Generates a tenant-isolated, collision-free object key.
   * Format: <tenantId>/<documentType>/[customPrefix/]<uuid>.<ext>
   * Client-controlled paths are strictly prohibited to prevent directory traversal.
   */
  private generateStorageKey(options: UploadOptions): string {
    const rawExt = path.extname(options.originalFilename).toLowerCase().replace(/[^a-z0-9]/g, '');
    const ext = rawExt ? `.${rawExt}` : '';
    const uniqueId = crypto.randomUUID();
    const prefix = options.customPrefix ? `${options.customPrefix.replace(/[^a-zA-Z0-9_-]/g, '')}/` : '';

    return `${options.tenantId}/${options.documentType}/${prefix}${uniqueId}${ext}`;
  }

  /**
   * Computes SHA-256 digest of the file buffer for data integrity verification.
   */
  private computeChecksum(buffer: Buffer): string {
    return crypto.createHash('sha256').update(buffer).digest('hex');
  }

  /**
   * Uploads file buffer to private S3 bucket with server-side encryption (AES256)
   * and custom metadata tags for tenant attribution and verification.
   */
  public async upload(fileBuffer: Buffer, options: UploadOptions): Promise<UploadResult> {
    const storageKey = this.generateStorageKey(options);
    const checksum = this.computeChecksum(fileBuffer);

    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: storageKey,
          Body: fileBuffer,
          ContentType: options.mimeType,
          ServerSideEncryption: 'AES256',
          Metadata: {
            'tenant-id': options.tenantId,
            'owner-id': options.ownerUserId,
            'doc-type': options.documentType,
            'sha256-checksum': checksum,
            'original-filename': encodeURIComponent(options.originalFilename)
          }
        })
      );

      return {
        storageKey,
        checksum,
        size: fileBuffer.length,
        mimeType: options.mimeType,
        storedAt: new Date()
      };
    } catch (err: unknown) {
      throw new StorageOperationError('upload', (err as Error).message);
    }
  }

  /**
   * Retrieves an object from S3 and returns a readable stream.
   */
  public async download(storageKey: string): Promise<DownloadResult> {
    try {
      const response = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: storageKey
        })
      );

      if (!response.Body) {
        throw new FileNotFoundError(storageKey);
      }

      const stream = response.Body as unknown as Readable;

      return {
        stream,
        mimeType: response.ContentType || 'application/octet-stream',
        size: response.ContentLength || 0,
        originalFilename: response.Metadata?.['original-filename']
          ? decodeURIComponent(response.Metadata['original-filename'])
          : undefined
      };
    } catch (err: unknown) {
      const errName = (err as { name?: string }).name;
      if (errName === 'NoSuchKey' || errName === 'NotFound' || err instanceof NotFound) {
        throw new FileNotFoundError(storageKey);
      }
      throw new StorageOperationError('download', (err as Error).message);
    }
  }

  /**
   * Deletes an object from the S3 bucket.
   */
  public async delete(storageKey: string): Promise<boolean> {
    try {
      await this.client.send(
        new DeleteObjectCommand({
          Bucket: this.bucket,
          Key: storageKey
        })
      );
      return true;
    } catch (err: unknown) {
      throw new StorageOperationError('delete', (err as Error).message);
    }
  }

  /**
   * Fetches object metadata (size, MIME type, ETag, checksum, last modified).
   */
  public async getMetadata(storageKey: string): Promise<FileMetadata> {
    try {
      const response = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: storageKey
        })
      );

      return {
        storageKey,
        size: response.ContentLength || 0,
        mimeType: response.ContentType || 'application/octet-stream',
        lastModified: response.LastModified,
        eTag: response.ETag,
        checksum: response.Metadata?.['sha256-checksum']
      };
    } catch (err: unknown) {
      const errName = (err as { name?: string }).name;
      if (errName === 'NotFound' || errName === 'NoSuchKey') {
        throw new FileNotFoundError(storageKey);
      }
      throw new StorageOperationError('getMetadata', (err as Error).message);
    }
  }

  /**
   * Checks whether an object exists in the S3 bucket.
   */
  public async exists(storageKey: string): Promise<boolean> {
    try {
      await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: storageKey
        })
      );
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Generates a time-limited AWS SigV4 presigned GET URL for secure, direct downloads.
   * Supports inline preview or forced attachment download.
   */
  public async generateSignedUrl(storageKey: string, options?: SignedUrlOptions): Promise<string> {
    const expiresIn = options?.expiresInSeconds || 3600; // 1 hour default

    let dispositionHeader = 'attachment';
    if (options?.disposition === 'inline') {
      dispositionHeader = 'inline';
    } else if (options?.downloadFilename) {
      dispositionHeader = `attachment; filename="${encodeURIComponent(options.downloadFilename)}"`;
    }

    try {
      const command = new GetObjectCommand({
        Bucket: this.bucket,
        Key: storageKey,
        ResponseContentDisposition: dispositionHeader
      });

      return await getSignedUrl(this.client, command, { expiresIn });
    } catch (err: unknown) {
      throw new StorageOperationError('generateSignedUrl', (err as Error).message);
    }
  }

  /**
   * Accessor for configured bucket name.
   */
  public getBucket(): string {
    return this.bucket;
  }

  /**
   * Accessor for configured AWS region.
   */
  public getRegion(): string {
    return this.region;
  }
}
