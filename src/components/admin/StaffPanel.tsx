import { useMemo, useState } from 'react';
import { Eye, EyeOff, Plus, Search } from 'lucide-react';
import type { RoleDefinition, StaffUser } from '../../types';
import { portalRoleForRole } from '../../utils/auth';
import { Modal } from '../Modal';
import { ConfirmDialog } from './ConfirmDialog';

interface StaffPanelProps {
  staff: StaffUser[];
  roles: RoleDefinition[];
  onAddStaff: (user: {
    name: string;
    email: string;
    roleId: string;
    active: boolean;
    password: string;
  }) => Promise<string | null>;
  onUpdateStaff: (
    id: string,
    updates: {
      name?: string;
      email?: string;
      roleId?: string;
      active?: boolean;
      password?: string;
    }
  ) => Promise<string | null>;
  onDeleteStaff: (id: string) => void;
}

export function StaffPanel({
  staff,
  roles,
  onAddStaff,
  onUpdateStaff,
  onDeleteStaff,
}: StaffPanelProps) {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffUser | null>(null);
  const [pendingDelete, setPendingDelete] = useState<StaffUser | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [tableError, setTableError] = useState<string | null>(null);
  const [active, setActive] = useState(true);

  const staffRoles = useMemo(
    () => roles.filter((r) => portalRoleForRole(r) !== 'student'),
    [roles]
  );

  const defaultRoleId =
    staffRoles.find((r) => r.id === 'role-kitchen')?.id ?? staffRoles[0]?.id ?? 'role-kitchen';

  const [roleId, setRoleId] = useState(defaultRoleId);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return staff;
    return staff.filter(
      (s) => s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q)
    );
  }, [staff, search]);

  const roleFor = (id: string) => roles.find((r) => r.id === id);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setEmail('');
    setPassword('');
    setShowPassword(false);
    setFormError(null);
    setRoleId(defaultRoleId);
    setActive(true);
    setModalOpen(true);
  };

  const openEdit = (member: StaffUser) => {
    setEditing(member);
    setName(member.name);
    setEmail(member.email);
    setPassword('');
    setShowPassword(false);
    setFormError(null);
    setRoleId(member.roleId);
    setActive(member.active);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanName || !cleanEmail) {
      setFormError('Full name and email address are required.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError('Please enter a valid email address.');
      return;
    }
    if (!editing && password.length < 6) {
      setFormError('Password must be at least 6 characters.');
      return;
    }
    if (editing && password.length > 0 && password.length < 6) {
      setFormError('New password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    const err = editing
      ? await onUpdateStaff(editing.id, {
          name: cleanName,
          email: cleanEmail,
          roleId,
          active,
          password: password || undefined,
        })
      : await onAddStaff({
          name: cleanName,
          email: cleanEmail,
          roleId,
          active,
          password,
        });
    setSubmitting(false);
    if (err) {
      setFormError(err);
      return;
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-[#DCE8E0] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EBF6EF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-medium text-[#4A5B51]">
              Create staff and admin accounts here. All users sign in through the same login form.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative w-full sm:w-64">
              <Search
                className="w-4 h-4 text-[#64756B] absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or email..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg focus:outline-none focus:bg-white focus:border-[#1E964F]"
              />
            </div>
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[38px] text-xs font-semibold text-white bg-[#188043] hover:bg-[#146B38] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Create Account</span>
            </button>
          </div>
        </div>

        {tableError && (
          <div
            role="alert"
            className="mx-5 mt-3 text-xs font-medium text-[#B43E32] bg-[#FCF3F2] border border-[#F0D5D2] rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-2"
          >
            <span>{tableError}</span>
            <button
              type="button"
              onClick={() => setTableError(null)}
              className="font-semibold hover:underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F6F9F7] text-xs font-medium text-[#64756B] border-b border-[#EBF6EF]">
              <tr>
                <th className="px-5 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Login Access</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EBF6EF]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-[#64756B]">
                    No staff or admin accounts found.
                  </td>
                </tr>
              ) : (
                filtered.map((member) => {
                  const role = roleFor(member.roleId);
                  const access = portalRoleForRole(role);
                  const hasPassword = Boolean(member.passwordHash && member.passwordSalt);
                  return (
                    <tr key={member.id} className="hover:bg-[#FAFDFB]">
                      <td className="px-5 py-3 font-medium text-[#1B2720]">{member.name}</td>
                      <td className="px-4 py-3 text-[#4A5B51]">{member.email}</td>
                      <td className="px-4 py-3 text-[#4A5B51]">
                        <span>{role?.name ?? 'Staff'}</span>
                        <span className="ml-1.5 text-[11px] font-medium text-[#64756B] capitalize">
                          ({access})
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`text-xs font-medium ${
                            hasPassword ? 'text-[#188043]' : 'text-[#8E5611]'
                          }`}
                        >
                          {hasPassword ? 'Password set' : 'Password needed'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`text-xs font-semibold ${
                            member.active ? 'text-[#188043]' : 'text-[#B43E32]'
                          }`}
                        >
                          {member.active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap space-x-3">
                        <button
                          type="button"
                          onClick={() => openEdit(member)}
                          className="text-xs font-semibold text-[#188043] hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            setTableError(null);
                            const err = await onUpdateStaff(member.id, { active: !member.active });
                            if (err) setTableError(err);
                          }}
                          className="text-xs font-medium text-[#4A5B51] hover:text-[#1B2720] cursor-pointer"
                        >
                          {member.active ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const isActiveAdmin =
                              member.active && access === 'admin';
                            const otherActiveAdmins = staff.filter(
                              (s) =>
                                s.id !== member.id &&
                                s.active &&
                                portalRoleForRole(roleFor(s.roleId)) === 'admin'
                            );
                            if (isActiveAdmin && otherActiveAdmins.length === 0) {
                              setTableError('At least one active Administrator account is required.');
                              return;
                            }
                            setTableError(null);
                            setPendingDelete(member);
                          }}
                          className="text-xs font-medium text-[#B43E32] hover:underline cursor-pointer"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        ariaLabel={editing ? 'Edit Staff or Admin Account' : 'Create Staff or Admin Account'}
        maxWidthClass="max-w-md"
      >
        <div className="bg-white rounded-xl border border-[#DCE8E0] shadow-xl w-full overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EBF6EF] flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#1B2720]">
              {editing ? 'Edit Account' : 'Create Staff / Admin Account'}
            </h3>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="text-xs font-medium text-[#64756B] hover:text-[#1B2720] cursor-pointer"
            >
              Close
            </button>
          </div>
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {formError && (
              <div
                role="alert"
                className="text-xs font-medium text-[#B43E32] bg-[#FCF3F2] border border-[#F0D5D2] rounded-lg px-3.5 py-2.5"
              >
                {formError}
              </div>
            )}
            <div>
              <label htmlFor="staff-name" className="block text-xs font-medium text-[#4A5B51] mb-1">
                Full Name
              </label>
              <input
                id="staff-name"
                type="text"
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setFormError(null);
                }}
                placeholder="e.g. Mary Wanjiku"
                className="w-full px-3.5 py-2 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg focus:outline-none focus:bg-white focus:border-[#1E964F]"
              />
            </div>
            <div>
              <label htmlFor="staff-email" className="block text-xs font-medium text-[#4A5B51] mb-1">
                Email Address
              </label>
              <input
                id="staff-email"
                type="email"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setFormError(null);
                }}
                placeholder="staff@mess.ac.ke"
                className="w-full px-3.5 py-2 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg focus:outline-none focus:bg-white focus:border-[#1E964F]"
              />
            </div>
            <div>
              <label htmlFor="staff-role" className="block text-xs font-medium text-[#4A5B51] mb-1">
                Role
              </label>
              <select
                id="staff-role"
                value={roleId}
                onChange={(e) => setRoleId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg focus:outline-none focus:bg-white focus:border-[#1E964F]"
              >
                {staffRoles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({portalRoleForRole(r) === 'admin' ? 'Admin access' : 'Staff access'})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="staff-password" className="block text-xs font-medium text-[#4A5B51] mb-1">
                {editing ? 'Reset Password (optional)' : 'Initial Password'}
              </label>
              <div className="relative">
                <input
                  id="staff-password"
                  type={showPassword ? 'text' : 'password'}
                  required={!editing}
                  minLength={6}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setFormError(null);
                  }}
                  placeholder={editing ? 'Leave blank to keep current password' : 'At least 6 characters'}
                  className="w-full pl-3.5 pr-11 py-2 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg focus:outline-none focus:bg-white focus:border-[#1E964F]"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-md text-[#64756B] hover:text-[#1B2720] cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              <p className="text-[11px] text-[#64756B] mt-1">
                {editing
                  ? 'Enter a new password only if you want to reset login credentials.'
                  : 'They will use this email and password on the shared login form.'}
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-sm text-[#1B2720] cursor-pointer">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="w-4 h-4 accent-[#188043]"
              />
              <span>Account active</span>
            </label>
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#EBF6EF]">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-[#1B2720] bg-[#F3F7F4] hover:bg-[#E5EFE8] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 text-sm font-semibold text-white bg-[#188043] hover:bg-[#146B38] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Create Account'}
              </button>
            </div>
          </form>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={`Remove ${pendingDelete?.name ?? 'user'}?`}
        description={`This will permanently remove ${pendingDelete?.email ?? 'this user'} from the staff list. This action cannot be undone.`}
        confirmLabel="Remove User"
        onConfirm={() => {
          if (pendingDelete) onDeleteStaff(pendingDelete.id);
          setPendingDelete(null);
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
