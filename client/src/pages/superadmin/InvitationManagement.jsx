import React, { useState, useEffect } from 'react';
import {
  RefreshCw,
  Ban,
  Copy,
  Check,
  Search,
  Plus,
  Shield,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Filter
} from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';
import DataTable from '../../components/ui/DataTable';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import Input from '../../components/ui/Input';
import superAdminService from '../../services/superAdminService';

const ROLE_DISPLAY_MAP = {
  superadmin: 'Super Admin',
  college_admin: 'College Admin',
  tpo_admin: 'TPO Admin',
  faculty_coordinator: 'Faculty Coordinator',
  recruiter: 'Recruiter',
  student: 'Student'
};

const ROLE_VALUE_MAP = {
  'College Admin': 'college_admin',
  'TPO Admin': 'tpo_admin',
  'Recruiter': 'recruiter',
  'Student': 'student',
  'Faculty Coordinator': 'faculty_coordinator',
  'Super Admin': 'superadmin'
};

export default function InvitationManagement() {
  const [invitations, setInvitations] = useState([]);
  const [colleges, setColleges] = useState([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [roleFilter, setRoleFilter] = useState('All');

  // Modal & notification state
  const [activeInviteLink, setActiveInviteLink] = useState(null);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notification, setNotification] = useState(null);

  // New invitation modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newInviteEmail, setNewInviteEmail] = useState('');
  const [newInviteRole, setNewInviteRole] = useState('college_admin');
  const [newInviteTenant, setNewInviteTenant] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const showToast = (message, type = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3500);
  };

  const loadData = async () => {
    try {
      setLoading(true);
      const [invData, colData] = await Promise.all([
        superAdminService.getInvitations(),
        superAdminService.getColleges()
      ]);
      const invList = Array.isArray(invData) ? invData : [];
      const colList = Array.isArray(colData) ? colData : [];
      setInvitations(invList);
      setColleges(colList);
      if (colList.length > 0 && !newInviteTenant) {
        setNewInviteTenant(colList[0].id);
      }
    } catch (err) {
      console.error('Failed to load invitations from backend:', err);
      showToast('Could not fetch invitations from database.', 'warning');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRevoke = async (inviteId) => {
    try {
      await superAdminService.revokeInvitation(inviteId);
      setInvitations(prev =>
        prev.map(inv => {
          if (inv.id === inviteId) {
            return { ...inv, status: 'revoked' };
          }
          return inv;
        })
      );
      showToast('Invitation token has been revoked.', 'warning');
    } catch (err) {
      console.error('Failed to revoke invitation:', err);
      showToast('Failed to revoke invitation.', 'warning');
    }
  };

  const handleResend = async (inviteId) => {
    try {
      await superAdminService.resendInvitation(inviteId, { expiresInDays: 7 });
      setInvitations(prev =>
        prev.map(inv => {
          if (inv.id === inviteId) {
            return { ...inv, status: 'pending', expiresAt: new Date(Date.now() + 7 * 86400000).toISOString() };
          }
          return inv;
        })
      );
      showToast('Refreshed invitation token dispatched.');
    } catch (err) {
      console.error('Failed to resend invitation:', err);
      showToast('Failed to resend invitation token.', 'warning');
    }
  };

  const handleOpenLinkModal = (inv) => {
    setActiveInviteLink(
      `${window.location.origin}/auth/register?token=${inv.token}&email=${encodeURIComponent(inv.email)}`
    );
    setShowLinkModal(true);
    setCopied(false);
  };

  const handleCopy = () => {
    if (activeInviteLink) {
      navigator.clipboard.writeText(activeInviteLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleCreateInvite = async (e) => {
    e.preventDefault();
    if (!newInviteEmail) return;

    try {
      setIsCreating(true);
      const res = await superAdminService.createInvitation({
        email: newInviteEmail.trim().toLowerCase(),
        role: newInviteRole,
        tenantId: newInviteRole === 'recruiter' ? undefined : (newInviteTenant || undefined),
        expiresInDays: 7
      });

      const tenantObj = colleges.find(c => c.id === newInviteTenant);
      const createdItem = {
        id: res?.id || `inv-${Date.now()}`,
        email: newInviteEmail.trim().toLowerCase(),
        role: newInviteRole,
        tenantId: newInviteTenant,
        tenantName: tenantObj?.name || 'Institutional Partner',
        status: 'pending',
        token: res?.token || `cs_inv_${Math.random().toString(36).substring(2, 12)}`,
        invitedBy: 'Platform Administrator',
        expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
        createdAt: new Date().toISOString()
      };

      setInvitations([createdItem, ...invitations]);
      setShowCreateModal(false);
      setNewInviteEmail('');
      showToast(`Invitation created and sent to ${newInviteEmail}`);
    } catch (err) {
      console.error('Failed to create invitation:', err);
      showToast(err?.response?.data?.error || 'Failed to issue invitation token.', 'warning');
    } finally {
      setIsCreating(false);
    }
  };

  const filteredInvitations = invitations.filter(inv => {
    const email = (inv.email || '').toLowerCase();
    const tenant = (inv.tenant || inv.tenantName || inv.collegeName || '').toLowerCase();
    const q = searchQuery.toLowerCase();

    const matchesSearch = email.includes(q) || tenant.includes(q);
    const invStatus = (inv.status || '').toLowerCase();
    const matchesStatus = statusFilter === 'All' || invStatus === statusFilter.toLowerCase();

    const invRole = inv.role || '';
    const invRoleDisplay = ROLE_DISPLAY_MAP[invRole] || invRole;
    const matchesRole = roleFilter === 'All' || invRole.toLowerCase() === roleFilter.toLowerCase() || invRoleDisplay === roleFilter;

    return matchesSearch && matchesStatus && matchesRole;
  });

  const getStatusBadge = (statusKey) => {
    const s = (statusKey || '').toLowerCase();
    switch (s) {
      case 'accepted':
        return <Badge variant="emerald" size="sm">Accepted</Badge>;
      case 'pending':
        return <Badge variant="amber" size="sm">Pending</Badge>;
      case 'expired':
        return <Badge variant="slate" size="sm">Expired</Badge>;
      case 'revoked':
        return <Badge variant="rose" size="sm">Revoked</Badge>;
      default:
        return <Badge variant="slate" size="sm">{statusKey}</Badge>;
    }
  };

  const columns = [
    {
      key: 'email',
      label: 'Invited Recipient',
      render: (_, row) => (
        <div>
          <div className="font-semibold text-slate-900 font-mono text-xs">{row.email}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Invited by: {row.invitedBy || 'Super Admin'}</div>
        </div>
      )
    },
    {
      key: 'role',
      label: 'Target Role',
      render: (val) => {
        const display = ROLE_DISPLAY_MAP[val] || val || 'Student';
        return (
          <Badge
            variant={
              val === 'college_admin' || val === 'College Admin'
                ? 'purple'
                : val === 'tpo_admin' || val === 'TPO Admin'
                ? 'amber'
                : val === 'recruiter' || val === 'Recruiter'
                ? 'emerald'
                : 'indigo'
            }
            size="sm"
          >
            {display}
          </Badge>
        );
      }
    },
    {
      key: 'tenant',
      label: 'Institution / Entity',
      render: (val, row) => (
        <span className="text-xs text-slate-700 font-medium">
          {val || row.tenantName || row.collegeName || 'Global Platform'}
        </span>
      )
    },
    {
      key: 'status',
      label: 'Status',
      align: 'center',
      render: (val) => getStatusBadge(val)
    },
    {
      key: 'expiresAt',
      label: 'Expiration',
      render: (val, row) => {
        const isExpired = (row.status || '').toLowerCase() === 'expired' || (val && new Date(val) < new Date());
        return (
          <div className="text-xs">
            <span className={isExpired ? 'text-rose-600 font-medium' : 'text-slate-600'}>
              {val ? new Date(val).toLocaleDateString() : 'N/A'}
            </span>
            <div className="text-[10px] text-slate-400">
              Sent: {row.createdAt ? new Date(row.createdAt).toLocaleDateString() : 'Recently'}
            </div>
          </div>
        );
      }
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (_, row) => {
        const s = (row.status || '').toLowerCase();
        const canAct = s !== 'accepted' && s !== 'revoked';
        return (
          <div className="flex items-center justify-end gap-1.5">
            <button
              onClick={() => handleOpenLinkModal(row)}
              className="p-1.5 text-slate-500 hover:text-[#009669] hover:bg-[#BDF9F9]/30 rounded-lg transition-colors"
              title="Inspect / Copy Invite Link"
            >
              <Copy className="h-4 w-4" />
            </button>
            {canAct && (
              <>
                <button
                  onClick={() => handleResend(row.id)}
                  className="p-1.5 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors"
                  title="Resend Invitation Token"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
                <button
                  onClick={() => handleRevoke(row.id)}
                  className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                  title="Revoke Token"
                >
                  <Ban className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        );
      }
    }
  ];

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="animate-spin h-8 w-8 text-[#009669] mb-3" />
        <p className="text-sm text-slate-500">Loading Invitation Tokens...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {notification && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium flex items-center gap-2 animate-in slide-in-from-bottom duration-200 ${
            notification.type === 'warning'
              ? 'bg-amber-50 border-amber-200 text-amber-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {notification.type === 'warning' ? (
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          )}
          <span>{notification.message}</span>
        </div>
      )}

      <PageHeader
        title="Platform Invitation Management"
        subtitle="Issue, monitor, and revoke single-use cryptographic invitation tokens across institutions and partners."
        breadcrumbs={[{ label: 'Super Admin', href: '/super-admin' }, { label: 'Invitations' }]}
        action={
          <Button onClick={() => setShowCreateModal(true)} variant="primary" size="sm">
            <Plus className="h-4 w-4 mr-1.5" />
            Issue New Invitation
          </Button>
        }
      />

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:w-96">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by recipient email or institution..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#02E8A7] focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          {/* Status Filter */}
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Filter className="h-3.5 w-3.5" />
            <span>Status:</span>
            <div className="flex gap-1 bg-slate-100 p-0.5 rounded-lg text-xs font-medium">
              {['All', 'Pending', 'Accepted', 'Expired', 'Revoked'].map((status) => (
                <button
                  key={status}
                  onClick={() => setStatusFilter(status)}
                  className={`px-2.5 py-0.5 rounded-md transition-all ${
                    statusFilter === status
                      ? 'bg-white text-[#004D36] shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Invitations Table */}
      <DataTable
        columns={columns}
        data={filteredInvitations}
        emptyMessage="No invitations found matching the specified filters."
      />

      {/* Copy Link Inspection Modal */}
      <Modal
        isOpen={showLinkModal}
        onClose={() => setShowLinkModal(false)}
        title="Invitation Onboarding Link"
        subtitle="Share this one-time cryptographic link with the invited administrator or recruiter."
        maxWidth="max-w-md"
        footer={
          <div className="flex justify-end gap-2 w-full">
            <Button onClick={() => setShowLinkModal(false)} variant="secondary" size="sm">
              Done
            </Button>
            <Button onClick={handleCopy} variant="primary" size="sm">
              {copied ? (
                <span className="flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-[#002020]" />
                  Copied!
                </span>
              ) : (
                <span className="flex items-center gap-1.5">
                  <Copy className="h-4 w-4" />
                  Copy Link
                </span>
              )}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
            <p className="text-xs font-semibold text-slate-700 mb-1">Direct Registration URL</p>
            <p className="font-mono text-xs text-[#004D36] break-all bg-white p-2.5 rounded-lg border border-slate-200 select-all">
              {activeInviteLink}
            </p>
          </div>
          <p className="text-[11px] text-slate-500">
            This URL includes a secure single-use token tied to the recipient's email address and assigned role permissions.
          </p>
        </div>
      </Modal>

      {/* Issue Invitation Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Issue New Platform Invitation"
        subtitle="Generate and dispatch an activation link to onboard institutional or corporate personnel."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateInvite} className="space-y-4">
          <Input
            label="Recipient Email Address"
            type="email"
            placeholder="e.g. dean.placement@college.edu"
            value={newInviteEmail}
            onChange={(e) => setNewInviteEmail(e.target.value)}
            required
          />

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Assigned Platform Role
            </label>
            <select
              value={newInviteRole}
              onChange={(e) => setNewInviteRole(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white py-2 px-3 text-xs text-slate-900 focus:border-[#02E8A7] focus:outline-hidden focus:ring-2 focus:ring-indigo-100"
            >
              <option value="college_admin">College Admin — Institutional Dean</option>
              <option value="tpo_admin">TPO Admin — Placement Officer</option>
              <option value="recruiter">Recruiter — Corporate Partner</option>
              <option value="student">Student — Candidate Portal</option>
            </select>
          </div>

          {newInviteRole !== 'recruiter' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Target College Institution
              </label>
              <select
                value={newInviteTenant}
                onChange={(e) => setNewInviteTenant(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white py-2 px-3 text-xs text-slate-900 focus:border-[#02E8A7] focus:outline-hidden focus:ring-2 focus:ring-indigo-100"
              >
                {colleges.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" onClick={() => setShowCreateModal(false)} variant="secondary" size="sm">
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={isCreating}>
              {isCreating ? 'Issuing...' : 'Issue Invitation'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
