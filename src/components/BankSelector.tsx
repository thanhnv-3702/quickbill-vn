import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Landmark, Search, X } from 'lucide-react';
import { VIETNAM_BANKS, findBankByBin, type VietnamBank } from '../data/banks';

export interface BankSelectorProps {
  valueBin: string;
  disabled?: boolean;
  onChange: (bank: VietnamBank) => void;
}

function normalizeSearch(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export const BankSelector: React.FC<BankSelectorProps> = ({
  valueBin,
  disabled = false,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const selectedBank = useMemo(() => findBankByBin(valueBin) ?? VIETNAM_BANKS[0], [valueBin]);

  const filteredBanks = useMemo(() => {
    const q = normalizeSearch(query.trim());
    if (!q) return VIETNAM_BANKS;
    return VIETNAM_BANKS.filter(
      (b) =>
        normalizeSearch(b.shortName).includes(q) ||
        normalizeSearch(b.code).includes(q) ||
        normalizeSearch(b.name).includes(q) ||
        b.bin.includes(q),
    );
  }, [query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const t = window.setTimeout(() => searchInputRef.current?.focus(), 50);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        aria-label="Chọn ngân hàng"
        onClick={() => {
          if (!disabled) setOpen(true);
        }}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 text-left text-sm transition ${
          disabled
            ? 'cursor-not-allowed bg-slate-100 text-slate-500'
            : 'bg-slate-50 text-slate-900 hover:border-emerald-400 hover:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 focus:outline-none'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 rounded-md bg-emerald-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-800">
            {selectedBank.code}
          </span>
          <span className="truncate font-semibold">{selectedBank.shortName}</span>
        </div>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="flex max-h-[82vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-2">
                <Landmark className="h-5 w-5 text-emerald-600" />
                <h3 className="text-base font-bold text-slate-900">Chọn ngân hàng nhận tiền</h3>
              </div>
              <button
                type="button"
                aria-label="Đóng danh sách ngân hàng"
                onClick={() => setOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Search Input */}
            <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm nhanh: TPBank, VCB, MB, Techcombank..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 focus:outline-none"
                />
              </div>
            </div>

            {/* Scrollable Bank List */}
            <div className="flex-1 overflow-y-auto p-2">
              {filteredBanks.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  Không tìm thấy ngân hàng phù hợp
                </div>
              ) : (
                <div className="space-y-1">
                  {filteredBanks.map((bank) => {
                    const active = bank.bin === valueBin;
                    return (
                      <button
                        key={bank.bin}
                        type="button"
                        onClick={() => {
                          onChange(bank);
                          setOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-3 text-left transition ${
                          active
                            ? 'bg-emerald-50 text-emerald-950 ring-1 ring-emerald-500/40'
                            : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`flex h-9 w-14 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-extrabold ${
                              active
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {bank.code}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold text-slate-900">
                              {bank.shortName}
                            </div>
                            <div className="truncate text-xs text-slate-500">{bank.name}</div>
                          </div>
                        </div>
                        {active && <Check className="h-5 w-5 shrink-0 text-emerald-600" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
