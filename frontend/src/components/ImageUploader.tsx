import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ImagePlus, Undo2, X } from 'lucide-react';
import clsx from 'clsx';
import type { PropertyImage } from '../lib/types';
import { imageUrl } from '../lib/api';

const ACCEPT = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const MAX_MB = 5;

interface Props {
  existing: PropertyImage[];
  removed: string[];
  onToggleRemove: (id: string) => void;
  files: File[];
  onFilesChange: (files: File[]) => void;
  error?: string;
  /** From the API's /properties/meta, so the limit lives in one place (the server). */
  maxImages?: number;
}

/** Up to 4 photos: existing ones can be removed (undoable), new ones previewed before upload. */
export function ImageUploader({ existing, removed, onToggleRemove, files, onFilesChange, error, maxImages: MAX_IMAGES = 4 }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [localError, setLocalError] = useState('');
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  const kept = existing.filter((i) => !removed.includes(i.id)).length;
  const slots = MAX_IMAGES - kept - files.length;

  function add(list: FileList | null) {
    if (!list) return;
    setLocalError('');
    const next = [...files];
    for (const f of Array.from(list)) {
      if (!ACCEPT.includes(f.type)) {
        setLocalError(`"${f.name}" is not a JPG, PNG, WebP or AVIF image.`);
        continue;
      }
      if (f.size > MAX_MB * 1024 * 1024) {
        setLocalError(`"${f.name}" is larger than ${MAX_MB} MB.`);
        continue;
      }
      if (kept + next.length >= MAX_IMAGES) {
        setLocalError(`You can add at most ${MAX_IMAGES} photos.`);
        break;
      }
      next.push(f);
    }
    onFilesChange(next);
  }

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <span className="label mb-0">Photos</span>
        <span className="text-xs text-slate-500">{kept + files.length} / {MAX_IMAGES} · JPG, PNG, WebP · max {MAX_MB} MB each</span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <AnimatePresence initial={false}>
          {existing.map((img) => {
            const isRemoved = removed.includes(img.id);
            return (
              <motion.div layout key={img.id} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="relative aspect-square overflow-hidden rounded-xl border border-slate-200">
                <img src={imageUrl(img.url, 400)} alt="" className={clsx('size-full object-cover transition', isRemoved && 'opacity-30 grayscale')} />
                <button
                  type="button"
                  onClick={() => onToggleRemove(img.id)}
                  className="absolute top-1.5 right-1.5 rounded-full bg-white/90 p-1.5 text-slate-700 shadow transition hover:bg-white"
                  aria-label={isRemoved ? 'Keep this photo' : 'Remove this photo'}
                  title={isRemoved ? 'Undo remove' : 'Remove'}
                >
                  {isRemoved ? <Undo2 className="size-3.5" /> : <X className="size-3.5" />}
                </button>
                {isRemoved && <span className="absolute inset-x-0 bottom-2 text-center text-xs font-semibold text-rose-700">Will be removed</span>}
              </motion.div>
            );
          })}
          {files.map((f, i) => (
            <motion.div layout key={`${f.name}-${f.lastModified}-${i}`} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="relative aspect-square overflow-hidden rounded-xl border-2 border-emerald-300">
              <img src={previews[i]} alt={f.name} className="size-full object-cover" />
              <span className="chip absolute bottom-1.5 left-1.5 bg-emerald-800 text-white">New</span>
              <button type="button" onClick={() => onFilesChange(files.filter((_, j) => j !== i))} className="absolute top-1.5 right-1.5 rounded-full bg-white/90 p-1.5 text-slate-700 shadow hover:bg-white" aria-label={`Remove ${f.name}`}>
                <X className="size-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
        {slots > 0 && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            onDragOver={(e) => (e.preventDefault(), setDrag(true))}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              add(e.dataTransfer.files);
            }}
            className={clsx(
              'flex aspect-square flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed text-sm transition',
              drag ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-slate-300 text-slate-500 hover:border-emerald-400 hover:bg-emerald-50/50 hover:text-emerald-700',
              (error || localError) && 'border-rose-300',
            )}
          >
            <ImagePlus className="size-6" />
            <span className="font-medium">Add photo{slots > 1 ? 's' : ''}</span>
            <span className="text-xs">{slots} left · or drop here</span>
          </button>
        )}
      </div>
      <input ref={input} type="file" accept={ACCEPT.join(',')} multiple hidden onChange={(e) => (add(e.target.files), (e.target.value = ''))} />
      {(localError || error) && <p className="mt-2 text-xs font-medium text-rose-600">{localError || error}</p>}
    </div>
  );
}
