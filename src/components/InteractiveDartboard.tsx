import React, { useCallback, useRef, useState } from 'react';
import { DartThrow, Multiplier } from '../types';
import {
  DARTBOARD_GEOMETRY_ORDER,
  DARTBOARD_RADII,
  DartboardHitResult,
  getDartPinCoords,
  getDartboardHit,
} from '../lib/dartboardGeometry';
import { useSettings } from '../hooks/useSettings';
import { useI18n } from '../hooks/useI18n';

interface InteractiveDartboardProps {
  onThrow: (value: number, multiplier: Multiplier) => void;
  onUndo: () => void;
  onRedo?: () => void;
  onMiss: () => void;
  onEndTurn?: () => void;
  throws: DartThrow[];
  canUndo: boolean;
  canRedo?: boolean;
  disabled?: boolean;
  showEndTurnButton?: boolean;
}

const CX = 180;
const CY = 180;
const R_DOUBLE_OUT = 142;
const R_DOUBLE_IN = R_DOUBLE_OUT * DARTBOARD_RADII.doubleIn;
const R_TRIPLE_OUT = R_DOUBLE_OUT * DARTBOARD_RADII.tripleOut;
const R_TRIPLE_IN = R_DOUBLE_OUT * DARTBOARD_RADII.tripleIn;
const R_BULL = R_DOUBLE_OUT * DARTBOARD_RADII.bull;
const R_DBULL = R_DOUBLE_OUT * DARTBOARD_RADII.dbull;
const R_NUMBERS = 158;
const R_SURROUND = 174;

const polarToCartesian = (r: number, angleDeg: number) => {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: CX + r * Math.cos(rad), y: CY + r * Math.sin(rad) };
};

const describeAnnularSector = (
  innerR: number,
  outerR: number,
  startDeg: number,
  endDeg: number
): string => {
  const outerStart = polarToCartesian(outerR, startDeg);
  const outerEnd = polarToCartesian(outerR, endDeg);
  const innerEnd = polarToCartesian(innerR, endDeg);
  const innerStart = polarToCartesian(innerR, startDeg);

  return [
    `M ${outerStart.x.toFixed(2)} ${outerStart.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 0 1 ${outerEnd.x.toFixed(2)} ${outerEnd.y.toFixed(2)}`,
    `L ${innerEnd.x.toFixed(2)} ${innerEnd.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 0 0 ${innerStart.x.toFixed(2)} ${innerStart.y.toFixed(2)}`,
    'Z',
  ].join(' ');
};

