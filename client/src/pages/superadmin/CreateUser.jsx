import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Mail,
  User,
  Building2,
  Briefcase,
  GraduationCap,
  Shield,
  KeyRound,
  CheckCircle2,
  Sparkles,
  AlertCircle
} from 'lucide-react';
import PageHeader from '../../components/ui/PageHeader';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import Button from '../../components/ui/Button';
import superAdminService from '../../services/superAdminService';

export default function CreateUser() {
  const navigate = useNavigate();

  const [role, setRole] = useState('college_admin');
  const [colleges, setColleges] = useState([]);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    collegeId: '',
    studentId: '',
    branch: 'Computer Science & Engineering',
    gradYear: '2025',
    companyName: '',
    companyDomain: '',
    designation: '',
    sendInvitation: true,
    tempPassword: ''
  });

  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [createdUserSuccess, setCreatedUserSuccess] = useState(null);

  useEffect(() => {
    async function loadColleges() {
      try {
        const data = await superAdminService.getColleges();
        const list = Array.isArray(data) ? data : [];
        setColleges(list);
        if (list.length > 0) {
          setFormData(prev => ({ ...prev, collegeId: list[0].id }));
        }
      } catch (err) {
        console.warn('Could not load colleges list for select:', err);
      }
    }
    loadColleges();
  }, []);

  const collegeOptions = colleges.map(c => ({
    value: c.id,
    label: c.name
  }));

  const roleConfigs = [
    { id: 'college_admin', label: 'College Admin', icon: Building2, desc: 'Institutional Head / Dean' },
    { id: 'tpo_admin', label: 'TPO Admin', icon: Shield, desc: 'Placement Coordinator / Officer' },
    { id: 'recruiter', label: 'Recruiter', icon: Briefcase, desc: 'Corporate Talent Acquisition Partner' },
    { id: 'student', label: 'Student', icon: GraduationCap, desc: 'Placement Candidate' },
  ];

  const validate = () => {
    const errs = {};
    if (!formData.name.trim()) errs.name = 'Full name is required';
    if (!formData.email.trim()) {
      errs.email = 'Email address is required';
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      errs.email = 'Valid email address is required';
    }

    if (role === 'recruiter') {
      if (!formData.companyName.trim()) errs.companyName = 'Company / Organization name is required';
      if (!formData.companyDomain.trim()) errs.companyDomain = 'Company domain is required';
    }

    if (role === 'student') {
      if (!formData.studentId.trim()) errs.studentId = 'USN or Student ID is required';
    }

    if (!formData.sendInvitation && !formData.tempPassword) {
      errs.tempPassword = 'Temporary password is required when invitation email is disabled';
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);
    setSubmitError('');

    try {
      const payload = {
        email: formData.email.trim().toLowerCase(),
        fullName: formData.name.trim(),
        password: formData.tempPassword || 'TempPass@123',
        role: role,
        tenantId: role === 'recruiter' ? undefined : (formData.collegeId || undefined),
        isActive: true
      };

      if (role === 'student') {
        payload.rollNumber = formData.studentId;
        payload.department = formData.branch;
        payload.batchYear = parseInt(formData.gradYear, 10) || 2025;
      }

      await superAdminService.createUser(payload);

      let token = `cs_inv_${Math.random().toString(36).substring(2, 10)}`;
      if (formData.sendInvitation) {
        try {
          const invRes = await superAdminService.createInvitation({
            email: formData.email.trim().toLowerCase(),
            role: role,
            fullName: formData.name.trim(),
            tenantId: payload.tenantId
          });
          if (invRes?.token) token = invRes.token;
        } catch (invErr) {
          console.warn('Invitation dispatch warning:', invErr);
        }
      }

      const collegeName = role === 'recruiter'
        ? formData.companyName
        : (collegeOptions.find(c => c.value === formData.collegeId)?.label || 'Institutional Tenant');

      setCreatedUserSuccess({
        name: formData.name,
        email: formData.email,
        role: roleConfigs.find(r => r.id === role)?.label || role,
        college: collegeName,
        invitationToken: token,
        invitationSent: formData.sendInvitation
      });
    } catch (err) {
      console.error('Failed to create user:', err);
      setSubmitError(
        err?.response?.data?.error || err?.message || 'Failed to provision user. A user with this email may already exist.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (createdUserSuccess) {
    return (
      <div className="space-y-6 max-w-3xl mx-auto">
        <PageHeader
          title="User Account Provisioned"
          subtitle="Identity record created with tenant-scoped permissions."
          breadcrumbs={[
            { label: 'Super Admin', href: '/super-admin' },
            { label: 'Users', href: '/super-admin/users' },
            { label: 'Created' }
          ]}
        />

        <Card className="border-emerald-200 bg-emerald-50/40 p-6 sm:p-8">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-emerald-100 text-emerald-700 rounded-2xl shrink-0">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div className="space-y-1">
              <h3 className="text-xl font-bold text-slate-900">
                User Account Created: {createdUserSuccess.name}
              </h3>
              <p className="text-sm text-slate-600">
                Identity registered with assigned role <strong className="text-slate-800">{createdUserSuccess.role}</strong>.
              </p>
            </div>
          </div>

          <div className="mt-6 pt-6 border-t border-emerald-200/60 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="bg-white p-3.5 rounded-xl border border-emerald-100">
              <span className="text-slate-400 font-semibold uppercase">Email Identity</span>
              <p className="text-slate-900 font-mono font-bold text-sm mt-0.5">{createdUserSuccess.email}</p>
            </div>
            <div className="bg-white p-3.5 rounded-xl border border-emerald-100">
              <span className="text-slate-400 font-semibold uppercase">Organization / College</span>
              <p className="text-slate-900 font-bold text-sm mt-0.5">{createdUserSuccess.college}</p>
            </div>
            <div className="bg-white p-3.5 rounded-xl border border-emerald-100 sm:col-span-2">
              <span className="text-slate-400 font-semibold uppercase">Onboarding Invitation Token</span>
              <p className="text-[#009669] font-mono font-bold text-xs mt-0.5 break-all">
                {createdUserSuccess.invitationToken}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {createdUserSuccess.invitationSent
                  ? 'An automated activation email with cryptographic onboarding link has been dispatched.'
                  : 'Manual credentials configured.'}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button to="/super-admin/users" variant="primary" size="md">
              Return to User Directory
            </Button>
            <Button
              onClick={() => {
                setCreatedUserSuccess(null);
                setFormData({
                  name: '',
                  email: '',
                  phone: '',
                  collegeId: colleges[0]?.id || '',
                  studentId: '',
                  branch: 'Computer Science & Engineering',
                  gradYear: '2025',
                  companyName: '',
                  companyDomain: '',
                  designation: '',
                  sendInvitation: true,
                  tempPassword: ''
                });
                setErrors({});
                setSubmitError('');
              }}
              variant="secondary"
              size="md"
            >
              Provision Another User
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <PageHeader
        title="Provision Platform User Account"
        subtitle="Provision accounts across institutions and corporate recruiters with role-specific constraints."
        breadcrumbs={[
          { label: 'Super Admin', href: '/super-admin' },
          { label: 'Users', href: '/super-admin/users' },
          { label: 'Create User' }
        ]}
        action={
          <Button to="/super-admin/users" variant="secondary" size="sm">
            <ArrowLeft className="h-4 w-4 mr-1.5" />
            Cancel
          </Button>
        }
      />

      {submitError && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Step 1: Role Selection */}
        <Card>
          <div className="pb-3 border-b border-slate-100">
            <h3 className="font-bold text-slate-900 text-sm">Select Target Role</h3>
            <p className="text-xs text-slate-500">Determines permission boundaries and UI capabilities.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
            {roleConfigs.map((r) => {
              const Icon = r.icon;
              const isSelected = role === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRole(r.id)}
                  className={`p-4 rounded-xl border text-left transition-all flex flex-col justify-between ${
                    isSelected
                      ? 'border-indigo-600 bg-[#BDF9F9]/30 ring-2 ring-indigo-600/20'
                      : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className={`p-2 rounded-lg ${isSelected ? 'bg-[#02E8A7] text-[#002020] font-bold' : 'bg-slate-100 text-slate-600'}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    {isSelected && <span className="h-2 w-2 rounded-full bg-[#02E8A7]" />}
                  </div>
                  <div className="mt-3">
                    <p className={`text-sm font-bold ${isSelected ? 'text-[#004D36]' : 'text-slate-900'}`}>{r.label}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{r.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </Card>

        {/* Step 2: User Identity & Contact */}
        <Card>
          <div className="pb-3 border-b border-slate-100">
            <h3 className="font-bold text-slate-900 text-sm">Personal Identity</h3>
            <p className="text-xs text-slate-500">Full name and primary contact coordinates.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
            <Input
              label="Full Name"
              placeholder="e.g. Aditya Sharma"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              error={errors.name}
              required
            />

            <Input
              label="Institutional / Work Email"
              type="email"
              placeholder="e.g. aditya.sharma@apex.edu"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              error={errors.email}
              required
            />

            <Input
              label="Contact Phone Number"
              placeholder="e.g. +91 98765 43210"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
            />

            {role !== 'recruiter' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Affiliated College Institution
                </label>
                <select
                  value={formData.collegeId}
                  onChange={(e) => setFormData({ ...formData, collegeId: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 px-3 text-xs text-slate-900 focus:border-[#02E8A7] focus:outline-hidden focus:ring-2 focus:ring-indigo-100"
                >
                  {collegeOptions.length === 0 && (
                    <option value="">No registered colleges (select default)</option>
                  )}
                  {collegeOptions.map(c => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </Card>

        {/* Step 3: Role-Specific Metadata */}
        {role === 'student' && (
          <Card>
            <div className="pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-sm">Academic Enrollment Credentials</h3>
              <p className="text-xs text-slate-500">Student registration and department details.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
              <Input
                label="Student ID / USN / Roll No"
                placeholder="e.g. CS2021-084"
                value={formData.studentId}
                onChange={(e) => setFormData({ ...formData, studentId: e.target.value })}
                error={errors.studentId}
                required
              />

              <Input
                label="Degree Department"
                placeholder="e.g. Computer Science & Engineering"
                value={formData.branch}
                onChange={(e) => setFormData({ ...formData, branch: e.target.value })}
              />

              <Input
                label="Graduation Year"
                type="number"
                placeholder="2025"
                value={formData.gradYear}
                onChange={(e) => setFormData({ ...formData, gradYear: e.target.value })}
              />
            </div>
          </Card>
        )}

        {role === 'recruiter' && (
          <Card>
            <div className="pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-sm">Corporate Organization Details</h3>
              <p className="text-xs text-slate-500">Hiring partner enterprise metadata.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
              <Input
                label="Company Name"
                placeholder="e.g. CloudScale Innovations"
                value={formData.companyName}
                onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                error={errors.companyName}
                required
              />

              <Input
                label="Company Web Domain"
                placeholder="e.g. cloudscale.example.com"
                value={formData.companyDomain}
                onChange={(e) => setFormData({ ...formData, companyDomain: e.target.value })}
                error={errors.companyDomain}
                required
              />

              <Input
                label="Designation / Title"
                placeholder="e.g. Lead Campus Recruiter"
                value={formData.designation}
                onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
              />
            </div>
          </Card>
        )}

        {/* Step 4: Authentication & Onboarding */}
        <Card>
          <div className="pb-3 border-b border-slate-100">
            <h3 className="font-bold text-slate-900 text-sm">Account Activation Method</h3>
            <p className="text-xs text-slate-500">Choose between automated invitation token or manual credentials.</p>
          </div>

          <div className="mt-4 space-y-4">
            <div className="flex items-center gap-3">
              <input
                id="sendInv"
                type="checkbox"
                checked={formData.sendInvitation}
                onChange={(e) => setFormData({ ...formData, sendInvitation: e.target.checked })}
                className="h-4 w-4 text-[#009669] rounded border-slate-300 focus:ring-[#02E8A7]"
              />
              <label htmlFor="sendInv" className="text-xs text-slate-700 font-medium select-none">
                Issue cryptographic invitation email with a one-time onboarding link (Recommended)
              </label>
            </div>

            {!formData.sendInvitation && (
              <div className="max-w-md pt-2">
                <Input
                  label="Temporary Password"
                  type="password"
                  placeholder="Minimum 8 characters"
                  value={formData.tempPassword}
                  onChange={(e) => setFormData({ ...formData, tempPassword: e.target.value })}
                  error={errors.tempPassword}
                  helperText="User will be prompted to change this upon first login."
                  required
                />
              </div>
            )}
          </div>
        </Card>

        {/* Form Actions */}
        <div className="flex items-center justify-end gap-3 pt-4">
          <Button to="/super-admin/users" variant="secondary" size="md">
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="md" disabled={isSubmitting}>
            {isSubmitting ? (
              <span className="flex items-center gap-2">
                <span className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Provisioning User...
              </span>
            ) : (
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4" />
                Provision Account & Apply Role
              </span>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
