import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Search, SlidersHorizontal, X } from 'lucide-react';
import type { FilterState, FishCondFilter, FishKindFilter, ItemKindFilter } from '../types';

interface FilterBarProps {
  filters: FilterState;
  onChange: (patch: Partial<FilterState>) => void;
  resultCount: number;
  hideJob?: boolean;
  hideKind?: boolean;
  hideStatus?: boolean;
  isFishingMode?: boolean;
  showFishFilters?: boolean;
  showFishConds?: boolean;
}

const EXPANSIONS: Array<{ value: number; label: string }> = [
  { value: 2, label: '2.0 新生' },
  { value: 3, label: '3.0 蒼天' },
  { value: 4, label: '4.0 紅蓮' },
  { value: 5, label: '5.0 漆黑' },
  { value: 6, label: '6.0 曉月' },
  { value: 7, label: '7.0 黃金' },
];

const KINDS: Array<{ value: ItemKindFilter; label: string }> = [
  { value: 'NORMAL', label: '普通' },
  { value: 'HIDDEN', label: '隱藏' },
  { value: 'TIMED', label: '限時' },
  { value: 'FOLKLORE', label: '傳承錄' },
  { value: 'EPHEMERAL', label: '限時精選' },
];

const FISH_KINDS: Array<{ value: FishKindFilter; label: string }> = [
  { value: 'rod', label: '一般釣魚' },
  { value: 'spear', label: '刺魚' },
  { value: 'ocean', label: '出海垂釣' },
];

const FISH_CONDS: Array<{ value: FishCondFilter; label: string }> = [
  { value: 'CONSTANT', label: '常駐無限制' },
  { value: 'TIMED', label: '限時' },
  { value: 'WEATHER', label: '需天氣' },
  { value: 'FOLKLORE', label: '需傳承錄' },
];