const InteractiveDartboard: React.FC<InteractiveDartboardProps> = ({
  onThrow,
  onUndo,
  onRedo,
  onMiss,
  onEndTurn,
  throws,
  canUndo,
  canRedo = false,
  disabled = false,
  showEndTurnButton = false,
}) => {
  const { settings } = useSettings();
  const { t } = useI18n();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoveredHit, setHoveredHit] = useState<DartboardHitResult | null>(null);
  const [loupe, setLoupe] = useState<{
    active: boolean;
    normX: number;
    normY: number;
    svgX: number;
    svgY: number;
    hit: DartboardHitResult;
  } | null>(null);
  const activePointerIdRef = useRef<number | null>(null);

  const isLight = settings.theme === 'light';
  const palette = isLight
    ? {
        surround: '#1e2226',
        blackSingle: '#22262a',
        whiteSingle: '#ece6d9',
        redRing: '#c83232',
        greenRing: '#1f8a4c',
        wire: '#9aa0a6',
        numberText: '#f4f1ea',
      }
    : {
        surround: '#0f1215',
        blackSingle: '#181b1f',
        whiteSingle: '#dfd9cc',
        redRing: '#c83232',
        greenRing: '#1f8a4c',
        wire: '#646b73',
        numberText: '#f4f1ea',
      };

  const getNormalizedCoords = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const svgX = ((clientX - rect.left) / rect.width) * 360;
    const svgY = ((clientY - rect.top) / rect.height) * 360;
    const normX = (svgX - CX) / R_DOUBLE_OUT;
    const normY = (svgY - CY) / R_DOUBLE_OUT;
    const hit = getDartboardHit(normX, normY);
    return { svgX, svgY, normX, normY, hit };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (disabled) return;
    const coords = getNormalizedCoords(e.clientX, e.clientY);
    if (!coords) return;

    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors on synthetic test events
    }
    setHoveredHit(coords.hit);
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      setLoupe({ active: true, ...coords });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (disabled) return;
    const coords = getNormalizedCoords(e.clientX, e.clientY);
    if (!coords) return;
    setHoveredHit(coords.hit);
    if (activePointerIdRef.current === e.pointerId && (e.pointerType === 'touch' || e.pointerType === 'pen')) {
      setLoupe({ active: true, ...coords });
    }
  };

  const clearPointerState = () => {
    activePointerIdRef.current = null;
    setLoupe(null);
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (disabled || activePointerIdRef.current !== e.pointerId) {
      clearPointerState();
      return;
    }
    const coords = getNormalizedCoords(e.clientX, e.clientY);
    clearPointerState();
    if (!coords) return;
    onThrow(coords.hit.value, coords.hit.multiplier);
  };

  const renderBoardGeometry = () => (
    <>
      <circle cx={CX} cy={CY} r={R_SURROUND} fill={palette.surround} stroke={palette.wire} strokeWidth={1.5} />

      {DARTBOARD_GEOMETRY_ORDER.map((num, idx) => {
        const startDeg = idx * 18 - 9;
        const endDeg = startDeg + 18;
        const isEven = idx % 2 === 0;
        const singleFill = isEven ? palette.blackSingle : palette.whiteSingle;
        const ringFill = isEven ? palette.redRing : palette.greenRing;

        const isHighlighted = (key: string) => hoveredHit?.key === key;
        const highlightStroke = '#facc15';

        const labelPos = polarToCartesian(R_NUMBERS, idx * 18);

        return (
          <g key={num}>
            {/* Double Ring */}
            <path
              d={describeAnnularSector(R_DOUBLE_IN, R_DOUBLE_OUT, startDeg, endDeg)}
              fill={isHighlighted(`D-${num}`) ? '#f59e0b' : ringFill}
              stroke={isHighlighted(`D-${num}`) ? highlightStroke : palette.wire}
              strokeWidth={isHighlighted(`D-${num}`) ? 2 : 0.8}
            />
            {/* Outer Single */}
            <path
              d={describeAnnularSector(R_TRIPLE_OUT, R_DOUBLE_IN, startDeg, endDeg)}
              fill={isHighlighted(`OS-${num}`) ? '#fde047' : singleFill}
              stroke={isHighlighted(`OS-${num}`) ? highlightStroke : palette.wire}
              strokeWidth={isHighlighted(`OS-${num}`) ? 2 : 0.8}
            />
            {/* Triple Ring */}
            <path
              d={describeAnnularSector(R_TRIPLE_IN, R_TRIPLE_OUT, startDeg, endDeg)}
              fill={isHighlighted(`T-${num}`) ? '#f59e0b' : ringFill}
              stroke={isHighlighted(`T-${num}`) ? highlightStroke : palette.wire}
              strokeWidth={isHighlighted(`T-${num}`) ? 2 : 0.8}
            />
            {/* Inner Single */}
            <path
              d={describeAnnularSector(R_BULL, R_TRIPLE_IN, startDeg, endDeg)}
              fill={isHighlighted(`IS-${num}`) ? '#fde047' : singleFill}
              stroke={isHighlighted(`IS-${num}`) ? highlightStroke : palette.wire}
              strokeWidth={isHighlighted(`IS-${num}`) ? 2 : 0.8}
            />
            {/* Number Ring Label */}
            <text
              x={labelPos.x}
              y={labelPos.y}
              fill={hoveredHit?.value === num ? '#facc15' : palette.numberText}
              fontSize={12.5}
              fontWeight={900}
              textAnchor="middle"
              dominantBaseline="central"
              className="select-none pointer-events-none"
            >
              {num}
            </text>
          </g>
        );
      })}

      {/* Outer Bull (25) */}
      <circle
        cx={CX}
        cy={CY}
        r={R_BULL}
        fill={hoveredHit?.key === 'SBULL' ? '#f59e0b' : palette.greenRing}
        stroke={hoveredHit?.key === 'SBULL' ? '#facc15' : palette.wire}
        strokeWidth={hoveredHit?.key === 'SBULL' ? 2 : 1}
      />
      {/* Double Bullseye (50) */}
      <circle
        cx={CX}
        cy={CY}
        r={R_DBULL}
        fill={hoveredHit?.key === 'DBULL' ? '#f59e0b' : palette.redRing}
        stroke={hoveredHit?.key === 'DBULL' ? '#facc15' : palette.wire}
        strokeWidth={hoveredHit?.key === 'DBULL' ? 2 : 1}
      />

      {/* Dart Markers (D1, D2, D3) for current visit */}
      {throws.slice(0, 3).map((dart, idx) => {
        const pin = getDartPinCoords(dart.value, dart.multiplier);
        if (!pin) return null;
        const px = CX + pin.x * R_DOUBLE_OUT;
        const py = CY + pin.y * R_DOUBLE_OUT;
        // Slight offset if multiple darts share the same segment
        const ox = (idx - 1) * 3;
        const oy = (idx % 2) * 3;
        return (
          <g key={idx} className="pointer-events-none">
            <circle cx={px + ox} cy={py + oy} r={7.5} fill="#0b0f14" stroke="#facc15" strokeWidth={2} />
            <text
              x={px + ox}
              y={py + oy}
              fill="#facc15"
              fontSize={8.5}
              fontWeight={900}
              textAnchor="middle"
              dominantBaseline="central"
            >
              {idx + 1}
            </text>
          </g>
        );
      })}
    </>
  );

  // Offset loupe above finger so user's thumb never blocks it
  const loupeX = loupe ? Math.max(58, Math.min(302, loupe.svgX)) : CX;
  const loupeY = loupe ? Math.max(58, loupe.svgY - 78) : CY;
  const zoom = 2.4;

  return (
    <div className="h-full min-h-0 flex flex-col gap-2">
      {/* Compact Live Readout */}
      <div className="flex-none flex items-center justify-between gap-2 px-1">
        <span className="text-[11px] font-semibold text-ink-muted truncate">
          {t('input.dartboardHint')}
        </span>
        <span className="text-xs font-black tabular-nums px-2 py-0.5 rounded bg-panel border border-line text-ink shrink-0">
          {hoveredHit ? `${hoveredHit.label} · ${hoveredHit.points}` : '—'}
        </span>
      </div>

      {/* Dynamic Responsive SVG Dartboard (never overflows 100dvh) */}
      <div className="flex-1 min-h-0 flex items-center justify-center overflow-hidden">
        <svg
          ref={svgRef}
          viewBox="0 0 360 360"
          role="img"
          aria-label={t('input.dartboard')}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={clearPointerState}
          onPointerLeave={() => {
            setHoveredHit(null);
            if (activePointerIdRef.current === null) setLoupe(null);
          }}
          className={`max-h-full max-w-full aspect-square touch-none select-none ${
            disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-crosshair'
          }`}
        >
          <defs>
            <clipPath id="dartboard-loupe-clip">
              <circle cx={loupeX} cy={loupeY} r={46} />
            </clipPath>
          </defs>

          {renderBoardGeometry()}

          {/* Touch-Zoom Loupe */}
          {loupe && loupe.active && (
            <g className="pointer-events-none">
              <circle cx={loupeX} cy={loupeY} r={48} fill="#0b0f14" stroke="#facc15" strokeWidth={3} />
              <g clipPath="url(#dartboard-loupe-clip)">
                <g
                  transform={`translate(${loupeX}, ${loupeY}) scale(${zoom}) translate(${-loupe.svgX}, ${-loupe.svgY})`}
                >
                  {renderBoardGeometry()}
                </g>
              </g>
              {/* Crosshair */}
              <line x1={loupeX - 10} y1={loupeY} x2={loupeX + 10} y2={loupeY} stroke="#facc15" strokeWidth={1.5} />
              <line x1={loupeX} y1={loupeY - 10} x2={loupeX} y2={loupeY + 10} stroke="#facc15" strokeWidth={1.5} />
              {/* Live Label Pill */}
              <rect
                x={loupeX - 40}
                y={loupeY + 34}
                width={80}
                height={20}
                rx={6}
                fill="#0b0f14"
                stroke="#facc15"
                strokeWidth={1.5}
              />
              <text
                x={loupeX}
                y={loupeY + 44}
                fill="#facc15"
                fontSize={10.5}
                fontWeight={900}
                textAnchor="middle"
                dominantBaseline="central"
              >
                {loupe.hit.label} · {loupe.hit.points}
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* Compact Action Footer matching Keypad */}
      <div className="flex-none grid grid-cols-3 sm:grid-cols-4 gap-1.5">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo || disabled}
          className="min-h-[42px] rounded-md border border-line bg-surface hover:bg-surface-hover text-xs font-bold uppercase tracking-wider text-ink disabled:opacity-35 transition-colors"
        >
          {t('common.undo')}
        </button>
        {onRedo && (
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo || disabled}
            className="min-h-[42px] rounded-md border border-line bg-surface hover:bg-surface-hover text-xs font-bold uppercase tracking-wider text-ink disabled:opacity-35 transition-colors"
          >
            {t('common.redo')}
          </button>
        )}
        <button
          type="button"
          onClick={onMiss}
          disabled={disabled}
          className="min-h-[42px] rounded-md border border-board-red/60 bg-board-red/15 hover:bg-board-red text-xs font-bold uppercase tracking-wider text-board-red hover:text-sisal disabled:opacity-35 transition-colors"
        >
          {t('common.miss')}
        </button>
        {showEndTurnButton && onEndTurn && (
          <button
            type="button"
            onClick={onEndTurn}
            disabled={disabled}
            className="min-h-[42px] rounded-md bg-board-green hover:bg-board-green-hover text-xs font-bold uppercase tracking-wider text-sisal disabled:opacity-35 transition-colors"
          >
            {t('common.endTurn')}
          </button>
        )}
      </div>
    </div>
  );
};

export default InteractiveDartboard;
