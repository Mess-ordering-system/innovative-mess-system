import { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import type { RoleDefinition, StaffUser } from '../../types';
import { Modal } from '../Modal';
import { ConfirmDialog } from './ConfirmDialog';

interface StaffPanelProps {
  staff: StaffUser[];
  roles: RoleDefinition[];
  onAddStaff: (user: Omit<StaffUser, 'id' | 'addedAt'>) => void;
  onUpdateStaff: (id: string, updates: Partial<Pick<StaffUser, 'name' | 'email' | 'roleId' | 'active'>>) => void;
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
  const [roleId, setRoleId] = useState(roles[1]?.id ?? roles[0]?.id ?? 'role-kitchen');
  const [active, setActive] = useState(true);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return staff;
    return staff.filter(
      (s) => s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q)
    );
  }, [staff, search]);

  const roleName = (id: string) => roles.find((r) => r.id === id)?.name ?? 'Staff';

  const openAdd = () => {
    setEditing(null);
    setName('');
    setEmail('');
    setRoleId(roles[1]?.id ?? roles[0]?.id ?? 'role-kitchen');
    setActive(true);
    setModalOpen(true);
  };

  const openEdit = (member: StaffUser) => {
    setEditing(member);
    setName(member.name);
    setEmail(member.email);
    setRoleId(member.roleId);
    setActive(member.active);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;
    if (editing) {
      onUpdateStaff(editing.id, {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        roleId,
        active,
      });
    } else {
      onAddStaff({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        roleId,
        active,
      });
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-[#DCE8E0] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EBF6EF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#64756B] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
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
            <span>Add User</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F6F9F7] text-xs font-medium text-[#64756B] border-b border-[#EBF6EF]">
              <tr>
                <th className="px-5 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EBF6EF]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-[#64756B]">
                    No users found.
                  </td>
                </tr>
              ) : (
                filtered.map((member) => (
                  <tr key={member.id} className="hover:bg-[#FAFDFB]">
                    <td className="px-5 py-3 font-medium text-[#1B2720]">{member.name}</td>
                    <td className="px-4 py-3 text-[#4A5B51]">{member.email}</td>
                    <td className="px-4 py-3 text-[#4A5B51]">{roleName(member.roleId)}</td>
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
                        onClick={() => onUpdateStaff(member.id, { active: !member.active })}
                        className="text-xs font-medium text-[#4A5B51] hover:text-[#1B2720] cursor-pointer"
                      >
                        {member.active ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(member)}
                        className="text-xs font-medium text-[#B43E32] hover:underline cursor-pointer"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        ariaLabel={editing ? 'Edit User' : 'Add User'}
        maxWidthClass="max-w-md"
      >
        <div className="bg-white rounded-xl border border-[#DCE8E0] shadow-xl w-full overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EBF6EF] flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#1B2720]">
              {editing ? 'Edit User' : 'Add User'}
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
            <div>
              <label htmlFor="staff-name" className="block text-xs font-medium text-[#4A5B51] mb-1">
                Full Name
              </label>
              <input
                id="staff-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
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
                onChange={(e) => setEmail(e.target.value)}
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
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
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
                className="px-5 py-2 text-sm font-semibold text-white bg-[#188043] hover:bg-[#146B38] rounded-lg cursor-pointer"
              >
                {editing ? 'Save Changes' : 'Add User'}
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
