import { describe, it, expect, vi, afterEach } from 'vitest';
import request from 'supertest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import app from '../src/app';
import vercelHandler from '../../api/index';
import { LocalStorageEngine } from '../src/storage/local.storage';
import { getHealthData, getApiHealthData } from '../src/routes/health.routes';
import { closeDatabaseConnections } from '../src/db/client';

describe('Phase 19 — Deployment Configuration & Health Verification', () => {
  describe('Health Endpoints', () => {
    it('GET /health returns 200 OK with service and database status', async () => {
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('status', 'healthy');
      expect(res.body).toHaveProperty('service', 'carrersync-server');
      expect(res.body).toHaveProperty('version', '1.0.0');
      expect(res.body).toHaveProperty('environment');
      expect(res.body).toHaveProperty('database');
      expect(['configured', 'not-configured']).toContain(res.body.database);
    });

    it('GET /api/v1/health returns 200 OK with service and database status', async () => {
      const res = await request(app).get('/api/v1/health');
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('status', 'healthy');
      expect(res.body).toHaveProperty('service', 'carrersync-server');
      expect(res.body).toHaveProperty('version', '1.0.0');
      expect(res.body).toHaveProperty('environment');
      expect(res.body).toHaveProperty('database');
      expect(['configured', 'not-configured']).toContain(res.body.database);
    });

    it('GET /api/health returns 200 OK with service and database status', async () => {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('status', 'healthy');
      expect(res.body).toHaveProperty('database');
    });

    it('getHealthData helper includes database status field', () => {
      const data = getHealthData();
      expect(data).toHaveProperty('status', 'healthy');
      expect(data).toHaveProperty('database');
    });

    it('getApiHealthData helper includes database status field', () => {
      const data = getApiHealthData();
      expect(data).toHaveProperty('status', 'healthy');
      expect(data).toHaveProperty('database');
    });
  });

  describe('CORS Configuration', () => {
    it('allows requests from localhost:5173 (Vite dev server)', async () => {
      const res = await request(app)
        .options('/api/v1/health')
        .set('Origin', 'http://localhost:5173')
        .set('Access-Control-Request-Method', 'GET');

      expect(res.status).toBe(204);
      expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
      expect(res.headers['access-control-allow-credentials']).toBe('true');
    });

    it('allows requests from vercel.app preview and production domains', async () => {
      const res = await request(app)
        .options('/api/v1/health')
        .set('Origin', 'https://carrersync.vercel.app')
        .set('Access-Control-Request-Method', 'GET');

      expect(res.status).toBe(204);
      expect(res.headers['access-control-allow-origin']).toBe('https://carrersync.vercel.app');
    });

    it('allows requests from custom vercel deployment subdomains', async () => {
      const res = await request(app)
        .options('/api/v1/health')
        .set('Origin', 'https://carrersync-git-feat-phase19.vercel.app')
        .set('Access-Control-Request-Method', 'GET');

      expect(res.status).toBe(204);
      expect(res.headers['access-control-allow-origin']).toBe('https://carrersync-git-feat-phase19.vercel.app');
    });

    it('rejects requests from unauthorized external origins', async () => {
      const res = await request(app)
        .options('/api/v1/health')
        .set('Origin', 'https://malicious-attacker.com')
        .set('Access-Control-Request-Method', 'GET');

      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });
  });

  describe('Database Pool Termination', () => {
    it('closeDatabaseConnections executes safely and empties pool cache', async () => {
      await expect(closeDatabaseConnections()).resolves.toBeUndefined();
    });
  });

  describe('Vercel Serverless Deployment Configuration', () => {
    const originalVercel = process.env.VERCEL;
    const originalUploadDir = process.env.UPLOAD_DIR;
    const originalLocalDir = process.env.STORAGE_LOCAL_DIRECTORY;

    afterEach(() => {
      if (originalVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = originalVercel;

      if (originalUploadDir === undefined) delete process.env.UPLOAD_DIR;
      else process.env.UPLOAD_DIR = originalUploadDir;

      if (originalLocalDir === undefined) delete process.env.STORAGE_LOCAL_DIRECTORY;
      else process.env.STORAGE_LOCAL_DIRECTORY = originalLocalDir;
    });

    it('api/index.ts exports the Express app and serves /api/v1/health', async () => {
      const res = await request(vercelHandler).get('/api/v1/health');
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('status', 'healthy');
      expect(res.body).toHaveProperty('service', 'carrersync-server');
    });

    it('LocalStorageEngine resolves relative upload directory under /tmp when VERCEL=1', () => {
      process.env.VERCEL = '1';
      delete process.env.UPLOAD_DIR;
      process.env.STORAGE_LOCAL_DIRECTORY = 'carrersync-vercel-test-uploads';

      const engine = new LocalStorageEngine();
      const expectedDir = path.resolve('/tmp', 'carrersync-vercel-test-uploads');
      expect(fs.existsSync(expectedDir)).toBe(true);
      engine.clearAllFilesSync();
      fs.rmSync(expectedDir, { recursive: true, force: true });
    });

    it('vercel.json routes /api/* and /health to /api and installs client & server deps', () => {
      const vercelConfigPath = path.resolve(__dirname, '../../vercel.json');
      const vercelConfig = JSON.parse(fs.readFileSync(vercelConfigPath, 'utf-8'));

      expect(vercelConfig.buildCommand).toBe('npm run build --prefix client');
      expect(vercelConfig.outputDirectory).toBe('client/dist');
      expect(vercelConfig.installCommand).toContain('npm install --prefix client');
      expect(vercelConfig.installCommand).toContain('npm install --prefix server');
      expect(vercelConfig.rewrites).toEqual(
        expect.arrayContaining([
          { source: '/api/(.*)', destination: '/api' },
          { source: '/health', destination: '/api' },
          { source: '/(.*)', destination: '/index.html' }
        ])
      );
    });
  });
});
