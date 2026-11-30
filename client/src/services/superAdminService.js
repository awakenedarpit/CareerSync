/**
 * CarrerSync Super Admin Client Service
 * Connects to /api/v1/super-admin endpoints for institutional governance,
 * user provisioning, invitations, and audit telemetry.
 */

import apiClient from './api';

export const superAdminService = {
  /**
   * Retrieves high-level platform statistics across all tenants.
   * GET /api/v1/super-admin/stats
   */
  async getStats() {
    const res = await apiClient.get('/super-admin/stats');
    return res.data?.stats || res.stats || res.data || res;
  },

  /**
   * Lists colleges/tenants with optional search and status filtering.
   * GET /api/v1/super-admin/colleges
   */
  async getColleges(params = {}) {
    const res = await apiClient.get('/super-admin/colleges', { params });
    return res.data?.colleges || res.colleges || res.data || [];
  },

  /**
   * Retrieves a single college tenant by ID.
   * GET /api/v1/super-admin/colleges/:id
   */
  async getCollege(collegeId) {
    const res = await apiClient.get(`/super-admin/colleges/${collegeId}`);
    return res.data?.college || res.college || res.data || res;
  },

  /**
   * Provisions a new college tenant in PostgreSQL.
   * POST /api/v1/super-admin/colleges
   */
  async createCollege(payload) {
    const res = await apiClient.post('/super-admin/colleges', payload);
    return res.data?.college || res.college || res.data || res;
  },

  /**
   * Updates college metadata.
   * PATCH /api/v1/super-admin/colleges/:id
   */
  async updateCollege(collegeId, payload) {
    const res = await apiClient.patch(`/super-admin/colleges/${collegeId}`, payload);
    return res.data?.college || res.college || res.data || res;
  },

  /**
   * Toggles or updates college status (active, suspended, inactive).
   * PATCH /api/v1/super-admin/colleges/:id/status
   */
  async updateCollegeStatus(collegeId, status) {
    const res = await apiClient.patch(`/super-admin/colleges/${collegeId}/status`, { status });
    return res.data?.college || res.college || res.data || res;
  },

  /**
   * Lists users with role, tenant, status, and search filters.
   * GET /api/v1/super-admin/users
   */
  async getUsers(params = {}) {
    const res = await apiClient.get('/super-admin/users', { params });
    return res.data?.users || res.users || res.data || [];
  },

  /**
   * Provisions a new user account across any role with tenant scoping.
   * POST /api/v1/super-admin/users
   */
  async createUser(payload) {
    const res = await apiClient.post('/super-admin/users', payload);
    return res.data || res;
  },

  /**
   * Updates user active status.
   * PATCH /api/v1/super-admin/users/:id/status
   */
  async updateUserStatus(userId, status) {
    const res = await apiClient.patch(`/super-admin/users/${userId}/status`, { status });
    return res.data?.user || res.user || res.data || res;
  },

  /**
   * Updates user role with authorization safeguards.
   * PATCH /api/v1/super-admin/users/:id/role
   */
  async updateUserRole(userId, role) {
    const res = await apiClient.patch(`/super-admin/users/${userId}/role`, { role });
    return res.data?.user || res.user || res.data || res;
  },

  /**
   * Lists invitations issued across the platform.
   * GET /api/v1/super-admin/invitations
   */
  async getInvitations(params = {}) {
    const res = await apiClient.get('/super-admin/invitations', { params });
    return res.data?.invitations || res.invitations || res.data || [];
  },

  /**
   * Creates and issues a new onboarding invitation token.
   * POST /api/v1/super-admin/invitations
   */
  async createInvitation(payload) {
    const res = await apiClient.post('/super-admin/invitations', payload);
    return res.data?.invitation || res.invitation || res.data || res;
  },

  /**
   * Revokes an active invitation token.
   * POST /api/v1/super-admin/invitations/:id/revoke
   */
  async revokeInvitation(invitationId) {
    const res = await apiClient.post(`/super-admin/invitations/${invitationId}/revoke`);
    return res.data || res;
  },

  /**
   * Resends an invitation with refreshed expiration.
   * POST /api/v1/super-admin/invitations/:id/resend
   */
  async resendInvitation(invitationId, payload = {}) {
    const res = await apiClient.post(`/super-admin/invitations/${invitationId}/resend`, payload);
    return res.data || res;
  },

  /**
   * Retrieves tamper-evident platform audit logs.
   * GET /api/v1/super-admin/audit-logs
   */
  async getAuditLogs(params = {}) {
    const res = await apiClient.get('/super-admin/audit-logs', { params });
    return res.data?.auditLogs || res.auditLogs || res.data || [];
  },

  /**
   * Retrieves global platform configuration.
   * GET /api/v1/super-admin/settings
   */
  async getSettings() {
    const res = await apiClient.get('/super-admin/settings');
    return res.data?.settings || res.settings || res.data || res;
  },

  /**
   * Updates global platform configuration.
   * PATCH /api/v1/super-admin/settings
   */
  async updateSettings(payload) {
    const res = await apiClient.patch('/super-admin/settings', payload);
    return res.data?.settings || res.settings || res.data || res;
  }
};

export default superAdminService;
