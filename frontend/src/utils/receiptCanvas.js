import { format } from 'date-fns';
import QRCode from 'qrcode';

const PORTFOLIO_QR = QRCode.create('https://azanasghar.me', { errorCorrectionLevel: 'M' });

let cachedLogoPromise = null;

/**
 * Preload and cache the receipt logo image so PNG generation has zero network wait.
 */
export function preloadReceiptLogo() {
  if (!cachedLogoPromise) {
    cachedLogoPromise = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = '/receipt-logo.png';
    });
  }
  return cachedLogoPromise;
}

const FONT_SANS = "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
const FONT_SERIF = "Georgia, 'Times New Roman', serif";

/**
 * Wrap text into lines that fit within maxWidth on the given 2D canvas context.
 */
function wrapText(ctx, text, maxWidth) {
  const str = String(text ?? '');
  if (!str) return [''];
  const words = str.split(/\s+/);
  const lines = [];
  let currentLine = '';

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    if (ctx.measureText(testLine).width <= maxWidth) {
      currentLine = testLine;
    } else {
      if (currentLine) lines.push(currentLine);
      // Break overly long single words if needed
      if (ctx.measureText(word).width > maxWidth) {
        let chunk = '';
        for (const ch of word) {
          if (ctx.measureText(chunk + ch).width <= maxWidth) {
            chunk += ch;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        currentLine = chunk;
      } else {
        currentLine = word;
      }
    }
  }
  if (currentLine) lines.push(currentLine);
  return lines.length ? lines : [''];
}

function drawRoundedRect(ctx, x, y, w, h, r) {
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

function drawGoldDiamondDivider(ctx, y, cardWidth, padX) {
  const centerX = cardWidth / 2;
  const lineStart = padX + 4;
  const lineEnd = cardWidth - padX - 4;
  const gap = 12;

  // Left fading gold line
  const leftGrad = ctx.createLinearGradient(lineStart, y, centerX - gap, y);
  leftGrad.addColorStop(0, 'rgba(212, 175, 55, 0.05)');
  leftGrad.addColorStop(0.5, 'rgba(212, 175, 55, 0.45)');
  leftGrad.addColorStop(1, 'rgba(212, 175, 55, 0.75)');
  ctx.strokeStyle = leftGrad;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(lineStart, y);
  ctx.lineTo(centerX - gap, y);
  ctx.stroke();

  // Right fading gold line
  const rightGrad = ctx.createLinearGradient(centerX + gap, y, lineEnd, y);
  rightGrad.addColorStop(0, 'rgba(212, 175, 55, 0.75)');
  rightGrad.addColorStop(0.5, 'rgba(212, 175, 55, 0.45)');
  rightGrad.addColorStop(1, 'rgba(212, 175, 55, 0.05)');
  ctx.strokeStyle = rightGrad;
  ctx.beginPath();
  ctx.moveTo(centerX + gap, y);
  ctx.lineTo(lineEnd, y);
  ctx.stroke();

  // Center gold diamond
  const d = 4;
  ctx.save();
  ctx.translate(centerX, y);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#d4af37';
  ctx.fillRect(-d / 2, -d / 2, d, d);
  ctx.restore();
}

function drawSpacedText(ctx, text, x, y, letterSpacing, align = 'left') {
  const chars = [...text];
  let totalWidth = 0;
  for (let i = 0; i < chars.length; i++) {
    totalWidth += ctx.measureText(chars[i]).width;
    if (i < chars.length - 1) totalWidth += letterSpacing;
  }

  let cursorX = x;
  if (align === 'center') cursorX = x - totalWidth / 2;
  else if (align === 'right') cursorX = x - totalWidth;

  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cursorX, y);
    cursorX += ctx.measureText(chars[i]).width + letterSpacing;
  }
  ctx.textAlign = prevAlign;
}

/**
 * Render the luxury Dark & Gold digital receipt directly onto an HTML5 Canvas
 * at 2x Retina resolution and return a PNG Blob in ~15-40ms.
 */
