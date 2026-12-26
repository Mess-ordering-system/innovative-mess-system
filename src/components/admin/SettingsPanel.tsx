import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { SystemSettings } from '../../types';

interface SettingsPanelProps {
  settings: SystemSettings;
  onSaveSettings: (next: SystemSettings) => void;
  onResetMenu: () => void;
}

export function SettingsPanel({ settings, onSaveSettings, onResetMenu }: SettingsPanelProps) {
  const [draft, setDraft] = useState<SystemSettings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);

  // Keep draft synchronized when settings change externally (e.g., header Ordering Open/Paused toggle)
  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSaveSettings({
          ...draft,
          messName: draft.messName.trim() || 'Innovative Mess',
          estimatedPrepMinutes: Math.max(1, Math.min(120, Math.round(draft.estimatedPrepMinutes))),
          lowStockThreshold: Math.max(0, Math.min(500, Math.round(draft.lowStockThreshold))),
        });
        setSavedNotice(true);
        window.setTimeout(() => setSavedNotice(false), 2500);
      }}
      className="max-w-2xl space-y-6"
    >
      <div className="card-soft p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-[#1B2720]">Dining Hall Identity</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-name" className="block text-xs font-medium text-[#4A5B51] mb-1">
              Mess Name
            </label>
            <input
              id="set-name"
              type="text"
              value={draft.messName}
              onChange={(e) => setDraft({ ...draft, messName: e.target.value })}
              className="w-full px-3.5 py-2 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg focus:outline-none focus:border-[#1E964F]"
            />
          </div>
          <div>
            <label htmlFor="set-till" className="block text-xs font-medium text-[#4A5B51] mb-1">
              M-Pesa Paybill / Till
            </label>
            <input
              id="set-till"
              type="text"
              value={draft.mpesaPaybillOrTill}
              onChange={(e) => setDraft({ ...draft, mpesaPaybillOrTill: e.target.value })}
              className="w-full px-3.5 py-2 text-sm font-mono bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg focus:outline-none focus:border-[#1E964F]"
            />
          </div>
        </div>
        <div>
          <label htmlFor="set-tag" className="block text-xs font-medium text-[#4A5B51] mb-1">
            Customer Banner Tagline
          </label>
          <input
            id="set-tag"
            type="text"
            value={draft.tagline}
            onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
            className="w-full px-3.5 py-2 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg focus:outline-none focus:border-[#1E964F]"
          />
        </div>
      </div>

      <div className="card-soft p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-[#1B2720]">Operations</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-prep" className="block text-xs font-medium text-[#4A5B51] mb-1">
              Estimated Prep Time (mins)
            </label>
            <input
              id="set-prep"
              type="number"
              min={1}
              max={120}
              value={draft.estimatedPrepMinutes}
              onChange={(e) =>
                setDraft({ ...draft, estimatedPrepMinutes: Number(e.target.value) || 10 })
              }
              className="w-full px-3.5 py-2 text-sm font-mono bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg focus:outline-none focus:border-[#1E964F]"
            />
          </div>
          <div>
            <label htmlFor="set-low" className="block text-xs font-medium text-[#4A5B51] mb-1">
              Low-Stock Alert Threshold
            </label>
            <input
              id="set-low"
              type="number"
              min={0}
              max={500}
              value={draft.lowStockThreshold}
              onChange={(e) =>
                setDraft({ ...draft, lowStockThreshold: Number(e.target.value) || 0 })
              }
              className="w-full px-3.5 py-2 text-sm font-mono bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg focus:outline-none focus:border-[#1E964F]"
            />
          </div>
        </div>

        <label className="flex items-center justify-between gap-3 py-2 cursor-pointer">
          <div>
            <p className="text-sm font-medium text-[#1B2720]">Customer Ordering Open</p>
            <p className="text-xs text-[#64756B]">
              Pause to temporarily prevent new M-Pesa orders from the Customer screen.
            </p>
          </div>
          <input
            type="checkbox"
            checked={draft.orderingOpen}
            onChange={(e) => setDraft({ ...draft, orderingOpen: e.target.checked })}
            className="w-5 h-5 accent-[#188043]"
          />
        </label>

        <label className="flex items-center justify-between gap-3 py-2 cursor-pointer border-t border-[#EBF6EF]">
          <div>
            <p className="text-sm font-medium text-[#1B2720]">Kitchen Queue Accepting Orders</p>
            <p className="text-xs text-[#64756B]">Reflects live kitchen station availability.</p>
          </div>
          <input
            type="checkbox"
            checked={draft.kitchenAccepting}
            onChange={(e) => setDraft({ ...draft, kitchenAccepting: e.target.checked })}
            className="w-5 h-5 accent-[#188043]"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onResetMenu}
          className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] text-xs font-semibold text-[#188043] bg-[#EBF6EF] hover:bg-[#D7ECE0] rounded-lg cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Reset Starter Menu</span>
        </button>

        <div className="flex items-center gap-3">
          {savedNotice && (
            <span className="text-xs font-semibold text-[#188043]">Settings saved</span>
          )}
          <button
            type="submit"
            className="px-5 py-2.5 min-h-[42px] text-sm font-semibold text-white bg-[#188043] hover:bg-[#146B38] rounded-lg cursor-pointer"
          >
            Save Settings
          </button>
        </div>
      </div>
    </form>
  );
}
