import { useCallback, useEffect, useRef, useState } from 'react';
import { useDialog } from '../lib/useDialog';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Expand, X } from 'lucide-react';
import type { PropertyImage } from '../lib/types';
import { PropertyImg } from './PropertyCard';
import { imageUrl } from '../lib/api';

/** Grid placement for photo i of count on md+ screens (mobile shows only the first photo). */
function tileClass(i: number, count: number) {
  if (count === 1) return '';
  if (i === 0) return 'md:col-span-2 md:row-span-2';
  const base = 'hidden md:block';
  if (count === 2) return `${base} md:col-span-2 md:row-span-2`;
  if (count === 3) return `${base} md:col-span-2`;
  return i === 1 ? `${base} md:col-span-2` : base;
}

/** Mosaic gallery (1 large + up to 3 small) with a keyboard-friendly lightbox. */
export function Gallery({ images, title }: { images: PropertyImage[]; title: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const count = images.length;
  const go = useCallback((d: number) => setOpen((i) => (i === null ? i : (i + d + count) % count)), [count]);
  const dialog = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  // Focus moves into the lightbox, Tab stays inside, Esc closes, focus returns to the photo.
  useDialog(dialog, open !== null, () => setOpen(null), closeBtn);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, go]);

  if (!count) return <PropertyImg alt={title} className="aspect-[16/9] w-full rounded-3xl" />;

  return (
    <>
      <div className={`grid gap-2 overflow-hidden rounded-3xl ${count > 1 ? 'md:grid-cols-4 md:grid-rows-2' : ''} h-72 sm:h-96 md:h-[28rem]`}>
        {images.slice(0, 4).map((img, i) => (
          <button
            key={img.id}
            onClick={() => setOpen(i)}
            className={`group relative overflow-hidden ${tileClass(i, count)}`}
            aria-label={`Open photo ${i + 1} of ${count}`}
          >
            <PropertyImg
              src={img.url}
              alt={`${title}, photo ${i + 1}`}
              width={i === 0 ? 900 : 500}
              sizes={i === 0 ? (count > 1 ? '(min-width: 768px) 50vw, 100vw' : '100vw') : '(min-width: 768px) 25vw, 1px'}
              priority={i === 0}
              className="size-full object-cover transition duration-500 group-hover:scale-[1.03]"
            />
            {i === 0 && (
              <span className="chip absolute right-3 bottom-3 bg-white/90 text-slate-800 shadow backdrop-blur md:hidden">
                <Expand className="size-3.5" /> {count} photos
              </span>
            )}
          </button>
        ))}
      </div>

      <AnimatePresence>
        {open !== null && (
          <motion.div
            ref={dialog}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-label={`${title} photos`}
            onClick={() => setOpen(null)}
          >
            <button ref={closeBtn} className="absolute top-4 right-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20" onClick={() => setOpen(null)} aria-label="Close">
              <X className="size-6" />
            </button>
            {count > 1 && (
              <>
                <button className="absolute left-4 rounded-full bg-white/10 p-3 text-white hover:bg-white/20" onClick={(e) => (e.stopPropagation(), go(-1))} aria-label="Previous photo">
                  <ChevronLeft className="size-6" />
                </button>
                <button className="absolute right-4 rounded-full bg-white/10 p-3 text-white hover:bg-white/20" onClick={(e) => (e.stopPropagation(), go(1))} aria-label="Next photo">
                  <ChevronRight className="size-6" />
                </button>
              </>
            )}
            <motion.img
              key={open}
              src={imageUrl(images[open].url, 1800)}
              alt={`${title}, photo ${open + 1}`}
              className="max-h-[85vh] max-w-full rounded-xl object-contain shadow-2xl"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              onClick={(e) => e.stopPropagation()}
            />
            <p className="absolute bottom-5 text-sm text-white/70">
              {open + 1} / {count}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
