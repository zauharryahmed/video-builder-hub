import { useState, type FormEvent } from 'react';
import { Check, Plus, Pencil, Trash2 } from 'lucide-react';
import type { PageProfile } from '../types/studio';

interface PagePresetManagerProps {
  profiles: PageProfile[];
  selectedProfileId: string;
  onSelectProfile: (id: string) => void;
  onSaveProfile: (profile: PageProfile) => void;
  onDeleteProfile: (id: string) => void;
}

const EMPTY_FORM: Omit<PageProfile, 'id'> = {
  name: '',
  watermarkText: '',
  videoWatermarkStyle: 'Smooth continuous vertical loop bottom-to-top',
  comicWatermarkStyle: 'Static diagonal center',
  watermarkOpacity: 20,
  visualStyle: 'Flat-Style 2D Vector Cartoon',
  toneDefault: 'Punchy, fast-paced hook with dramatic curiosity and clear payoff',
};

export function PagePresetManager({
  profiles,
  selectedProfileId,
  onSelectProfile,
  onSaveProfile,
  onDeleteProfile,
}: PagePresetManagerProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [form, setForm] = useState<Omit<PageProfile, 'id'>>(EMPTY_FORM);

  function startCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setIsCreating(true);
  }

  function startEdit(profile: PageProfile) {
    setIsCreating(false);
    setEditingId(profile.id);
    setForm({
      name: profile.name,
      watermarkText: profile.watermarkText,
      videoWatermarkStyle: profile.videoWatermarkStyle,
      comicWatermarkStyle: profile.comicWatermarkStyle,
      watermarkOpacity: profile.watermarkOpacity,
      visualStyle: profile.visualStyle,
      toneDefault: profile.toneDefault,
    });
  }

  function cancelForm() {
    setIsCreating(false);
    setEditingId(null);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.watermarkText.trim()) return;

    const existing = editingId ? profiles.find((p) => p.id === editingId) : null;
    const saved: PageProfile = {
      id: existing ? existing.id : `page_${Date.now()}`,
      name: form.name.trim(),
      watermarkText: form.watermarkText.trim(),
      videoWatermarkStyle: form.videoWatermarkStyle.trim() || EMPTY_FORM.videoWatermarkStyle,
      comicWatermarkStyle: form.comicWatermarkStyle.trim() || EMPTY_FORM.comicWatermarkStyle,
      watermarkOpacity: Math.min(80, Math.max(5, Number(form.watermarkOpacity) || 20)),
      visualStyle: form.visualStyle.trim() || EMPTY_FORM.visualStyle,
      toneDefault: form.toneDefault.trim() || EMPTY_FORM.toneDefault,
      isDefault: existing?.isDefault,
    };

    onSaveProfile(saved);
    onSelectProfile(saved.id);
    setIsCreating(false);
    setEditingId(null);
  }

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-white">Page Presets</h1>
          <p className="text-sm text-slate-400">
            Configure watermark overlays, visual styles, and storytelling tone defaults per social
            page.
          </p>
        </div>

        <button
          type="button"
          onClick={startCreate}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Page Profile</span>
        </button>
      </div>

      {(isCreating || editingId) && (
        <form
          onSubmit={handleSubmit}
          className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
            <h2 className="font-display text-base font-semibold text-white">
              {editingId ? 'Edit Page Profile' : 'Create Page Profile'}
            </h2>
            <button
              type="button"
              onClick={cancelForm}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">Page Name</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. FB HIDEKI TAKERU"
                className="w-full px-3.5 py-2 text-sm bg-[#0B0F17] border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">Watermark Text</label>
              <input
                type="text"
                required
                value={form.watermarkText}
                onChange={(e) => setForm({ ...form, watermarkText: e.target.value })}
                placeholder="e.g. FB HIDEKI TAKERU"
                className="w-full px-3.5 py-2 text-sm bg-[#0B0F17] border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                Visual Style Default
              </label>
              <input
                type="text"
                required
                value={form.visualStyle}
                onChange={(e) => setForm({ ...form, visualStyle: e.target.value })}
                placeholder="Flat-Style 2D Vector Cartoon"
                className="w-full px-3.5 py-2 text-sm bg-[#0B0F17] border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                Watermark Opacity ({form.watermarkOpacity}%)
              </label>
              <input
                type="range"
                min={5}
                max={60}
                step={5}
                value={form.watermarkOpacity}
                onChange={(e) =>
                  setForm({ ...form, watermarkOpacity: Number(e.target.value) })
                }
                className="w-full accent-blue-500 cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                Video Watermark Motion
              </label>
              <input
                type="text"
                value={form.videoWatermarkStyle}
                onChange={(e) => setForm({ ...form, videoWatermarkStyle: e.target.value })}
                className="w-full px-3.5 py-2 text-sm bg-[#0B0F17] border border-slate-700 rounded-lg text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                Comic Watermark Placement
              </label>
              <input
                type="text"
                value={form.comicWatermarkStyle}
                onChange={(e) => setForm({ ...form, comicWatermarkStyle: e.target.value })}
                className="w-full px-3.5 py-2 text-sm bg-[#0B0F17] border border-slate-700 rounded-lg text-white focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">
              Storytelling Tone Default
            </label>
            <textarea
              rows={2}
              value={form.toneDefault}
              onChange={(e) => setForm({ ...form, toneDefault: e.target.value })}
              className="w-full px-3.5 py-2 text-sm bg-[#0B0F17] border border-slate-700 rounded-lg text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-800/80">
            <button
              type="button"
              onClick={cancelForm}
              className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer"
            >
              {editingId ? 'Save Changes' : 'Create Profile'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {profiles.map((profile) => {
          const isSelected = profile.id === selectedProfileId;
          return (
            <div
              key={profile.id}
              className={`bg-[#111827] border rounded-xl p-5 flex flex-col justify-between gap-5 transition-colors ${
                isSelected ? 'border-blue-500/70' : 'border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-white">
                      {profile.name}
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {profile.visualStyle} &middot; {profile.watermarkOpacity}% opacity
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEdit(profile)}
                      aria-label={`Edit ${profile.name}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {profiles.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteProfile(profile.id)}
                        aria-label={`Delete ${profile.name}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <dl className="grid grid-cols-1 gap-2 text-xs border-t border-slate-800/80 pt-3">
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-400">Watermark Text</dt>
                    <dd className="text-slate-200 font-mono text-right">{profile.watermarkText}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-400">Video Overlay</dt>
                    <dd className="text-slate-200 text-right">{profile.videoWatermarkStyle}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-400">Comic Overlay</dt>
                    <dd className="text-slate-200 text-right">{profile.comicWatermarkStyle}</dd>
                  </div>
                  <div className="pt-1">
                    <dt className="text-slate-400 mb-1">Tone Default</dt>
                    <dd className="text-slate-300 leading-relaxed">{profile.toneDefault}</dd>
                  </div>
                </dl>
              </div>

              <button
                type="button"
                onClick={() => onSelectProfile(profile.id)}
                className={`w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
                    : 'bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white'
                }`}
              >
                {isSelected && <Check className="w-3.5 h-3.5" />}
                <span>{isSelected ? 'Active Page Profile' : 'Use This Profile'}</span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
