import React, { useState, useEffect } from 'react';
import {
  UserPlus,
  Search,
  CheckCircle2,
  AlertTriangle,
  Eye,
  Power,
  UserCog,
  ShieldAlert,
  Loader2,
  Filter
} from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';
import DataTable from '../../components/ui/DataTable';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Avatar from '../../components/ui/Avatar';
import Modal from '../../components/ui/Modal';
import Select from '../../components/ui/Select';
import superAdminService from '../../services/superAdminService';

const ROLE_DISPLAY_MAP = {
  superadmin: 'Super Admin',
  college_admin: 'College Admin',
  tpo_admin: 'TPO Admin',
  faculty_coordinator: 'Faculty Coordinator',
  recruiter: 'Recruiter',
  student: 'Student',
  alumni: 'Alumni'
};

const ROLE_VALUE_MAP = {
  'Super Admin': 'superadmin',
  'College Admin': 'college_admin',
  'TPO Admin': 'tpo_admin',
  'Faculty Coordinator': 'faculty_coordinator',
  'Recruiter': 'recruiter',
  'Student': 'student'
};

export default function UserManagement() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  const [selectedUser, setSelectedUser] = useState(null);
  const [showViewModal, setShowViewModal] = useState(false);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [newRoleValue, setNewRoleValue] = useState('');
  const [notification, setNotification] = useState(null);

  const showToast = (message, type = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3500);
  };

  const loadUsers = async () => {
    try {
      setLoading(true);
      const data = await superAdminService.getUsers();
      const list = Array.isArray(data) ? data : [];
      setUsers(list);
    } catch (err) {
      console.error('Failed to load users from backend:', err);
      showToast('Could not fetch users from database.', 'warning');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleToggleStatus = async (userId) => {
    const target = users.find(u => u.id === userId);
    if (!target) return;
    const isCurrentlyActive = target.isActive !== false && (target.status || '').toLowerCase() !== 'suspended';
    const newStatus = isCurrentlyActive ? 'suspended' : 'active';

    try {
      await superAdminService.updateUserStatus(userId, newStatus);
      setUsers(prev =>
        prev.map(u => {
          if (u.id === userId) {
            return {
              ...u,
              status: newStatus === 'active' ? 'Active' : 'Suspended',
              isActive: newStatus === 'active'
            };
          }
          return u;
        })
      );
      showToast(
        `Account for ${target.fullName || target.name || target.email} is now ${newStatus}.`,
        newStatus === 'active' ? 'success' : 'warning'
      );
    } catch (err) {
      console.error('Failed to update user status:', err);
      showToast('Failed to update user status in database.', 'warning');
    }
  };

  const handleOpenRoleModal = (user) => {
    setSelectedUser(user);
    const normalizedRole = ROLE_VALUE_MAP[user.role] || user.role || 'student';
    setNewRoleValue(normalizedRole);
    setShowRoleModal(true);
  };

  const handleSaveRole = async (e) => {
    e.preventDefault();
    if (!selectedUser || !newRoleValue) return;

    try {
      await superAdminService.updateUserRole(selectedUser.id, newRoleValue);
      const displayRole = ROLE_DISPLAY_MAP[newRoleValue] || newRoleValue;
      setUsers(prev =>
        prev.map(u => (u.id === selectedUser.id ? { ...u, role: newRoleValue } : u))
      );
      setShowRoleModal(false);
      showToast(`Updated role of ${selectedUser.fullName || selectedUser.name || selectedUser.email} to ${displayRole}.`);
    } catch (err) {
      console.error('Failed to update user role:', err);
      showToast('Failed to update user role in database.', 'warning');
    }
  };

  const filteredUsers = users.filter(u => {
    const name = (u.fullName || u.name || '').toLowerCase();
    const email = (u.email || '').toLowerCase();
    const college = (u.college || u.collegeName || u.tenantName || '').toLowerCase();
    const q = searchQuery.toLowerCase();

    const matchesSearch = name.includes(q) || email.includes(q) || college.includes(q);

    const userRole = u.role || '';
    const userRoleDisplay = ROLE_DISPLAY_MAP[userRole] || userRole;
    const matchesRole = roleFilter === 'All' || userRole.toLowerCase() === roleFilter.toLowerCase() || userRoleDisplay === roleFilter;

    const isActive = u.isActive !== false && (u.status || '').toLowerCase() !== 'suspended';
    const matchesStatus =
      statusFilter === 'All' ||
      (statusFilter === 'Active' && isActive) ||
      (statusFilter === 'Suspended' && !isActive);

    return matchesSearch && matchesRole && matchesStatus;
  });

  const getRoleBadgeVariant = (roleKey) => {
    const key = (roleKey || '').toLowerCase();
    if (key.includes('college')) return 'purple';
    if (key.includes('tpo')) return 'amber';
    if (key.includes('recruiter')) return 'emerald';
    if (key.includes('student')) return 'indigo';
    if (key.includes('super')) return 'rose';
    return 'slate';
  };

  const columns = [
    {
      key: 'name',
      label: 'User Identity',
      render: (_, row) => {
        const displayName = row.fullName || row.name || row.email?.split('@')[0] || 'Unknown User';
        return (
          <div className="flex items-center gap-3">
            <Avatar name={displayName} size="sm" />
            <div>
              <div className="font-semibold text-slate-900">{displayName}</div>
              <div className="text-xs text-slate-500 font-mono">{row.email}</div>
            </div>
          </div>
        );
      }
    },
    {
      key: 'role',
      label: 'Assigned Role',
      render: (val) => {
        const display = ROLE_DISPLAY_MAP[val] || val || 'Student';
        return (
          <Badge variant={getRoleBadgeVariant(val)} size="sm">
            {display}
          </Badge>
        );
      }
    },
    {
      key: 'college',
      label: 'Affiliated Institution / Partner',
      render: (val, row) => (
        <span className="text-xs text-slate-700 font-medium truncate max-w-xs block">
          {val || row.collegeName || row.tenantName || 'Global Platform'}
        </span>
      )
    },
    {
      key: 'status',
      label: 'Account Status',
      align: 'center',
      render: (val, row) => {
        const isActive = row.isActive !== false && (val || '').toLowerCase() !== 'suspended';
        return (
          <Badge variant={isActive ? 'emerald' : 'rose'} size="sm">
            {isActive ? 'Active' : 'Suspended'}
          </Badge>
        );
      }
    },
    {
      key: 'createdAt',
      label: 'Created Date',
      render: (val) => (
        <span className="text-xs text-slate-500">
          {val ? new Date(val).toLocaleDateString() : 'N/A'}
        </span>
      )
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (_, row) => {
        const isActive = row.isActive !== false && (row.status || '').toLowerCase() !== 'suspended';
        return (
          <div className="flex items-center justify-end gap-1.5">
            <button
              onClick={() => {
                setSelectedUser(row);
                setShowViewModal(true);
              }}
              className="p-1.5 text-slate-500 hover:text-[#009669] hover:bg-[#BDF9F9]/30 rounded-lg transition-colors"
              title="View Identity Record"
            >
              <Eye className="h-4 w-4" />
            </button>
            <button
              onClick={() => handleOpenRoleModal(row)}
              className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
              title="Change User Role"
            >
              <UserCog className="h-4 w-4" />
            </button>
            <button
              onClick={() => handleToggleStatus(row.id)}
              className={`p-1.5 rounded-lg transition-colors ${
                isActive
                  ? 'text-slate-500 hover:text-rose-600 hover:bg-rose-50'
                  : 'text-slate-500 hover:text-emerald-600 hover:bg-emerald-50'
              }`}
              title={isActive ? 'Suspend User' : 'Reactivate User'}
            >
              <Power className="h-4 w-4" />
            </button>
          </div>
        );
      }
    }
  ];

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="animate-spin h-8 w-8 text-[#009669] mb-3" />
        <p className="text-sm text-slate-500">Loading User Identities...</p>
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
        title="Global User Management & Identity Control"
        subtitle="Administer user credentials, role permissions, suspension states, and institutional affiliations across all tenants."
        breadcrumbs={[{ label: 'Super Admin', href: '/super-admin' }, { label: 'Users' }]}
        action={
          <Button to="/super-admin/users/new" variant="primary" size="sm">
            <UserPlus className="h-4 w-4 mr-1.5" />
            Provision New User
          </Button>
        }
      />

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:w-96">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by name, email, or institution..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#02E8A7] focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          {/* Role Filter */}
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Filter className="h-3.5 w-3.5" />
            <span>Role:</span>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-lg py-1 px-2 text-xs text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
            >
              <option value="All">All Roles</option>
              <option value="student">Student</option>
              <option value="tpo_admin">TPO Admin</option>
              <option value="college_admin">College Admin</option>
              <option value="recruiter">Recruiter</option>
              <option value="superadmin">Super Admin</option>
            </select>
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <span>Status:</span>
            <div className="flex gap-1 bg-slate-100 p-0.5 rounded-lg text-xs font-medium">
              {['All', 'Active', 'Suspended'].map((status) => (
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

      {/* Users DataTable */}
      <DataTable
        columns={columns}
        data={filteredUsers}
        emptyMessage="No users found matching the selected search and filter criteria."
      />

      {/* View User Modal */}
      <Modal
        isOpen={showViewModal}
        onClose={() => setShowViewModal(false)}
        title={selectedUser?.fullName || selectedUser?.name || 'User Identity Record'}
        subtitle={`System ID: ${selectedUser?.id || ''}`}
        maxWidth="max-w-md"
        footer={
          <div className="flex items-center justify-between w-full">
            <Badge variant={selectedUser?.isActive !== false ? 'emerald' : 'rose'}>
              {selectedUser?.isActive !== false ? 'Active Account' : 'Suspended'}
            </Badge>
            <Button onClick={() => setShowViewModal(false)} variant="secondary" size="sm">
              Close
            </Button>
          </div>
        }
      >
        {selectedUser && (
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center gap-3">
              <Avatar name={selectedUser.fullName || selectedUser.name || selectedUser.email} size="lg" />
              <div>
                <p className="font-bold text-slate-900 text-sm">{selectedUser.fullName || selectedUser.name || 'Anonymous'}</p>
                <p className="text-slate-500 font-mono">{selectedUser.email}</p>
                <Badge variant={getRoleBadgeVariant(selectedUser.role)} size="sm" className="mt-1">
                  {ROLE_DISPLAY_MAP[selectedUser.role] || selectedUser.role}
                </Badge>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-100">
              <div>
                <span className="text-slate-400 font-semibold uppercase">Affiliation</span>
                <p className="font-medium text-slate-800 mt-0.5">
                  {selectedUser.college || selectedUser.collegeName || selectedUser.tenantName || 'Global Tenant'}
                </p>
              </div>
              <div>
                <span className="text-slate-400 font-semibold uppercase">Created On</span>
                <p className="font-medium text-slate-800 mt-0.5">
                  {selectedUser.createdAt ? new Date(selectedUser.createdAt).toLocaleDateString() : 'N/A'}
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#BDF9F9]/30 border border-[#02E8A7]/30 text-[#002020]">
              <p className="font-semibold flex items-center gap-1.5">
                <ShieldAlert className="h-4 w-4 text-[#009669]" />
                Authorization Boundary
              </p>
              <p className="text-[#002020] text-[11px] mt-1">
                Role elevation to Super Admin or College Admin is cryptographically signed and logged into the platform audit trail.
              </p>
            </div>
          </div>
        )}
      </Modal>

      {/* Change Role Modal */}
      <Modal
        isOpen={showRoleModal}
        onClose={() => setShowRoleModal(false)}
        title="Modify User Role"
        subtitle={`Update platform access privileges for ${selectedUser?.fullName || selectedUser?.name || selectedUser?.email || ''}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveRole} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Select New System Role
            </label>
            <select
              value={newRoleValue}
              onChange={(e) => setNewRoleValue(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white py-2 px-3 text-xs text-slate-900 focus:border-[#02E8A7] focus:outline-hidden focus:ring-2 focus:ring-indigo-100"
            >
              <option value="student">Student — Candidate Portal Access</option>
              <option value="tpo_admin">TPO Admin — Placement & Verification Portal</option>
              <option value="college_admin">College Admin — Institutional Dean Control</option>
              <option value="recruiter">Recruiter — Corporate Partner Access</option>
              <option value="faculty_coordinator">Faculty Coordinator — Department Reviewer</option>
              <option value="superadmin">Super Admin — Global Multi-Tenant Control</option>
            </select>
          </div>

          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-800 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              Changing a user's role takes effect immediately. The user will be redirected to the corresponding dashboard upon next interaction.
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" onClick={() => setShowRoleModal(false)} variant="secondary" size="sm">
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Confirm Role Change
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
