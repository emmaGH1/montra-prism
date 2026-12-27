import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';

export interface TourStep {
  id: number;
  kicker: string;
  title: string;
  body: string;
}

export const JUDGE_TOUR_STEPS: TourStep[] = [
  {
    id: 1,
    kicker: 'Nested Spectrum Look-Through',
    title: 'Dowser’s live DWSR7 vault, flattened',
    body: 'Prism auto-loaded 0xd0a2…da90 in Watch Mode (no wallet needed) and recursively unpacked 2 layers of baskets into leaf tokens and hidden overlaps like EQSPCX & wNVDAx.',
  },
  {
    id: 2,
    kicker: 'Executable Arbitrage',
    title: 'Pool spread vs. real fee hurdle on ELON',
    body: 'Drag the trade-size slider or click Optimal. Prism deducts the 0.30% pool fee, leg swap routes (handling the 0x800000 dynamic-fee flag), and real depth-based impact.',
  },
  {
    id: 3,
    kicker: 'Ecosystem Safety Auditor',
    title: '10 permanently stranded rewards on HYPRATOP',
    body: 'Look inside the X-Ray Drawer: claimMask is 0, so rewards on all 10 launch tokens are lost forever. On BEDROCK, Prism also exposes 2 empty 5% & 89% fee decoy pools.',
  },
  {
    id: 4,
    kicker: 'Unstoppable In-Kind Exit',
    title: 'Simulate skipMask with a real RPC balance',
    body: 'Auto-filled with the Top House Holder’s live ~67 BEDROCK from Elysium RPC. Uncheck any leg to simulate a frozen token and watch skipMask, recovered USD & cast send update.',
  },
  {
    id: 5,
    kicker: 'Pre-Flight claimMask Guard & Lending',
    title: 'Prevent stranded rewards before deploy',
    body: 'Basket Lab checks reward-token dependencies, auto-computes claimMask, catches MIN_UNITS floors (like 8-decimal UBTC), and offers an all-or-nothing Collateral Valuer.',
  },
];

interface JudgeTourProps {
  stepIndex: number; // 0-based
  onStepChange: (nextIndex: number) => void;
  onClose: () => void;
}

export function JudgeTour({ stepIndex, onStepChange, onClose }: JudgeTourProps) {
  const step = JUDGE_TOUR_STEPS[stepIndex] ?? JUDGE_TOUR_STEPS[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === JUDGE_TOUR_STEPS.length - 1;

  return (
    <div
      role="dialog"
      aria-label="Prism 60-second judge demo tour"
      className="fixed bottom-4 left-4 z-[60] w-[calc(100vw-2rem)] max-w-md rounded-2xl border border-[var(--gold)]/45 bg-[#0c0c0c]/95 p-4 shadow-[0_24px_64px_rgba(0,0,0,0.85)] backdrop-blur-md sm:bottom-6 sm:left-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono-tab text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--gold-2)]">
            Judge Tour · {step.id}/{JUDGE_TOUR_STEPS.length} · {step.kicker}
          </p>
          <h3 className="mt-1 font-display text-lg leading-snug text-[var(--fg)]">
            {step.title}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close judge tour"
          className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--line-2)] text-[var(--fg-3)] hover:text-[var(--fg)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-[var(--fg-2)]">{step.body}</p>

      {/* Progress dots & navigation */}
      <div className="mt-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {JUDGE_TOUR_STEPS.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onStepChange(idx)}
              aria-label={`Go to step ${s.id}`}
              className={`h-1.5 cursor-pointer rounded-full transition ${
                idx === stepIndex
                  ? 'w-5 bg-[var(--gold-2)]'
                  : idx < stepIndex
                    ? 'w-2 bg-[var(--silver)]/60'
                    : 'w-2 bg-[var(--line-2)] hover:bg-[var(--fg-3)]'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={isFirst}
            onClick={() => onStepChange(Math.max(0, stepIndex - 1))}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--line-2)] bg-[var(--bg-2)] px-2.5 py-1 text-[11px] text-[var(--fg-2)] transition hover:text-[var(--fg)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowLeft className="h-3 w-3" />
            <span>Back</span>
          </button>

          {isLast ? (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-[11px] font-medium text-[#0a0a0a] transition hover:brightness-105"
              style={{ background: 'var(--metal)' }}
            >
              <Check className="h-3 w-3" />
              <span>Finish</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onStepChange(Math.min(JUDGE_TOUR_STEPS.length - 1, stepIndex + 1))}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 text-[11px] font-medium text-[#0a0a0a] transition hover:brightness-105"
              style={{ background: 'var(--metal)' }}
            >
              <span>Next</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
