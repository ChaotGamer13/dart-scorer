import React, { useMemo, useState } from 'react';
import { SegmentHitMap } from '../types';
import {
  DARTBOARD_SEGMENT_ORDER,
  HeatmapFilter,
  formatSegmentLabel,
  getFilteredSegmentCounts,
  getHeatColor,
  normalizeHeatIntensity,
} from '../lib/dartboardStats';
import { useI18n } from '../hooks/useI18n';
import { useSettings } from '../hooks/useSettings';

interface DartboardHeatmapProps {
  segmentHits: SegmentHitMap;
  compact?: boolean;
}

const CX = 180;
const CY = 180;
const R_DBULL = 9;
const R_BULL = 20;
const R_INNER_SINGLE_OUT = 74;
const R_TRIPLE_OUT = 88;
const R_OUTER_SINGLE_OUT = 128;
const R_DOUBLE_OUT = 142;
const R_NUMBERS = 158;
const R_SURROUND = 172;

const polarToCartesian = (r: number, angleDeg: number) => {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: CX + r * Math.cos(rad),
    y: CY + r * Math.sin(rad),
  };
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

const DartboardHeatmap: React.FC<DartboardHeatmapProps> = ({ segmentHits, compact = false }) => {
  const { t } = useI18n();
  const { settings } = useSettings();
  const theme = settings.theme === 'light' ? 'light' : 'dark';
  const [filter, setFilter] = useState<HeatmapFilter>('all');
  const [activeKey, setActiveKey] = useState<string | null>(null);

  const { counts, totalHits, maxHits } = useMemo(
    () => getFilteredSegmentCounts(segmentHits, filter),
    [segmentHits, filter]
  );

  const hasAnyRawHits = useMemo(
    () => Object.values(segmentHits).some((v) => typeof v === 'number' && v > 0),
    [segmentHits]
  );

  const boardPalette =
    theme === 'dark'
      ? {
          surround: '#121517',
          darkSingle: '#1c2023',
          lightSingle: '#2f3438',
          darkRing: '#193524',
          lightRing: '#3e1e1e',
          bull: '#193524',
          dbull: '#3e1e1e',
          wire: '#555d63',
          label: '#d4d8dc',
        }
      : {
          surround: '#26292c',
          darkSingle: '#dcd9d0',
          lightSingle: '#f4f1ea',
          darkRing: '#cbd8cf',
          lightRing: '#e2cccb',
          bull: '#cbd8cf',
          dbull: '#e2cccb',
          wire: '#787e84',
          label: '#f4f1ea',
        };

  const filterBtn = (active: boolean) =>
    `px-2.5 py-1 rounded text-[11px] font-bold uppercase tracking-wider transition-colors ${
      active ? 'bg-accent text-sisal' : 'text-ink-muted hover:text-ink'
    }`;

  const renderSegmentEvents = (key: string) => ({
    onMouseEnter: () => setActiveKey(key),
    onClick: () => setActiveKey((prev) => (prev === key ? null : key)),
  });

  const activeCount = activeKey ? (counts[activeKey] ?? 0) : 0;
  const activePct =
    activeKey && totalHits > 0 ? ((activeCount / totalHits) * 100).toFixed(1) : '0.0';

  if (!hasAnyRawHits) {
    return (
      <div className="terminal-surface p-6 rounded-md text-center text-sm text-ink-muted">
        {t('stats.heatmapEmpty')}
      </div>
    );
  }

  return (
    <div className="terminal-surface p-3 sm:p-4 rounded-md flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1 p-0.5 bg-canvas/60 border border-line rounded-md">
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setActiveKey(null);
            }}
            className={filterBtn(filter === 'all')}
          >
            {t('stats.heatmapAll')}
          </button>
          <button
            type="button"
            onClick={() => {
              setFilter('triples');
              setActiveKey(null);
            }}
            className={filterBtn(filter === 'triples')}
          >
            {t('stats.heatmapTriples')}
          </button>
          <button
            type="button"
            onClick={() => {
              setFilter('doubles');
              setActiveKey(null);
            }}
            className={filterBtn(filter === 'doubles')}
          >
            {t('stats.heatmapDoubles')}
          </button>
        </div>

        <div className="text-xs font-bold tabular-nums text-ink-muted min-h-[20px] flex items-center gap-2">
          {activeKey ? (
            <span className="px-2 py-0.5 rounded bg-canvas border border-line-strong text-ink">
              <span className="text-accent font-black">{formatSegmentLabel(activeKey)}</span>:{' '}
              {activeCount} {t('stats.heatmapHits')} ({activePct}%)
            </span>
          ) : (
            <span>
              {totalHits} {t('stats.heatmapHits')}
            </span>
          )}
        </div>
      </div>

      <div className={`mx-auto w-full ${compact ? 'max-w-[280px]' : 'max-w-[340px]'}`}>
        <svg
          viewBox="0 0 360 360"
          className="w-full h-auto select-none"
          role="img"
          aria-label={t('stats.heatmapTitle')}
          onMouseLeave={() => setActiveKey(null)}
        >
          {/* Outer surround */}
          <circle cx={CX} cy={CY} r={R_SURROUND} fill={boardPalette.surround} />

          {DARTBOARD_SEGMENT_ORDER.map((num, idx) => {
            const startDeg = idx * 18 - 9;
            const endDeg = startDeg + 18;
            const midDeg = startDeg + 9;
            const isEven = idx % 2 === 0;

            const sKey = `S${num}`;
            const tKey = `T${num}`;
            const dKey = `D${num}`;

            const sCount = counts[sKey] ?? 0;
            const tCount = counts[tKey] ?? 0;
            const dCount = counts[dKey] ?? 0;

            const sHeat = getHeatColor(normalizeHeatIntensity(sCount, maxHits), theme);
            const tHeat = getHeatColor(normalizeHeatIntensity(tCount, maxHits), theme);
            const dHeat = getHeatColor(normalizeHeatIntensity(dCount, maxHits), theme);

            const innerSinglePath = describeAnnularSector(R_BULL, R_INNER_SINGLE_OUT, startDeg, endDeg);
            const triplePath = describeAnnularSector(R_INNER_SINGLE_OUT, R_TRIPLE_OUT, startDeg, endDeg);
            const outerSinglePath = describeAnnularSector(R_TRIPLE_OUT, R_OUTER_SINGLE_OUT, startDeg, endDeg);
            const doublePath = describeAnnularSector(R_OUTER_SINGLE_OUT, R_DOUBLE_OUT, startDeg, endDeg);

            const labelPos = polarToCartesian(R_NUMBERS, midDeg);

            const baseSingle = isEven ? boardPalette.darkSingle : boardPalette.lightSingle;
            const baseRing = isEven ? boardPalette.lightRing : boardPalette.darkRing;

            return (
              <g key={num}>
                {/* Inner Single */}
                <path d={innerSinglePath} fill={baseSingle} stroke={boardPalette.wire} strokeWidth="0.8" />
                {sCount > 0 && (
                  <path
                    d={innerSinglePath}
                    fill={sHeat}
                    className="cursor-pointer transition-opacity"
                    stroke={activeKey === sKey ? '#ffffff' : 'none'}
                    strokeWidth={activeKey === sKey ? 1.8 : 0}
                    {...renderSegmentEvents(sKey)}
                  />
                )}
                {sCount === 0 && (
                  <path
                    d={innerSinglePath}
                    fill="transparent"
                    className="cursor-pointer"
                    {...renderSegmentEvents(sKey)}
                  />
                )}

                {/* Triple Ring */}
                <path d={triplePath} fill={baseRing} stroke={boardPalette.wire} strokeWidth="0.8" />
                {tCount > 0 && (
                  <path
                    d={triplePath}
                    fill={tHeat}
                    className="cursor-pointer transition-opacity"
                    stroke={activeKey === tKey ? '#ffffff' : 'none'}
                    strokeWidth={activeKey === tKey ? 1.8 : 0}
                    {...renderSegmentEvents(tKey)}
                  />
                )}
                {tCount === 0 && (
                  <path
                    d={triplePath}
                    fill="transparent"
                    className="cursor-pointer"
                    {...renderSegmentEvents(tKey)}
                  />
                )}

                {/* Outer Single */}
                <path d={outerSinglePath} fill={baseSingle} stroke={boardPalette.wire} strokeWidth="0.8" />
                {sCount > 0 && (
                  <path
                    d={outerSinglePath}
                    fill={sHeat}
                    className="cursor-pointer transition-opacity"
                    stroke={activeKey === sKey ? '#ffffff' : 'none'}
                    strokeWidth={activeKey === sKey ? 1.8 : 0}
                    {...renderSegmentEvents(sKey)}
                  />
                )}
                {sCount === 0 && (
                  <path
                    d={outerSinglePath}
                    fill="transparent"
                    className="cursor-pointer"
                    {...renderSegmentEvents(sKey)}
                  />
                )}

                {/* Double Ring */}
                <path d={doublePath} fill={baseRing} stroke={boardPalette.wire} strokeWidth="0.8" />
                {dCount > 0 && (
                  <path
                    d={doublePath}
                    fill={dHeat}
                    className="cursor-pointer transition-opacity"
                    stroke={activeKey === dKey ? '#ffffff' : 'none'}
                    strokeWidth={activeKey === dKey ? 1.8 : 0}
                    {...renderSegmentEvents(dKey)}
                  />
                )}
                {dCount === 0 && (
                  <path
                    d={doublePath}
                    fill="transparent"
                    className="cursor-pointer"
                    {...renderSegmentEvents(dKey)}
                  />
                )}

                {/* Segment Number */}
                <text
                  x={labelPos.x}
                  y={labelPos.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={boardPalette.label}
                  className="text-[11px] font-black tabular-nums pointer-events-none"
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
            fill={boardPalette.bull}
            stroke={boardPalette.wire}
            strokeWidth="0.9"
          />
          <circle
            cx={CX}
            cy={CY}
            r={R_BULL}
            fill={
              (counts.S25 ?? 0) > 0
                ? getHeatColor(normalizeHeatIntensity(counts.S25 ?? 0, maxHits), theme)
                : 'transparent'
            }
            stroke={activeKey === 'S25' ? '#ffffff' : 'none'}
            strokeWidth={activeKey === 'S25' ? 1.8 : 0}
            className="cursor-pointer"
            {...renderSegmentEvents('S25')}
          />

          {/* Double Bull (50) */}
          <circle
            cx={CX}
            cy={CY}
            r={R_DBULL}
            fill={boardPalette.dbull}
            stroke={boardPalette.wire}
            strokeWidth="0.9"
          />
          <circle
            cx={CX}
            cy={CY}
            r={R_DBULL}
            fill={
              (counts.D25 ?? 0) > 0
                ? getHeatColor(normalizeHeatIntensity(counts.D25 ?? 0, maxHits), theme)
                : 'transparent'
            }
            stroke={activeKey === 'D25' ? '#ffffff' : 'none'}
            strokeWidth={activeKey === 'D25' ? 1.8 : 0}
            className="cursor-pointer"
            {...renderSegmentEvents('D25')}
          />
        </svg>
      </div>
    </div>
  );
};

export default DartboardHeatmap;
