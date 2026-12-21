import { MatchCardData, MatchCardStatKey } from './matchCard';

export interface MatchCardLabels {
  winnerBadge: string;
  brandSubtitle: string;
  statLabels: Record<MatchCardStatKey, string>;
  legs: string;
  sets: string;
}

const FONT_STACK =
  "'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif";

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return { r: 31, g: 138, b: 76 };
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255,
  };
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

function drawCrownIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string
): void {
  const halfW = size * 0.56;
  const h = size * 0.7;
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx - halfW, cy + h * 0.45);
  ctx.lineTo(cx - halfW * 1.05, cy - h * 0.25);
  ctx.lineTo(cx - halfW * 0.4, cy + h * 0.05);
  ctx.lineTo(cx, cy - h * 0.52);
  ctx.lineTo(cx + halfW * 0.4, cy + h * 0.05);
  ctx.lineTo(cx + halfW * 1.05, cy - h * 0.25);
  ctx.lineTo(cx + halfW, cy + h * 0.45);
  ctx.closePath();
  ctx.fill();

  ctx.fillRect(cx - halfW, cy + h * 0.52, halfW * 2, size * 0.12);
  ctx.restore();
}

function drawBrandTarget(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  accent: string
): void {
  ctx.save();
  ctx.lineWidth = 3;
  ctx.strokeStyle = accent;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.strokeStyle = '#f4f1ea';
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.58, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#c83232';
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed.trimEnd()}…`;
}

export function renderMatchCardToCanvas(
  data: MatchCardData,
  labels: MatchCardLabels
): HTMLCanvasElement {
  const width = 1200;
  const participantCount = Math.max(1, data.participants.length);
  const baseHeight = 675;
  const extraHeight = participantCount > 2 ? (participantCount - 2) * 76 : 0;
  const height = baseHeight + extraHeight;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is not available.');
  }

  const accent = data.accentColor;

  // 1. Dark broadcast background gradient
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#07090e');
  bg.addColorStop(0.55, '#0d111a');
  bg.addColorStop(1, '#111622');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle broadcast accent glow top-left & bottom-right
  const glowLeft = ctx.createRadialGradient(160, 120, 20, 160, 120, 520);
  glowLeft.addColorStop(0, rgba(accent, 0.22));
  glowLeft.addColorStop(1, rgba(accent, 0));
  ctx.fillStyle = glowLeft;
  ctx.fillRect(0, 0, width, height);

  const glowRight = ctx.createRadialGradient(width - 140, height - 120, 20, width - 140, height - 120, 460);
  glowRight.addColorStop(0, rgba(accent, 0.14));
  glowRight.addColorStop(1, rgba(accent, 0));
  ctx.fillStyle = glowRight;
  ctx.fillRect(0, 0, width, height);

  // Subtle geometric dartboard ring watermark on the right
  ctx.save();
  ctx.translate(width - 120, 210);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
  ctx.lineWidth = 2;
  for (const r of [90, 150, 215, 265]) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 10; i++) {
    const angle = (i * Math.PI) / 5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * 90, Math.sin(angle) * 90);
    ctx.lineTo(Math.cos(angle) * 265, Math.sin(angle) * 265);
    ctx.stroke();
  }
  ctx.restore();

  // Top broadcast accent strip
  const stripGrad = ctx.createLinearGradient(0, 0, width, 0);
  stripGrad.addColorStop(0, accent);
  stripGrad.addColorStop(0.65, rgba(accent, 0.7));
  stripGrad.addColorStop(1, 'rgba(255, 255, 255, 0.15)');
  ctx.fillStyle = stripGrad;
  ctx.fillRect(0, 0, width, 8);

  const padX = 64;

  // 2. Header Row: Branding & Mode/Date
  drawBrandTarget(ctx, padX + 20, 58, 18, accent);

  ctx.fillStyle = '#f4f1ea';
  ctx.font = `900 22px ${FONT_STACK}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('DART SCORER PRO', padX + 52, 52);

  ctx.fillStyle = rgba(accent, 0.95);
  ctx.font = `700 12px ${FONT_STACK}`;
  ctx.fillText(labels.brandSubtitle.toUpperCase(), padX + 52, 73);

  // Mode pill + date on right
  ctx.font = `700 15px ${FONT_STACK}`;
  const modeText = data.modeLabel.toUpperCase();
  const modeW = Math.min(360, ctx.measureText(modeText).width + 36);
  drawRoundedRect(ctx, width - padX - modeW, 38, modeW, 36, 8);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fill();
  ctx.strokeStyle = rgba(accent, 0.55);
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#f4f1ea';
  ctx.textAlign = 'center';
  ctx.fillText(fitText(ctx, modeText, modeW - 20), width - padX - modeW / 2, 57);

  ctx.fillStyle = '#a1a1aa';
  ctx.font = `600 13px ${FONT_STACK}`;
  ctx.textAlign = 'right';
  ctx.fillText(data.dateLabel, width - padX, 92);

  // 3. Hero Winner Banner
  const heroY = 122;
  const heroH = 166;
  drawRoundedRect(ctx, padX, heroY, width - padX * 2, heroH, 16);
  const heroGrad = ctx.createLinearGradient(padX, heroY, width - padX, heroY + heroH);
  heroGrad.addColorStop(0, 'rgba(21, 24, 33, 0.92)');
  heroGrad.addColorStop(1, 'rgba(27, 32, 43, 0.85)');
  ctx.fillStyle = heroGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Left accent bar inside hero banner
  drawRoundedRect(ctx, padX, heroY, 8, heroH, 4);
  ctx.fillStyle = accent;
  ctx.fill();

  // Crown + Winner eyebrow badge
  drawCrownIcon(ctx, padX + 52, heroY + 46, 26, '#e5b84b');
  ctx.fillStyle = '#e5b84b';
  ctx.font = `800 14px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.fillText(labels.winnerBadge.toUpperCase(), padX + 78, heroY + 49);

  // Winner Name
  ctx.fillStyle = '#f4f1ea';
  ctx.font = `900 54px ${FONT_STACK}`;
  ctx.fillText(fitText(ctx, data.winnerName, 620), padX + 38, heroY + 108);

  // Scoreline block on the right
  const scoreBoxW = 290;
  const scoreBoxX = width - padX - scoreBoxW - 24;
  drawRoundedRect(ctx, scoreBoxX, heroY + 24, scoreBoxW, heroH - 48, 12);
  ctx.fillStyle = rgba(accent, 0.14);
  ctx.fill();
  ctx.strokeStyle = rgba(accent, 0.45);
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4f1ea';
  ctx.font = `900 58px ${FONT_STACK}`;
  const mainScoreY = data.scorelineSub ? heroY + 72 : heroY + heroH / 2 + 2;
  ctx.fillText(fitText(ctx, data.scoreline, scoreBoxW - 24), scoreBoxX + scoreBoxW / 2, mainScoreY);

  if (data.scorelineSub) {
    ctx.fillStyle = '#d4d4d8';
    ctx.font = `700 18px ${FONT_STACK}`;
    ctx.fillText(
      `${labels.legs}: ${data.scorelineSub}`,
      scoreBoxX + scoreBoxW / 2,
      heroY + 118
    );
  }

  // 4. Participants Comparison Table
  const tableY = heroY + heroH + 30;
  const tableW = width - padX * 2;
  const headerH = 44;
  const rowH = 68;
  const tableH = headerH + data.participants.length * rowH;

  drawRoundedRect(ctx, padX, tableY, tableW, tableH, 14);
  ctx.fillStyle = 'rgba(21, 24, 33, 0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Determine stat columns from first participant
  const statColumns = data.participants[0]?.stats ?? [];
  const nameColW = 300;
  const primaryColW = 130;
  const statsAreaW = tableW - nameColW - primaryColW - 32;
  const statColW = statColumns.length > 0 ? statsAreaW / statColumns.length : statsAreaW;

  // Table header background
  ctx.save();
  drawRoundedRect(ctx, padX, tableY, tableW, headerH, 12);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, tableY + headerH);
  ctx.lineTo(padX + tableW, tableY + headerH);
  ctx.stroke();

  ctx.fillStyle = '#a1a1aa';
  ctx.font = `700 13px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.fillText('PLAYER', padX + 26, tableY + headerH / 2 + 1);

  ctx.textAlign = 'right';
  const primaryHeader =
    data.kind === 'x01' ? labels.legs.toUpperCase() : labels.statLabels.score.toUpperCase();
  ctx.fillText(primaryHeader, padX + nameColW + primaryColW - 12, tableY + headerH / 2 + 1);

  statColumns.forEach((col, i) => {
    const colRight = padX + nameColW + primaryColW + (i + 1) * statColW;
    ctx.fillText(labels.statLabels[col.key].toUpperCase(), colRight, tableY + headerH / 2 + 1);
  });

  // Rows
  data.participants.forEach((p, idx) => {
    const ry = tableY + headerH + idx * rowH;

    if (p.isWinner) {
      ctx.fillStyle = rgba(accent, 0.12);
      ctx.fillRect(padX + 2, ry + 1, tableW - 4, rowH - 2);

      ctx.fillStyle = accent;
      ctx.fillRect(padX + 2, ry + 8, 5, rowH - 16);
    }

    if (idx < data.participants.length - 1) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padX + 16, ry + rowH);
      ctx.lineTo(padX + tableW - 16, ry + rowH);
      ctx.stroke();
    }

    // Rank + Name
    ctx.textAlign = 'left';
    ctx.fillStyle = p.isWinner ? '#e5b84b' : '#a1a1aa';
    ctx.font = `800 18px ${FONT_STACK}`;
    ctx.fillText(`${idx + 1}.`, padX + 24, ry + rowH / 2 + 1);

    ctx.fillStyle = '#f4f1ea';
    ctx.font = `800 22px ${FONT_STACK}`;
    const showHcBadge = Boolean(data.isHandicap && typeof p.startingScore === 'number');
    const showTeamBadge = Boolean(data.isTeamMode && p.teamName);
    const badgeReserveW = (showHcBadge ? 56 : 0) + (showTeamBadge ? 74 : 0);
    const fittedName = fitText(ctx, p.name, nameColW - 72 - badgeReserveW);
    ctx.fillText(fittedName, padX + 58, ry + rowH / 2 + 1);

    let nextBadgeX = padX + 58 + ctx.measureText(fittedName).width + 10;
    if (showTeamBadge && p.teamName) {
      const label = fitText(ctx, p.teamName, 58);
      ctx.font = `800 11px ${FONT_STACK}`;
      const tw = Math.max(44, ctx.measureText(label).width + 14);
      drawRoundedRect(ctx, nextBadgeX, ry + rowH / 2 - 11, tw, 22, 6);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#e4e4e7';
      ctx.textAlign = 'center';
      ctx.fillText(label, nextBadgeX + tw / 2, ry + rowH / 2 + 1);
      nextBadgeX += tw + 8;
    }

    if (showHcBadge && typeof p.startingScore === 'number') {
      drawRoundedRect(ctx, nextBadgeX, ry + rowH / 2 - 11, 48, 22, 6);
      ctx.fillStyle = rgba(accent, 0.22);
      ctx.fill();
      ctx.strokeStyle = rgba(accent, 0.7);
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#f4f1ea';
      ctx.font = `800 12px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.fillText(String(p.startingScore), nextBadgeX + 24, ry + rowH / 2 + 1);
    }

    // Primary score
    ctx.textAlign = 'right';
    ctx.fillStyle = p.isWinner ? '#f4f1ea' : '#d4d4d8';
    ctx.font = `900 22px ${FONT_STACK}`;
    ctx.fillText(
      fitText(ctx, p.primaryScore, primaryColW - 12),
      padX + nameColW + primaryColW - 12,
      ry + rowH / 2 + 1
    );

    // Stats
    statColumns.forEach((col, i) => {
      const value = p.stats[i]?.value ?? '—';
      const colRight = padX + nameColW + primaryColW + (i + 1) * statColW;
      ctx.fillStyle = col.key === 'avg' || col.key === 'mpr' ? accent : '#e4e4e7';
      ctx.font =
        col.key === 'avg' || col.key === 'mpr'
          ? `900 22px ${FONT_STACK}`
          : `700 20px ${FONT_STACK}`;
      ctx.fillText(fitText(ctx, value, statColW - 10), colRight, ry + rowH / 2 + 1);
    });
  });

  // 5. Footer
  const footerY = height - 42;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, footerY - 22);
  ctx.lineTo(width - padX, footerY - 22);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#71717a';
  ctx.font = `600 13px ${FONT_STACK}`;
  ctx.fillText('DART SCORER PRO  •  OFFLINE MATCH CARD', padX, footerY);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#a1a1aa';
  ctx.font = `600 13px ${FONT_STACK}`;
  ctx.fillText(data.modeLabel, width - padX, footerY);

  return canvas;
}

export async function renderMatchCardToPngBlob(
  data: MatchCardData,
  labels: MatchCardLabels
): Promise<Blob> {
  const canvas = renderMatchCardToCanvas(data, labels);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('Failed to encode match card PNG.'));
      }
    }, 'image/png');
  });
}

export async function copyMatchCardToClipboard(
  blob: Blob
): Promise<{ ok: boolean; reason?: 'unsupported' | 'failed' }> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard ||
    typeof navigator.clipboard.write !== 'function' ||
    typeof ClipboardItem === 'undefined'
  ) {
    return { ok: false, reason: 'unsupported' };
  }

  try {
    const item = new ClipboardItem({ 'image/png': blob });
    await navigator.clipboard.write([item]);
    return { ok: true };
  } catch (error) {
    console.error('Failed to copy match card to clipboard', error);
    return { ok: false, reason: 'failed' };
  }
}