export function FilterBar({
  filters,
  onChange,
  resultCount,
  hideJob = false,
  hideKind = false,
  hideStatus = false,
  isFishingMode = false,
  showFishFilters = false,
  showFishConds = false,
}: FilterBarProps) {
  const [filtersOpen, setFiltersOpen] = useState(true);
  const activeFilterCount =
    filters.expansions.length +
    (!hideKind && !isFishingMode ? filters.kinds.length : 0) +
    (showFishFilters ? filters.fishKinds.length : 0) +
    (showFishConds ? filters.fishConds.length : 0) +
    (!hideJob && filters.job !== 'ALL' ? 1 : 0) +
    (!hideStatus && filters.status !== 'ALL' ? 1 : 0);

  const toggleExpansion = (val: number) => {
    const next = filters.expansions.includes(val)
      ? filters.expansions.filter((v) => v !== val)
      : [...filters.expansions, val];
    onChange({ expansions: next });
  };

  const toggleKind = (val: ItemKindFilter) => {
    const next = filters.kinds.includes(val)
      ? filters.kinds.filter((v) => v !== val)
      : [...filters.kinds, val];
    onChange({ kinds: next });
  };

  const toggleFishKind = (val: FishKindFilter) => {
    const next = filters.fishKinds.includes(val)
      ? filters.fishKinds.filter((v) => v !== val)
      : [...filters.fishKinds, val];
    onChange({ fishKinds: next });
  };

  const toggleFishCond = (val: FishCondFilter) => {
    const next = filters.fishConds.includes(val)
      ? filters.fishConds.filter((v) => v !== val)
      : [...filters.fishConds, val];
    onChange({ fishConds: next });
  };

  return (
    <div className="ff-card mb-4 flex flex-col gap-3 p-3">
      <div className="flex flex-wrap items-center gap-2.5">
        {/* Search */}
        <div className="relative min-w-[210px] flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="search"
            value={filters.search}
            onChange={(e) => onChange({ search: e.target.value })}
            placeholder={
              isFishingMode
                ? '搜尋魚名（繁中/英/日）/ 釣場 / 地圖 / 魚餌...'
                : '搜尋素材 / 魚名 / 釣場 / 地圖 / 傳送點 / 魚餌...'
            }
            className="w-full rounded-lg border py-2 pr-9 pl-9 text-sm outline-none focus:border-[var(--accent-gold)]"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          />
          {filters.search && (
            <button
              type="button"
              onClick={() => onChange({ search: '' })}
              aria-label="清除搜尋"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Achievement Only Toggle */}
        {!isFishingMode && (
          <label
            className="ff-check-label ff-check-label-text rounded-lg border px-2.5 text-xs font-medium"
            style={{
              borderColor: filters.achievementOnly ? 'rgba(52, 211, 153, 0.4)' : 'var(--border-subtle)',
              backgroundColor: filters.achievementOnly ? 'var(--accent-emerald-dim)' : 'var(--bg-canvas)',
              color: filters.achievementOnly ? 'var(--accent-emerald)' : 'var(--text-secondary)',
            }}
          >
            <input
              type="checkbox"
              className="ff-checkbox"
              checked={filters.achievementOnly}
              onChange={(e) => onChange({ achievementOnly: e.target.checked })}
            />
            <span>僅計入成就素材</span>
          </label>
        )}

        <button
          type="button"
          aria-expanded={filtersOpen}
          onClick={() => setFiltersOpen((v) => !v)}
          className="btn-surface text-xs"
          style={
            activeFilterCount > 0 && !filtersOpen
              ? { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)', backgroundColor: 'var(--accent-gold-dim)' }
              : undefined
          }
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>{filtersOpen ? '收合篩選' : '展開篩選'}</span>
          {activeFilterCount > 0 && (
            <span className="tabular-nums font-bold">({activeFilterCount})</span>
          )}
          {filtersOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>

        <span className="tabular-nums text-xs" style={{ color: 'var(--text-muted)' }}>
          符合 <strong style={{ color: 'var(--text-primary)' }}>{resultCount}</strong> 項
        </span>
      </div>

      {/* Single-select pills (Job & Status) */}
      {filtersOpen && (!hideJob || !hideStatus) && (
        <div className="flex flex-wrap items-center gap-3 text-xs">
          {!hideJob && (
            <SegmentedPills
              label="職業"
              value={filters.job}
              options={[
                { value: 'ALL', label: '全部三職' },
                { value: 'MIN', label: '採掘師' },
                { value: 'BTN', label: '園藝師' },
                { value: 'FSH', label: '漁師' },
              ]}
              onSelect={(v) => onChange({ job: v })}
            />
          )}

          {!hideStatus && (
            <SegmentedPills
              label="狀態"
              value={filters.status}
              options={[
                { value: 'ALL', label: '全部' },
                {
                  value: 'UNCHECKED',
                  label: isFishingMode ? '未釣獲' : filters.job === 'ALL' ? '未完成' : '未採集',
                },
                {
                  value: 'CHECKED',
                  label: isFishingMode ? '已釣獲' : filters.job === 'ALL' ? '已完成' : '已採集',
                },
              ]}
              onSelect={(v) => onChange({ status: v })}
            />
          )}
        </div>
      )}

      {/* Multi-select chips (Expansion & Kind) */}
      {filtersOpen && (
      <div className="flex flex-col gap-2 text-xs">
        <MultiSelectPills
          label="版本（可複選）"
          allLabel="全版本"
          selected={filters.expansions}
          options={EXPANSIONS}
          onToggle={toggleExpansion}
          onClear={() => onChange({ expansions: [] })}
        />

        {!hideKind && !isFishingMode && (
          <MultiSelectPills
            label="礦草類型（可複選）"
            allLabel="全部類型"
            selected={filters.kinds}
            options={KINDS}
            onToggle={toggleKind}
            onClear={() => onChange({ kinds: [] })}
          />
        )}

        {showFishFilters && (
          <MultiSelectPills
            label="魚類類型（可複選）"
            allLabel="全部魚種"
            selected={filters.fishKinds}
            options={FISH_KINDS}
            onToggle={toggleFishKind}
            onClear={() => onChange({ fishKinds: [] })}
            accent="var(--accent-sky)"
            accentDim="var(--accent-sky-dim)"
          />
        )}

        {showFishConds && (
          <MultiSelectPills
            label="釣魚條件（可複選）"
            allLabel="全部條件"
            selected={filters.fishConds}
            options={FISH_CONDS}
            onToggle={toggleFishCond}
            onClear={() => onChange({ fishConds: [] })}
            accent="var(--accent-sky)"
            accentDim="var(--accent-sky-dim)"
          />
        )}
      </div>
      )}
    </div>
  );
}

function SegmentedPills<T extends string>({
  label,
  value,
  options,
  onSelect,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onSelect: (val: T) => void;
}) {
  return (
    <div className="inline-flex items-center gap-1.5">
      <span style={{ color: 'var(--text-muted)' }}>{label}</span>
      <div
        className="inline-flex overflow-hidden rounded-md border"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
      >
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onSelect(opt.value)}
              className="cursor-pointer px-2.5 py-1 text-xs font-medium transition-colors"
              style={{
                backgroundColor: active ? 'var(--accent-gold-dim)' : 'transparent',
                color: active ? 'var(--accent-gold)' : 'var(--text-secondary)',
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function MultiSelectPills<T extends string | number>({
  label,
  allLabel,
  selected,
  options,
  onToggle,
  onClear,
  accent = 'var(--accent-gold)',
  accentDim = 'var(--accent-gold-dim)',
}: {
  label: string;
  allLabel: string;
  selected: T[];
  options: Array<{ value: T; label: string }>;
  onToggle: (val: T) => void;
  onClear: () => void;
  accent?: string;
  accentDim?: string;
}) {
  const isAll = selected.length === 0;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-0.5 shrink-0" style={{ color: 'var(--text-muted)' }}>
        {label}
        {!isAll && (
          <span className="tabular-nums ml-1 font-semibold" style={{ color: accent }}>
            ({selected.length})
          </span>
        )}
      </span>
      <button
        type="button"
        aria-pressed={isAll}
        onClick={onClear}
        className="cursor-pointer rounded-md border px-2 py-1 text-xs font-medium transition-colors"
        style={{
          borderColor: isAll ? accent : 'var(--border-subtle)',
          backgroundColor: isAll ? accentDim : 'var(--bg-canvas)',
          color: isAll ? accent : 'var(--text-secondary)',
        }}
      >
        {allLabel}
      </button>
      {options.map((opt) => {
        const active = selected.includes(opt.value);
        return (
          <button
            key={String(opt.value)}
            type="button"
            aria-pressed={active}
            onClick={() => onToggle(opt.value)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors"
            style={{
              borderColor: active ? accent : 'var(--border-subtle)',
              backgroundColor: active ? accentDim : 'var(--bg-canvas)',
              color: active ? accent : 'var(--text-secondary)',
            }}
          >
            {active && <Check className="h-3 w-3 shrink-0" />}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
