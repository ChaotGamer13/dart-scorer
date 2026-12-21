import { LeagueCardData, TournamentCardData, TournamentCardMatch } from './competitionCard';
import { sanitizeAccentColor } from './matchCard';

export interface CompetitionCardLabels {
  statusLive: string;
  statusFinal: string;
  roundLabels: Record<string, string>;
  thirdPlace: string;
  place1: string;
  place2: string;
  place3: string;
  firstLeg: string;
  doubleRound: string;
  rank: string;
  player: string;
  played: string;
  wins: string;
  losses: string;
  sets: string;
  legs: string;
  diff: string;
  points: string;
  leader: string;
  bestAvg: string;
  bestMpr: string;
  matches: string;
}

const WIDTH = 1600;
const HEIGHT = 900;
const FONT_STACK =
  "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif";

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return { r: 31, g: 138, b: 76 };
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed.trimEnd()}…`;
}

function drawBroadcastBackdrop(ctx: CanvasRenderingContext2D, accent: string): void {
  const bg = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  bg.addColorStop(0, '#07090e');
  bg.addColorStop(0.55, '#0d111a');
  bg.addColorStop(1, '#121826');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const glowLeft = ctx.createRadialGradient(200, 140, 20, 200, 140, 620);
  glowLeft.addColorStop(0, rgba(accent, 0.22));
  glowLeft.addColorStop(1, rgba(accent, 0));
  ctx.fillStyle = glowLeft;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const glowRight = ctx.createRadialGradient(WIDTH - 160, HEIGHT - 120, 20, WIDTH - 160, HEIGHT - 120, 520);
  glowRight.addColorStop(0, rgba(accent, 0.14));
  glowRight.addColorStop(1, rgba(accent, 0));
  ctx.fillStyle = glowRight;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Top accent strip
  const strip = ctx.createLinearGradient(0, 0, WIDTH, 0);
  strip.addColorStop(0, accent);
  strip.addColorStop(0.7, rgba(accent, 0.7));
  strip.addColorStop(1, 'rgba(255, 255, 255, 0.15)');
  ctx.fillStyle = strip;
  ctx.fillRect(0, 0, WIDTH, 8);
}

function drawHeader(
  ctx: CanvasRenderingContext2D,
  title: string,
  subtitle: string,
  dateLabel: string,
  statusLabel: string,
  isFinal: boolean,
  accent: string
): void {
  const padX = 56;

  // Target logo
  ctx.save();
  ctx.lineWidth = 3;
  ctx.strokeStyle = accent;
  ctx.beginPath();
  ctx.arc(padX + 20, 58, 18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#f4f1ea';
  ctx.beginPath();
  ctx.arc(padX + 20, 58, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#c83232';
  ctx.beginPath();
  ctx.arc(padX + 20, 58, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = accent;
  ctx.font = `800 13px ${FONT_STACK}`;
  ctx.fillText('DART SCORER PRO', padX + 52, 46);

  ctx.fillStyle = '#f4f1ea';
  ctx.font = `900 32px ${FONT_STACK}`;
  ctx.fillText(fitText(ctx, title, 980), padX + 52, 76);

  // Status pill on right
  ctx.font = `900 14px ${FONT_STACK}`;
  const pillText = statusLabel.toUpperCase();
  const pillW = Math.max(130, ctx.measureText(pillText).width + 36);
  drawRoundedRect(ctx, WIDTH - padX - pillW, 38, pillW, 34, 8);
  ctx.fillStyle = isFinal ? 'rgba(31, 138, 76, 0.22)' : rgba(accent, 0.22);
  ctx.fill();
  ctx.strokeStyle = isFinal ? '#1f8a4c' : accent;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = isFinal ? '#4ade80' : '#f4f1ea';
  ctx.textAlign = 'center';
  ctx.fillText(pillText, WIDTH - padX - pillW / 2, 56);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#a1a1aa';
  ctx.font = `600 14px ${FONT_STACK}`;
  ctx.fillText(`${subtitle}  •  ${dateLabel}`, WIDTH - padX, 88);

  // Divider
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, 112);
  ctx.lineTo(WIDTH - padX, 112);
  ctx.stroke();
}

function drawFooter(ctx: CanvasRenderingContext2D, rightText: string): void {
  const padX = 56;
  const y = HEIGHT - 34;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, y - 22);
  ctx.lineTo(WIDTH - padX, y - 22);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#71717a';
  ctx.font = `700 13px ${FONT_STACK}`;
  ctx.fillText('DART SCORER PRO  •  OFFLINE BROADCAST EXPORT', padX, y);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#a1a1aa';
  ctx.font = `700 13px ${FONT_STACK}`;
  ctx.fillText(rightText, WIDTH - padX, y);
}

function drawBracketMatchCard(
  ctx: CanvasRenderingContext2D,
  match: TournamentCardMatch,
  x: number,
  y: number,
  w: number,
  h: number,
  accent: string
): void {
  drawRoundedRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = match.isBye ? 'rgba(21, 24, 33, 0.5)' : 'rgba(21, 24, 33, 0.92)';
  ctx.fill();
  ctx.strokeStyle =
    match.p1Won || match.p2Won ? rgba(accent, 0.65) : 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const halfH = h / 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 8, y + halfH);
  ctx.lineTo(x + w - 8, y + halfH);
  ctx.stroke();

  const drawRow = (
    name: string,
    seed: number | undefined,
    won: boolean,
    rowY: number,
    score?: string
  ) => {
    if (won) {
      ctx.fillStyle = 'rgba(31, 138, 76, 0.22)';
      ctx.fillRect(x + 2, rowY + 2, w - 4, halfH - 4);
    }

    let textX = x + 12;
    const fontSize = h < 54 ? 12 : h < 68 ? 14 : 16;
    if (seed) {
      ctx.fillStyle = '#a1a1aa';
      ctx.font = `800 ${Math.max(10, fontSize - 3)}px ${FONT_STACK}`;
      ctx.textAlign = 'left';
      ctx.fillText(`#${seed}`, textX, rowY + halfH / 2 + 1);
      textX += 26;
    }

    const scoreReserve = won && score ? 56 : 10;
    ctx.fillStyle = won ? '#4ade80' : '#f4f1ea';
    ctx.font = `${won ? 800 : 700} ${fontSize}px ${FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.fillText(fitText(ctx, name, w - (textX - x) - scoreReserve), textX, rowY + halfH / 2 + 1);

    if (won && score) {
      ctx.fillStyle = '#4ade80';
      ctx.font = `900 ${Math.max(11, fontSize - 2)}px ${FONT_STACK}`;
      ctx.textAlign = 'right';
      ctx.fillText(score, x + w - 10, rowY + halfH / 2 + 1);
    }
  };

  drawRow(match.player1Name, match.player1Seed, match.p1Won, y, match.scoreLabel);
  drawRow(match.player2Name, match.player2Seed, match.p2Won, y + halfH, match.scoreLabel);
}

export function renderTournamentCardToCanvas(
  data: TournamentCardData,
  labels: CompetitionCardLabels,
  accentColor?: string
): HTMLCanvasElement {
  const accent = sanitizeAccentColor(accentColor);
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is not available.');

  drawBroadcastBackdrop(ctx, accent);
  drawHeader(
    ctx,
    data.title,
    `${data.disciplineLabel} · ${data.formatLabel}`,
    data.dateLabel,
    data.status === 'final' ? labels.statusFinal : labels.statusLive,
    data.status === 'final',
    accent
  );

  const padX = 56;
  let contentTop = 132;

  // Optional Podium strip when champion exists
  if (data.podium.first) {
    const podiumH = 88;
    const cols = data.hasThirdPlace ? 3 : 2;
    const gap = 18;
    const cardW = (WIDTH - padX * 2 - gap * (cols - 1)) / cols;
    const items = [
      { label: labels.place1, name: data.podium.first ?? '—', color: '#e5b84b' },
      { label: labels.place2, name: data.podium.second ?? '—', color: '#cbd5e1' },
      ...(data.hasThirdPlace
        ? [{ label: labels.place3, name: data.podium.third ?? '—', color: '#cd7f32' }]
        : []),
    ];

    items.forEach((item, idx) => {
      const cx = padX + idx * (cardW + gap);
      drawRoundedRect(ctx, cx, contentTop, cardW, podiumH, 12);
      ctx.fillStyle = 'rgba(21, 24, 33, 0.92)';
      ctx.fill();
      ctx.strokeStyle = item.color;
      ctx.lineWidth = idx === 0 ? 2.5 : 1.5;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = item.color;
      ctx.font = `900 12px ${FONT_STACK}`;
      ctx.fillText(item.label.toUpperCase(), cx + cardW / 2, contentTop + 26);

      ctx.fillStyle = '#f4f1ea';
      ctx.font = `900 26px ${FONT_STACK}`;
      ctx.fillText(fitText(ctx, item.name, cardW - 28), cx + cardW / 2, contentTop + 58);
    });

    contentTop += podiumH + 24;
  }

  // Bracket Area
  const bracketBottom = HEIGHT - 70;
  const bracketH = bracketBottom - contentTop;
  const roundCount = data.rounds.length;
  const colGap = roundCount >= 4 ? 26 : 38;
  const colW = (WIDTH - padX * 2 - colGap * (roundCount - 1)) / roundCount;

  data.rounds.forEach((round, rIdx) => {
    const colX = padX + rIdx * (colW + colGap);
    const label = (labels.roundLabels[round.roundLabelKey] ?? round.roundLabelKey).toUpperCase();

    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.font = `900 14px ${FONT_STACK}`;
    ctx.fillText(label, colX + colW / 2, contentTop + 12);

    const matchesAreaTop = contentTop + 32;
    const matchesAreaH = bracketH - 32;
    const mCount = round.matches.length;
    const slotH = matchesAreaH / mCount;
    const matchH = Math.min(82, Math.max(46, slotH - 12));

    round.matches.forEach((m, mIdx) => {
      const my = matchesAreaTop + mIdx * slotH + (slotH - matchH) / 2;
      drawBracketMatchCard(ctx, m, colX, my, colW, matchH, accent);
    });

    // 3rd Place Match inside Final column
    if (rIdx === roundCount - 1 && data.thirdPlaceMatch) {
      const tpH = 74;
      const tpY = bracketBottom - tpH - 8;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#a1a1aa';
      ctx.font = `900 12px ${FONT_STACK}`;
      ctx.fillText(labels.thirdPlace.toUpperCase(), colX + colW / 2, tpY - 14);
      drawBracketMatchCard(ctx, data.thirdPlaceMatch, colX, tpY, colW, tpH, accent);
    }
  });

  drawFooter(ctx, `${data.bracketSize} ${data.teamMode ? '2v2 Teams' : 'Players'}  •  ${data.formatLabel}`);
  return canvas;
}

export function renderLeagueCardToCanvas(
  data: LeagueCardData,
  labels: CompetitionCardLabels,
  accentColor?: string
): HTMLCanvasElement {
  const accent = sanitizeAccentColor(accentColor);
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is not available.');

  drawBroadcastBackdrop(ctx, accent);
  const modeStr = data.modeLabel === 'doubleRound' ? labels.doubleRound : labels.firstLeg;
  drawHeader(
    ctx,
    data.title,
    `${data.disciplineLabel} · ${modeStr}`,
    data.dateLabel,
    data.status === 'final' ? labels.statusFinal : labels.statusLive,
    data.status === 'final',
    accent
  );

  const padX = 56;
  const highlightY = 132;
  const highlightH = 82;
  const hGap = 18;
  const hW = (WIDTH - padX * 2 - hGap * 2) / 3;

  const highlights = [
    {
      label: labels.leader,
      value: data.highlights.leaderName
        ? `${data.highlights.leaderName} (${data.highlights.leaderPoints} ${labels.points})`
        : '—',
      color: '#e5b84b',
    },
    {
      label: data.isCricket ? labels.bestMpr : labels.bestAvg,
      value:
        data.highlights.bestAvgName && data.highlights.bestAvgValue > 0
          ? `${data.highlights.bestAvgName} (${data.highlights.bestAvgValue.toFixed(1)})`
          : '—',
      color: accent,
    },
    {
      label: labels.matches,
      value: `${data.completedMatches} / ${data.totalMatches}`,
      color: '#f4f1ea',
    },
  ];

  highlights.forEach((h, idx) => {
    const hx = padX + idx * (hW + hGap);
    drawRoundedRect(ctx, hx, highlightY, hW, highlightH, 12);
    ctx.fillStyle = 'rgba(21, 24, 33, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#a1a1aa';
    ctx.font = `800 12px ${FONT_STACK}`;
    ctx.fillText(h.label.toUpperCase(), hx + 22, highlightY + 26);

    ctx.fillStyle = h.color;
    ctx.font = `900 24px ${FONT_STACK}`;
    ctx.fillText(fitText(ctx, h.value, hW - 44), hx + 22, highlightY + 56);
  });

  // Standings Table (1 or 2 columns)
  const tableTop = highlightY + highlightH + 26;
  const tableBottom = HEIGHT - 70;
  const tableAreaH = tableBottom - tableTop;

  const drawStandingsTable = (
    rows: typeof data.standings,
    x: number,
    w: number,
    compact: boolean
  ) => {
    drawRoundedRect(ctx, x, tableTop, w, tableAreaH, 14);
    ctx.fillStyle = 'rgba(21, 24, 33, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const headerH = 44;
    const rowH = Math.min(54, (tableAreaH - headerH) / Math.max(1, rows.length));

    // Column positions relative to x
    const colRank = x + 22;
    const colName = x + 64;
    const colPts = x + w - 26;
    const colDiff = colPts - (compact ? 64 : 88);
    const colLegs = colDiff - (compact ? 78 : 104);
    const colL = colLegs - (compact ? 52 : 68);
    const colW = colL - (compact ? 42 : 56);
    const colP = colW - (compact ? 44 : 58);
    const nameMaxW = colP - colName - 24;

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 12, tableTop + headerH);
    ctx.lineTo(x + w - 12, tableTop + headerH);
    ctx.stroke();

    ctx.fillStyle = '#a1a1aa';
    ctx.font = `800 12px ${FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.fillText(labels.rank.toUpperCase(), colRank, tableTop + headerH / 2 + 1);
    ctx.fillText(labels.player.toUpperCase(), colName, tableTop + headerH / 2 + 1);

    ctx.textAlign = 'center';
    ctx.fillText(labels.played.toUpperCase(), colP, tableTop + headerH / 2 + 1);
    ctx.fillText(labels.wins.toUpperCase(), colW, tableTop + headerH / 2 + 1);
    ctx.fillText(labels.losses.toUpperCase(), colL, tableTop + headerH / 2 + 1);
    ctx.fillText(labels.legs.toUpperCase(), colLegs, tableTop + headerH / 2 + 1);
    ctx.fillText(labels.diff.toUpperCase(), colDiff, tableTop + headerH / 2 + 1);
    ctx.textAlign = 'right';
    ctx.fillText(labels.points.toUpperCase(), colPts, tableTop + headerH / 2 + 1);

    rows.forEach((row, idx) => {
      const ry = tableTop + headerH + idx * rowH;
      if (row.rank === 1) {
        ctx.fillStyle = 'rgba(229, 184, 75, 0.12)';
        ctx.fillRect(x + 2, ry + 1, w - 4, rowH - 2);
      }

      if (idx < rows.length - 1) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 16, ry + rowH);
        ctx.lineTo(x + w - 16, ry + rowH);
        ctx.stroke();
      }

      const fontSz = compact ? 16 : 20;
      const midY = ry + rowH / 2 + 1;

      ctx.textAlign = 'left';
      ctx.fillStyle = row.rank === 1 ? '#e5b84b' : '#a1a1aa';
      ctx.font = `900 ${fontSz}px ${FONT_STACK}`;
      ctx.fillText(String(row.rank), colRank, midY);

      ctx.fillStyle = '#f4f1ea';
      ctx.font = `800 ${fontSz}px ${FONT_STACK}`;
      ctx.fillText(fitText(ctx, row.player.name, nameMaxW), colName, midY);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#a1a1aa';
      ctx.font = `700 ${fontSz - 1}px ${FONT_STACK}`;
      ctx.fillText(String(row.played), colP, midY);

      ctx.fillStyle = '#4ade80';
      ctx.fillText(String(row.wins), colW, midY);

      ctx.fillStyle = '#a1a1aa';
      ctx.fillText(String(row.losses), colL, midY);

      ctx.fillStyle = '#f4f1ea';
      ctx.fillText(`${row.legsWon}:${row.legsLost}`, colLegs, midY);

      ctx.fillStyle =
        row.legDiff > 0 ? '#4ade80' : row.legDiff < 0 ? '#f87171' : '#a1a1aa';
      ctx.fillText(row.legDiff > 0 ? `+${row.legDiff}` : String(row.legDiff), colDiff, midY);

      ctx.textAlign = 'right';
      ctx.fillStyle = accent;
      ctx.font = `900 ${fontSz + 2}px ${FONT_STACK}`;
      ctx.fillText(String(row.points), colPts, midY);
    });
  };

  if (data.useTwoColumns) {
    const colGap = 24;
    const halfW = (WIDTH - padX * 2 - colGap) / 2;
    const split = Math.ceil(data.standings.length / 2);
    drawStandingsTable(data.standings.slice(0, split), padX, halfW, true);
    drawStandingsTable(data.standings.slice(split), padX + halfW + colGap, halfW, true);
  } else {
    drawStandingsTable(data.standings, padX, WIDTH - padX * 2, false);
  }

  drawFooter(ctx, `${data.standings.length} Players  •  ${data.formatLabel}  •  ${modeStr}`);
  return canvas;
}

export async function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode PNG.'));
    }, 'image/png');
  });
}
