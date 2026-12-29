import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { ImagePlus, Link2, Trash2, Upload, Utensils, X } from 'lucide-react';
import { DISH_IMAGE_PRESETS } from '../../data/seed';
import type { Category, MenuCategory, MenuItem } from '../../types';
import { Modal } from '../Modal';

interface DishModalProps {
  open: boolean;
  editingItem: MenuItem | null;
  categories: Category[];
  onClose: () => void;
  onSave: (
    payload: {
      name: string;
      category: MenuCategory;
      description: string;
      price: number;
      initialStock: number;
      isAvailable: boolean;
      imageUrl: string;
    },
    editingId: string | null
  ) => Promise<void>;
}

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB raw file limit

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
      img.onload = () => {
        const maxDim = 800;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height / width) * maxDim);
            width = maxDim;
          } else {
            width = Math.round((width / height) * maxDim);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export function DishModal({ open, editingItem, categories, onClose, onSave }: DishModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const saveInFlight = useRef(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<MenuCategory>(categories[0]?.name ?? 'Mains');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('80');
  const [stock, setStock] = useState('50');
  const [isAvailable, setIsAvailable] = useState(true);
  const [imageUrl, setImageUrl] = useState('');
  const [imageMode, setImageMode] = useState<'upload' | 'url' | 'presets'>('upload');
  const [dragActive, setDragActive] = useState(false);
  const [imgBroken, setImgBroken] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setName(editingItem.name);
      setCategory(editingItem.category);
      setDescription(editingItem.description);
      setPrice(String(editingItem.price));
      setStock(String(editingItem.initialStock));
      setIsAvailable(editingItem.isAvailable ?? true);
      setImageUrl(editingItem.imageUrl ?? '');
    } else {
      setName('');
      setCategory(categories[0]?.name ?? 'Mains');
      setDescription('');
      setPrice('80');
      setStock('50');
      setIsAvailable(true);
      setImageUrl('');
    }
    setImageMode('upload');
    setImgBroken(false);
    setError(null);
  }, [open, editingItem, categories]);

  if (!open) return null;

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file (JPG, PNG, or WebP).');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError('Image must be 5 MB or smaller.');
      return;
    }
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setImageUrl(dataUrl);
      setImgBroken(false);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process image.');
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    void handleFile(e.target.files?.[0]);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    void handleFile(e.dataTransfer.files?.[0]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saveInFlight.current) return;
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Dish name is required.');
      return;
    }
    const enteredPrice = Number(price);
    if (!Number.isFinite(enteredPrice) || enteredPrice < 1) {
      setError('Price must be at least KES 1.');
      return;
    }
    const parsedPrice = Math.round(enteredPrice);
    const parsedStock = Math.max(0, Math.round(Number(stock) || 0));

    saveInFlight.current = true;
    setSaving(true);
    setError(null);
    try {
      await onSave({
        name: cleanName,
        category,
        description: description.trim(),
        price: parsedPrice,
        initialStock: parsedStock,
        isAvailable,
        imageUrl: imageUrl.trim(),
      }, editingItem?.id ?? null);
      onClose();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save this dish.');
    } finally {
      saveInFlight.current = false;
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saveInFlight.current) onClose();
      }}
      ariaLabel={editingItem ? 'Edit Dish' : 'Add Dish'}
      maxWidthClass="max-w-2xl"
    >
      <div className="bg-white rounded-xl border border-[#DCE8E0] shadow-[0_24px_60px_-15px_rgba(19,38,28,0.28)] w-full max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EBF6EF] flex items-center justify-between shrink-0">
          <h2 className="font-display text-base font-bold text-[#1B2720]">
            {editingItem ? 'Edit Dish' : 'Add Dish'}
          </h2>
          <button
            type="button"
            aria-label="Close dish editor"
            onClick={() => {
              if (!saveInFlight.current) onClose();
            }}
            disabled={saving}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[#64756B] hover:text-[#1B2720] hover:bg-[#F3F7F4] disabled:opacity-50 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5">
          {/* Image Upload & Live Preview */}
          <div className="grid grid-cols-1 sm:grid-cols-[210px_1fr] gap-5 items-start">
            <div className="space-y-2">
              <div className="relative aspect-[4/3] w-full rounded-lg overflow-hidden border border-[#DCE8E0] bg-[#F3F7F4] flex items-center justify-center">
                {imageUrl && !imgBroken ? (
                  <img
                    src={imageUrl}
                    alt={name || 'Dish preview'}
                    referrerPolicy="no-referrer"
                    onError={() => setImgBroken(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center gap-1.5 text-[#7B9285] px-3 text-center">
                    <Utensils className="w-6 h-6" aria-hidden="true" />
                    <span className="text-[11px] font-medium">No photo selected</span>
                  </div>
                )}
              </div>
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setImageUrl('');
                    setImgBroken(false);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#B43E32] hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                  <span>Remove photo</span>
                </button>
              )}
            </div>

            <div className="space-y-3 min-w-0">
              <div className="flex items-center gap-1 p-1 bg-[#F3F7F4] rounded-lg w-fit">
                {(
                  [
                    { id: 'upload', label: 'Upload', icon: Upload },
                    { id: 'url', label: 'Image URL', icon: Link2 },
                    { id: 'presets', label: 'Samples', icon: ImagePlus },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = imageMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setImageMode(tab.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-white text-[#1B2720] shadow-xs'
                          : 'text-[#64756B] hover:text-[#1B2720]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {imageMode === 'upload' && (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border border-dashed rounded-lg px-4 py-5 text-center cursor-pointer transition-colors ${
                    dragActive
                      ? 'border-[#1E964F] bg-[#EBF6EF]'
                      : 'border-[#C9DDD1] bg-[#FAFDFB] hover:border-[#1E964F] hover:bg-[#F3F9F5]'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <Upload className="w-5 h-5 text-[#188043] mx-auto mb-1.5" aria-hidden="true" />
                  <p className="text-xs font-semibold text-[#1B2720]">
                    Click to upload or drag a food photo here
                  </p>
                  <p className="text-[11px] text-[#64756B] mt-0.5">JPG, PNG, or WebP up to 5 MB</p>
                </div>
              )}

              {imageMode === 'url' && (
                <div className="space-y-1.5">
                  <label htmlFor="dish-image-url" className="block text-xs font-medium text-[#4A5B51]">
                    Direct Image URL
                  </label>
                  <input
                    id="dish-image-url"
                    type="url"
                    value={imageUrl.startsWith('data:') ? '' : imageUrl}
                    onChange={(e) => {
                      setImageUrl(e.target.value);
                      setImgBroken(false);
                    }}
                    placeholder="https://example.com/meal.jpg"
                    className="w-full px-3 py-2 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg focus:outline-none focus:bg-white focus:border-[#1E964F]"
                  />
                  <p className="text-[11px] text-[#64756B]">
                    Paste a hosted image link (e.g. from your Supabase Storage bucket).
                  </p>
                </div>
              )}

              {imageMode === 'presets' && (
                <div className="grid grid-cols-4 gap-2">
                  {DISH_IMAGE_PRESETS.map((preset) => {
                    const selected = imageUrl === preset.url;
                    return (
                      <button
                        key={preset.url}
                        type="button"
                        title={preset.label}
                        onClick={() => {
                          setImageUrl(preset.url);
                          setImgBroken(false);
                        }}
                        className={`aspect-[4/3] rounded-md overflow-hidden border transition-all cursor-pointer ${
                          selected
                            ? 'border-[#1E964F] ring-2 ring-[#1E964F]/30'
                            : 'border-[#DCE8E0] hover:border-[#8ABFA0]'
                        }`}
                      >
                        <img
                          src={preset.url}
                          alt={preset.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="h-px bg-[#EBF6EF]" />

          {/* Core Dish Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="dish-name" className="block text-xs font-medium text-[#4A5B51] mb-1">
                Dish Name
              </label>
              <input
                id="dish-name"
                type="text"
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError(null);
                }}
                placeholder="e.g. Chapati & Beef Stew"
                className="w-full px-3.5 py-2 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg focus:outline-none focus:bg-white focus:border-[#1E964F]"
              />
            </div>

            <div>
              <label htmlFor="dish-cat" className="block text-xs font-medium text-[#4A5B51] mb-1">
                Category
              </label>
              <select
                id="dish-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg focus:outline-none focus:bg-white focus:border-[#1E964F]"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="dish-price" className="block text-xs font-medium text-[#4A5B51] mb-1">
                  Price (KES)
                </label>
                <input
                  id="dish-price"
                  type="number"
                  min={1}
                  required
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg focus:outline-none focus:bg-white focus:border-[#1E964F]"
                />
              </div>
              <div>
                <label htmlFor="dish-stock" className="block text-xs font-medium text-[#4A5B51] mb-1">
                  Daily Stock
                </label>
                <input
                  id="dish-stock"
                  type="number"
                  min={0}
                  required
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg focus:outline-none focus:bg-white focus:border-[#1E964F]"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="dish-desc" className="block text-xs font-medium text-[#4A5B51] mb-1">
                Description
              </label>
              <textarea
                id="dish-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief ingredients or serving note"
                className="w-full px-3.5 py-2 text-sm bg-[#FAFDFB] border border-[#D2E4D9] rounded-lg focus:outline-none focus:bg-white focus:border-[#1E964F]"
              />
            </div>

            <label className="sm:col-span-2 inline-flex items-center gap-2.5 text-sm text-[#1B2720] cursor-pointer w-fit">
              <input
                type="checkbox"
                checked={isAvailable}
                onChange={(e) => setIsAvailable(e.target.checked)}
                className="w-4 h-4 accent-[#188043] rounded"
              />
              <span className="font-medium">Available for ordering</span>
            </label>
          </div>

          {error && (
            <p className="text-xs font-medium text-[#B43E32] bg-[#FCF3F2] border border-[#F0D5D2] rounded-lg px-3.5 py-2.5">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#EBF6EF]">
            <button
              type="button"
              onClick={() => {
                if (!saveInFlight.current) onClose();
              }}
              disabled={saving}
              className="px-4 py-2 min-h-[40px] text-sm font-medium text-[#1B2720] bg-[#F3F7F4] hover:bg-[#E5EFE8] rounded-lg disabled:opacity-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 min-h-[40px] text-sm font-semibold text-white bg-[#188043] hover:bg-[#146B38] rounded-lg disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving…' : editingItem ? 'Save Changes' : 'Add Dish'}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
