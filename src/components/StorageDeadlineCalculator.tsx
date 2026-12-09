import { useState, type FormEvent } from 'react';
import { AlertTriangle, CalendarCheck, Calculator, RotateCcw } from 'lucide-react';
import {
  calculateStorageDeadline,
  getOffsetDateInputValue,
  getTodayDateInputValue,
  type StorageCalculationResult,
} from '../lib/lostItemSchema';

export function StorageDeadlineCalculator() {
  const [foundDate, setFoundDate] = useState<string>(() => getOffsetDateInputValue(-14));
  const [referenceDate, setReferenceDate] = useState<string>(() => getTodayDateInputValue());
  const [retentionDays, setRetentionDays] = useState<string>('30');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [result, setResult] = useState<StorageCalculationResult | null>(() => {
    const initial = calculateStorageDeadline(
      getOffsetDateInputValue(-14),
      getTodayDateInputValue(),
      '30',
    );
    return initial.ok ? initial.result : null;
  });

  const handleCalculate = (event: FormEvent) => {
    event.preventDefault();
    const outcome = calculateStorageDeadline(foundDate, referenceDate, retentionDays);
    if (!outcome.ok) {
      setErrorMessage(outcome.message);
      setResult(null);
      setIsDirty(false);
      return;
    }
    setErrorMessage(null);
    setResult(outcome.result);
    setIsDirty(false);
  };

  const handleReset = () => {
    const defaultFound = getOffsetDateInputValue(-14);
    const defaultRef = getTodayDateInputValue();
    const defaultRetention = '30';
    setFoundDate(defaultFound);
    setReferenceDate(defaultRef);
    setRetentionDays(defaultRetention);
    setErrorMessage(null);
    setIsDirty(false);
    const outcome = calculateStorageDeadline(defaultFound, defaultRef, defaultRetention);
    setResult(outcome.ok ? outcome.result : null);
  };

  const progressPercentage = result
    ? Math.min(100, Math.round((result.elapsedDays / result.retentionDays) * 100))
    : 0;

  return (
    <section
      id="calculator-section"
      aria-labelledby="calculator-heading"
      className="bg-white border border-slate-200 rounded-xl p-6"
    >
      <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-100">
        <div>
          <h2 id="calculator-heading" className="text-lg font-semibold text-slate-900">
            보관 기한 계산기
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            습득일과 기준일의 경과 일수를 계산해 보관 유지 또는 이관 대상을 판정합니다.
          </p>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          초기화
        </button>
      </div>

      <form onSubmit={handleCalculate} className="mt-5 space-y-4">
        <div>
          <label htmlFor="found-date" className="block text-sm font-medium text-slate-700 mb-1.5">
            습득일
          </label>
          <input
            id="found-date"
            type="date"
            value={foundDate}
            onChange={(e) => {
              setFoundDate(e.target.value);
              setIsDirty(true);
            }}
            className="w-full px-3.5 py-2.5 text-sm font-mono-tabular text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900 transition-colors"
            required
          />
        </div>

        <div>
          <label htmlFor="reference-date" className="block text-sm font-medium text-slate-700 mb-1.5">
            기준일
          </label>
          <input
            id="reference-date"
            type="date"
            value={referenceDate}
            onChange={(e) => {
              setReferenceDate(e.target.value);
              setIsDirty(true);
            }}
            className="w-full px-3.5 py-2.5 text-sm font-mono-tabular text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900 transition-colors"
            required
          />
        </div>

        <div>
          <label htmlFor="retention-days" className="block text-sm font-medium text-slate-700 mb-1.5">
            보관 기한(일)
          </label>
          <input
            id="retention-days"
            type="number"
            min={1}
            step={1}
            value={retentionDays}
            onChange={(e) => {
              setRetentionDays(e.target.value);
              setIsDirty(true);
            }}
            placeholder="예: 30"
            className="w-full px-3.5 py-2.5 text-sm font-mono-tabular text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900 transition-colors"
            required
          />
        </div>

        <button
          type="submit"
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          <Calculator className="w-4 h-4" aria-hidden="true" />
          계산하기
        </button>
      </form>

      {errorMessage && (
        <div
          role="alert"
          className="mt-5 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700"
        >
          {errorMessage}
        </div>
      )}

      {result && !errorMessage && (
        <div className="mt-6 pt-5 border-t border-slate-200">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-slate-500">판정 결과</span>
            {isDirty && (
              <span className="text-xs text-amber-700">
                입력값이 변경되었습니다. 계산하기를 눌러 갱신하세요.
              </span>
            )}
          </div>

          <div
            className={`mt-3 p-4 rounded-lg border ${
              result.isTransferTarget
                ? 'bg-amber-50/70 border-amber-200'
                : 'bg-emerald-50/70 border-emerald-200'
            }`}
          >
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                {result.isTransferTarget ? (
                  <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" aria-hidden="true" />
                ) : (
                  <CalendarCheck className="w-5 h-5 text-emerald-700 shrink-0" aria-hidden="true" />
                )}
                <span
                  className={`text-base font-bold ${
                    result.isTransferTarget ? 'text-amber-900' : 'text-emerald-900'
                  }`}
                >
                  {result.statusLabel}
                </span>
              </div>

              <span className="text-xs font-mono-tabular text-slate-600">
                {result.elapsedDays}일 / {result.retentionDays}일
              </span>
            </div>

            <div className="mt-3 w-full h-1.5 bg-white/80 rounded-full overflow-hidden border border-black/5">
              <div
                className={`h-full transition-all duration-200 ${
                  result.isTransferTarget ? 'bg-amber-600' : 'bg-emerald-600'
                }`}
                style={{ width: `${progressPercentage}%` }}
              />
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-4 pt-3 border-t border-black/10 text-sm">
              <div>
                <dt className="text-xs text-slate-600">경과일 (기준일 − 습득일)</dt>
                <dd className="mt-0.5 text-lg font-semibold font-mono-tabular text-slate-900">
                  {result.elapsedDays}일
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-600">
                  {result.isTransferTarget ? '초과 일수' : '남은 일수'}
                </dt>
                <dd className="mt-0.5 text-lg font-semibold font-mono-tabular text-slate-900">
                  {result.isTransferTarget
                    ? `${result.elapsedDays - result.retentionDays}일 경과`
                    : `${result.remainingDays}일`}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}
    </section>
  );
}
