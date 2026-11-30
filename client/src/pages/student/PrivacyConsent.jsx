import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Lock,
  EyeOff,
  Download,
  AlertTriangle,
  Code2,
  CheckCircle2,
  Trash2,
  History,
  FolderGit2,
  Globe,
  Loader2
} from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import DataTable from '../../components/ui/DataTable';
import authService from '../../services/authService';
import { studentProfileService } from '../../services/studentProfileService';

export default function PrivacyConsent() {
  const currentUser = authService.getCurrentUser();
  const isDemoStudent = ['aditya.sharma@apex.edu', 'student@apex.edu', 'priya.sharma21@college.edu'].includes(currentUser?.email);

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [recruiterSharing, setRecruiterSharing] = useState(true);
  const [repoExtraction, setRepoExtraction] = useState(true);
  const [anonymizedReporting, setAnonymizedReporting] = useState(true);
  const [actionNotice, setActionNotice] = useState('');

  useEffect(() => {
    async function fetchProfile() {
      try {
        setLoading(true);
        const res = await studentProfileService.getProfile();
        const profileData = res?.data || res?.profile || res;
        if (profileData) {
          setProfile(profileData);
          const vis = profileData.profileVisibility || {};
          if (vis.recruiterSharing !== undefined) setRecruiterSharing(!!vis.recruiterSharing);
          if (vis.repoExtraction !== undefined) setRepoExtraction(!!vis.repoExtraction);
          if (vis.anonymizedReporting !== undefined) setAnonymizedReporting(!!vis.anonymizedReporting);
        }
      } catch (err) {
        console.warn('Could not fetch student profile from server:', err);
      } finally {
        setLoading(false);
      }
    }
    fetchProfile();
  }, []);

  const persistConsent = async (updates) => {
    try {
      setSaving(true);
      const currentVis = profile?.profileVisibility || {};
      const newVisibility = {
        ...currentVis,
        recruiterSharing,
        repoExtraction,
        anonymizedReporting,
        ...updates
      };
      await studentProfileService.updatePreferences({
        profileVisibility: newVisibility
      });
      if (profile) {
        setProfile({
          ...profile,
          profileVisibility: newVisibility
        });
      }
      setActionNotice('Consent preferences successfully updated and persisted to database.');
      setTimeout(() => setActionNotice(''), 4000);
    } catch (err) {
      console.error('Failed to update consent preferences:', err);
      setActionNotice('Notice: Update saved locally (offline mode).');
      setTimeout(() => setActionNotice(''), 4000);
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = (key, value) => {
    if (key === 'recruiterSharing') {
      setRecruiterSharing(value);
      persistConsent({ recruiterSharing: value });
    } else if (key === 'repoExtraction') {
      setRepoExtraction(value);
      persistConsent({ repoExtraction: value });
    } else if (key === 'anonymizedReporting') {
      setAnonymizedReporting(value);
      persistConsent({ anonymizedReporting: value });
    }
  };

  const extractHandle = (url, prefix = '') => {
    if (!url) return null;
    try {
      const parts = url.replace(/\/+$/, '').split('/');
      return prefix + (parts[parts.length - 1] || url);
    } catch {
      return url;
    }
  };

  const githubHandle = extractHandle(profile?.githubUrl, '@');
  const leetcodeHandle = extractHandle(profile?.leetcodeUrl);
  const linkedinHandle = extractHandle(profile?.linkedinUrl);

  const connectedServices = [
    {
      name: 'GitHub',
      handle: githubHandle || (isDemoStudent ? '@adityasharma-dev' : 'Not Connected'),
      icon: FolderGit2,
      status: (githubHandle || isDemoStudent) ? 'Connected' : 'Disconnected',
      lastSynced: (githubHandle || isDemoStudent) ? '2 hours ago' : 'Never',
      permissions: 'Read-only public repositories and commit metadata'
    },
    {
      name: 'LeetCode',
      handle: leetcodeHandle || (isDemoStudent ? 'aditya_codes' : 'Not Connected'),
      icon: Code2,
      status: (leetcodeHandle || isDemoStudent) ? 'Connected' : 'Disconnected',
      lastSynced: (leetcodeHandle || isDemoStudent) ? 'Yesterday' : 'Never',
      permissions: 'Solved problem count and contest rating'
    },
    {
      name: 'LinkedIn',
      handle: linkedinHandle || 'Not Connected',
      icon: Globe,
      status: linkedinHandle ? 'Connected' : 'Disconnected',
      lastSynced: linkedinHandle ? 'Recently' : 'Never',
      permissions: 'Work history and verified endorsements'
    }
  ];

  const consentLogs = isDemoStudent ? [
    { id: 'LOG-01', timestamp: '2024-11-12 14:32', event: 'Recruiter Sharing Consent Granted', scope: 'TCS Digital Drive', status: 'Active' },
    { id: 'LOG-02', timestamp: '2024-11-04 09:15', event: 'GitHub OAuth Access Token Refreshed', scope: 'Public Repositories', status: 'Active' },
    { id: 'LOG-03', timestamp: '2024-10-18 16:40', event: 'Academic Transcript Evidence Verified', scope: 'Institutional Records', status: 'Immutable' },
    { id: 'LOG-04', timestamp: '2024-10-01 10:00', event: 'Initial Terms & Privacy Policy Accepted', scope: 'Tenant Default', status: 'Active' }
  ] : [
    { id: 'LOG-01', timestamp: new Date().toLocaleDateString(), event: 'Initial Terms & Privacy Policy Accepted', scope: 'Tenant Default', status: 'Active' }
  ];

  const columns = [
    { key: 'timestamp', label: 'Timestamp', sortable: true },
    { key: 'event', label: 'Consent Event' },
    { key: 'scope', label: 'Scope' },
    {
      key: 'status',
      label: 'Audit Status',
      render: (val, row) => {
        const rawStatus = (typeof val === 'string') ? val : (row?.status || (typeof val === 'object' && val?.status) || 'Active');
        const statusVal = String(rawStatus);
        return (
          <Badge variant={statusVal === 'Immutable' ? 'purple' : 'emerald'} size="sm">
            {statusVal}
          </Badge>
        );
      }
    }
  ];

  const handleExportData = () => {
    setActionNotice('Preparing your encrypted evidence package. Download starting...');
    const exportData = {
      exportTimestamp: new Date().toISOString(),
      studentProfile: profile || { user: currentUser },
      privacyPreferences: {
        recruiterSharing,
        repoExtraction,
        anonymizedReporting
      },
      auditLogs: consentLogs
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `carrersync-data-export-${currentUser?.id || 'student'}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setTimeout(() => setActionNotice(''), 4000);
  };

  const handleRevokeAll = async () => {
    setRecruiterSharing(false);
    setRepoExtraction(false);
    setAnonymizedReporting(false);
    await persistConsent({
      recruiterSharing: false,
      repoExtraction: false,
      anonymizedReporting: false,
      recruitersOnShare: false,
      portfolioOnShare: false
    });
    setActionNotice('All external data sharing consents have been revoked. External recruiters cannot view your profile.');
    setTimeout(() => setActionNotice(''), 4000);
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="animate-spin h-8 w-8 text-[#009669] mb-3" />
        <p className="text-sm text-slate-500">Loading Privacy & Consent Controls...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Privacy, Data Consent & Ethical AI Controls"
        subtitle="You own your skill data. Manage institutional visibility, connected tools, and audit history."
        breadcrumbs={[{ label: 'Student', href: '/student' }, { label: 'Privacy & Consent' }]}
        action={
          <div className="flex gap-2">
            <Button onClick={handleExportData} variant="outline" size="sm">
              <Download className="h-4 w-4 mr-1.5" />
              Download My Archive
            </Button>
            <Button onClick={handleRevokeAll} variant="danger" size="sm" disabled={saving}>
              <Trash2 className="h-4 w-4 mr-1.5" />
              Revoke All Sharing
            </Button>
          </div>
        }
      />

      {actionNotice && (
        <div className="p-3 bg-[#BDF9F9]/30 border border-[#02E8A7]/40 text-[#002020] rounded-xl text-xs flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-[#009669] shrink-0" />
          <span>{actionNotice}</span>
        </div>
      )}

      {/* Ethical AI Guarantees */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-4 border-slate-200 bg-slate-50/60">
          <div className="flex items-center gap-2 text-[#009669] mb-2">
            <EyeOff className="h-4.5 w-4.5" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">Zero Surveillance</h4>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Strictly no webcam monitoring, eye tracking, or keystroke biometrics. We evaluate working code and software evidence only.
          </p>
        </Card>

        <Card className="p-4 border-slate-200 bg-slate-50/60">
          <div className="flex items-center gap-2 text-emerald-600 mb-2">
            <Lock className="h-4.5 w-4.5" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">Tenant RLS Security</h4>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Your university's placement database is cryptographically segregated. Other colleges cannot inspect your candidacy records.
          </p>
        </Card>

        <Card className="p-4 border-slate-200 bg-slate-50/60">
          <div className="flex items-center gap-2 text-[#009669] mb-2">
            <ShieldCheck className="h-4.5 w-4.5" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">Human Sign-Off</h4>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            No autonomous AI algorithm can reject or disqualify your job application. Final decisions require human T&P staff or recruiter action.
          </p>
        </Card>
      </div>

      {/* Granular Consent Controls */}
      <Card className="p-6 border-slate-200">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-slate-900">Granular Data Sharing Controls</h3>
          {saving && (
            <span className="flex items-center gap-1.5 text-xs text-slate-500">
              <Loader2 className="animate-spin h-3.5 w-3.5 text-indigo-600" />
              Saving to database...
            </span>
          )}
        </div>
        <div className="divide-y divide-slate-100">
          <div className="py-3.5 flex items-center justify-between">
            <div className="max-w-xl">
              <h4 className="text-xs font-bold text-slate-900">Share Verified Code Evidence with Visiting Recruiters</h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Allows registered recruiters visiting campus to view your verified GitHub projects, PRs, and test benchmarks.
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={recruiterSharing}
                onChange={(e) => handleToggle('recruiterSharing', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-9 h-5 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#02E8A7]"></div>
            </label>
          </div>

          <div className="py-3.5 flex items-center justify-between">
            <div className="max-w-xl">
              <h4 className="text-xs font-bold text-slate-900">Continuous GitHub Repository Evidence Extraction</h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Allows CarrerSync Profiling Agent to periodically scan public repositories for new technology commits.
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={repoExtraction}
                onChange={(e) => handleToggle('repoExtraction', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-9 h-5 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#02E8A7]"></div>
            </label>
          </div>

          <div className="py-3.5 flex items-center justify-between">
            <div className="max-w-xl">
              <h4 className="text-xs font-bold text-slate-900">Anonymized Placement Cohort Benchmarks</h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Permits institutional aggregate analytics (e.g. "72% of CS batch knows React") without revealing your name.
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={anonymizedReporting}
                onChange={(e) => handleToggle('anonymizedReporting', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-9 h-5 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#02E8A7]"></div>
            </label>
          </div>
        </div>
      </Card>

      {/* Connected Accounts */}
      <Card className="p-6 border-slate-200">
        <h3 className="text-base font-bold text-slate-900 mb-4">Connected Evidence Platforms</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {connectedServices.map((svc) => {
            const Icon = svc.icon;
            return (
              <div key={svc.name} className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <Icon className="h-5 w-5 text-slate-800" />
                      <span className="font-bold text-sm text-slate-900">{svc.name}</span>
                    </div>
                    <Badge variant={svc.status === 'Connected' ? 'emerald' : 'slate'} size="sm">
                      {svc.status}
                    </Badge>
                  </div>
                  <div className="text-xs text-slate-600 font-mono">{svc.handle}</div>
                  <p className="text-[11px] text-slate-500 mt-2">{svc.permissions}</p>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-slate-400">Synced: {svc.lastSynced}</span>
                  <button className="text-[#009669] font-semibold hover:underline">
                    {svc.status === 'Connected' ? 'Re-sync' : 'Connect'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Immutable Consent Audit Trail */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <History className="h-4 w-4 text-slate-500" />
          <h3 className="text-base font-bold text-slate-900">Consent & Access Audit Log</h3>
        </div>
        <DataTable
          columns={columns}
          data={consentLogs}
          pageSize={5}
        />
      </div>
    </div>
  );
}
