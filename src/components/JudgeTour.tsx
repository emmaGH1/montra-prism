import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';

export interface TourStep {
  id: number;
  kicker: string;
  title: string;
  body: string;
  tryIt: string;
}

export const JUDGE_TOUR_STEPS: TourStep[] = [
  {
    id: 1,
    kicker: 'Nested Look-Through',
    title: 'Dowser’s live DWSR7 vault, flattened',
    body: 'DWSR7 is a basket holding four other baskets (BEDROCK, MEGACAP, COMPUTE, ELON) plus WHYPE. Prism unpacks both layers into true leaf exposure and flags exact overlaps like EQSPCX & wNVDAx.',
    tryIt: 'Switch to Montra Treasury above to compare a 4-basket portfolio.',
  },
  {
    id: 2,
    kicker: 'Pool vs. Mint Arbitrage',
    title: 'Does ELON’s spread clear real costs?',
    body: 'Instead of showing a raw headline spread, Prism deducts the 0.30% pool fee, underlying leg swap fees (handling 0x800000 dynamic pools), and exact 5% depthHype execution impact.',
    tryIt: 'Drag the HYPE trade slider or click Optimal to watch Net Est. P&L update.',
  },
  {
    id: 3,
    kicker: 'Contract Risk Audit',
    title: '10 stranded reward legs on HYPRATOP',
    body: 'Composite recipes are immutable. Because HYPRATOP deployed with claimMask = 0, holder rewards across all 10 launch tokens are permanently unclaimable.',
    tryIt: 'Press ⌘K to search any token (like wNVDAx) or open BEDROCK to inspect decoy pools.',
  },
  {
    id: 4,
    kicker: 'Direct On-Chain Exit',
    title: 'Unstoppable skipMask exit on BEDROCK',
    body: 'Loaded the Top House Holder’s real ~67 BEDROCK balance directly from Elysium RPC via previewRedeem(). Redeeming never pauses, even if an underlying token freezes.',
    tryIt: 'Uncheck WHYPE in the drawer to watch skipMask, recovered USD & cast send recalculate.',
  },
  {
    id: 5,
    kicker: 'Pre-Flight Lab & Lending',
    title: 'Catch deployment bugs before signing',
    body: 'Basket Lab detects missing reward tokens (RewardNotHeld), 8-decimal MIN_UNITS floors (like UBTC), and auto-computes claimMask — alongside an all-or-nothing Collateral Valuer.',
    tryIt: 'Click "Test claimMask Guard" or switch to the Collateral Valuer tab.',
  },
];

interface JudgeTourProps {
  stepIndex: number;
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
      aria-label="Prism interactive walkthrough"
      className="fixed bottom-4 left-4 z-[60] w-[calc(100vw-2rem)] max-w-md rounded-2xl border border-[var(--gold)]/45 bg-[#0c0c0c]/95 p-4 shadow-[0_24px_64px_rgba(0,0,0,0.85)] backdrop-blur-md sm:bottom-6 sm:left-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono-tab text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--gold-2)]">
            Walkthrough · {step.id}/{JUDGE_TOUR_STEPS.length} · {step.kicker}
          </p>
          <h3 className="mt-1 font-display text-lg leading-snug text-[var(--fg)]">
            {step.title}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close walkthrough"
          className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--line-2)] text-[var(--fg-3)] hover:text-[var(--fg)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-[var(--fg-2)]">{step.body}</p>
      <p className="mt-2 rounded-lg border border-[var(--line)] bg-[var(--bg)]/80 px-2.5 py-1.5 text-[11px] text-[var(--silver)]">
        <span className="font-medium text-[var(--gold-2)]">Try it:</span> {step.tryIt}
      </p>

      <div className="mt-3.5 flex items-center justify-between gap-3">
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
              <span>Done</span>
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
