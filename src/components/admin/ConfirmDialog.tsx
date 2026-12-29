import { useEffect, useState } from 'react';
import { Modal } from '../Modal';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  tone?: 'danger' | 'primary';
  checkboxLabel?: string;
  checkboxDefaultChecked?: boolean;
  busy?: boolean;
  onConfirm: (checked: boolean) => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Delete',
  tone = 'danger',
  checkboxLabel,
  checkboxDefaultChecked = true,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const [checked, setChecked] = useState(checkboxDefaultChecked);

  useEffect(() => {
    if (open) setChecked(checkboxDefaultChecked);
  }, [open, checkboxDefaultChecked]);

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!busy) onCancel();
      }}
      ariaLabel={title}
      maxWidthClass="max-w-sm"
    >
      <div className="bg-white rounded-xl border border-[#DCE8E0] shadow-xl p-6 space-y-4">
        <div>
          <h3 className="font-display text-base font-bold text-[#1B2720]">{title}</h3>
          <p className="text-xs text-[#64756B] mt-1 leading-relaxed">{description}</p>
        </div>

        {checkboxLabel && (
          <label className="flex items-start gap-2.5 text-xs text-[#1B2720] bg-[#F6F9F7] border border-[#DCE8E0] rounded-lg px-3 py-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              disabled={busy}
              className="w-4 h-4 accent-[#188043] mt-0.5 shrink-0"
            />
            <span className="leading-snug">{checkboxLabel}</span>
          </label>
        )}

        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="px-4 py-2 text-xs font-medium text-[#1B2720] bg-[#F3F7F4] hover:bg-[#E5EFE8] rounded-lg cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(checked)}
            disabled={busy}
            className={`px-4 py-2 text-xs font-semibold text-white rounded-lg cursor-pointer ${
              tone === 'danger'
                ? 'bg-[#B43E32] hover:bg-[#993328]'
                : 'bg-[#188043] hover:bg-[#146B38]'
            }`}
          >
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
