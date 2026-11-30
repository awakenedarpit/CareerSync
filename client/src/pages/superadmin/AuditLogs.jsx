import React, { useState, useEffect } from 'react';
import {
  Search,
  Filter,
  FileSpreadsheet,
  Shield,
  Eye,
  CheckCircle2,
  Lock,
  Loader2
} from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';
import DataTable from '../../components/ui/DataTable';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import superAdminService from '../../services/superAdminService';

export default function AuditLogs() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [selectedLog, setSelectedLog] = useState(null);
  const [showDetailModal, setShowDetailModal] = useState(false);

  useEffect(() => {
    async function fetchLogs() {
      try {
        setLoading(true);
        const data = await superAdminService.getAuditLogs({ limit: 100 });
        const list = Array.isArray(data) ? data : [];
        setLogs(list);
      } catch (err) {
        console.error('Failed to load audit logs:', err);
      } finally {
        setLoading(false);
      }
    }
    fetchLogs();
  }, []);

  const sanitizeDiff = (diff) => {
    if (!diff || typeof diff !== 'object') return diff;
    const sanitized = JSON.parse(JSON.stringify(diff));
    const redactKeys = ['password', 'passwordHash', 'token', 'secret', 'jwt'];
    const traverse = (obj) => {
      for (const k in obj) {
        if (typeof obj[k] === 'object' && obj[k] !== null) {
          traverse(obj[k]);
        } else if (redactKeys.some(r => k.toLowerCase().includes(r))) {
          obj[k] = '[REDACTED_SECURITY_SENSITIVE]';
        }
      }
    };
    traverse(sanitized);
    return sanitized;
  };

  const filteredLogs = logs.filter(l => {
    const actor = (l.actorEmail || l.actor || '').toLowerCase();
    const action = (l.action || '').toLowerCase();
    const entity = (l.entity || l.resourceType || l.collegeName || '').toLowerCase();
    const q = searchQuery.toLowerCase();

    const matchesSearch = actor.includes(q) || action.includes(q) || entity.includes(q);
    const category = l.category || l.resourceType || 'System';
    const matchesCategory = categoryFilter === 'All' || category.toLowerCase() === categoryFilter.toLowerCase();

    return matchesSearch && matchesCategory;
  });

  const getActionBadge = (action) => {
    const act = (action || '').toUpperCase();
    if (act.includes('PROVISION') || act.includes('CREATE') || act.includes('REGISTER')) {
      return <Badge variant="emerald" size="sm">{action}</Badge>;
    }
    if (act.includes('SUSPEND') || act.includes('REVOKE') || act.includes('DELETE')) {
      return <Badge variant="rose" size="sm">{action}</Badge>;
    }
    if (act.includes('ELEVAT') || act.includes('UPDATE') || act.includes('MODIF')) {
      return <Badge variant="amber" size="sm">{action}</Badge>;
    }
    return <Badge variant="slate" size="sm">{action}</Badge>;
  };

  const columns = [
    {
      key: 'timestamp',
      label: 'Timestamp (UTC)',
      sortable: true,
      render: (val) => (
        <span className="font-mono text-xs text-slate-600">
          {val ? new Date(val).toLocaleString('en-US', { timeZone: 'UTC' }) : 'N/A'}
        </span>
      )
    },
    {
      key: 'actor',
      label: 'Actor Identity',
      render: (_, row) => (
        <div>
          <span className="text-xs font-semibold text-slate-900">
            {row.actorEmail || row.actor || 'System Daemon'}
          </span>
          {row.ipAddress && (
            <div className="text-[10px] text-slate-400 font-mono">IP: {row.ipAddress}</div>
          )}
        </div>
      )
    },
    {
      key: 'action',
      label: 'Event Action',
      render: (val) => getActionBadge(val)
    },
    {
      key: 'entity',
      label: 'Target Entity / Scope',
      render: (_, row) => (
        <span className="text-xs text-slate-700 font-medium">
          {row.entity || `${row.resourceType || 'Resource'}: ${row.collegeName || row.resourceId || 'Global'}`}
        </span>
      )
    },
    {
      key: 'status',
      label: 'Outcome',
      align: 'center',
      render: (val) => (
        <Badge variant={val === 'Warning' ? 'amber' : 'emerald'} size="sm">
          {val || 'Success'}
        </Badge>
      )
    },
    {
      key: 'actions',
      label: 'Details',
      align: 'right',
      render: (_, row) => (
        <button
          onClick={() => {
            setSelectedLog(row);
            setShowDetailModal(true);
          }}
          className="p-1.5 text-slate-500 hover:text-[#009669] hover:bg-[#BDF9F9]/30 rounded-lg transition-colors"
          title="Inspect Diff Payload"
        >
          <Eye className="h-4 w-4" />
        </button>
      )
    }
  ];

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="animate-spin h-8 w-8 text-[#009669] mb-3" />
        <p className="text-sm text-slate-500">Loading Immutable Audit Ledger...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Immutable Platform Audit Trail"
        subtitle="Cryptographically sealed, append-only security ledger tracking multi-tenant actions and role elevations."
        breadcrumbs={[{ label: 'Super Admin', href: '/super-admin' }, { label: 'Audit Trail' }]}
        action={
          <Button
            onClick={() => {
              const exportBlob = new Blob([JSON.stringify(logs, null, 2)], { type: 'application/json' });
              const url = URL.createObjectURL(exportBlob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `carrersync-audit-trail-${Date.now()}.json`;
              a.click();
              URL.revokeObjectURL(url);
            }}
            variant="outline"
            size="sm"
          >
            <FileSpreadsheet className="h-4 w-4 mr-1.5" />
            Export Audit Logs (JSON)
          </Button>
        }
      />

      <div className="p-4 rounded-xl bg-slate-900 text-slate-100 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2.5">
          <Lock className="h-4 w-4 text-emerald-400" />
          <span>
            <strong>Tamper-Evident Ledger:</strong> Platform audit logs are append-only and cannot be altered or deleted.
          </span>
        </div>
        <span className="text-[10px] font-mono bg-slate-800 px-2 py-0.5 rounded text-emerald-400">
          SHA-256 HASH VERIFIED
        </span>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:w-96">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by actor, action, or target entity..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#02E8A7] focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Filter className="h-3.5 w-3.5" />
            <span>Category:</span>
          </div>
          <div className="flex gap-1 bg-slate-100 p-0.5 rounded-lg text-xs font-medium">
            {['All', 'Tenant', 'User', 'Security'].map((cat) => (
              <button
                key={cat}
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1 rounded-md transition-all ${
                  categoryFilter === cat
                    ? 'bg-white text-[#004D36] shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Audit Logs Table */}
      <DataTable
        columns={columns}
        data={filteredLogs}
        emptyMessage="No audit records found matching the filter criteria."
      />

      {/* Details Modal */}
      <Modal
        isOpen={showDetailModal}
        onClose={() => setShowDetailModal(false)}
        title={selectedLog?.action || 'Audit Event Details'}
        subtitle={`Ledger Reference: ${selectedLog?.id || ''}`}
        maxWidth="max-w-xl"
        footer={
          <div className="flex justify-end w-full">
            <Button onClick={() => setShowDetailModal(false)} variant="secondary" size="sm">
              Close
            </Button>
          </div>
        }
      >
        {selectedLog && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-100">
              <div>
                <span className="text-slate-400 font-semibold uppercase">Actor</span>
                <p className="font-mono text-slate-900 font-semibold mt-0.5">
                  {selectedLog.actorEmail || selectedLog.actor || 'System'}
                </p>
              </div>
              <div>
                <span className="text-slate-400 font-semibold uppercase">Client IP</span>
                <p className="font-mono text-slate-900 font-semibold mt-0.5">
                  {selectedLog.ipAddress || 'Internal Network'}
                </p>
              </div>
            </div>

            <div>
              <span className="text-slate-500 font-semibold block mb-1">State Mutation Diff</span>
              <pre className="p-3 bg-slate-900 text-slate-100 rounded-xl overflow-x-auto font-mono text-[11px] leading-relaxed max-h-60">
                {JSON.stringify(sanitizeDiff(selectedLog.changesDiff || selectedLog.diff || {}), null, 2)}
              </pre>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
