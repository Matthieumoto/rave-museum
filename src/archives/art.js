// Canvas artwork for each archive: photocopied flyers, tabloid pages, record labels,
// official notices. Reconstructions in a period style, never copies of real logos.

const PAPER = '#efe9dc';
const INK = '#111';
const ACID = '#ffe600';
const HOT = '#ff2e88';

function canvas(width, height) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return [c, c.getContext('2d')];
}

/** Word-wrap text inside a box; returns the y after the last line. */
function wrap(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let cursor = y;
  words.forEach((word) => {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cursor);
      line = word;
      cursor += lineHeight;
    } else {
      line = test;
    }
  });
  if (line) ctx.fillText(line, x, cursor);
  return cursor + lineHeight;
}

/** Photocopy grain and a slight fade at the edges. */
function grain(ctx, width, height, amount = 0.12) {
  const image = ctx.getImageData(0, 0, width, height);
  const d = image.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 255 * amount;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  ctx.putImageData(image, 0, 0);
}

function smiley(ctx, x, y, r) {
  ctx.fillStyle = ACID; ctx.strokeStyle = INK; ctx.lineWidth = r * 0.09;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = INK;
  [-1, 1].forEach((s) => { ctx.beginPath(); ctx.ellipse(x + s * r * 0.32, y - r * 0.22, r * 0.1, r * 0.18, 0, 0, Math.PI * 2); ctx.fill(); });
  ctx.lineWidth = r * 0.12; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(x, y + r * 0.05, r * 0.55, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
}

function flyer(a) {
  const [c, ctx] = canvas(512, 724);
  const bg = a.id === 'smiley' ? ACID : a.id === 'shoom' ? '#fff' : '#1a1a1a';
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 724);
  const ink = bg === '#1a1a1a' ? ACID : INK;
  if (a.id === 'smiley') {
    for (let i = 0; i < 9; i += 1) smiley(ctx, 70 + (i % 3) * 180, 120 + Math.floor(i / 3) * 190 + (i % 2) * 40, 62);
  } else if (a.id === 'shoom') {
    smiley(ctx, 256, 250, 150);
  } else {
    ctx.strokeStyle = ACID; ctx.lineWidth = 6; ctx.strokeRect(24, 24, 464, 676);
    ctx.font = '900 46px "Arial Black", Impact, sans-serif'; ctx.fillStyle = ACID;
    ctx.fillText('CALL', 60, 150); ctx.fillText('ON THE', 60, 205); ctx.fillText('NIGHT', 60, 260);
    ctx.font = '900 64px "Arial Black", Impact, sans-serif'; ctx.fillStyle = HOT;
    ctx.fillText('0898', 60, 360);
    ctx.font = 'bold 22px "Courier New", monospace'; ctx.fillStyle = ACID;
    wrap(ctx, 'NO VENUE PRINTED. MEETING POINT GIVEN ON THE LINE FROM 10PM. FOLLOW THE CARS.', 60, 430, 390, 30);
  }
  ctx.fillStyle = ink;
  ctx.font = '900 40px "Arial Black", Impact, sans-serif';
  wrap(ctx, a.title.toUpperCase(), 40, a.id === 'infoline' ? 600 : 560, 430, 44);
  ctx.font = 'bold 20px "Courier New", monospace';
  ctx.fillText(a.date.toUpperCase(), 40, 700);
  grain(ctx, 512, 724);
  return c;
}

function page(a) {
  const [c, ctx] = canvas(512, 700);
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, 512, 700);
  const local = a.id === 'castlemorton';
  ctx.fillStyle = local ? INK : '#d40000'; ctx.fillRect(0, 0, 512, 90);
  ctx.fillStyle = '#fff'; ctx.font = '900 50px "Arial Black", Impact, sans-serif';
  ctx.fillText(local ? 'THE LOCAL' : 'THE DAILY', 24, 64);
  ctx.fillStyle = INK; ctx.font = 'bold 16px "Courier New", monospace';
  ctx.fillText(`${a.date.toUpperCase()} · RECONSTRUCTION`, 24, 120);
  ctx.font = '900 66px "Arial Black", Impact, sans-serif';
  const headline = local ? 'NEVER AGAIN!' : 'EVIL OF ECSTASY';
  let y = wrap(ctx, headline, 24, 200, 470, 68);
  ctx.fillStyle = '#777'; ctx.fillRect(24, y, 300, 190);
  ctx.fillStyle = INK; ctx.font = '15px Georgia, serif';
  for (let i = 0; i < 11; i += 1) ctx.fillRect(340, y + 6 + i * 17, 150 - (i % 3) * 12, 6);
  y += 220;
  for (let i = 0; i < 7; i += 1) ctx.fillRect(24, y + i * 17, 466 - (i % 4) * 30, 6);
  grain(ctx, 512, 700, 0.1);
  return c;
}

