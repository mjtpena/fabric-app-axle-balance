import { useMemo, useState } from 'react';
import { useReducedMotion } from '@x10/shared/ui';

import {
  slotCenterMm,
  slotToRow,
  slotToSide,
  trailerRowCount,
  type PlanEvaluation,
} from '../domain/physics';
import type { Pallet, Stop, TrailerSpec } from '../model';

export type BeamLens = 'sequence' | 'weight' | 'moment' | 'fragile' | 'digout';

interface BalanceBeamSvgProps {
  spec: TrailerSpec;
  stops: Stop[];
  pallets: Pallet[];
  evaluation: PlanEvaluation;
  lens: BeamLens;
  selectedPalletId: string | null;
  loaderHighlightId: string | null;
  onSelectPallet: (id: string | null) => void;
  onDropPallet: (palletId: string, targetSlot: number, targetLayer: 1 | 2) => void;
}

const STOP_PALETTE = ['#0e7490', '#2563eb', '#b45309', '#6d28d9', '#475569'];
const C = {
  fg: 'var(--color-fg)',
  bg: 'var(--color-bg)',
  surface: 'var(--color-surface)',
  muted: 'var(--color-muted)',
  accent: 'var(--color-accent-9)',
  danger: 'var(--color-bad, #dc2626)',
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function DialGauge({
  cx,
  cy,
  label,
  valueKg,
  limitKg,
  over,
}: {
  cx: number;
  cy: number;
  label: string;
  valueKg: number;
  limitKg: number;
  over: boolean;
}) {
  const r = 34;
  const ratio = clamp(valueKg / (limitKg * 1.25), 0, 1.08);
  const needleAngle = -140 + ratio * 180;
  const limitAngle = -140 + (1 / 1.25) * 180;
  const rad = (deg: number) => (deg * Math.PI) / 180;

  const nx = cx + Math.cos(rad(needleAngle)) * (r - 6);
  const ny = cy + Math.sin(rad(needleAngle)) * (r - 6);
  const lx1 = cx + Math.cos(rad(limitAngle)) * (r - 8);
  const ly1 = cy + Math.sin(rad(limitAngle)) * (r - 8);
  const lx2 = cx + Math.cos(rad(limitAngle)) * (r + 3);
  const ly2 = cy + Math.sin(rad(limitAngle)) * (r + 3);

  return (
    <g aria-label={`${label}: ${Math.round(valueKg)} kg of ${limitKg} kg limit`}>
      <circle cx={cx} cy={cy} r={r} fill={C.surface} stroke={over ? C.danger : C.muted} strokeWidth={over ? 2.2 : 1.2} />
      <path
        d={`M ${cx + Math.cos(rad(-140)) * (r - 4)} ${cy + Math.sin(rad(-140)) * (r - 4)} A ${r - 4} ${r - 4} 0 1 1 ${cx + Math.cos(rad(40)) * (r - 4)} ${cy + Math.sin(rad(40)) * (r - 4)}`}
        fill="none"
        stroke={C.muted}
        strokeOpacity={0.3}
        strokeWidth={3}
        strokeLinecap="round"
      />
      <line x1={lx1} y1={ly1} x2={lx2} y2={ly2} stroke={C.danger} strokeWidth={2.2} strokeLinecap="round" />
      <line x1={cx} y1={cy} x2={nx} y2={ny} stroke={over ? C.danger : C.accent} strokeWidth={2.5} strokeLinecap="round" />
      <circle cx={cx} cy={cy} r={3.5} fill={over ? C.danger : C.fg} />
      <text x={cx} y={cy + 16} textAnchor="middle" fill={over ? C.danger : C.fg} fontSize="10.5" fontWeight="700" fontFamily="ui-monospace, monospace">
        {Math.round(valueKg).toLocaleString()} kg
      </text>
      <text x={cx} y={cy + 27} textAnchor="middle" fill={C.muted} fontSize="8.5" fontWeight="600">
        {label} ({(limitKg / 1000).toFixed(1)}t)
      </text>
    </g>
  );
}

export function BalanceBeamSvg({
  spec,
  stops,
  pallets,
  evaluation,
  lens,
  selectedPalletId,
  loaderHighlightId,
  onSelectPallet,
  onDropPallet,
}: BalanceBeamSvgProps) {
  const reducedMotion = useReducedMotion();
  const [dragId, setDragId] = useState<string | null>(null);
  const [hoverSlot, setHoverSlot] = useState<number | null>(null);

  const numRows = trailerRowCount(spec);
  const stopSeqById = useMemo(() => new Map(stops.map((s) => [s.id, s.seq])), [stops]);
  const obstructedSet = useMemo(() => new Set(evaluation.lifo.obstructedPalletIds), [evaluation.lifo.obstructedPalletIds]);
  const obstructingSet = useMemo(() => new Set(evaluation.lifo.obstructingPalletIds), [evaluation.lifo.obstructingPalletIds]);
  const fragileViolationIds = useMemo(
    () => new Set(evaluation.stackingViolations.flatMap((v) => v.palletIds)),
    [evaluation.stackingViolations],
  );

  const deckX = 80;
  const deckW = 720;
  const deckY = 178;
  const deckH = 12;
  const maxPalletH = 98;
  const bayW = deckW / numRows;

  const kingpinX = deckX + (spec.kingpinMm / spec.lengthMm) * deckW;
  const axleX = deckX + (spec.axleGroupMm / spec.lengthMm) * deckW;
  const cgX = deckX + (evaluation.loads.cgMm / spec.lengthMm) * deckW;

  const axleRatio = evaluation.loads.axleGroupKg / Math.max(1, spec.maxAxleGroupKg);
  const kingpinRatio = evaluation.loads.kingpinKg / Math.max(1, spec.maxKingpinKg);
  const tiltDeg = reducedMotion ? 0 : clamp((axleRatio - kingpinRatio) * 3.2, -1.8, 1.8);

  const palletFill = (p: Pallet): string => {
    const seq = stopSeqById.get(p.stopId) ?? 1;
    if (lens === 'sequence') {
      return STOP_PALETTE[(seq - 1) % STOP_PALETTE.length];
    }
    if (lens === 'weight') {
      const t = clamp((p.weightKg - 350) / 650, 0, 1);
      return t > 0.72 ? '#0e7490' : t > 0.4 ? '#0891b2' : '#67e8f9';
    }
    if (lens === 'moment') {
      const xMm = p.slot ? slotCenterMm(spec, p.slot) : spec.lengthMm / 2;
      const arm = clamp((xMm - spec.kingpinMm) / (spec.axleGroupMm - spec.kingpinMm), 0, 1.2);
      return arm > 0.8 ? '#b45309' : arm > 0.45 ? '#0e7490' : '#475569';
    }
    if (lens === 'fragile') {
      if (fragileViolationIds.has(p.id)) return C.danger;
      return p.fragile ? '#b45309' : '#64748b';
    }
    if (obstructingSet.has(p.id)) return '#b45309';
    if (obstructedSet.has(p.id)) return C.danger;
    return '#475569';
  };

  const planY = 308;
  const planH = 112;
  const laneH = planH / 2;
  const slottedPallets = pallets.filter((p) => p.slot != null && p.slot >= 1);

  return (
    <div className="w-full h-full flex items-center justify-center p-3 select-none">
      <svg
        viewBox="0 0 880 468"
        className="w-full max-w-[920px] h-auto max-h-full"
        role="img"
        aria-label="Trailer balance beam elevation and top floor plan"
      >
        <defs>
          <pattern id="fragile-hatch" width="6" height="6" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
            <line x1="0" y1="0" x2="0" y2="6" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1.5" />
          </pattern>
          <linearGradient id="beam-steel" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0e7490" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#334155" stopOpacity="0.85" />
          </linearGradient>
        </defs>

        <text x={deckX} y={24} fill={C.muted} fontSize="10" fontWeight="700" letterSpacing="0.08em">
          NOSE (LAST STOP)
        </text>
        <text x={deckX + deckW} y={24} textAnchor="end" fill={C.muted} fontSize="10" fontWeight="700" letterSpacing="0.08em">
          DOORS (FIRST STOP)
        </text>
        <text x={deckX + deckW / 2} y={24} textAnchor="middle" fill={C.muted} fontSize="10" fontFamily="ui-monospace, monospace">
          CG {(evaluation.loads.cgMm / 1000).toFixed(2)}m · {evaluation.loads.payloadKg.toLocaleString()} kg payload
        </text>

        <g
          transform={`rotate(${tiltDeg}, ${(kingpinX + axleX) / 2}, ${deckY})`}
          style={{ transition: reducedMotion ? 'none' : 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        >
          <rect
            x={deckX}
            y={deckY - maxPalletH - 12}
            width={deckW}
            height={maxPalletH + 12}
            rx={4}
            fill={C.surface}
            fillOpacity={0.45}
            stroke={C.muted}
            strokeOpacity={0.35}
            strokeWidth={1.2}
          />
          {Array.from({ length: numRows }, (_, r) => (
            <line
              key={r}
              x1={deckX + r * bayW}
              y1={deckY - maxPalletH - 12}
              x2={deckX + r * bayW}
              y2={deckY}
              stroke={C.muted}
              strokeOpacity={0.14}
              strokeDasharray="3 3"
            />
          ))}

          {slottedPallets.map((p) => {
            const row = slotToRow(p.slot!);
            const side = slotToSide(p.slot!);
            const layer = p.layer ?? 1;
            const hPx = clamp((p.heightMm / 2700) * maxPalletH, 22, 54);
            const x = deckX + row * bayW + 3 + (side === 'R' ? 3 : 0);
            const w = bayW - 9;
            const y = layer === 1 ? deckY - hPx - 2 : deckY - hPx * 2 - 5;
            const isSelected = p.id === selectedPalletId;
            const isLoaderNext = p.id === loaderHighlightId;
            const isGhost = lens === 'digout' && obstructingSet.has(p.id);
            const fill = palletFill(p);
            const seq = stopSeqById.get(p.stopId) ?? 1;

            return (
              <g
                key={p.id}
                onClick={() => onSelectPallet(isSelected ? null : p.id)}
                className="cursor-pointer"
                opacity={isGhost ? 0.45 : side === 'R' ? 0.92 : 0.78}
              >
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={hPx}
                  rx={3}
                  fill={fill}
                  stroke={isLoaderNext ? '#f59e0b' : isSelected ? C.fg : C.bg}
                  strokeWidth={isLoaderNext ? 2.5 : isSelected ? 2 : 1}
                  strokeDasharray={isGhost ? '4 2' : undefined}
                />
                {p.fragile && <rect x={x} y={y} width={w} height={hPx} rx={3} fill="url(#fragile-hatch)" />}
                <text
                  x={x + w / 2}
                  y={y + hPx / 2 + 3}
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize="9"
                  fontWeight="700"
                  fontFamily="ui-monospace, monospace"
                >
                  S{seq}
                </text>
              </g>
            );
          })}

          <rect x={deckX - 6} y={deckY} width={deckW + 12} height={deckH} rx={3} fill="url(#beam-steel)" />
          <polygon points={`${cgX},${deckY - 2} ${cgX - 5},${deckY - 10} ${cgX + 5},${deckY - 10}`} fill={C.accent} />
        </g>

        <g>
          <polygon
            points={`${kingpinX},${deckY + deckH} ${kingpinX - 10},${deckY + deckH + 16} ${kingpinX + 10},${deckY + deckH + 16}`}
            fill={C.muted}
          />
          <DialGauge
            cx={kingpinX}
            cy={deckY + deckH + 56}
            label="Kingpin"
            valueKg={evaluation.loads.kingpinKg}
            limitKg={spec.maxKingpinKg}
            over={evaluation.loads.kingpinMarginKg < 0}
          />
        </g>

        <g>
          {[-20, 0, 20].map((dx) => (
            <circle key={dx} cx={axleX + dx} cy={deckY + deckH + 10} r={8} fill={C.bg} stroke={C.fg} strokeWidth={2.5} />
          ))}
          <DialGauge
            cx={axleX}
            cy={deckY + deckH + 56}
            label="Axle group"
            valueKg={evaluation.loads.axleGroupKg}
            limitKg={spec.maxAxleGroupKg}
            over={evaluation.loads.axleGroupMarginKg < 0}
          />
        </g>

        <g transform={`translate(${(kingpinX + axleX) / 2 - 74}, ${deckY + deckH + 34})`}>
          <rect
            width={148}
            height={40}
            rx={6}
            fill={C.surface}
            stroke={evaluation.loads.driveAxleMarginKg < 0 ? C.danger : C.muted}
            strokeOpacity={0.4}
          />
          <text x={74} y={16} textAnchor="middle" fill={C.muted} fontSize="8.5" fontWeight="600">
            TRACTOR DRIVE AXLE
          </text>
          <text
            x={74}
            y={31}
            textAnchor="middle"
            fill={evaluation.loads.driveAxleMarginKg < 0 ? C.danger : C.fg}
            fontSize="11"
            fontWeight="700"
            fontFamily="ui-monospace, monospace"
          >
            {Math.round(evaluation.loads.driveAxleKg).toLocaleString()} / {spec.maxDriveAxleKg.toLocaleString()} kg
          </text>
        </g>

        <g>
          <text x={deckX} y={planY - 8} fill={C.muted} fontSize="9.5" fontWeight="700" letterSpacing="0.06em">
            FLOOR PLAN (DRAG OR CLICK SLOT TO MOVE)
          </text>
          <text x={deckX + deckW} y={planY - 8} textAnchor="end" fill={evaluation.loads.lateralOk ? C.muted : C.danger} fontSize="9.5" fontFamily="ui-monospace, monospace">
            L {evaluation.loads.leftKg.toLocaleString()} kg · R {evaluation.loads.rightKg.toLocaleString()} kg ({(evaluation.loads.lateralImbalanceRatio * 100).toFixed(1)}% Δ)
          </text>

          <rect x={deckX} y={planY} width={deckW} height={planH} rx={4} fill={C.surface} stroke={C.muted} strokeOpacity={0.35} />
          <line x1={deckX} y1={planY + laneH} x2={deckX + deckW} y2={planY + laneH} stroke={C.muted} strokeOpacity={0.25} strokeDasharray="4 3" />

          {Array.from({ length: numRows * 2 }, (_, idx) => {
            const slot = idx + 1;
            const row = slotToRow(slot);
            const side = slotToSide(slot);
            const sx = deckX + row * bayW + 2;
            const sy = planY + (side === 'L' ? 2 : laneH + 2);
            const sw = bayW - 4;
            const sh = laneH - 4;
            const slotPallets = slottedPallets.filter((p) => p.slot === slot).sort((a, b) => (a.layer ?? 1) - (b.layer ?? 1));
            const topPallet = slotPallets[slotPallets.length - 1];
            const isHover = hoverSlot === slot;

            return (
              <g
                key={slot}
                onMouseEnter={() => dragId && setHoverSlot(slot)}
                onMouseLeave={() => setHoverSlot(null)}
                onMouseUp={() => {
                  if (dragId) {
                    const targetLayer = slotPallets.length === 1 && slotPallets[0].id !== dragId ? 2 : 1;
                    onDropPallet(dragId, slot, targetLayer);
                    setDragId(null);
                    setHoverSlot(null);
                  }
                }}
                onClick={() => {
                  if (selectedPalletId && (!topPallet || topPallet.id !== selectedPalletId)) {
                    const targetLayer = slotPallets.length === 1 && slotPallets[0].id !== selectedPalletId ? 2 : 1;
                    onDropPallet(selectedPalletId, slot, targetLayer);
                  } else if (topPallet) {
                    onSelectPallet(topPallet.id === selectedPalletId ? null : topPallet.id);
                  }
                }}
                className="cursor-pointer"
              >
                <rect
                  x={sx}
                  y={sy}
                  width={sw}
                  height={sh}
                  rx={3}
                  fill={topPallet ? palletFill(topPallet) : 'transparent'}
                  fillOpacity={topPallet ? 0.88 : isHover ? 0.25 : 0.04}
                  stroke={isHover ? C.accent : topPallet?.id === loaderHighlightId ? '#f59e0b' : topPallet?.id === selectedPalletId ? C.fg : C.muted}
                  strokeOpacity={topPallet || isHover ? 0.95 : 0.25}
                  strokeWidth={topPallet?.id === loaderHighlightId || topPallet?.id === selectedPalletId ? 2 : 1}
                  onMouseDown={(e) => {
                    if (topPallet) {
                      e.stopPropagation();
                      setDragId(topPallet.id);
                    }
                  }}
                />
                {topPallet?.fragile && <rect x={sx} y={sy} width={sw} height={sh} rx={3} fill="url(#fragile-hatch)" />}
                <text
                  x={sx + 4}
                  y={sy + 11}
                  fill={topPallet ? '#ffffff' : C.muted}
                  fontSize="8"
                  fontFamily="ui-monospace, monospace"
                >
                  #{slot}
                </text>
                {topPallet && (
                  <>
                    <text
                      x={sx + sw / 2}
                      y={sy + sh / 2 + 3}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="9"
                      fontWeight="700"
                      fontFamily="ui-monospace, monospace"
                    >
                      {topPallet.weightKg}
                    </text>
                    {slotPallets.length > 1 && (
                      <text x={sx + sw - 4} y={sy + sh - 4} textAnchor="end" fill="#ffffff" fontSize="8" fontWeight="700">
                        ×2
                      </text>
                    )}
                  </>
                )}
              </g>
            );
          })}

          <text x={deckX - 10} y={planY + laneH / 2 + 3} textAnchor="end" fill={C.muted} fontSize="9" fontWeight="700">
            L
          </text>
          <text x={deckX - 10} y={planY + laneH + laneH / 2 + 3} textAnchor="end" fill={C.muted} fontSize="9" fontWeight="700">
            R
          </text>
        </g>
      </svg>
    </div>
  );
}
