import { format } from 'date-fns';

let cachedLogoPromise = null;
let cachedBrushedPattern = null;

/**
 * Preload and cache the lightweight cropped receipt emblem so PNG generation is instant.
 */
export function preloadReceiptLogo() {
  if (!cachedLogoPromise) {
    cachedLogoPromise = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => {
        // Fallback to full logo if emblem asset fails to load
        const fallback = new Image();
        fallback.onload = () => resolve(fallback);
        fallback.onerror = () => resolve(null);
        fallback.src = '/receipt-logo.png';
      };
      img.src = '/receipt-emblem.png';
    });
  }
  return cachedLogoPromise;
}

/**
 * Build and cache a 160x160 brushed-metal tile pattern once (instead of 2400 gradient strokes per render).
 */
function getBrushedPattern(ctx) {
  if (!cachedBrushedPattern) {
    const tile = document.createElement('canvas');
    tile.width = 160;
    tile.height = 160;
    const tCtx = tile.getContext('2d');
    tCtx.strokeStyle = 'rgba(255, 255, 255, 0.018)';
    tCtx.lineWidth = 1;
    for (let i = 0; i < 65; i++) {
      const x = (i * 37.3) % 160;
      const y = (i * 23.7) % 160;
      tCtx.beginPath();
      tCtx.moveTo(x, y);
      tCtx.lineTo(x + 48, y - 48);
      tCtx.stroke();
    }
    cachedBrushedPattern = ctx.createPattern(tile, 'repeat');
  }
  return cachedBrushedPattern;
}

const FONT_SANS = "Arial, sans-serif";
const FONT_SERIF = "'Times New Roman', Georgia, serif";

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

