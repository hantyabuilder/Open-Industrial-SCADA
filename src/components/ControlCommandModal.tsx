import React, { useState, useEffect } from 'react';
import { ShieldAlert, X, Lock, CheckCircle2 } from 'lucide-react';
import { scaleEngineeringToRaw } from '../../packages/shared/src/scaling';
import type { IndustrialTag } from '../../packages/shared/src/types';

interface ControlCommandModalProps {
  tag: IndustrialTag | null;
  equipmentLabel: string;
  onClose: () => void;
  onConfirm: (tagId: string, targetValue: number, reason: string) => Promise<void>;
}

export const ControlCommandModal: React.FC<ControlCommandModalProps> = ({
  tag,
  equipmentLabel,
  onClose,
  onConfirm,
}) => {
  const [targetVal, setTargetVal] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [interlockChecked, setInterlockChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tag) return;
    if (tag.dataType === 'DIGITAL_BOOL') {
      setTargetVal(tag.currentEng >= 1 ? '0' : '1');
    } else {
      setTargetVal(String(tag.currentEng));
    }
    setReason('');
    setInterlockChecked(false);
    setError(null);
  }, [tag]);

  if (!tag) return null;

  const isBool = tag.dataType === 'DIGITAL_BOOL';
  const parsedNum = Number(targetVal);
  const minBound = tag.setpointMin ?? tag.engMin;
  const maxBound = tag.setpointMax ?? tag.engMax;
  const isValidRange =
    Number.isFinite(parsedNum) && parsedNum >= minBound && parsedNum <= maxBound;

  const computedRaw = isBool
    ? parsedNum >= 1
      ? 1
      : 0
    : isValidRange
      ? scaleEngineeringToRaw(parsedNum, {
          rawMin: tag.rawMin,
          rawMax: tag.rawMax,
          engMin: tag.engMin,
          engMax: tag.engMax,
        })
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidRange) {
      setError(`Value must be within safe interlock bounds [${minBound} .. ${maxBound} ${tag.unit}].`);
      return;
    }
    if (!interlockChecked) {
      setError('Step 2 safety interlock confirmation checkbox must be armed before PLC write.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm(
        tag.id,
        parsedNum,
        reason.trim() || `Two-step HMI command on ${equipmentLabel}`
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Command write rejected by PLC.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="control-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-lg rounded-lg border border-[#2D3848] bg-[#151B23] text-[#E8EEF5] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#25303E] px-5 py-4">
          <div>
            <h2 id="control-modal-title" className="text-base font-semibold text-white">
              Two-Step Process Control Command · {equipmentLabel}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400 font-mono">
              {tag.tagName} · {tag.registerAddress} · {tag.area}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close control dialog"
            className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          {/* Step 1: Target Command Selection */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="font-semibold text-slate-200">Step 1. Select Target Command</span>
              <span className="font-mono tabular-nums">
                Current:{' '}
                <strong className="text-white">
                  {isBool
                    ? tag.currentEng >= 1
                      ? 'RUNNING / OPEN (1)'
                      : 'STOPPED / CLOSED (0)'
                    : `${tag.currentEng.toFixed(tag.decimals)} ${tag.unit}`}
                </strong>
              </span>
            </div>

            {isBool ? (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setTargetVal('1')}
                  className={`flex items-center justify-center gap-2 rounded border px-4 py-3 text-sm font-semibold transition-colors ${
                    targetVal === '1'
                      ? 'border-emerald-500 bg-emerald-600/20 text-emerald-300'
                      : 'border-[#2A3442] bg-[#0E1217] text-slate-400 hover:text-white'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Start / Open (1)
                </button>
                <button
                  type="button"
                  onClick={() => setTargetVal('0')}
                  className={`flex items-center justify-center gap-2 rounded border px-4 py-3 text-sm font-semibold transition-colors ${
                    targetVal === '0'
                      ? 'border-amber-500 bg-amber-600/20 text-amber-300'
                      : 'border-[#2A3442] bg-[#0E1217] text-slate-400 hover:text-white'
                  }`}
                >
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  Stop / Close (0)
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <label
                  htmlFor="setpoint-input"
                  className="block text-xs font-medium text-slate-300"
                >
                  Target Setpoint ({tag.unit}) — Safe Interlock Range: {minBound} to {maxBound}{' '}
                  {tag.unit}
                </label>
                <div className="flex items-center gap-3">
                  <input
                    id="setpoint-input"
                    type="number"
                    step={tag.decimals > 0 ? '0.5' : '1'}
                    min={minBound}
                    max={maxBound}
                    value={targetVal}
                    onChange={(e) => setTargetVal(e.target.value)}
                    className="w-full rounded border border-[#2D3848] bg-[#0E1217] px-3 py-2 font-mono text-sm tabular-nums text-white focus:border-blue-500 focus:outline-none"
                  />
                  <span className="font-mono text-xs text-slate-400 shrink-0">{tag.unit}</span>
                </div>
                <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                  <span>
                    Linear Inverse Scale (decimal.js):{' '}
                    <span className="text-slate-200">
                      {computedRaw !== null ? `${computedRaw} raw` : 'Out of bounds'}
                    </span>
                  </span>
                  <span>
                    Raw Span: {tag.rawMin}..{tag.rawMax}
                  </span>
                </div>
              </div>
            )}

            <div>
              <label htmlFor="cmd-reason" className="block text-xs font-medium text-slate-300 mb-1">
                Operator Audit Note (logged immutably)
              </label>
              <input
                id="cmd-reason"
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g., Balancing reactor thermal load per shift log"
                className="w-full rounded border border-[#2D3848] bg-[#0E1217] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Step 2: Safety Interlock Verification */}
          <div className="rounded border border-amber-500/30 bg-amber-950/20 p-3.5 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Step 2. Safety Interlock Confirmation</span>
            </div>
            <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-200">
              <input
                type="checkbox"
                checked={interlockChecked}
                onChange={(e) => setInterlockChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-[#0E1217] accent-blue-600"
              />
              <span>
                I confirm physical interlocks are verified and authorize writing{' '}
                <strong className="font-mono text-white">
                  {isBool
                    ? targetVal === '1'
                      ? 'START / OPEN (1)'
                      : 'STOP / CLOSE (0)'
                    : `${targetVal} ${tag.unit}`}
                </strong>{' '}
                to <strong className="font-mono text-white">{tag.tagName}</strong>.
              </span>
            </label>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-red-400">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-[#25303E] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[#2D3848] px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!interlockChecked || !isValidRange || submitting}
              className="rounded bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
            >
              {submitting ? 'Writing to PLC...' : 'Confirm & Write to PLC'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
