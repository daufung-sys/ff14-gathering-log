import { useEffect, useRef } from 'react';
import { BookOpenCheck, Copy, Download, HelpCircle, Users, X } from 'lucide-react';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
}

export function HelpModal({ open, onClose }: HelpModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    else if (!open && el.open) el.close();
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

  const handleClose = () => {
    const el = dialogRef.current;
    if (el) el.returnValue = '';
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby="help-modal-title"
      className="ff-dialog"
      onClose={handleClose}
    >
      <div className="flex max-h-[85vh] flex-col">
        <div
          className="flex items-center justify-between gap-2 border-b px-5 py-3.5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <h1 id="help-modal-title" className="flex items-center gap-2 text-base font-bold">
            <HelpCircle className="h-5 w-5" style={{ color: 'var(--accent-gold)' }} />
            使用說明與組隊小技巧
          </h1>
          <button type="button" className="btn-surface px-2" onClick={() => dialogRef.current?.close()} aria-label="關閉">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4 text-sm" style={{ color: 'var(--text-secondary)' }}>
          <TipCard
            icon={<BookOpenCheck className="h-4 w-4" style={{ color: 'var(--accent-emerald)' }} />}
            title="1. 各自獨立存檔，初次同步超快"
            body="本網站無須註冊登入，每位玩家的進度都會自動保存在自己瀏覽器（localStorage），互不影響。建議打開「筆記對照」（含採掘／碎石／採伐／割草／釣魚・刺魚），用右上角的「整頁全選 / 本釣場全選」一次同步舊進度。"
          />
          <TipCard
            icon={<Copy className="h-4 w-4" style={{ color: 'var(--accent-gold)' }} />}
            title="2. /e /p /fc 巨集頻道切換"
            body="頂部工具列可切換複製座標時的對話頻道：/e（默認，僅自己可見）、/p（小隊頻道）、/fc（部隊頻道）。組隊掘限時點、追魚王或出海垂釣時一鍵貼座標超方便！資源名旁邊亦附有一鍵複製名稱按鈕。"
          />
          <TipCard
            icon={<Users className="h-4 w-4" style={{ color: 'var(--accent-sky)' }} />}
            title="3. 好友進度分享與雙人共同掃圖"
            body="點擊頂部「好友對比」可將你的全部勾選狀態壓縮成一條專屬網址（直接貼上 Discord）。朋友點開後可對比雙方進度，還能開啟「只看兩人共同未採／未釣」模式，搭雙人坐騎一齊清圖！"
          />
          <TipCard
            icon={<Download className="h-4 w-4" style={{ color: 'var(--accent-amber)' }} />}
            title="4. 記得定期匯出 .json 備份"
            body="若清除瀏覽器快取、開啟無痕模式或更換電腦／手機，本機進度會無法保留。超過 7 天未備份時，「備份 / 匯入」按鈕會顯示小黃點提醒你下載備份檔。"
          />
        </div>

        <div className="flex justify-end border-t px-5 py-3" style={{ borderColor: 'var(--border-subtle)' }}>
          <button type="button" className="btn-surface btn-gold" onClick={() => dialogRef.current?.close()}>
            我知道了
          </button>
        </div>
      </div>
    </dialog>
  );
}

function TipCard({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div
      className="rounded-lg border p-3.5"
      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
    >
      <div className="flex items-center gap-2 font-bold" style={{ color: 'var(--text-primary)' }}>
        {icon}
        <span>{title}</span>
      </div>
      <p className="mt-1 text-xs leading-relaxed">{body}</p>
    </div>
  );
}
