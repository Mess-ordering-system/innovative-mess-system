import { useState } from 'react';
import { Plus } from 'lucide-react';
import type { PermissionSet, RoleDefinition } from '../../types';
import { ConfirmDialog } from './ConfirmDialog';

const PERMISSION_LABELS: Array<{ key: keyof PermissionSet; label: string }> = [
  { key: 'manageMenu', label: 'Manage Menu & Categories' },
  { key: 'manageInventory', label: 'Manage Inventory & Stock' },
  { key: 'manageOrders', label: 'Manage Orders' },
  { key: 'manageKitchen', label: 'Process Kitchen Queue' },
  { key: 'managePayments', label: 'Manage M-Pesa Payments' },
  { key: 'manageStaff', label: 'Manage Staff & Users' },
  { key: 'manageSettings', label: 'Edit System Settings' },
  { key: 'viewReports', label: 'View Sales Reports' },
  { key: 'viewLogs', label: 'View Activity Logs' },
];

interface RolesPanelProps {
  roles: RoleDefinition[];
  onTogglePermission: (roleId: string, permKey: keyof PermissionSet) => void;
  onAddRole: (name: string, description: string) => void;
  onDeleteRole: (roleId: string) => void;
}

export function RolesPanel({
  roles,
  onTogglePermission,
  onAddRole,
  onDeleteRole,
}: RolesPanelProps) {
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [pendingDelete, setPendingDelete] = useState<RoleDefinition | null>(null);

  return (
    <div className="space-y-6">
      <div className="card-soft p-6">
        <h2 className="font-display text-base font-semibold text-[#1B2720] mb-4">
          Create Custom Role
        </h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!roleName.trim()) return;
            onAddRole(roleName.trim(), roleDesc.trim());
            setRoleName('');
            setRoleDesc('');
          }}
          className="grid grid-cols-1 md:grid-cols-[200px_1fr_auto] gap-3 items-end"
        >
          <div>
            <label htmlFor="role-name" className="block text-xs font-medium text-[#4A5B51] mb-1">
              Role Name
            </label>
            <input
              id="role-name"
              type="text"
              required
              value={roleName}
              onChange={(e) => setRoleName(e.target.value)}
              placeholder="e.g. Storekeeper"
              className="w-full px-3.5 py-2 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg focus:outline-none focus:border-[#1E964F]"
            />
          </div>
          <div>
            <label htmlFor="role-desc" className="block text-xs font-medium text-[#4A5B51] mb-1">
              Description
            </label>
            <input
              id="role-desc"
              type="text"
              value={roleDesc}
              onChange={(e) => setRoleDesc(e.target.value)}
              placeholder="Brief responsibility summary"
              className="w-full px-3.5 py-2 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg focus:outline-none focus:border-[#1E964F]"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[38px] text-sm font-semibold text-white bg-[#188043] hover:bg-[#146B38] rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Role</span>
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {roles.map((role) => (
          <div key={role.id} className="card-soft p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-[#1B2720]">{role.name}</h3>
                <p className="text-xs text-[#64756B] mt-0.5">{role.description}</p>
              </div>
              {!role.isSystem && (
                <button
                  type="button"
                  onClick={() => setPendingDelete(role)}
                  className="text-xs font-medium text-[#B43E32] hover:underline cursor-pointer"
                >
                  Delete
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[#EBF6EF]">
              {PERMISSION_LABELS.map((perm) => (
                <label
                  key={perm.key}
                  className="flex items-center justify-between gap-2 text-xs text-[#1B2720] py-1 cursor-pointer"
                >
                  <span>{perm.label}</span>
                  <input
                    type="checkbox"
                    checked={role.permissions[perm.key]}
                    disabled={role.id === 'role-admin'}
                    onChange={() => onTogglePermission(role.id, perm.key)}
                    className="w-4 h-4 accent-[#188043]"
                  />
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={`Delete role "${pendingDelete?.name ?? ''}"?`}
        description="Custom role permissions will be removed. This action cannot be undone."
        confirmLabel="Delete Role"
        onConfirm={() => {
          if (pendingDelete) onDeleteRole(pendingDelete.id);
          setPendingDelete(null);
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
