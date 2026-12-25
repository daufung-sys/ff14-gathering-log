import { useEffect, useRef, useState } from 'react';
import { Copy, Download, RotateCcw, Upload, X } from 'lucide-react';
import type { UserProgressState } from '../types';
import { validateImportedState } from '../utils/storage';

interface BackupModalProps {
  open: boolean;
  state: UserProgressState;
  onClose: () => void;
  onImport: (next: UserProgressState) => void;
  onMarkBackedUp: () => void;
  onReset: () => void;
  onCopyText: (text: string, label: string) => void;
}

export function BackupModal({ open, state, onClose, onImport, onMarkBackedUp, onReset, onCopyText }: BackupModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pasteText, setPasteText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) {
      setError(null);
      setConfirmReset(false);
      el.showModal();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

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

  const exportJson = JSON.stringify(state, null, 2);

  const handleDownload = () => {
    const blob = new Blob([exportJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ff14-gathering-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onMarkBackedUp();
  };

  const applyImportJson = (rawText: string) => {
    try {
      const parsed: unknown = JSON.parse(rawText);
      const valid = validateImportedState(parsed);
      if (!valid) {
        setError('JSON 格式不正確，缺少有效的 checkedIds 陣列。');
        return;
      }
      onImport(valid);
      setPasteText('');
      setError(null);
      dialogRef.current?.close();
    } catch {
      setError('無法解析 JSON，請確認內容完整無誤。');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    applyImportJson(text);
    e.target.value = '';
  };

  const handleClose = () => {
    const el = dialogRef.current;
    if (el) el.returnValue = '';
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby="backup-modal-title"
      className="ff-dialog"
      onClose={handleClose}
    >
      <div className="flex max-h-[85vh] flex-col">
        <div
          className="flex items-center justify-between gap-2 border-b px-5 py-3.5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <h1 id="backup-modal-title" className="text-base font-bold">
            進度備份 / 匯入 / 重置
          </h1>
          <button type="button" className="btn-surface px-2" onClick={() => dialogRef.current?.close()} aria-label="關閉">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 text-sm">
          {/* Export */}
          <div className="rounded-lg border p-3.5" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
            <h2 className="font-bold" style={{ color: 'var(--text-primary)' }}>
              匯出目前進度（自動保存於本機瀏覽器）
            </h2>
            <p className="tabular-nums mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
              已勾選 {state.checkedIds.length} 項素材・{state.ownedFolkloreIds.length} 本傳承錄・{state.alarmNodeKeys.length} 個鬧鐘
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="btn-surface btn-gold" onClick={handleDownload}>
                <Download className="h-4 w-4" /> 下載 .json 備份檔
              </button>
              <button
                type="button"
                className="btn-surface"
                onClick={() => {
                  onCopyText(exportJson, '進度 JSON');
                  onMarkBackedUp();
                }}
              >
                <Copy className="h-4 w-4" /> 複製 JSON 到剪貼簿
              </button>
            </div>
          </div>

          {/* Import */}
          <div className="rounded-lg border p-3.5" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
            <h2 className="font-bold" style={{ color: 'var(--text-primary)' }}>
              匯入備份（會覆蓋目前本機進度）
            </h2>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={handleFileChange} />
              <button type="button" className="btn-surface" onClick={() => fileRef.current?.click()}>
                <Upload className="h-4 w-4" /> 選擇 .json 檔案匯入
              </button>
            </div>
            <textarea
              rows={4}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder='或直接貼上備份 JSON，例如 {"checkedIds":[...],...}'
              className="mt-3 w-full rounded-lg border p-2.5 font-mono text-xs outline-none focus:border-[var(--accent-gold)]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />
            {error && (
              <p className="mt-1.5 text-xs font-medium" style={{ color: 'var(--accent-rose)' }}>
                {error}
              </p>
            )}
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                disabled={!pasteText.trim()}
                className="btn-surface btn-gold disabled:cursor-not-allowed disabled:opacity-40"
                onClick={() => applyImportJson(pasteText)}
              >
                匯入貼上的 JSON
              </button>
            </div>
          </div>

          {/* Reset */}
          <div className="rounded-lg border p-3.5" style={{ backgroundColor: 'rgba(251, 113, 133, 0.05)', borderColor: 'rgba(251, 113, 133, 0.3)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-bold" style={{ color: 'var(--accent-rose)' }}>
                  重置全部進度
                </h2>
                <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  清空所有已勾選素材、傳承錄擁有紀錄與鬧鐘設定（建議先下載備份）。
                </p>
              </div>
              {!confirmReset ? (
                <button
                  type="button"
                  className="btn-surface"
                  style={{ borderColor: 'rgba(251, 113, 133, 0.5)', color: 'var(--accent-rose)' }}
                  onClick={() => setConfirmReset(true)}
                >
                  <RotateCcw className="h-4 w-4" /> 重置...
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    autoFocus
                    className="btn-surface"
                    onClick={() => setConfirmReset(false)}
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    className="btn-surface font-semibold"
                    style={{ backgroundColor: 'var(--accent-rose-dim)', borderColor: 'var(--accent-rose)', color: 'var(--accent-rose)' }}
                    onClick={() => {
                      onReset();
                      setConfirmReset(false);
                      dialogRef.current?.close();
                    }}
                  >
                    確定清空
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
