import { Bell, CheckCheck } from 'lucide-react';
import type { NotificationItem } from '../../types';
import { formatElapsed } from '../../utils/format';

interface NotificationsPanelProps {
  notifications: NotificationItem[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
}

export function NotificationsPanel({
  notifications,
  onMarkRead,
  onMarkAllRead,
  onClearAll,
}: NotificationsPanelProps) {
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[#4A5B51]">
          {unreadCount} unread notification{unreadCount === 1 ? '' : 's'}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={unreadCount === 0}
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#188043] bg-[#EBF6EF] hover:bg-[#D7ECE0] disabled:opacity-50 rounded-lg cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Mark All Read</span>
          </button>
          <button
            type="button"
            disabled={notifications.length === 0}
            onClick={onClearAll}
            className="px-3.5 py-2 text-xs font-semibold text-[#B43E32] bg-[#FCF3F2] hover:bg-[#F7E3E0] disabled:opacity-50 rounded-lg cursor-pointer"
          >
            Clear All
          </button>
        </div>
      </div>

      {notifications.length === 0 ? (
        <div className="card-soft p-12 text-center space-y-2">
          <Bell className="w-8 h-8 text-[#58A878] mx-auto" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#1B2720]">All caught up</p>
          <p className="text-xs text-[#64756B]">
            New order alerts, low-stock notices, and payment updates appear here.
          </p>
        </div>
      ) : (
        <div className="card-soft divide-y divide-[#EBF6EF] overflow-hidden">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`px-6 py-4 flex items-start justify-between gap-4 ${
                n.read ? 'bg-white' : 'bg-[#F0F8F3]'
              }`}
            >
              <div>
                <p className="text-sm font-semibold text-[#1B2720]">{n.title}</p>
                <p className="text-xs text-[#4A5B51] mt-0.5">{n.message}</p>
                <p className="text-[11px] text-[#64756B] mt-1">{formatElapsed(n.createdAt)}</p>
              </div>
              {!n.read && (
                <button
                  type="button"
                  onClick={() => onMarkRead(n.id)}
                  className="px-2.5 py-1 text-xs font-semibold text-[#188043] bg-white border border-[#D2E4D9] rounded-md hover:bg-[#EBF6EF] cursor-pointer shrink-0"
                >
                  Mark Read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
