import { format } from 'date-fns';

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
  const gap = 14;

  // Left fading champagne gold line
  const leftGrad = ctx.createLinearGradient(lineStart, y, centerX - gap, y);
  leftGrad.addColorStop(0, 'rgba(212, 181, 126, 0.04)');
  leftGrad.addColorStop(0.5, 'rgba(212, 181, 126, 0.5)');
  leftGrad.addColorStop(1, 'rgba(245, 220, 120, 0.9)');
  ctx.strokeStyle = leftGrad;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(lineStart, y);
  ctx.lineTo(centerX - gap, y);
  ctx.stroke();

  // Right fading champagne gold line
  const rightGrad = ctx.createLinearGradient(centerX + gap, y, lineEnd, y);
  rightGrad.addColorStop(0, 'rgba(245, 220, 120, 0.9)');
  rightGrad.addColorStop(0.5, 'rgba(212, 181, 126, 0.5)');
  rightGrad.addColorStop(1, 'rgba(212, 181, 126, 0.04)');
  ctx.strokeStyle = rightGrad;
  ctx.beginPath();
  ctx.moveTo(centerX + gap, y);
  ctx.lineTo(lineEnd, y);
  ctx.stroke();

  // Center glowing champagne gold diamond
  const d = 5.5;
  ctx.save();
  ctx.translate(centerX, y);
  ctx.rotate(Math.PI / 4);
  ctx.shadowColor = 'rgba(245, 220, 120, 0.7)';
  ctx.shadowBlur = 7;
  ctx.fillStyle = '#F5DC78';
  ctx.fillRect(-d / 2, -d / 2, d, d);
  ctx.restore();
}

function drawPhoneIcon(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.fillStyle = color;
  // Classic solid phone handset path
  const p = new Path2D(
    'M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z'
  );
  ctx.fill(p);
  ctx.restore();
}

