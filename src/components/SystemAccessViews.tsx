import React, { useMemo, useState } from 'react';
import { Eye, KeyRound, Lock, Mail, Pencil, Phone, Plus, ShieldCheck, Users } from 'lucide-react';
import type {
  AccessRoleDefinition,
  StaffMember,
  StaffRole,
} from '../types/mukleinifi';
import { formatRelativeTime } from '../utils/formatters';
import { EmptyTableState, PerPageFooter, TableSearchBar } from './shared/TableShell';

// ============================================================================
// 1. SYSTEM USERS VIEW
// ============================================================================
interface SystemUsersViewProps {
  tenantId: string;
  staff: StaffMember[];
  accessRoles: AccessRoleDefinition[];
  onAddStaff: (input: {
    tenantId: string;
    name: string;
    email: string;
    phone?: string;
    role: StaffRole;
    accessRoleId?: string;
  }) => void;
  onUpdateStaff: (staffId: string, patch: Partial<StaffMember>) => void;
  onOpenAccessRoles: () => void;
}

export const SystemUsersView: React.FC<SystemUsersViewProps> = ({
  tenantId,
  staff,
  accessRoles,
  onAddStaff,
  onUpdateStaff,
  onOpenAccessRoles,
}) => {
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+256 7');
  const [role, setRole] = useState<StaffRole>('Customer Support');
  const [accessRoleId, setAccessRoleId] = useState(accessRoles[1]?.id || accessRoles[0]?.id || 'role_support');
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);

  const selectedMember = staff.find((s) => s.id === selectedStaffId) || null;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staff.filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.phone || '').toLowerCase().includes(q) ||
        s.role.toLowerCase().includes(q),
    );
  }, [search, staff]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;
    onAddStaff({
      tenantId,
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      role,
      accessRoleId,
    });
    setName('');
    setEmail('');
    setPhone('+256 7');
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Users</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage operator staff accounts, assigned RBAC roles, and 2FA enrollment
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowForm((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New user</span>
          </button>
          <button
            type="button"
            onClick={onOpenAccessRoles}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-teal-600" />
            <span>Access Roles</span>
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Invite Operator User</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Sarah Nambi"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="sarah@operator.ug"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+256 772 000000"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Staff Role</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as StaffRole)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="Owner">Admin</option>
                <option value="Customer Support">Customer Support</option>
                <option value="Finance & Sales">Finance &amp; Sales</option>
                <option value="Network Technician">Network Technician</option>
                <option value="Manager">Manager</option>
                <option value="Cashier">Cashier</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Access Role</label>
              <select
                value={accessRoleId}
                onChange={(e) => setAccessRoleId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {accessRoles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700">
              Cancel
            </button>
            <button type="submit" className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white">
              Add User
            </button>
          </div>
        </form>
      )}

      {selectedMember && (
        <div className="rounded-xl border border-teal-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Member Profile &amp; Access: {selectedMember.name}</h2>
              <p className="text-xs text-slate-500">{selectedMember.email} · Last login {formatRelativeTime(selectedMember.lastLoginAt)}</p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedStaffId(null)}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Phone Number</label>
              <input
                type="text"
                value={selectedMember.phone}
                onChange={(e) => onUpdateStaff(selectedMember.id, { phone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Staff Role</label>
              <select
                value={selectedMember.role}
                onChange={(e) => onUpdateStaff(selectedMember.id, { role: e.target.value as StaffRole })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
              >
                <option value="Owner">Owner / Admin</option>
                <option value="Customer Support">Customer Support</option>
                <option value="Finance & Sales">Finance &amp; Sales</option>
                <option value="Network Technician">Network Technician</option>
                <option value="Manager">Manager</option>
                <option value="Cashier">Cashier</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Access Role</label>
              <select
                value={selectedMember.accessRoleId}
                onChange={(e) => onUpdateStaff(selectedMember.id, { accessRoleId: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
              >
                {accessRoles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col justify-end">
              <button
                type="button"
                onClick={() => onUpdateStaff(selectedMember.id, { twoFactorEnabled: !selectedMember.twoFactorEnabled })}
                className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                  selectedMember.twoFactorEnabled
                    ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                2FA: {selectedMember.twoFactorEnabled ? 'Enabled (Click to Disable)' : 'Off (Click to Enable)'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <TableSearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search team member name, email, phone or role..."
          rightSlot={<span>{filtered.length} team member(s)</span>}
        />
        {filtered.length === 0 ? (
          <EmptyTableState icon={Users} title="No users found" description="Invite team members to collaborate on this workspace." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-6 py-3 font-medium">Name</th>
                    <th className="px-4 py-3 font-medium">Email</th>
                    <th className="px-4 py-3 font-medium">Phone</th>
                    <th className="px-4 py-3 font-medium">Roles</th>
                    <th className="px-4 py-3 font-medium">Access Role</th>
                    <th className="px-4 py-3 font-medium">2FA</th>
                    <th className="px-4 py-3 font-medium text-right">Last Login</th>
                    <th className="px-6 py-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.slice(0, perPage).map((m) => {
                    const accessDef = accessRoles.find((r) => r.id === m.accessRoleId);
                    const initials = m.name
                      .split(/\s+/)
                      .map((w) => w[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase();
                    return (
                      <tr key={m.id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold text-slate-700">
                              {initials}
                            </div>
                            <span className="font-semibold text-slate-900">{m.name}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700">
                            <Mail className="h-3 w-3 text-slate-400" />
                            <span>{m.email}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          {m.phone ? (
                            <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] text-emerald-800">
                              <Phone className="h-3 w-3" />
                              <span>{m.phone}</span>
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                            {m.role === 'Owner' ? 'Admin' : m.role}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="rounded border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
                            {accessDef?.name || m.role}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                              m.twoFactorEnabled
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-slate-200 bg-slate-50 text-slate-500'
                            }`}
                          >
                            {m.twoFactorEnabled ? 'On' : 'Off'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right text-slate-500 tabular-nums">
                          {formatRelativeTime(m.lastLoginAt)}
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedStaffId(m.id)}
                            className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-teal-700"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>View</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <PerPageFooter total={filtered.length} perPage={perPage} onPerPageChange={setPerPage} />
          </>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 2. ACCESS ROLES VIEW
// ============================================================================
const ALL_PERMISSIONS = [
  'dashboard.view',
  'users.manage',
  'pppoe.manage',
  'vouchers.generate',
  'packages.manage',
  'payments.view',
  'reports.export',
  'routers.configure',
  'tickets.manage',
  'messages.send',
  'settings.manage',
];

interface AccessRolesViewProps {
  staff: StaffMember[];
  roles: AccessRoleDefinition[];
  onUpdateRolePermissions: (roleId: string, permissions: string[]) => void;
  onOpenMembers: () => void;
}

export const AccessRolesView: React.FC<AccessRolesViewProps> = ({
  staff,
  roles,
  onUpdateRolePermissions,
  onOpenMembers,
}) => {
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const editingRole = roles.find((r) => r.id === editingRoleId) || null;

  const editableCount = roles.filter((r) => !r.isSystem).length;
  const systemCount = roles.filter((r) => r.isSystem).length;

  const filteredRoles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return roles.filter(
      (r) =>
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.permissions.some((p) => p.toLowerCase().includes(q)),
    );
  }, [roles, search]);

  const togglePerm = (perm: string) => {
    if (!editingRole || editingRole.isSystem) return;
    const has = editingRole.permissions.includes(perm);
    const next = has
      ? editingRole.permissions.filter((p) => p !== perm)
      : [...editingRole.permissions, perm];
    onUpdateRolePermissions(editingRole.id, next);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Access Roles</h1>
          <p className="mt-1 text-sm text-slate-500">
            Control what each staff role can see and do. Open a role to adjust its permissions; locked system roles are read-only.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenMembers}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
        >
          <Users className="h-3.5 w-3.5" />
          <span>Members</span>
        </button>
      </div>

      {/* 3 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Members assigned</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">{staff.length}</div>
          <div className="mt-1 text-[11px] text-emerald-700">Staff with a role</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Editable roles</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">{editableCount}</div>
          <div className="mt-1 text-[11px] text-teal-700">You can change permissions</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">System roles</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">{systemCount}</div>
          <div className="mt-1 text-[11px] text-slate-500">Locked defaults</div>
        </div>
      </div>

      {editingRole && (
        <div className="rounded-xl border border-teal-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Edit permissions: {editingRole.name}</h2>
              <p className="text-xs text-slate-500">{editingRole.description}</p>
            </div>
            <button
              type="button"
              onClick={() => setEditingRoleId(null)}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
            >
              Done
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
            {ALL_PERMISSIONS.map((perm) => {
              const active = editingRole.permissions.includes(perm);
              return (
                <label
                  key={perm}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs cursor-pointer hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() => togglePerm(perm)}
                    className="rounded border-slate-300 text-teal-600 focus:ring-teal-600"
                  />
                  <span className="font-mono text-slate-800">{perm}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* Searchable Role Cards Container */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <TableSearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search roles or permissions..."
          rightSlot={<span>{filteredRoles.length} role(s)</span>}
        />

        <div className="p-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredRoles.slice(0, perPage).map((r) => {
            const assignedCount = staff.filter((s) => s.accessRoleId === r.id).length;
            return (
              <div
                key={r.id}
                className="rounded-xl border border-slate-200 bg-slate-50/30 p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                        {r.isSystem ? (
                          <Lock className="h-3.5 w-3.5 text-slate-400" />
                        ) : (
                          <Users className="h-3.5 w-3.5 text-teal-600" />
                        )}
                        <span>{r.name}</span>
                      </h3>
                      <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">{r.description}</p>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold ${
                          r.isSystem
                            ? 'border-slate-200 bg-slate-100 text-slate-600'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {r.isSystem ? <Lock className="h-2.5 w-2.5" /> : <Pencil className="h-2.5 w-2.5" />}
                        <span>{r.isSystem ? 'System' : 'Editable'}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 rounded border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-700">
                        <KeyRound className="h-2.5 w-2.5" />
                        <span>{r.permissions.length} permissions</span>
                      </span>
                      <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        <Users className="h-2.5 w-2.5" />
                        <span>{assignedCount} {assignedCount === 1 ? 'member' : 'members'}</span>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-slate-200/70 pt-3 text-xs">
                  {r.isSystem ? (
                    <span className="text-slate-400">Locked system role</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingRoleId(r.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-white px-3 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-50"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>Edit permissions</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <PerPageFooter total={filteredRoles.length} perPage={perPage} onPerPageChange={setPerPage} />
      </div>
    </div>
  );
};
