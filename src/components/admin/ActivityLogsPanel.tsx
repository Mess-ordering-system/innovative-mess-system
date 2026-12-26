import { useMemo, useState } from 'react';
import type { ActivityLog } from '../../types';
import { formatTime } from '../../utils/format';

interface ActivityLogsPanelProps {
  logs: ActivityLog[];
  onClearLogs: () => void;
}

export function ActivityLogsPanel({ logs, onClearLogs }: ActivityLogsPanelProps) {
  const [areaFilter, setAreaFilter] = useState<'All' | ActivityLog['area']>('All');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((entry) => {
      if (areaFilter !== 'All' && entry.area !== areaFilter) return false;
      if (
        q &&
        !entry.action.toLowerCase().includes(q) &&
        !entry.actor.toLowerCase().includes(q) &&
        !entry.area.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [logs, areaFilter, search]);

  return (
    <div className="card-soft overflow-hidden">
      <div className="px-6 py-4 border-b border-[#EBF6EF] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={areaFilter}
            onChange={(e) => setAreaFilter(e.target.value as 'All' | ActivityLog['area'])}
            className="px-3 py-1.5 text-xs bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg"
          >
            {(['All', 'Orders', 'Menu', 'Inventory', 'Payments', 'Kitchen', 'Staff', 'Roles', 'Settings', 'Auth'] as const).map(
              (a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              )
            )}
          </select>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter logs..."
            className="px-3 py-1.5 text-xs bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg focus:outline-none focus:border-[#1E964F]"
          />
        </div>
        <button
          type="button"
          onClick={onClearLogs}
          disabled={logs.length === 0}
          className="text-xs font-semibold text-[#B43E32] hover:underline disabled:opacity-40 cursor-pointer self-start md:self-auto"
        >
          Clear Log History
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="p-10 text-center text-sm text-[#64756B]">No activity recorded yet.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#F6F9F7] text-xs font-semibold text-[#4A5B51] border-b border-[#EBF6EF]">
              <tr>
                <th className="px-6 py-3">Time</th>
                <th className="px-4 py-3">Area</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-6 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EBF6EF]">
              {filtered.slice(0, 120).map((log) => (
                <tr key={log.id} className="hover:bg-[#FAFDFB]">
                  <td className="px-6 py-3 text-xs font-mono text-[#64756B] whitespace-nowrap">
                    {formatTime(log.createdAt)}
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold text-[#188043]">{log.area}</td>
                  <td className="px-4 py-3 text-xs text-[#1B2720]">{log.actor}</td>
                  <td className="px-6 py-3 text-xs text-[#4A5B51]">{log.action}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
