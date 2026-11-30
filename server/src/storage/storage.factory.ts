/**
 * CarrerSync Storage Factory
 * Phase 08 / AWS S3 Integration — Provider-Independent Storage Architecture
 */

import { IStorageService } from './storage.interface';
import { LocalStorageEngine } from './local.storage';
import { S3CompatibleStorageEngine, S3StorageConfig } from './s3-compatible.storage';
import { StorageProviderType } from './storage.types';

export class StorageFactory {
  private static instance: IStorageService | null = null;

  /**
   * Returns the configured storage service instance.
   * Defaults to LocalStorageEngine if STORAGE_PROVIDER is not set.
   */
  public static getInstance(
    forceProvider?: StorageProviderType | string,
    customConfig?: S3StorageConfig
  ): IStorageService {
    if (this.instance && !forceProvider && !customConfig) {
      return this.instance;
    }

    const rawProvider = (
      forceProvider ||
      process.env.STORAGE_PROVIDER ||
      process.env.STORAGE_DRIVER ||
      'local'
    ).toLowerCase();

    const isS3 = rawProvider === 's3' || rawProvider === 'aws' || rawProvider === 'aws-s3';

    if (isS3) {
      this.instance = new S3CompatibleStorageEngine(customConfig);
    } else {
      this.instance = new LocalStorageEngine();
    }

    return this.instance;
  }

  /**
   * Alias for getInstance to retrieve active storage service.
   */
  public static getStorage(
    forceProvider?: StorageProviderType | string,
    customConfig?: S3StorageConfig
  ): IStorageService {
    return this.getInstance(forceProvider, customConfig);
  }

  /**
   * Resets the active singleton instance.
   * Used strictly in automated testing to switch or clean up providers.
   */
  public static resetInstance(): void {
    this.instance = null;
  }
}

export const getStorageService = (
  forceProvider?: StorageProviderType | string,
  customConfig?: S3StorageConfig
): IStorageService => StorageFactory.getInstance(forceProvider, customConfig);
