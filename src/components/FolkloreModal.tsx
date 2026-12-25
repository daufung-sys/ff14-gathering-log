import { useEffect, useRef } from 'react';
import { BookOpen, Fish, Leaf, Pickaxe, X } from 'lucide-react';
import type { FolkloreBookRecord, GatheringJob } from '../types';

interface FolkloreModalProps {
  open: boolean;
  books: FolkloreBookRecord[];
  ownedFolkloreIds: Set<number>;
  checkedSet: Set<number>;
  onClose: () => void;
  onToggleBook: (bookId: number) => void;
  onSetJobBooks: (job: GatheringJob, owned: boolean) => void;
}

export function FolkloreModal({
  open,
  books,
  ownedFolkloreIds,
  checkedSet,
  onClose,
  onToggleBook,
  onSetJobBooks,
}: FolkloreModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  // Fallback light-dismiss for browsers without closedby="any" (e.g., Safari)
  useEffect(() => {
    const el = dialogRef.current;
    if (!el || 'closedBy' in HTMLDialogElement.prototype) return;
    const isOutside = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) el.close();
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', onUp);
    };
  }, []);

  const minBooks = books.filter((b) => b.job === 'MIN');
  const btnBooks = books.filter((b) => b.job === 'BTN');
  const fshBooks = books.filter((b) => b.job === 'FSH');

  const handleClose = () => {
    const el = dialogRef.current;
    if (el) el.returnValue = '';
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby="folklore-modal-title"
      className="ff-dialog"
      onClose={handleClose}
    >
      <div className="flex max-h-[85vh] flex-col">
        <div
          className="flex items-center justify-between gap-2 border-b px-5 py-3.5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <h1 id="folklore-modal-title" className="flex items-center gap-2 text-base font-bold">
            <BookOpen className="h-5 w-5" style={{ color: 'var(--accent-gold)' }} />
            傳承錄擁有清單（{ownedFolkloreIds.size} / {books.length}）
          </h1>
          <button type="button" className="btn-surface px-2" onClick={() => dialogRef.current?.close()} aria-label="關閉">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <BookGroup
            title="採掘師傳承錄（礦物）"
            icon={<Pickaxe className="h-4 w-4" />}
            accent="var(--accent-gold)"
            books={minBooks}
            ownedFolkloreIds={ownedFolkloreIds}
            checkedSet={checkedSet}
            onToggleBook={onToggleBook}
            onSetAll={(owned) => onSetJobBooks('MIN', owned)}
          />
          <BookGroup
            title="園藝師傳承錄（草木）"
            icon={<Leaf className="h-4 w-4" />}
            accent="var(--accent-emerald)"
            books={btnBooks}
            ownedFolkloreIds={ownedFolkloreIds}
            checkedSet={checkedSet}
            onToggleBook={onToggleBook}
            onSetAll={(owned) => onSetJobBooks('BTN', owned)}
          />
          {fshBooks.length > 0 && (
            <BookGroup
              title="漁師傳承錄（魚類）"
              icon={<Fish className="h-4 w-4" />}
              accent="var(--accent-sky)"
              books={fshBooks}
              ownedFolkloreIds={ownedFolkloreIds}
              checkedSet={checkedSet}
              onToggleBook={onToggleBook}
              onSetAll={(owned) => onSetJobBooks('FSH', owned)}
            />
          )}
        </div>

        <div
          className="flex justify-end border-t px-5 py-3"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button type="button" className="btn-surface btn-gold" onClick={() => dialogRef.current?.close()}>
            完成
          </button>
        </div>
      </div>
    </dialog>
  );
}

function BookGroup({
  title,
  icon,
  accent,
  books,
  ownedFolkloreIds,
  checkedSet,
  onToggleBook,
  onSetAll,
}: {
  title: string;
  icon: React.ReactNode;
  accent: string;
  books: FolkloreBookRecord[];
  ownedFolkloreIds: Set<number>;
  checkedSet: Set<number>;
  onToggleBook: (id: number) => void;
  onSetAll: (owned: boolean) => void;
}) {
  const allOwned = books.length > 0 && books.every((b) => ownedFolkloreIds.has(b.id));
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-sm font-bold" style={{ color: accent }}>
          {icon} {title}
        </h2>
        <div className="flex gap-1.5">
          <button type="button" className="btn-surface px-2.5 py-1 text-xs" onClick={() => onSetAll(!allOwned)}>
            {allOwned ? '全部取消' : '全選已擁有'}
          </button>
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {books.map((book) => {
          const owned = ownedFolkloreIds.has(book.id);
          const remaining = book.itemIds.filter((id) => !checkedSet.has(id)).length;
          return (
            <label
              key={book.id}
              className="ff-check-label ff-check-label-text rounded-lg border px-3 py-2 text-xs transition-colors"
              style={{
                borderColor: owned ? accent : 'var(--border-subtle)',
                backgroundColor: owned ? 'var(--bg-elevated)' : 'var(--bg-canvas)',
              }}
            >
              <input
                type="checkbox"
                className={`ff-checkbox ${book.job === 'MIN' ? 'ff-checkbox--gold' : book.job === 'FSH' ? 'ff-checkbox--sky' : ''}`}
                checked={owned}
                onChange={() => onToggleBook(book.id)}
              />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {book.nameTw}
                </div>
                <div className="tabular-nums text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {book.expansion}.0 ・ 專屬 {book.itemIds.length} 種（未採 {remaining}）
                </div>
              </div>
            </label>
          );
        })}
      </div>
    </div>
  );
}