function record(a) {
  const [c, ctx] = canvas(512, 512);
  ctx.fillStyle = '#0b0b0b'; ctx.beginPath(); ctx.arc(256, 256, 254, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.06)';
  for (let r = 110; r < 250; r += 4) { ctx.beginPath(); ctx.arc(256, 256, r, 0, Math.PI * 2); ctx.stroke(); }
  ctx.fillStyle = a.id === 'antiep' ? '#e8e8e8' : HOT;
  ctx.beginPath(); ctx.arc(256, 256, 100, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = INK; ctx.textAlign = 'center';
  ctx.font = '900 22px "Arial Black", Impact, sans-serif';
  ctx.fillText(a.id === 'antiep' ? 'ANTI EP' : 'JACK YOUR BODY', 256, 215);
  ctx.font = 'bold 13px "Courier New", monospace';
  ctx.fillText(a.id === 'antiep' ? 'WARNING: CONTAINS' : '12-INCH · 1987', 256, 300);
  ctx.fillText(a.id === 'antiep' ? 'REPETITIVE BEATS' : 'UK No. 1', 256, 318);
  ctx.fillStyle = '#0b0b0b'; ctx.beginPath(); ctx.arc(256, 256, 8, 0, Math.PI * 2); ctx.fill();
  return c;
}

function notice(a) {
  const [c, ctx] = canvas(512, 700);
  ctx.fillStyle = '#f7f7f2'; ctx.fillRect(0, 0, 512, 700);
  ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.strokeRect(16, 16, 480, 668);
  ctx.fillStyle = INK; ctx.textAlign = 'center';
  ctx.font = '900 30px "Arial Black", Impact, sans-serif';
  ctx.fillText(a.id === 'section63' ? 'POLICE NOTICE' : 'ARREST RECORD', 256, 80);
  ctx.font = 'bold 18px "Courier New", monospace';
  ctx.fillText(a.date.toUpperCase(), 256, 112);
  ctx.textAlign = 'left';
  ctx.font = '900 34px "Arial Black", Impact, sans-serif';
  let y = wrap(ctx, a.title.toUpperCase(), 44, 190, 430, 40);
  ctx.font = '18px "Courier New", monospace';
  wrap(ctx, a.quote ? `"${a.quote.text}"` : a.body[0], 44, y + 20, 430, 26);
  grain(ctx, 512, 700, 0.06);
  return c;
}

function documentArt(a) {
  const [c, ctx] = canvas(512, 700);
  ctx.fillStyle = '#f3efe2'; ctx.fillRect(0, 0, 512, 700);
  ctx.fillStyle = '#7a1010'; ctx.font = 'bold 22px "Courier New", monospace';
  ctx.fillText('CONFIDENTIAL', 40, 60);
  ctx.fillStyle = INK; ctx.font = '18px "Courier New", monospace';
  ctx.fillText('10 DOWNING STREET · FILE COPY', 40, 100);
  ctx.font = 'italic 26px "Brush Script MT", "Segoe Script", cursive';
  wrap(ctx, a.quote.text, 40, 170, 430, 36);
  ctx.font = '18px "Courier New", monospace';
  wrap(ctx, 'POLICY UNIT: "Drugs are not the main issue."', 40, 520, 430, 26);
  grain(ctx, 512, 700, 0.07);
  return c;
}

function object(a) {
  const [c, ctx] = canvas(512, 320);
  ctx.fillStyle = a.id === 'tb303' ? '#c8c8c4' : '#262626'; ctx.fillRect(0, 0, 512, 320);
  ctx.fillStyle = INK; ctx.font = '900 26px "Arial Black", Impact, sans-serif';
  if (a.id === 'tb303') {
    ctx.fillText('BASS LINE  TB-303', 24, 48);
    for (let i = 0; i < 6; i += 1) { ctx.beginPath(); ctx.arc(60 + i * 75, 120, 22, 0, Math.PI * 2); ctx.fill(); }
    for (let i = 0; i < 16; i += 1) { ctx.fillStyle = i % 4 === 0 ? '#d23' : '#eee'; ctx.fillRect(20 + i * 30, 230, 24, 50); }
  } else {
    ctx.fillStyle = ACID; ctx.fillText('PIRATE RADIO', 24, 48);
    ctx.fillStyle = '#111'; ctx.fillRect(24, 80, 464, 80);
    ctx.fillStyle = HOT; ctx.font = 'bold 30px "Courier New", monospace'; ctx.fillText('FM  88 ··· 94 ··· 108', 40, 132);
    ctx.fillStyle = '#555'; for (let i = 0; i < 2; i += 1) { ctx.beginPath(); ctx.arc(140 + i * 230, 240, 55, 0, Math.PI * 2); ctx.fill(); }
  }
  return c;
}

const PAINTERS = { flyer, page, record, notice, document: documentArt, object };

/**
 * @param {import('./data.js').Archive} archive
 * @returns {HTMLCanvasElement}
 */
export function paintArchive(archive) {
  const painter = PAINTERS[archive.kind];
  if (!painter) throw new Error(`No artwork for archive kind "${archive.kind}"`);
  return painter(archive);
}