export async function renderReceiptPngBlob({
  data,
  isSale,
  invoiceNumber,
  partyName,
  partyPhone,
  partyAddress,
}) {
  const logoImg = await preloadReceiptLogo();

  const W = 816;
  const SCALE = 1.5;
  const PAD_X = 72;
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

  const META_LABEL_W = 198;
  const META_VALUE_MAX_W = INNER_W - META_LABEL_W;
  mCtx.font = `700 29px ${FONT_SANS}`;
  const preparedMeta = metaRows.map((row) => ({
    label: row.label,
    lines: wrapText(mCtx, row.value, META_VALUE_MAX_W),
  }));

  // Prepare items
  const COL_ITEM_W = 286;
  const COL_RATE_X = PAD_X + 360;
  const COL_QTY_X = PAD_X + 481;
  const COL_AMT_X = W - PAD_X;

  mCtx.font = `700 30px ${FONT_SERIF}`;
  const preparedItems = (data.items || []).map((item) => {
    const price = isSale ? item.price : item.cost;
    const total = (price || 0) * item.quantity;
    const nameLines = wrapText(mCtx, item.productId?.name || 'Unknown Product', COL_ITEM_W - 6);
    return {
      nameLines,
      rate: Number(price || 0).toLocaleString('en-US'),
      qty: String(item.quantity ?? 0),
      amount: `Rs. ${Number(total || 0).toLocaleString('en-US')}`,
    };
  });

  // Totals rows
  const summaryRows = [
    { label: 'Subtotal', value: `Rs. ${Number(data.subtotal || 0).toLocaleString('en-US')}`, bold: false },
  ];
  if (data.discount > 0) {
    summaryRows.push({
      label: 'Discount',
      value: `- Rs. ${Number(data.discount || 0).toLocaleString('en-US')}`,
      bold: false,
    });
  }
  summaryRows.push({
    label: 'Paid',
    value: `Rs. ${Number(data.paid || 0).toLocaleString('en-US')}`,
    bold: false,
  });
  summaryRows.push({
    label: 'Balance',
    value: `Rs. ${Number(data.remaining || 0).toLocaleString('en-US')}`,
    bold: true,
  });

  const metaHeight = preparedMeta.reduce((h,r) => h + 46 + (r.lines.length-1)*35, 0);
  const itemHeight = preparedItems.reduce((h,r) => h + 67 + (r.nameLines.length-1)*36, 0);
  const table = 642 + metaHeight;
  const summary = table + 78 + itemHeight;
  const bar = summary + 58 + 43*summaryRows.length;
  const H = bar + 396;
  const canvas = document.createElement('canvas');
  canvas.width = W*SCALE;
  canvas.height = H*SCALE;
  const c = canvas.getContext('2d');
  c.scale(SCALE,SCALE);
  c.imageSmoothingQuality = 'high';
  const gold = '#f1c762', white = '#f6f5f1', cream = '#ffe9a7';
  const serif = FONT_SERIF, sans = FONT_SANS;
  function gradient(x,y,u,v,...colors) {
    const g = c.createLinearGradient(x,y,u,v);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
  }
  function text(str,x,y,font,color,align='left',max=W,spacing=0) {
    c.save();
    c.font = font;
    c.textAlign = align;
    c.textBaseline = 'alphabetic';
    c.fillStyle = color;
    if (spacing && 'letterSpacing' in c) {
      c.letterSpacing = spacing+'px';
    }
    c.fillText(str,x,y,max);
    c.restore();
  }
  function rule(x,end,y) {
    c.fillStyle = gradient(x,y,end,y,'#bd843000','#ffda75','#fff0a4','#bd883e','#ffdd7c','#bd843000');
    c.fillRect(x,y-1,end-x,2);
  }
  function divider(y) {
    c.save();
    c.shadowColor='#f2b33170';
    c.shadowBlur=12;
    for (const x of [72,440]) {
      const stops=['#af792000','#be852f','#ffea98','#cb9740','#e2bc65'];
      c.fillStyle=gradient(x,y,x+304,y,...(x===72?stops:stops.reverse()));
      c.fillRect(x,y-1,304,2);
    }
    c.translate(408,y);
    c.rotate(Math.PI/4);
    c.fillStyle=gradient(-11,11,11,-11,'#fff5ab','#e6a839','#fff0a0');
    c.fillRect(-11,-11,22,22);
    c.restore();
  }
  c.fillStyle=gradient(0,0,0,H,'#0c0c0c','#050505','#080808','#030303');
  c.fillRect(0,0,W,H);
  const pattern = getBrushedPattern(c);
  if (pattern) {
    c.fillStyle = pattern;
    c.fillRect(0,0,W,H);
  }
  c.strokeStyle=gradient(0,0,W,H,'#ffe997','#bb802c','#ffe896','#bb802c','#ffdf7f');
  for(const [x,y,r,width] of [[22,18,38,3],[31,25,30,1.5]]) {
    drawRoundedRect(c,x,y,W-2*x,H-2*y-6,r);
    c.lineWidth=width; c.stroke();
  }
  // Draw the pre-cropped 320x320 transparent emblem directly (falls back to full logo if needed)
  if(logoImg) {
    c.save();
    c.shadowColor='#e6992544'; c.shadowBlur=26;
    if (logoImg.width === logoImg.height) {
      c.drawImage(logoImg,267,29,282,282);
    } else {
      const sx=logoImg.width/1620, sy=logoImg.height/971;
      c.drawImage(logoImg,531*sx,22*sy,630*sx,630*sy,267,29,282,282);
    }
    c.restore();
  }
  text('HAMDAN TRADERS',408,374,'700 64px '+serif,
    gradient(0,329,0,376,'#fff1a7','#fbd876','#c78830'),'center',628,1);
  text('QUALITY • TRUST • TASTE',411,425,'700 28px '+sans,gold,'center',516,6);
  divider(471);
  drawPhoneIcon(c,136,501,44,gold);
  text('0300-2970372',194,533,'27px '+sans,white,'left',176);
  c.fillStyle=cream; c.fillRect(399,510,2,27);
  drawTruckIcon(c,435,501,44,gold);
  text('Delivery Available',495,533,'27px '+sans,white,'left',184);
  divider(575);

  let y=641;
  for(const row of preparedMeta) {
    text(row.label,72,y,'700 32px '+serif,gold,'left',186);
    for(const line of row.lines) {
      text(line,270,y,(row.label==='Category'?'700 ':'')+'29px '+sans,white,'left',474);
      y+=35;
    }
    y+=11;
  }
  divider(table);
  function columns(values,baseline,font,color) {
    text(values[0],COL_RATE_X,baseline,font,color,'center',136);
    text(values[1],COL_QTY_X,baseline,font,color,'center',86);
    text(values[2],COL_AMT_X,baseline,font,color,'right',144);
  }
  text('ITEM',72,table+59,'700 28px '+serif,gold);
  columns(['RATE','QTY','AMOUNT'],table+59,'700 28px '+serif,gold);
  y=table+78;
  rule(60,756,y);
  for(const item of preparedItems) {
    columns([item.rate,item.qty,item.amount],y+43,'29px '+sans,white);
    item.nameLines.forEach((line,i)=>text(line,72,y+43+i*36,'700 30px '+serif,white,'left',280));
    y+=67+(item.nameLines.length-1)*36;
    c.fillStyle='#94773f'; c.fillRect(72,y,672,1.5);
  }
  y=summary+68;
  for(const row of summaryRows) {
    const font=row.bold?'700 31px '+serif:'29px '+sans;
    text(row.label,72,y,font,row.bold?gold:white);
    text(row.value,744,y,font,row.bold?gold:white,'right',440);
    y+=43;
  }
  drawRoundedRect(c,57,bar,702,98,29);
  c.fillStyle=gradient(57,bar,759,bar+98,'#ffec90','#e3a632','#ffdf73','#f7c451','#d59728','#edb646','#ffd66a');
  c.fill(); c.lineWidth=2; c.strokeStyle='#ffdf82'; c.stroke();
  text('TOTAL',97,bar+62,'700 37px '+serif,'#080604');
  c.fillStyle='#100905'; c.fillRect(280,bar+23,4,54);
  text('Rs. '+Number(data.grandTotal||0).toLocaleString('en-US'),733,bar+68,'700 53px '+serif,'#080604','right',425);
  const status = ['PAID','PARTIAL'].includes(data.status)?data.status:'UNPAID';
  const ink = {PAID:'#50d994',PARTIAL:gold,UNPAID:'#ef5258'}[status];
  drawRoundedRect(c,298,bar+126,220,58,29);
  c.strokeStyle=ink; c.stroke();
  text(status,408,bar+166,'700 31px '+sans,ink,'center',198,2);
  text('Behtareen Taste, Hamesha Aapke Sath!',408,bar+236,'italic 700 31px '+serif,gold,'center',508);
  rule(98,241,bar+266); rule(575,718,bar+266);
  text('Thank you for your business.',408,bar+277,'27px '+serif,cream,'center',322);
  const footerY = bar + 318;
  text('-- Powered By: azanasghar.me --',408,footerY,'26px '+serif,cream,'center');
  c.save();
  c.font = '26px '+serif;
  const fullFooterW = c.measureText('-- Powered By: azanasghar.me --').width;
  const prefixFooterW = c.measureText('-- Powered By: ').width;
  const domainFooterW = c.measureText('azanasghar.me').width;
  const aStartX = (408 - fullFooterW / 2) + prefixFooterW + 2;
  const aEndX = aStartX + domainFooterW - 2;
  const aStartY = footerY + 12;
  const aEndY = footerY + 13;
  const aCtrlX = (aStartX + aEndX) / 2;
  const aCtrlY = footerY + 34;
  c.strokeStyle = gradient(aStartX, aStartY, aEndX, aEndY, '#c79c29', '#f1c762', '#facc15');
  c.lineWidth = 3.5;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(aStartX, aStartY);
  c.quadraticCurveTo(aCtrlX, aCtrlY, aEndX, aEndY);
  c.stroke();
  const aAngle = Math.atan2(aEndY - aCtrlY, aEndX - aCtrlX);
  const aHead = 10;
  c.beginPath();
  c.moveTo(aEndX, aEndY);
  c.lineTo(aEndX - aHead * Math.cos(aAngle - Math.PI / 5), aEndY - aHead * Math.sin(aAngle - Math.PI / 5));
  c.moveTo(aEndX, aEndY);
  c.lineTo(aEndX - aHead * Math.cos(aAngle + Math.PI / 5), aEndY - aHead * Math.sin(aAngle + Math.PI / 5));
  c.stroke();
  c.restore();
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Receipt PNG export failed')), 'image/png'));
}