function drawTruckIcon(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.fillStyle = color;
  // Classic solid delivery truck path
  const p = new Path2D(
    'M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l-3-4zM6 18.5c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm13.5-9l1.96 2.5H17V9.5h2.5zm-1.5 9c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z'
  );
  ctx.fill(p);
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

  const W = 420;
  const SCALE = 2;
  const PAD_X = 22;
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

  const META_LABEL_W = 102;
  const META_VALUE_MAX_W = INNER_W - META_LABEL_W;
  mCtx.font = `600 14px ${FONT_SANS}`;
  const preparedMeta = metaRows.map((row) => ({
    label: row.label,
    lines: wrapText(mCtx, row.value, META_VALUE_MAX_W),
  }));

  // Prepare items
  const COL_ITEM_W = Math.floor(INNER_W * 0.44);
  const COL_RATE_X = PAD_X + Math.floor(INNER_W * 0.56);
  const COL_QTY_X = PAD_X + Math.floor(INNER_W * 0.71);
  const COL_AMT_X = W - PAD_X;

  mCtx.font = `600 14px ${FONT_SANS}`;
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
  const logoW = 360;
  const logoH = logoImg ? Math.round((logoImg.height / logoImg.width) * logoW) : 140;

  let y = 14;
  y += logoH;
  y += 2; // gap before divider 1
  y += 16; // contact row spacing
  y += 16; // contact text height
  y += 16; // gap after contact before divider 2
  y += 14; // gap before metadata

  for (const row of preparedMeta) {
    y += row.lines.length * 19 + 8;
  }

  y += 10; // gap before divider 3
  y += 18; // gap before table header
  y += 26; // table header + border

  for (const item of preparedItems) {
    y += Math.max(1, item.nameLines.length) * 18 + 19;
  }

  y += 12; // gap before summary
  y += summaryRows.length * 25;
  y += 10; // gap before TOTAL bar
  y += 50; // TOTAL bar height
  y += 18; // gap before status pill
  y += 30; // status pill height
  y += 22; // gap before footer
  y += 42; // 2 footer lines
  y += 4; // gap before Powered By
  y += 30; // Powered By + curved yellow arrow
  y += 20; // bottom padding

  const H = y;

  // Create high-DPI canvas (full edge-to-edge zoomed-in framing)
  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext('2d');
  ctx.scale(SCALE, SCALE);
  ctx.textBaseline = 'middle';

  // 1. Exact obsidian velvet black background (#060606 -> #0F0F0F -> #040406)
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#060606');
  bgGrad.addColorStop(0.45, '#0F0F0F');
  bgGrad.addColorStop(0.85, '#080808');
  bgGrad.addColorStop(1, '#040406');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle ambient warm gold glow behind logo
  const glowGrad = ctx.createRadialGradient(W / 2, 110, 10, W / 2, 110, 180);
  glowGrad.addColorStop(0, 'rgba(245, 220, 120, 0.12)');
  glowGrad.addColorStop(0.6, 'rgba(212, 181, 126, 0.03)');
  glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glowGrad;
  ctx.fillRect(0, 0, W, 300);

  // 2. Exact double champagne metallic gold frame (#D4B57E outer, #9B835F/#BC9B66 inner)
  ctx.strokeStyle = '#D4B57E';
  ctx.lineWidth = 1.4;
  drawRoundedRect(ctx, 6, 6, W - 12, H - 12, 16);
  ctx.stroke();

  const frameGrad = ctx.createLinearGradient(0, 0, W, H);
  frameGrad.addColorStop(0, '#D4B57E');
  frameGrad.addColorStop(0.35, '#9B835F');
  frameGrad.addColorStop(0.65, '#BC9B66');
  frameGrad.addColorStop(1, '#9B835F');
  ctx.save();
  ctx.strokeStyle = frameGrad;
  ctx.lineWidth = 1.1;
  ctx.shadowColor = 'rgba(212, 181, 126, 0.32)';
  ctx.shadowBlur = 4;
  drawRoundedRect(ctx, 11, 11, W - 22, H - 22, 12);
  ctx.stroke();
  ctx.restore();

  // 3. Logo
  let curY = 14;
  if (logoImg) {
    ctx.drawImage(logoImg, (W - logoW) / 2, curY, logoW, logoH);
  } else {
    ctx.fillStyle = '#f2ca5b';
    ctx.font = `bold 22px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillText('HAMDAN TRADERS', W / 2, curY + 55);
  }
  curY += logoH + 2;

  // Divider 1
  drawGoldDiamondDivider(ctx, curY, W, PAD_X);
  curY += 24;

  // 4. Contact strip with small gold icons & vertical divider
  ctx.font = `600 12.5px ${FONT_SANS}`;
  const phoneText = '0300-2970372';
  const deliveryText = 'Delivery Available';
  const iconSize = 14;
  const phoneTextW = ctx.measureText(phoneText).width;
  const deliveryTextW = ctx.measureText(deliveryText).width;
  const phoneBlockW = iconSize + 6 + phoneTextW;
  const deliveryBlockW = iconSize + 7 + deliveryTextW;
  const sepGap = 14;
  const contactTotalW = phoneBlockW + sepGap + 1 + sepGap + deliveryBlockW;
  let cx = (W - contactTotalW) / 2;

  drawPhoneIcon(ctx, cx, curY - iconSize / 2, iconSize, '#E8BE5E');
  cx += iconSize + 6;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#F3F4F6';
  ctx.fillText(phoneText, cx, curY);
  cx += phoneTextW + sepGap;

  // Vertical separator
  ctx.strokeStyle = 'rgba(212, 181, 126, 0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx, curY - 7);
  ctx.lineTo(cx, curY + 7);
  ctx.stroke();
  cx += 1 + sepGap;

  drawTruckIcon(ctx, cx, curY - (iconSize + 1) / 2, iconSize + 1, '#E8BE5E');
  cx += iconSize + 7;
  ctx.fillStyle = '#F3F4F6';
  ctx.fillText(deliveryText, cx, curY);

  curY += 24;

  // Divider 2
  drawGoldDiamondDivider(ctx, curY, W, PAD_X);
  curY += 22;

  // 5. Metadata rows
  for (const row of preparedMeta) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#F4E1B9';
    ctx.font = `600 14px ${FONT_SANS}`;
    ctx.fillText(row.label, PAD_X, curY);

    ctx.fillStyle = row.label === 'Category' ? '#FFFFFF' : '#F3F4F6';
    ctx.font = `${row.label === 'Category' ? 700 : 500} 14px ${FONT_SANS}`;
    row.lines.forEach((line, idx) => {
      ctx.fillText(line, PAD_X + META_LABEL_W, curY + idx * 19);
    });
    curY += row.lines.length * 19 + 8;
  }

  curY += 6;
  // Divider 3
  drawGoldDiamondDivider(ctx, curY, W, PAD_X);
  curY += 22;

  // 6. Items table header
  ctx.fillStyle = '#F4E1B9';
  ctx.font = `700 11.5px ${FONT_SANS}`;
  drawSpacedText(ctx, 'ITEM', PAD_X, curY, 1.2, 'left');
  drawSpacedText(ctx, 'RATE', COL_RATE_X, curY, 1.2, 'center');
  drawSpacedText(ctx, 'QTY', COL_QTY_X, curY, 1.2, 'center');
  drawSpacedText(ctx, 'AMOUNT', COL_AMT_X, curY, 1.2, 'right');

  curY += 13;
  ctx.strokeStyle = 'rgba(212, 181, 126, 0.36)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD_X, curY);
  ctx.lineTo(W - PAD_X, curY);
  ctx.stroke();

  curY += 16;

  // 7. Items rows
  for (const item of preparedItems) {
    ctx.fillStyle = '#ffffff';
    ctx.font = `600 14px ${FONT_SANS}`;
    ctx.textAlign = 'left';
    item.nameLines.forEach((line, idx) => {
      ctx.fillText(line, PAD_X, curY + idx * 18);
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f3f4f6';
    ctx.font = `500 13.5px ${FONT_SANS}`;
    ctx.fillText(item.rate, COL_RATE_X, curY);
    ctx.fillText(item.qty, COL_QTY_X, curY);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#f5f5f5';
    ctx.font = `600 14px ${FONT_SANS}`;
    ctx.fillText(item.amount, COL_AMT_X, curY);

    const rowHeight = Math.max(1, item.nameLines.length) * 18;
    curY += rowHeight + 8;

    ctx.strokeStyle = 'rgba(212, 181, 126, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PAD_X, curY);
    ctx.lineTo(W - PAD_X, curY);
    ctx.stroke();

    curY += 13;
  }

  curY += 4;

  // 8. Summary rows (Balance highlighted in exact champagne gold #F7DEBF)
  for (const row of summaryRows) {
    ctx.textAlign = 'left';
    ctx.fillStyle = row.bold ? '#F7DEBF' : '#d1d5db';
    ctx.font = `${row.bold ? 700 : 500} 14px ${FONT_SANS}`;
    ctx.fillText(row.label, PAD_X, curY);

    ctx.textAlign = 'right';
    ctx.fillStyle = row.bold ? '#F7DEBF' : '#f3f4f6';
    ctx.font = `${row.bold ? 700 : 600} 14px ${FONT_SANS}`;
    ctx.fillText(row.value, W - PAD_X, curY);
    curY += 25;
  }

  curY += 6;

  // 9. Exact Sampled TOTAL Metallic Gold Bar (#EDB949 -> #E3AB3A -> #D99D2B)
  const barH = 50;
  ctx.save();
  ctx.shadowColor = 'rgba(237, 185, 73, 0.26)';
  ctx.shadowBlur = 14;
  const goldGrad = ctx.createLinearGradient(0, curY, 0, curY + barH);
  goldGrad.addColorStop(0, '#EDB949');
  goldGrad.addColorStop(0.28, '#E8B341');
  goldGrad.addColorStop(0.55, '#E3AB3A');
  goldGrad.addColorStop(0.8, '#DFA635');
  goldGrad.addColorStop(1, '#D99D2B');
  ctx.fillStyle = goldGrad;
  drawRoundedRect(ctx, PAD_X, curY, INNER_W, barH, 10);
  ctx.fill();
  ctx.restore();

  // Subtle specular gold sheen across top edge
  const sheenGrad = ctx.createLinearGradient(PAD_X, curY, W - PAD_X, curY);
  sheenGrad.addColorStop(0, 'rgba(243, 199, 78, 0.35)');
  sheenGrad.addColorStop(0.45, 'rgba(245, 220, 120, 0.15)');
  sheenGrad.addColorStop(1, 'rgba(217, 154, 51, 0.12)');
  ctx.fillStyle = sheenGrad;
  drawRoundedRect(ctx, PAD_X, curY, INNER_W, barH / 2, 10);
  ctx.fill();

  // Subtle inner highlight border on TOTAL bar
  ctx.strokeStyle = 'rgba(245, 220, 120, 0.45)';
  ctx.lineWidth = 0.8;
  drawRoundedRect(ctx, PAD_X + 0.5, curY + 0.5, INNER_W - 1, barH - 1, 9.5);
  ctx.stroke();

  const barCenterY = curY + barH / 2;
  ctx.fillStyle = '#0C0100';
  ctx.font = `700 12.5px ${FONT_SANS}`;
  drawSpacedText(ctx, 'TOTAL', PAD_X + 18, barCenterY, 2.2, 'left');

  // Vertical dark separator inside TOTAL bar
  const sepX = PAD_X + 94;
  ctx.strokeStyle = 'rgba(12, 1, 0, 0.65)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(sepX, curY + 12);
  ctx.lineTo(sepX, curY + barH - 12);
  ctx.stroke();

  ctx.textAlign = 'right';
  ctx.font = `700 22px ${FONT_SERIF}`;
  ctx.fillText(`Rs. ${Number(data.grandTotal || 0).toLocaleString()}`, W - PAD_X - 18, barCenterY);

  curY += barH + 22;

  // 10. Status pill (Exact UNPAID red #FB4B4D)
  const statusUpper = data.status === 'PAID' ? 'PAID' : data.status === 'PARTIAL' ? 'PARTIAL' : 'UNPAID';
  const statusColors =
    statusUpper === 'PAID'
      ? { text: '#4ade80', border: 'rgba(74, 222, 128, 0.78)', bg: 'rgba(34, 197, 94, 0.1)' }
      : statusUpper === 'PARTIAL'
      ? { text: '#F5DC78', border: 'rgba(245, 220, 120, 0.78)', bg: 'rgba(237, 185, 73, 0.1)' }
      : { text: '#FB4B4D', border: '#FB4B4D', bg: 'rgba(251, 75, 77, 0.08)' };

  const pillW = statusUpper === 'PARTIAL' ? 116 : 104;
  const pillH = 30;
  const pillX = (W - pillW) / 2;

  ctx.fillStyle = statusColors.bg;
  drawRoundedRect(ctx, pillX, curY, pillW, pillH, 15);
  ctx.fill();

  ctx.strokeStyle = statusColors.border;
  ctx.lineWidth = 1.1;
  drawRoundedRect(ctx, pillX, curY, pillW, pillH, 15);
  ctx.stroke();

  ctx.fillStyle = statusColors.text;
  ctx.font = `700 11.5px ${FONT_SANS}`;
  drawSpacedText(ctx, statusUpper, W / 2, curY + pillH / 2 + 0.5, 2.2, 'center');

  curY += pillH + 26;

  // 11. Footer (Exact champagne tagline #F1E5BD + flanked gold hairlines around Thank You)
  ctx.textAlign = 'center';
  ctx.fillStyle = '#F1E5BD';
  ctx.font = `italic 700 14px ${FONT_SERIF}`;
  ctx.fillText('Behtareen Taste, Hamesha Aapke Sath!', W / 2, curY);
  curY += 20;

  const thankText = 'Thank you for your business.';
  ctx.font = `400 12.5px ${FONT_SERIF}`;
  const thankW = ctx.measureText(thankText).width;
  ctx.fillStyle = '#E5E7EB';
  ctx.fillText(thankText, W / 2, curY);

  // Left & right fading gold hairlines flanking "Thank you for your business."
  const tlEnd = W / 2 - thankW / 2 - 10;
  const tlGrad = ctx.createLinearGradient(PAD_X + 6, curY, tlEnd, curY);
  tlGrad.addColorStop(0, 'rgba(212, 181, 126, 0.04)');
  tlGrad.addColorStop(1, 'rgba(212, 181, 126, 0.58)');
  ctx.strokeStyle = tlGrad;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(PAD_X + 6, curY);
  ctx.lineTo(tlEnd, curY);
  ctx.stroke();

  const trStart = W / 2 + thankW / 2 + 10;
  const trGrad = ctx.createLinearGradient(trStart, curY, W - PAD_X - 6, curY);
  trGrad.addColorStop(0, 'rgba(212, 181, 126, 0.58)');
  trGrad.addColorStop(1, 'rgba(212, 181, 126, 0.04)');
  ctx.strokeStyle = trGrad;
  ctx.beginPath();
  ctx.moveTo(trStart, curY);
  ctx.lineTo(W - PAD_X - 6, curY);
  ctx.stroke();

  curY += 22;

  // 12. Powered By : azanasghar.me + yellow curved arrow under azanasghar.me
  const prefixText = 'Powered By : ';
  const domainText = 'azanasghar.me';
  ctx.textAlign = 'left';

  ctx.font = `500 11.5px ${FONT_SANS}`;
  const prefixW = ctx.measureText(prefixText).width;
  ctx.font = `700 12px ${FONT_SANS}`;
  const domainW = ctx.measureText(domainText).width;

  const totalTextW = prefixW + domainW;
  const startX = (W - totalTextW) / 2;
  const domainX = startX + prefixW;

  ctx.fillStyle = '#9ca3af';
  ctx.font = `500 11.5px ${FONT_SANS}`;
  ctx.fillText(prefixText, startX, curY);

  ctx.fillStyle = '#f3f4f6';
  ctx.font = `700 12px ${FONT_SANS}`;
  ctx.fillText(domainText, domainX, curY);

  // Curved yellow/gold arrow right under azanasghar.me
  const arrowStartX = domainX + 2;
  const arrowEndX = domainX + domainW - 1;
  const arrowStartY = curY + 9;
  const arrowEndY = curY + 10;
  const arrowCtrlX = (arrowStartX + arrowEndX) / 2;
  const arrowCtrlY = curY + 21;

  const arrowGrad = ctx.createLinearGradient(arrowStartX, arrowStartY, arrowEndX, arrowEndY);
  arrowGrad.addColorStop(0, '#c79c29');
  arrowGrad.addColorStop(0.5, '#e2be47');
  arrowGrad.addColorStop(1, '#facc15');

  ctx.save();
  ctx.strokeStyle = arrowGrad;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Curved shaft
  ctx.beginPath();
  ctx.moveTo(arrowStartX, arrowStartY);
  ctx.quadraticCurveTo(arrowCtrlX, arrowCtrlY, arrowEndX, arrowEndY);
  ctx.stroke();

  // Arrowhead at the right end aligned with the curve tangent
  const tx = arrowEndX - arrowCtrlX;
  const ty = arrowEndY - arrowCtrlY;
  const angle = Math.atan2(ty, tx);
  const headLen = 5.5;

  ctx.beginPath();
  ctx.moveTo(arrowEndX, arrowEndY);
  ctx.lineTo(
    arrowEndX - headLen * Math.cos(angle - Math.PI / 5),
    arrowEndY - headLen * Math.sin(angle - Math.PI / 5)
  );
  ctx.moveTo(arrowEndX, arrowEndY);
  ctx.lineTo(
    arrowEndX - headLen * Math.cos(angle + Math.PI / 5),
    arrowEndY - headLen * Math.sin(angle + Math.PI / 5)
  );
  ctx.stroke();
  ctx.restore();

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not generate receipt PNG'));
    }, 'image/png');
  });
}
