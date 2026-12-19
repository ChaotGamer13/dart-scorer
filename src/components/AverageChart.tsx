import React, { useState, useRef, useMemo } from 'react';

interface AverageChartProps {
  data: number[];
}

const AverageChart: React.FC<AverageChartProps> = ({ data }) => {
  const [tooltip, setTooltip] = useState<{
    leftPx: number;
    topPx: number;
    placeBelow: boolean;
    x: number;
    y: number;
    value: number;
    index: number;
  } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const width = 560;
  const height = 200;
  const padding = 38;

  const { path, points, yAxisLabels, xAxisLabels } = useMemo(() => {
    if (data.length < 2) {
      return { path: '', points: [], yAxisLabels: [], xAxisLabels: [] };
    }

    const maxValue = Math.max(...data) + 5;
    const minValue = Math.max(0, Math.min(...data) - 5);
    const yRange = Math.max(1, maxValue - minValue);

    const getX = (index: number) =>
      padding + (index * (width - padding * 2)) / (data.length - 1);
    const getY = (value: number) =>
      height - padding - ((value - minValue) * (height - padding * 2)) / yRange;

    const pathD = data
      .map((value, index) => `${index === 0 ? 'M' : 'L'} ${getX(index)},${getY(value)}`)
      .join(' ');

    const pts = data.map((value, index) => ({
      x: getX(index),
      y: getY(value),
      value,
      index,
    }));

    const yLabels = Array.from({ length: 4 }, (_, i) => {
      const value = minValue + (i * yRange) / 3;
      return { id: i, y: getY(value), value: Math.round(value) };
    });

    const xLabels = data.map((_, index) => ({
      x: getX(index),
      value: index + 1,
    }));

    return { path: pathD, points: pts, yAxisLabels: yLabels, xAxisLabels: xLabels };
  }, [data]);

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    const container = containerRef.current;
    if (!svg || !container || points.length === 0) return;
    const svgRect = svg.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    if (svgRect.width === 0 || svgRect.height === 0) return;

    const svgX = ((e.clientX - svgRect.left) / svgRect.width) * width;
    const closestPoint = points.reduce((prev, curr) =>
      Math.abs(curr.x - svgX) < Math.abs(prev.x - svgX) ? curr : prev
    );

    const leftPx = svgRect.left - containerRect.left + (closestPoint.x / width) * svgRect.width;
    const topPx = svgRect.top - containerRect.top + (closestPoint.y / height) * svgRect.height;

    setTooltip({
      ...closestPoint,
      leftPx,
      topPx,
      placeBelow: closestPoint.y < height * 0.35,
    });
  };

  return (
    <div ref={containerRef} className="relative w-full h-full flex items-center">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto max-h-full"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setTooltip(null)}
      >
        {yAxisLabels.map((label) => (
          <line
            key={`grid-${label.id}`}
            x1={padding}
            y1={label.y}
            x2={width - padding}
            y2={label.y}
            stroke="var(--border-line)"
            strokeWidth="1"
            strokeDasharray="3,3"
          />
        ))}

        {yAxisLabels.map((label) => (
          <text
            key={`label-y-${label.id}`}
            x={padding - 8}
            y={label.y + 4}
            textAnchor="end"
            fill="var(--text-ink-muted)"
            className="text-[11px] tabular-nums"
          >
            {label.value}
          </text>
        ))}

        {xAxisLabels.map((label) => (
          <text
            key={`label-x-${label.value}`}
            x={label.x}
            y={height - padding + 16}
            textAnchor="middle"
            fill="var(--text-ink-muted)"
            className="text-[11px] tabular-nums"
          >
            {label.value}
          </text>
        ))}

        <path d={path} className="stroke-accent" fill="none" strokeWidth="2.2" />

        {points.map((point) => (
          <circle key={point.index} cx={point.x} cy={point.y} r="3.2" className="fill-accent" />
        ))}

        {tooltip && (
          <>
            <line
              x1={tooltip.x}
              y1={padding}
              x2={tooltip.x}
              y2={height - padding}
              stroke="var(--border-line-strong)"
              strokeWidth="1"
            />
            <circle
              cx={tooltip.x}
              cy={tooltip.y}
              r="5"
              className="fill-accent"
              stroke="var(--bg-canvas)"
              strokeWidth="2"
            />
          </>
        )}
      </svg>

      {tooltip && (
        <div
          className="absolute text-center px-2.5 py-1 bg-canvas border border-line-strong text-ink text-xs rounded pointer-events-none tabular-nums shadow-sm"
          style={{
            left: `${tooltip.leftPx}px`,
            top: `${tooltip.topPx}px`,
            transform: tooltip.placeBelow
              ? 'translate(-50%, 16%)'
              : 'translate(-50%, -118%)',
          }}
        >
          <span className="text-ink-muted">Match {tooltip.index + 1}</span>
          <br />
          <span className="font-black text-sm text-accent">{tooltip.value.toFixed(2)}</span>
        </div>
      )}
    </div>
  );
};

export default AverageChart;