export async function renderReceiptPngBlob({
  data,
  isSale,
  invoiceNumber,
  partyName,
  partyPhone,
  partyAddress,
}) {
  const logoImg = await preloadReceiptLogo();

  const W = 380;
  const SCALE = 2;
  const PAD_X = 26;
  const INNER_W = W - PAD_X * 2;

  // Offscreen measurement context
  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');

  // Build metadata rows
  const metaRows = [
    { label: 'Invoice #', value: invoiceNumber || '' },
    { label: 'Date', value: format(new Date(data.date), 'dd/MM/yyyy') },
    { label: 'Time', value: format(new Date(data.date), 'hh:mm a') },
  ];
  if (isSale && data.category) {
    metaRows.push({ label: 'Category', value: data.category });
  }
  if (partyName) {
    metaRows.push({ label: isSale ? 'Customer' : 'Supplier', value: partyName });
    if (partyPhone) metaRows.push({ label: 'Phone', value: partyPhone });
    if (partyAddress) metaRows.push({ label: 'Address', value: partyAddress });
  }

  const META_LABEL_W = 96;
  const META_VALUE_MAX_W = INNER_W - META_LABEL_W;
  mCtx.font = `600 12.5px ${FONT_SANS}`;
  const preparedMeta = metaRows.map((row) => ({
    label: row.label,
    lines: wrapText(mCtx, row.value, META_VALUE_MAX_W),
  }));

  // Prepare items
  const COL_ITEM_W = Math.floor(INNER_W * 0.44);
  const COL_RATE_X = PAD_X + Math.floor(INNER_W * 0.56);
  const COL_QTY_X = PAD_X + Math.floor(INNER_W * 0.72);
  const COL_AMT_X = W - PAD_X;

  mCtx.font = `600 12.5px ${FONT_SANS}`;
  const preparedItems = (data.items || []).map((item) => {
    const price = isSale ? item.price : item.cost;
    const total = (price || 0) * item.quantity;
    const nameLines = wrapText(mCtx, item.productId?.name || 'Unknown Product', COL_ITEM_W - 6);
    return {
      nameLines,
      rate: Number(price || 0).toLocaleString(),
      qty: String(item.quantity ?? 0),
      amount: `Rs. ${Number(total || 0).toLocaleString()}`,
    };
  });

  // Totals rows
  const summaryRows = [
    { label: 'Subtotal', value: `Rs. ${Number(data.subtotal || 0).toLocaleString()}`, bold: false },
  ];
  if (data.discount > 0) {
    summaryRows.push({
      label: 'Discount',
      value: `- Rs. ${Number(data.discount || 0).toLocaleString()}`,
      bold: false,
    });
  }
  summaryRows.push({
    label: 'Paid',
    value: `Rs. ${Number(data.paid || 0).toLocaleString()}`,
    bold: false,
  });
  summaryRows.push({
    label: 'Balance',
    value: `Rs. ${Number(data.remaining || 0).toLocaleString()}`,
    bold: true,
  });

  // Compute total height dynamically
  const logoW = 248;
  const logoH = logoImg ? Math.round((logoImg.height / logoImg.width) * logoW) : 140;

  let y = 24;
  y += logoH;
  y += 12; // gap before divider 1
  y += 16; // contact row spacing
  y += 16; // contact text height
  y += 16; // gap after contact before divider 2
  y += 14; // gap before metadata

  for (const row of preparedMeta) {
    y += row.lines.length * 17 + 7;
  }

  y += 10; // gap before divider 3
  y += 18; // gap before table header
  y += 24; // table header + border

  for (const item of preparedItems) {
    y += Math.max(1, item.nameLines.length) * 16 + 18;
  }

  y += 12; // gap before summary
  y += summaryRows.length * 23;
  y += 10; // gap before TOTAL bar
  y += 48; // TOTAL bar height
  y += 18; // gap before status pill
  y += 28; // status pill height
  y += 22; // gap before footer
  y += 38; // 2 footer lines
  y += 14; // gap before QR banner
  y += 66; // QR gold banner height
  y += 18; // bottom padding

  const H = y;

  // Create high-DPI canvas
  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext('2d');
  ctx.scale(SCALE, SCALE);
  ctx.textBaseline = 'middle';

  // 1. Background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#18181b');
  bgGrad.addColorStop(0.5, '#141416');
  bgGrad.addColorStop(1, '#111113');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // 2. Outer gold frame
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.36)';
  ctx.lineWidth = 1;
  drawRoundedRect(ctx, 10, 10, W - 20, H - 20, 14);
  ctx.stroke();

  // 3. Logo
  let curY = 24;
  if (logoImg) {
    ctx.drawImage(logoImg, (W - logoW) / 2, curY, logoW, logoH);
  } else {
    ctx.fillStyle = '#d4af37';
    ctx.font = `bold 22px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillText('HAMDAN TRADERS', W / 2, curY + 55);
  }
  curY += logoH + 12;

  // Divider 1
  drawGoldDiamondDivider(ctx, curY, W, PAD_X);
  curY += 24;

  // 4. Contact strip
  ctx.fillStyle = '#f3f4f6';
  ctx.font = `600 12px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.fillText('☎ 0300-2970372   •   Delivery Available', W / 2, curY);
  curY += 24;

  // Divider 2
  drawGoldDiamondDivider(ctx, curY, W, PAD_X);
  curY += 22;

  // 5. Metadata rows
  for (const row of preparedMeta) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#c9a959';
    ctx.font = `500 12.5px ${FONT_SANS}`;
    ctx.fillText(row.label, PAD_X, curY);

    ctx.fillStyle = '#f3f4f6';
    ctx.font = `600 12.5px ${FONT_SANS}`;
    row.lines.forEach((line, idx) => {
      ctx.fillText(line, PAD_X + META_LABEL_W, curY + idx * 17);
    });
    curY += row.lines.length * 17 + 7;
  }

  curY += 6;
  // Divider 3
  drawGoldDiamondDivider(ctx, curY, W, PAD_X);
  curY += 22;

  // 6. Items table header
  ctx.fillStyle = '#c9a959';
  ctx.font = `700 10.5px ${FONT_SANS}`;
  drawSpacedText(ctx, 'ITEM', PAD_X, curY, 1.2, 'left');
  drawSpacedText(ctx, 'RATE', COL_RATE_X, curY, 1.2, 'center');
  drawSpacedText(ctx, 'QTY', COL_QTY_X, curY, 1.2, 'center');
  drawSpacedText(ctx, 'AMOUNT', COL_AMT_X, curY, 1.2, 'right');

  curY += 12;
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD_X, curY);
  ctx.lineTo(W - PAD_X, curY);
  ctx.stroke();

  curY += 15;

  // 7. Items rows
  for (const item of preparedItems) {
    ctx.fillStyle = '#f3f4f6';
    ctx.font = `600 12.5px ${FONT_SANS}`;
    ctx.textAlign = 'left';
    item.nameLines.forEach((line, idx) => {
      ctx.fillText(line, PAD_X, curY + idx * 16);
    });

    ctx.textAlign = 'center';
    ctx.font = `500 12.5px ${FONT_SANS}`;
    ctx.fillText(item.rate, COL_RATE_X, curY);
    ctx.fillText(item.qty, COL_QTY_X, curY);

    ctx.textAlign = 'right';
    ctx.font = `600 12.5px ${FONT_SANS}`;
    ctx.fillText(item.amount, COL_AMT_X, curY);

    const rowHeight = Math.max(1, item.nameLines.length) * 16;
    curY += rowHeight + 8;

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PAD_X, curY);
    ctx.lineTo(W - PAD_X, curY);
    ctx.stroke();

    curY += 12;
  }

  curY += 4;

  // 8. Summary rows
  for (const row of summaryRows) {
    ctx.textAlign = 'left';
    ctx.fillStyle = row.bold ? '#ffffff' : '#d1d5db';
    ctx.font = `${row.bold ? 700 : 500} 12.5px ${FONT_SANS}`;
    ctx.fillText(row.label, PAD_X, curY);

    ctx.textAlign = 'right';
    ctx.fillStyle = row.bold ? '#ffffff' : '#f3f4f6';
    ctx.font = `${row.bold ? 700 : 600} 12.5px ${FONT_SANS}`;
    ctx.fillText(row.value, W - PAD_X, curY);
    curY += 23;
  }

  curY += 6;

  // 9. Highlighted TOTAL pill bar
  const barH = 48;
  const goldGrad = ctx.createLinearGradient(PAD_X, curY, W - PAD_X, curY);
  goldGrad.addColorStop(0, '#e2be47');
  goldGrad.addColorStop(1, '#c79c29');
  ctx.fillStyle = goldGrad;
  drawRoundedRect(ctx, PAD_X, curY, INNER_W, barH, 10);
  ctx.fill();

  const barCenterY = curY + barH / 2;
  ctx.fillStyle = '#141416';
  ctx.font = `700 11.5px ${FONT_SANS}`;
  drawSpacedText(ctx, 'TOTAL', PAD_X + 16, barCenterY, 2.2, 'left');

  ctx.textAlign = 'right';
  ctx.font = `700 20px ${FONT_SERIF}`;
  ctx.fillText(`Rs. ${Number(data.grandTotal || 0).toLocaleString()}`, W - PAD_X - 16, barCenterY);

  curY += barH + 22;

  // 10. Status pill
  const statusUpper = data.status === 'PAID' ? 'PAID' : data.status === 'PARTIAL' ? 'PARTIAL' : 'UNPAID';
  const statusColors =
    statusUpper === 'PAID'
      ? { text: '#4ade80', border: 'rgba(74, 222, 128, 0.7)', bg: 'rgba(34, 197, 94, 0.1)' }
      : statusUpper === 'PARTIAL'
      ? { text: '#fbbf24', border: 'rgba(251, 191, 36, 0.7)', bg: 'rgba(245, 158, 11, 0.1)' }
      : { text: '#f87171', border: 'rgba(248, 113, 113, 0.7)', bg: 'rgba(239, 68, 68, 0.08)' };

  const pillW = statusUpper === 'PARTIAL' ? 112 : 100;
  const pillH = 28;
  const pillX = (W - pillW) / 2;

  ctx.fillStyle = statusColors.bg;
  drawRoundedRect(ctx, pillX, curY, pillW, pillH, 14);
  ctx.fill();

  ctx.strokeStyle = statusColors.border;
  ctx.lineWidth = 1;
  drawRoundedRect(ctx, pillX, curY, pillW, pillH, 14);
  ctx.stroke();

  ctx.fillStyle = statusColors.text;
  ctx.font = `700 10.5px ${FONT_SANS}`;
  drawSpacedText(ctx, statusUpper, W / 2, curY + pillH / 2 + 0.5, 2.2, 'center');

  curY += pillH + 26;

  // 11. Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `italic 700 12.5px ${FONT_SERIF}`;
  ctx.fillText('Behtareen Taste, Hamesha Aapke Sath!', W / 2, curY);
  curY += 18;

  ctx.fillStyle = '#d1d5db';
  ctx.font = `400 11.5px ${FONT_SERIF}`;
  ctx.fillText('Thank you for your business.', W / 2, curY);
  curY += 24;

  // 12. Portfolio QR Gold Banner
  const qrBannerH = 66;
  const qrBannerGrad = ctx.createLinearGradient(PAD_X, curY, W - PAD_X, curY);
  qrBannerGrad.addColorStop(0, '#dcb842');
  qrBannerGrad.addColorStop(1, '#c49727');
  ctx.fillStyle = qrBannerGrad;
  drawRoundedRect(ctx, PAD_X, curY, INNER_W, qrBannerH, 10);
  ctx.fill();

  // White QR box on left
  const qrBoxSize = 54;
  const qrBoxX = PAD_X + 6;
  const qrBoxY = curY + (qrBannerH - qrBoxSize) / 2;
  ctx.fillStyle = '#ffffff';
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 7);
  ctx.fill();

  // Draw crisp QR modules
  const qrSize = PORTFOLIO_QR.modules.size;
  const qrData = PORTFOLIO_QR.modules.data;
  const qrPad = 4;
  const cellSize = (qrBoxSize - qrPad * 2) / qrSize;
  ctx.fillStyle = '#111113';
  for (let r = 0; r < qrSize; r++) {
    for (let c = 0; c < qrSize; c++) {
      if (qrData[r * qrSize + c]) {
        ctx.fillRect(
          qrBoxX + qrPad + c * cellSize,
          qrBoxY + qrPad + r * cellSize,
          Math.ceil(cellSize * 100) / 100,
          Math.ceil(cellSize * 100) / 100
        );
      }
    }
  }

  // Right-side text inside QR Banner
  const textX = qrBoxX + qrBoxSize + 12;
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(20, 20, 22, 0.82)';
  ctx.font = `700 8.5px ${FONT_SANS}`;
  drawSpacedText(ctx, 'POWERED BY', textX, curY + 12, 1.3, 'left');

  ctx.fillStyle = '#141416';
  ctx.font = `800 15.5px ${FONT_SANS}`;
  ctx.fillText('azanasghar.me', textX, curY + 26);

  ctx.fillStyle = 'rgba(20, 20, 22, 0.88)';
  ctx.font = `600 9.5px ${FONT_SANS}`;
  ctx.fillText('Apna software banwayein — scan karein', textX, curY + 41);

  ctx.fillStyle = '#141416';
  ctx.font = `700 10.5px ${FONT_SANS}`;
  ctx.fillText('☎ 0342-7066034', textX, curY + 54);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not generate receipt PNG'));
    }, 'image/png');
  });
}
