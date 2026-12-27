import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card } from './ui/card';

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
    kicker: 'Nested look-through',
    title: 'Dowser’s live DWSR7 vault, flattened',
    body: 'DWSR7 is a basket holding four other baskets (BEDROCK, MEGACAP, COMPUTE, ELON) plus WHYPE. Prism unpacks both layers into true leaf exposure and flags exact overlaps like EQSPCX & wNVDAx.',
    tryIt: 'Switch to Montra Treasury above to compare a 4-basket portfolio.',
  },
  {
    id: 2,
    kicker: 'Pool vs. mint arbitrage',
    title: 'Does ELON’s spread clear real costs?',
    body: 'Instead of showing a raw headline spread, Prism deducts the 0.30% pool fee, underlying leg swap fees (handling 0x800000 dynamic pools), and exact 5% depthHype execution impact.',
    tryIt: 'Drag the HYPE trade slider or click Optimal to watch Net Est. P&L update.',
  },
  {
    id: 3,
    kicker: 'Contract risk audit',
    title: '10 stranded reward legs on HYPRATOP',
    body: 'Composite recipes are immutable. Because HYPRATOP deployed with claimMask = 0, holder rewards across all 10 launch tokens are permanently unclaimable.',
    tryIt: 'Press ⌘K to search any token (like wNVDAx) or open BEDROCK to inspect decoy pools.',
  },
  {
    id: 4,
    kicker: 'Direct on-chain exit',
    title: 'Unstoppable skipMask exit on BEDROCK',
    body: 'Loaded the Top House Holder’s real ~67 BEDROCK balance directly from Elysium RPC via previewRedeem(). Redeeming never pauses, even if an underlying token freezes.',
    tryIt: 'Uncheck WHYPE in the drawer to watch skipMask, recovered USD & cast send recalculate.',
  },
  {
    id: 5,
    kicker: 'Pre-flight lab & lending',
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
    <Card
      role="dialog"
      aria-label="Prism interactive walkthrough"
      className="fixed bottom-4 left-4 z-[60] w-[calc(100vw-2rem)] max-w-md border-border bg-popover/95 p-4 shadow-2xl backdrop-blur-md sm:bottom-6 sm:left-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">
              Walkthrough · Step {step.id} of {JUDGE_TOUR_STEPS.length}
            </span>
            <Badge variant="secondary" className="text-[11px]">
              {step.kicker}
            </Badge>
          </div>
          <h3 className="text-base font-semibold tracking-tight text-foreground">
            {step.title}
          </h3>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close walkthrough"
          className="h-7 w-7"
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{step.body}</p>
      <p className="mt-2.5 rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground">
        <span className="font-medium">Try it:</span>{' '}
        <span className="text-muted-foreground">{step.tryIt}</span>
      </p>

      <div className="mt-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {JUDGE_TOUR_STEPS.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onStepChange(idx)}
              aria-label={`Go to step ${s.id}`}
              className={`h-1.5 cursor-pointer rounded-full transition-all ${
                idx === stepIndex
                  ? 'w-5 bg-foreground'
                  : idx < stepIndex
                    ? 'w-2 bg-muted-foreground/60'
                    : 'w-2 bg-border hover:bg-muted-foreground'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="xs"
            disabled={isFirst}
            onClick={() => onStepChange(Math.max(0, stepIndex - 1))}
          >
            <ArrowLeft className="h-3 w-3" />
            Back
          </Button>

          {isLast ? (
            <Button size="xs" onClick={onClose}>
              <Check className="h-3 w-3" />
              Done
            </Button>
          ) : (
            <Button
              size="xs"
              onClick={() => onStepChange(Math.min(JUDGE_TOUR_STEPS.length - 1, stepIndex + 1))}
            >
              Next
              <ArrowRight className="h-3 w-3" />
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
