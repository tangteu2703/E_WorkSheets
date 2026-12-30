/* =========================================================
   export.js — Xuất cây để in A3 / A2 (PNG & PDF) + hộp chọn xuất
   ========================================================= */

/* ---------- Xuất để in A3 / A2 (PNG & PDF) ----------
   Bản in được vẽ lại riêng trên canvas độ phân giải cao, không chụp màn hình:
   nền trắng, tiêu đề, lề an toàn, không nút bấm — và không đụng vào trạng
   thái mở/thu của cây đang xem. */
var PAPER = { A3:{w:420, h:297}, A2:{w:594, h:420} };
var exportOpts = { scope:'all', format:'pdf', size:'A3', orientation:'landscape' };
var PC = {
  ink:'#1d2a27', muted:'#5d6d66', line:'#d5dcd5', deep:'#13322c', cream:'#f2ead8',
  gold:'#c39a4a', son:'#a63d2a', connector:'#8b9a91', chipBg:'#eef2ee',
  male:'#2f6fb2', maleBg:'#e9f2fb', maleSoft:'#c3d9ef',
  female:'#c75d7d', femaleBg:'#fdeef2', femaleSoft:'#f3c9d6',
  deadBg:'#dcdfe0', deadBg2:'#eceeed'
};
var EL = {
  cardW:112, cardH:210, bigW:182, bigH:252, coupleGap:12, kidGap:10,
  familyGap:14, chiGap:10, chiPadX:12, chiPadTop:16, chiPadBottom:20,
  chiTitleH:42, gen1H:42
};
var SANS = '"Be Vietnam Pro", system-ui, sans-serif';
var SERIF = '"Playfair Display", Georgia, serif';

function mixWhite(hex, t){
  var n = parseInt(hex.slice(1), 16);
  var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  function m(v){ return Math.round(v + (255 - v) * t); }
  return 'rgb(' + m(r) + ',' + m(g) + ',' + m(b) + ')';
}
function printFont(ctx, weight, size, family){
  ctx.font = weight + ' ' + size + 'px ' + (family || SANS);
}
/* Thu chữ lại vừa đủ thay vì để tràn khỏi thẻ (tên dài ở bản thật cũng vậy). */
function fitPrintFont(ctx, text, weight, size, maxW, family){
  printFont(ctx, weight, size, family);
  while (size > 8 && ctx.measureText(text).width > maxW) {
    size -= 0.5;
    printFont(ctx, weight, size, family);
  }
  return size;
}
function wrapPrintText(ctx, text, maxW){
  var words = text.split(' '), lines = [], line = '';
  words.forEach(function(w){
    var trial = line ? line + ' ' + w : w;
    if (line && ctx.measureText(trial).width > maxW) { lines.push(line); line = w; }
    else line = trial;
  });
  if (line) lines.push(line);
  return lines.slice(0, 2);
}
function rrPath(ctx, x, y, w, h, r){
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}
function printLine(ctx, x1, y1, x2, y2, color, w){
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.restore();
}
function printChip(ctx, text, cx, cy, dark){
  var size = dark ? 13 : 11.5, h = dark ? 28 : 25;
  printFont(ctx, 800, size);
  var w = ctx.measureText(text).width + 30;
  ctx.save();
  rrPath(ctx, cx - w / 2, cy - h / 2, w, h, h / 2);
  ctx.fillStyle = dark ? PC.deep : '#ffffff';
  ctx.fill();
  if (!dark) { ctx.strokeStyle = PC.line; ctx.lineWidth = 1.4; ctx.stroke(); }
  ctx.fillStyle = dark ? PC.cream : PC.muted;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 0.5);
  ctx.restore();
}

/* Ảnh chân dung cho bản in: ảnh thật (R2, cho phép CORS) hoặc hình minh họa;
   người đã mất chuyển xám thật (không dựa vào CSS filter của canvas). */
var printAvatars = {};
function printAvatarKey(p){ return p.id + '|' + (p.photo || '') + '|' + (p.died ? 1 : 0); }
function grayCanvas(src, crop){
  var c = document.createElement('canvas'); c.width = 260; c.height = 260;
  var g = c.getContext('2d');
  if (crop) g.drawImage(src, crop.x, crop.y, crop.s, crop.s, 0, 0, 260, 260);
  else g.drawImage(src, 0, 0, 260, 260);
  return c;
}
function toGray(c){
  var g = c.getContext('2d'), data = g.getImageData(0, 0, c.width, c.height), d = data.data;
  for (var i = 0; i < d.length; i += 4) {
    var v = Math.round(d[i] * 0.299 + d[i+1] * 0.587 + d[i+2] * 0.114);
    d[i] = d[i+1] = d[i+2] = v;
  }
  g.putImageData(data, 0, 0);
  return c;
}
function loadSvgAvatar(p){
  return new Promise(function(resolve){
    var svg = avatarSvg(p).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="260" height="260" ');
    var url = URL.createObjectURL(new Blob([svg], {type:'image/svg+xml;charset=utf-8'}));
    var img = new Image();
    img.onload = function(){
      URL.revokeObjectURL(url);
      var c = grayCanvas(img);
      resolve(p.died ? toGray(c) : c);
    };
    img.onerror = function(){ URL.revokeObjectURL(url); resolve(null); };
    img.src = url;
  });
}
function loadPrintAvatar(p){
  var key = printAvatarKey(p);
  if (printAvatars[key]) return Promise.resolve(printAvatars[key]);
  var job = !p.photo ? loadSvgAvatar(p) : new Promise(function(resolve){
    var img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = function(){
      var s = Math.min(img.naturalWidth, img.naturalHeight);
      var c = grayCanvas(img, { x:(img.naturalWidth - s) / 2, y:(img.naturalHeight - s) / 2, s:s });
      try { resolve(p.died ? toGray(c) : c); }
      catch (err) { loadSvgAvatar(p).then(resolve); }   // ảnh không cho CORS: dùng hình minh họa
    };
    img.onerror = function(){ loadSvgAvatar(p).then(resolve); };
    img.src = p.photo;
  });
  return job.then(function(c){ printAvatars[key] = c; return c; });
}
function ensurePrintAssets(){
  var fonts = Promise.resolve();
  if (document.fonts && document.fonts.load) {
    fonts = Promise.all([
      document.fonts.load('800 32px "Be Vietnam Pro"', 'Gia phả đời chắt dâu rể'),
      document.fonts.load('700 32px "Be Vietnam Pro"', 'Gia phả đời chắt dâu rể'),
      document.fonts.load('600 32px "Be Vietnam Pro"', 'Gia phả đời chắt dâu rể'),
      document.fonts.load('800 32px "Playfair Display"', 'Gia phả gia đình Cụ ông')
    ]).catch(function(){});
  }
  return fonts.then(function(){ return Promise.all(all.map(loadPrintAvatar)); });
}

/* ---------- Bố cục cây in: đệ quy, không giới hạn số đời ----------
   Mỗi nút = một người trong họ + (các) vợ/chồng + hàng con (khi mở).
   Người đời 2 của cụ tổ chính có khung màu của chi như trên màn hình. */
var PRINT_GAP_KEYS = function(depth){ return 'g' + Math.min(depth, 6); };
function printCards(p){
  var spouses = p.unionIds.map(function(id){ return unions[id]; })
    .sort(function(a, b){ return a.order - b.order; })
    .map(function(u){ return people[u.a === p.id ? u.b : u.a]; }).filter(Boolean);
  if (spouses.length === 1) return p.sex === 'male' ? [p, spouses[0]] : [spouses[0], p];
  return [p].concat(spouses);
}
function printRowW(n, w){ return n * w + (n - 1) * EL.coupleGap; }
function layoutPrintNode(p, depth, state, gaps, big){
  var cw = big ? EL.bigW : EL.cardW, ch = big ? EL.bigH : EL.cardH;
  var isChi = !!(p.branch && p.branch.rootId === p.id);
  var kids = kidsOf(p);
  var open = kids.length > 0 && (depth === 0 || (state.all ? true : !!openNodes[p.id]));
  var cards = printCards(p);
  var node = { p:p, depth:depth, cards:cards, cw:cw, ch:ch, big:big, isChi:isChi, open:open,
               coupleW:printRowW(cards.length, cw), kids:[] };
  if (open) node.kids = kids.map(function(k){ return layoutPrintNode(people[k.id], depth + 1, state, gaps, false); });
  var gapX = depth === 0 ? EL.chiGap : EL.familyGap;
  node.kidsW = node.kids.reduce(function(s, k){ return s + k.w; }, 0) + Math.max(0, node.kids.length - 1) * gapX;
  node.gapX = gapX;
  var inner = Math.max(node.coupleW, node.kidsW);
  node.w = inner + (isChi ? EL.chiPadX * 2 : 0);
  node.headH = (isChi ? EL.chiPadTop : 0) + ch + (isChi ? EL.chiTitleH : 0) + (depth === 0 ? EL.gen1H : 0);
  node.gap = open ? gaps[PRINT_GAP_KEYS(depth)] : 0;
  node.h = node.headH + (open ? node.gap + Math.max.apply(null, node.kids.map(function(k){ return k.h; })) : 0)
         + (isChi ? EL.chiPadBottom : 0);
  return node;
}
function positionPrintNode(node, x, y){
  node.x = x; node.y = y; node.cx = x + node.w / 2;
  node.top = y + (node.depth === 0 ? EL.gen1H : 0) + (node.isChi ? EL.chiPadTop : 0);
  node.kidsTop = y + node.headH + node.gap;
  var kx = node.cx - node.kidsW / 2;
  node.kids.forEach(function(k){ positionPrintNode(k, kx, node.kidsTop); kx += k.w + node.gapX; });
}
function printBloodX(node){
  var i = node.cards.indexOf(node.p);
  return node.cx - node.coupleW / 2 + i * (node.cw + EL.coupleGap) + node.cw / 2;
}
function eachPrintNode(node, fn){ fn(node); node.kids.forEach(function(k){ eachPrintNode(k, fn); }); }
function layoutPrintTree(state, gaps){
  var trees = roots.map(function(r, i){ return layoutPrintNode(r, 0, state, gaps, i === 0); });
  var w = trees.reduce(function(s, t){ return s + t.w; }, 0) + Math.max(0, trees.length - 1) * 80;
  var x = 0;
  trees.forEach(function(t){ positionPrintNode(t, x, 0); x += t.w + 80; });
  var depth = 0;
  trees.forEach(function(t){ eachPrintNode(t, function(n){ if (n.open) depth = Math.max(depth, n.depth + 1); }); });
  return { w:Math.max(w, 1), h:Math.max.apply(null, trees.map(function(t){ return t.h; }).concat([1])),
           trees:trees, depth:depth, gaps:gaps };
}

function drawPrintCard(ctx, p, x, y, w, h, big){
  var male = p.sex === 'male';
  var color = male ? PC.male : PC.female;
  ctx.save();
  rrPath(ctx, x, y, w, h, big ? 19 : 15);
  var grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, p.died ? PC.deadBg : (male ? PC.maleBg : PC.femaleBg));
  grad.addColorStop(0.72, p.died ? PC.deadBg2 : '#ffffff');
  ctx.fillStyle = grad; ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = big ? 2.6 : 2.3;
  if (p.inlaw) ctx.setLineDash([7, 5]);
  ctx.stroke();
  ctx.setLineDash([]);

  /* Ảnh tròn, người đã mất là ảnh xám */
  var d = big ? 104 : 80, pcx = x + w / 2, pcy = y + (big ? 16 : 14) + d / 2;
  ctx.beginPath(); ctx.arc(pcx, pcy, d / 2 + 3.5, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.strokeStyle = male ? PC.maleSoft : PC.femaleSoft; ctx.lineWidth = 2.4; ctx.stroke();
  var img = printAvatars[printAvatarKey(p)];
  ctx.save();
  ctx.beginPath(); ctx.arc(pcx, pcy, d / 2, 0, Math.PI * 2); ctx.clip();
  if (img) ctx.drawImage(img, pcx - d / 2, pcy - d / 2, d, d);
  else { ctx.fillStyle = PC.chipBg; ctx.fillRect(pcx - d / 2, pcy - d / 2, d, d); }
  ctx.restore();

  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = PC.ink;
  if (big) {
    fitPrintFont(ctx, p.name, 800, 23, w - 18, SERIF);
    ctx.fillText(p.name, pcx, y + 148);
  } else {
    printFont(ctx, 800, 15.5);
    var lines = wrapPrintText(ctx, p.name, w - 12);
    var lh = 19, first = y + 124 - (lines.length - 1) * lh / 2;
    lines.forEach(function(t, i){
      fitPrintFont(ctx, t, 800, 15.5, w - 10);
      ctx.fillText(t, pcx, first + i * lh);
    });
  }

  /* Vai vế */
  var roleY = y + (big ? 182 : 164), roleH = big ? 25 : 23;
  fitPrintFont(ctx, p.role, 800, big ? 12.5 : 11.5, w - 22);
  var roleW = ctx.measureText(p.role).width + 17;
  rrPath(ctx, pcx - roleW / 2, roleY - roleH / 2, roleW, roleH, roleH / 2);
  ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.strokeStyle = PC.line; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.fillStyle = color;
  ctx.fillText(p.role, pcx, roleY + 0.5);

  var yearsText = 'Đời ' + p.gen + ' · ' + years(p);
  fitPrintFont(ctx, yearsText, p.died ? 800 : 600, big ? 13 : 11.5, w - 12);
  ctx.fillStyle = p.died ? PC.ink : PC.muted;
  ctx.fillText(yearsText, pcx, y + (big ? 216 : 191));

  /* Thứ tự trong gia đình */
  if (p.order && !p.inlaw) {
    ctx.beginPath(); ctx.arc(x + 3, y + 3, 13, 0, Math.PI * 2);
    ctx.fillStyle = PC.deep; ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = PC.cream;
    printFont(ctx, 800, 13);
    ctx.fillText(String(p.order), x + 3, y + 3.5);
  }
  ctx.restore();
}
function drawPrintBond(ctx, cx, cy, big, label){
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, big ? 14 : 12.5, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.strokeStyle = PC.line; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = PC.son; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  printFont(ctx, label ? 800 : 400, big ? 15 : 13);
  ctx.fillText(label || '♥', cx, cy + 1);
  ctx.restore();
}
function drawPrintNodeCards(ctx, node){
  var start = node.cx - node.coupleW / 2, multi = node.cards.length > 2;
  node.cards.forEach(function(p, i){
    var x = start + i * (node.cw + EL.coupleGap);
    drawPrintCard(ctx, p, x, node.top, node.cw, node.ch, node.big);
    if (i > 0) drawPrintBond(ctx, x - EL.coupleGap / 2, node.top + node.ch / 2, node.big, multi ? String(i) : '');
  });
}
/* Một đời nối xuống: trục từ cặp cha mẹ, thanh ngang, rồi cắm thẳng vào từng con đẻ. */
function printBus(ctx, stemX, stemTop, busY, targets, targetTops, color){
  printLine(ctx, stemX, stemTop, stemX, busY, color, 2.6);
  var pts = targets.concat([stemX]);
  printLine(ctx, Math.min.apply(null, pts), busY, Math.max.apply(null, pts), busY, color, 2.6);
  targets.forEach(function(t, i){ printLine(ctx, t, busY, t, targetTops[i], color, 2.6); });
}
var PRINT_GEN_LABEL = {2:'CON', 3:'CHÁU & DÂU RỂ', 4:'CHẮT', 5:'CHÚT', 6:'CHÍT'};

function drawPrintTree(ctx, scene){
  var nodes = [];
  scene.trees.forEach(function(t){ eachPrintNode(t, function(n){ nodes.push(n); }); });

  /* Khung màu từng chi */
  nodes.forEach(function(n){
    if (!n.isChi) return;
    var color = n.p.branch.color;
    ctx.save();
    rrPath(ctx, n.x, n.y, n.w, n.h, 17);
    ctx.fillStyle = mixWhite(color, 0.94); ctx.fill();
    ctx.strokeStyle = mixWhite(color, 0.62); ctx.lineWidth = 1.6; ctx.stroke();
    ctx.clip();
    ctx.fillStyle = color;
    ctx.fillRect(n.x, n.y, n.w, 5);
    ctx.restore();
  });

  /* Đường dây trước, thẻ đè lên sau */
  nodes.forEach(function(n){
    if (!n.open || !n.kids.length) return;
    var color = n.depth === 0 ? PC.connector : (n.p.branch ? n.p.branch.color : PC.connector);
    var stemTop = n.top + n.ch + (n.isChi ? EL.chiTitleH - 8 : 0);
    var busY = n.kidsTop - 24;
    printBus(ctx, n.cx, stemTop, busY,
      n.kids.map(printBloodX), n.kids.map(function(k){ return k.top; }), color);
    if (n.depth === 0) {
      // Đoạn từ thanh ngang xuống từng chi tô màu của chi đó
      n.kids.forEach(function(k){
        if (k.p.branch) printLine(ctx, printBloodX(k), busY, printBloodX(k), k.top, k.p.branch.color, 2.8);
      });
    }
  });

  /* Nhãn từng đời, nằm giữa khoảng nối */
  scene.trees.forEach(function(t, i){
    printChip(ctx, i === 0 ? 'ĐỜI 1 · CÁC CỤ' : 'NHÁNH CHƯA GẮN VÀO CÂY', t.cx, 15, true);
  });
  nodes.forEach(function(n){
    if (!n.open || !n.kids.length) return;
    var g = n.p.gen + 1;
    var stemTop = n.top + n.ch + (n.isChi ? EL.chiTitleH - 8 : 0);
    var label = 'ĐỜI ' + g + (n.depth === 0 ? ' · ' + n.kids.length + ' NGƯỜI CON' : (PRINT_GEN_LABEL[g] ? ' · ' + PRINT_GEN_LABEL[g] : ''));
    printChip(ctx, label, n.cx, (stemTop + n.kidsTop - 24) / 2, n.depth <= 1);
  });

  /* Thẻ người + tên chi */
  nodes.forEach(function(n){
    drawPrintNodeCards(ctx, n);
    if (!n.isChi) return;
    var b = n.p.branch;
    ctx.save();
    ctx.textBaseline = 'middle';
    var main = 'CHI ' + b.n, rest = '  ·  ' + branchCount(b) + ' người';
    printFont(ctx, 800, 15);
    var mainW = ctx.measureText(main).width;
    printFont(ctx, 700, 12.5);
    var restW = ctx.measureText(rest).width;
    var tx = n.cx - (mainW + restW) / 2, ty = n.top + n.ch + 20;
    ctx.textAlign = 'left';
    printFont(ctx, 800, 15); ctx.fillStyle = b.color; ctx.fillText(main, tx, ty);
    printFont(ctx, 700, 12.5); ctx.fillStyle = PC.muted; ctx.fillText(rest, tx + mainW, ty);
    ctx.restore();
  });
}

function printLegend(ctx, W, H, u){
  var items = [
    {kind:'male', text:'Nam'}, {kind:'female', text:'Nữ'},
    {kind:'dashed', text:'Viền đứt — con dâu / con rể'},
    {kind:'gray', text:'Nền & ảnh xám — đã mất'},
    {kind:'blood', text:'Đường huyết thống'}, {kind:'heart', text:'Vợ chồng'}
  ];
  printFont(ctx, 600, 4.1 * u);
  items.forEach(function(it){ it.w = 8.6 * u + ctx.measureText(it.text).width; });
  var total = items.reduce(function(s, i){ return s + i.w; }, 0) + (items.length - 1) * 7 * u;
  var scale = Math.min(1, (W - 30 * u) / total);
  ctx.save();
  ctx.translate(W / 2, H - 12.6 * u);
  ctx.scale(scale, scale);
  var x = -total / 2;
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  items.forEach(function(it){
    ctx.save();
    if (it.kind === 'heart') {
      ctx.fillStyle = PC.son; ctx.textAlign = 'center';
      printFont(ctx, 400, 5.4 * u);
      ctx.fillText('♥', x + 3.2 * u, 0.2 * u);
    } else if (it.kind === 'blood') {
      printLine(ctx, x, 0, x + 6.6 * u, 0, PC.son, 0.9 * u);
    } else {
      rrPath(ctx, x, -2.2 * u, 6.6 * u, 4.4 * u, 1.2 * u);
      ctx.fillStyle = it.kind === 'male' ? PC.maleBg : it.kind === 'female' ? PC.femaleBg
                    : it.kind === 'gray' ? '#9a9a9a' : '#ffffff';
      ctx.fill();
      ctx.strokeStyle = it.kind === 'male' ? PC.male : it.kind === 'female' ? PC.female : PC.muted;
      ctx.lineWidth = 0.55 * u;
      if (it.kind === 'dashed') ctx.setLineDash([1.6 * u, 1.2 * u]);
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = PC.muted;
    printFont(ctx, 600, 4.1 * u);
    ctx.fillText(it.text, x + 8.6 * u, 0.2 * u);
    x += it.w + 7 * u;
  });
  ctx.restore();
}

/* Cả khung in: viền, tiêu đề, cây vừa trọn phần giữa, chú thích ở chân. */
function drawPrintPoster(ctx, W, H, opts){
  var u = Math.max(W, H) / 420;   /* 1 đơn vị ≈ 1 mm ở khổ A3, A2 giữ nguyên tỉ lệ */
  var state = { all:opts.scope === 'all' };
  var gaps = { g0:100, g1:90, g2:84, g3:84, g4:84, g5:84, g6:84 };
  var scene = layoutPrintTree(state, gaps);

  var areaX = 13 * u, areaW = W - 26 * u, areaY = 50 * u, areaH = H - 50 * u - 35 * u;
  /* Cây nhiều chi rất ngang: giãn khoảng cách giữa các đời cho vừa chiều cao trang,
     thẻ không bị méo, có trần để giấy dọc không thưa quá đáng. */
  var present = [];
  for (var lv = 0; lv < scene.depth; lv++) present.push(PRINT_GAP_KEYS(lv));
  var desiredH = scene.w * areaH / areaW;
  var extra = Math.max(0, Math.min(desiredH - scene.h, present.length * 190));
  if (extra > 0 && present.length) {
    var weights = { g0:0.9 };
    var wSum = present.reduce(function(s, k){ return s + (weights[k] || 1); }, 0);
    present.forEach(function(k){ gaps[k] += extra * (weights[k] || 1) / wSum; });
    scene = layoutPrintTree(state, gaps);
  }

  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  /* Viền khung treo: đường xanh đậm ngoài, đường vàng trong, trám ở bốn góc */
  ctx.strokeStyle = PC.deep; ctx.lineWidth = 0.55 * u;
  ctx.strokeRect(6 * u, 6 * u, W - 12 * u, H - 12 * u);
  ctx.strokeStyle = PC.gold; ctx.lineWidth = 0.3 * u;
  ctx.strokeRect(8.6 * u, 8.6 * u, W - 17.2 * u, H - 17.2 * u);
  ctx.fillStyle = PC.gold;
  [[8.6, 8.6], [W / u - 8.6, 8.6], [8.6, H / u - 8.6], [W / u - 8.6, H / u - 8.6]].forEach(function(pt){
    ctx.save();
    ctx.translate(pt[0] * u, pt[1] * u); ctx.rotate(Math.PI / 4);
    ctx.fillRect(-1.5 * u, -1.5 * u, 3 * u, 3 * u);
    ctx.restore();
  });

  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = PC.deep;
  printFont(ctx, 800, 17.5 * u, SERIF);
  ctx.fillText(siteSettings.title || 'Gia phả gia đình', W / 2, 26.5 * u);
  ctx.fillStyle = PC.muted;
  printFont(ctx, 600, 4.9 * u);
  var rootNames = roots.length ? printCards(roots[0]).map(function(p){ return p.name; }).join(' · ') : '';
  ctx.fillText(rootNames + (rootNames ? ' — ' : '') + (opts.scope === 'all'
    ? maxGen + ' đời · ' + branches.length + ' chi · ' + all.filter(function(p){ return p.inView; }).length + ' thành viên'
    : 'phần cây đang mở') + (GP.mode === 'demo' ? ' · dữ liệu mẫu' : ''), W / 2, 38.5 * u);
  printLine(ctx, W / 2 - 40 * u, 44.5 * u, W / 2 - 4.5 * u, 44.5 * u, PC.gold, 0.4 * u);
  printLine(ctx, W / 2 + 4.5 * u, 44.5 * u, W / 2 + 40 * u, 44.5 * u, PC.gold, 0.4 * u);
  ctx.save();
  ctx.translate(W / 2, 44.5 * u); ctx.rotate(Math.PI / 4);
  ctx.fillStyle = PC.son;
  ctx.fillRect(-1.6 * u, -1.6 * u, 3.2 * u, 3.2 * u);
  ctx.restore();

  var scale = Math.min(areaW / scene.w, areaH / scene.h);
  ctx.translate(areaX + (areaW - scene.w * scale) / 2, areaY + (areaH - scene.h * scale) / 2);
  ctx.scale(scale, scale);
  drawPrintTree(ctx, scene);
  ctx.restore();

  /* Bốn câu ca dao ở chân khung in, trên dòng chú thích */
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = PC.deep;
  ctx.font = 'italic 600 ' + (5.6 * u) + 'px ' + SERIF;
  ctx.fillText('Cây có gốc mới nở cành xanh lá · Nước có nguồn mới bể rộng sông sâu', W / 2, H - 27.5 * u);
  ctx.fillText('Người ta nguồn gốc từ đâu? · Có tổ tiên trước, rồi sau có mình.', W / 2, H - 20 * u);
  printLegend(ctx, W, H, u);
}

function exportDimsFor(opts){
  var p = PAPER[opts.size];
  var wmm = opts.orientation === 'landscape' ? p.w : p.h;
  var hmm = opts.orientation === 'landscape' ? p.h : p.w;
  return {
    wmm:wmm, hmm:hmm,
    w:Math.round(wmm / 25.4 * 300), h:Math.round(hmm / 25.4 * 300)
  };
}
function exportFilename(opts){
  return 'gia-pha-gia-dinh-' + opts.size
    + (opts.orientation === 'portrait' ? '-doc' : '')
    + (opts.scope === 'current' ? '-phan-dang-mo' : '')
    + '.' + opts.format;
}
/* Canvas quá lớn bị một số trình duyệt cắt lặng lẽ: thử thật ở góc xa,
   không được thì hạ dần và báo đúng kích thước px đã xuất. */
function pickCanvasSize(w, h){
  var scales = [1, 0.85, 0.7, 0.58, 0.46, 0.36];
  for (var i = 0; i < scales.length; i++) {
    var cw = Math.round(w * scales[i]), ch = Math.round(h * scales[i]);
    try {
      var c = document.createElement('canvas');
      c.width = cw; c.height = ch;
      if (c.width !== cw || c.height !== ch) continue;
      var g = c.getContext('2d');
      if (!g) continue;
      g.fillStyle = '#ff0000';
      g.fillRect(cw - 2, ch - 2, 2, 2);
      var px = g.getImageData(cw - 1, ch - 1, 1, 1).data;
      c.width = 1; c.height = 1;
      if (px[0] > 200) return { w:cw, h:ch, scale:scales[i] };
    } catch (err) { /* thử mức thấp hơn */ }
  }
  throw new Error('Trình duyệt không tạo được ảnh độ phân giải cao.');
}
function canvasBlob(c, type, quality){
  return new Promise(function(resolve, reject){
    c.toBlob(function(b){
      if (b) resolve(b); else reject(new Error('Không tạo được file ảnh.'));
    }, type, quality);
  });
}
/* PDF một trang, MediaBox đúng khổ giấy, ảnh 300 dpi phủ trọn trang. */
function buildPrintPdf(jpeg, imgW, imgH, wmm, hmm){
  var pw = Math.round(wmm * 72 / 25.4 * 100) / 100;
  var ph = Math.round(hmm * 72 / 25.4 * 100) / 100;
  var enc = new TextEncoder(), parts = [], offsets = [], len = 0;
  function push(x){
    var b = typeof x === 'string' ? enc.encode(x) : x;
    parts.push(b); len += b.length;
  }
  function obj(n, body){
    offsets[n] = len;
    push(n + ' 0 obj\n');
    body.forEach(push);
    push('\nendobj\n');
  }
  var content = 'q ' + pw + ' 0 0 ' + ph + ' 0 0 cm /Im0 Do Q';
  push('%PDF-1.4\n');
  obj(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
  obj(2, ['<< /Type /Pages /Kids [3 0 R] /Count 1 >>']);
  obj(3, ['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pw + ' ' + ph + '] '
        + '/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>']);
  obj(4, ['<< /Type /XObject /Subtype /Image /Width ' + imgW + ' /Height ' + imgH
        + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '
        + jpeg.length + ' >>\nstream\n', jpeg, '\nendstream']);
  obj(5, ['<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream']);
  var xref = len;
  var out = 'xref\n0 6\n0000000000 65535 f \n';
  for (var n = 1; n <= 5; n++) out += String(offsets[n]).padStart(10, '0') + ' 00000 n \n';
  push(out + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  return new Blob(parts, {type:'application/pdf'});
}
async function createExportFile(opts){
  await ensurePrintAssets();
  var dims = exportDimsFor(opts);
  var picked = pickCanvasSize(dims.w, dims.h);
  var c = document.createElement('canvas');
  c.width = picked.w; c.height = picked.h;
  drawPrintPoster(c.getContext('2d'), picked.w, picked.h, opts);
  var blob;
  if (opts.format === 'png') {
    blob = await canvasBlob(c, 'image/png');
  } else {
    var jpg = await canvasBlob(c, 'image/jpeg', 0.94);
    blob = buildPrintPdf(new Uint8Array(await jpg.arrayBuffer()),
                         picked.w, picked.h, dims.wmm, dims.hmm);
  }
  c.width = 1; c.height = 1;
  return {
    blob:blob, filename:exportFilename(opts),
    width:picked.w, height:picked.h, scaled:picked.scale < 1, dims:dims
  };
}
window.GiaPhaPrint = { createFile:createExportFile, dims:exportDimsFor, filename:exportFilename };

/* ---------- Hộp chọn xuất file ---------- */
var exportOverlay = document.getElementById('exportOverlay');
var exportInfo = document.getElementById('exportInfo');
var exportStatus = document.getElementById('exportStatus');
var exportGo = document.getElementById('exportGo');
var previewToken = 0;
function fmtPx(n){ return n.toLocaleString('vi-VN'); }
async function renderExportPreview(){
  var token = ++previewToken;
  await ensurePrintAssets();
  if (token !== previewToken) return;
  var dims = exportDimsFor(exportOpts);
  var c = document.getElementById('exportPreview');
  var long = 1240;
  if (dims.w >= dims.h) { c.width = long; c.height = Math.round(long * dims.h / dims.w); }
  else { c.height = long; c.width = Math.round(long * dims.w / dims.h); }
  c.style.width = dims.w >= dims.h ? '100%' : 'auto';
  c.style.height = dims.w >= dims.h ? 'auto' : '50vh';
  drawPrintPoster(c.getContext('2d'), c.width, c.height, exportOpts);
}
function syncExportUI(){
  exportOverlay.querySelectorAll('[data-exp-group]').forEach(function(group){
    var key = group.dataset.expGroup;
    group.querySelectorAll('[data-exp-value]').forEach(function(btn){
      btn.setAttribute('aria-pressed', String(btn.dataset.expValue === exportOpts[key]));
    });
  });
  var d = exportDimsFor(exportOpts);
  var huong = exportOpts.orientation === 'landscape' ? 'ngang' : 'dọc';
  exportInfo.innerHTML = exportOpts.format === 'pdf'
    ? 'PDF ' + exportOpts.size + ' ' + huong + ' · ' + d.wmm + ' × ' + d.hmm + ' mm · 1 trang · '
      + fmtPx(d.w) + ' × ' + fmtPx(d.h) + ' px (300 dpi) <span>— ' + exportFilename(exportOpts)
      + '. Ra tiệm bảo in đúng khổ ' + exportOpts.size + ', tỉ lệ 100%, không phóng vừa trang.</span>'
    : 'PNG ' + exportOpts.size + ' ' + huong + ' · ' + fmtPx(d.w) + ' × ' + fmtPx(d.h) + ' px <span>(300 dpi ở khổ '
      + d.wmm + ' × ' + d.hmm + ' mm) — ' + exportFilename(exportOpts) + '.</span>';
  exportGo.textContent = 'Tải ' + exportOpts.format.toUpperCase() + ' ' + exportOpts.size;
  renderExportPreview();
}
function setExportStatus(text, kind){
  exportStatus.textContent = text || '';
  exportStatus.className = 'export-status' + (text ? ' show ' + (kind || '') : '');
}
function openExport(){
  setExportStatus('');
  exportOverlay.classList.add('open');
  syncExportUI();
}
function closeExport(){ exportOverlay.classList.remove('open'); }
document.getElementById('closeExport').addEventListener('click', closeExport);
document.getElementById('cancelExport').addEventListener('click', closeExport);
exportOverlay.addEventListener('click', function(e){
  if (e.target === exportOverlay) { closeExport(); return; }
  var btn = e.target.closest('[data-exp-value]');
  if (!btn) return;
  exportOpts[btn.closest('[data-exp-group]').dataset.expGroup] = btn.dataset.expValue;
  setExportStatus('');
  syncExportUI();
});
document.addEventListener('keydown', function(e){ if (e.key === 'Escape') closeExport(); });

exportGo.addEventListener('click', async function(){
  var opts = {
    scope:exportOpts.scope, format:exportOpts.format,
    size:exportOpts.size, orientation:exportOpts.orientation
  };
  exportGo.disabled = true;
  exportGo.textContent = 'Đang tạo file…';
  setExportStatus('Đang vẽ cây ở độ phân giải in, khổ lớn có thể mất vài giây…');
  try {
    await new Promise(function(r){ setTimeout(r, 40); });
    var file = await createExportFile(opts);
    var url = URL.createObjectURL(file.blob);
    var a = document.createElement('a');
    a.href = url; a.download = file.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 6000);
    setExportStatus('Đã tải ' + file.filename + ' — ' + file.dims.wmm + ' × ' + file.dims.hmm
      + ' mm, ' + fmtPx(file.width) + ' × ' + fmtPx(file.height) + ' px'
      + (file.scaled
          ? '. Trình duyệt này không cho canvas đủ 300 dpi nên đã xuất mức cao nhất khả thi; mở trên máy tính sẽ ra đủ '
            + fmtPx(file.dims.w) + ' × ' + fmtPx(file.dims.h) + ' px.'
          : ' (đủ 300 dpi).'), 'ok');
  } catch (err) {
    setExportStatus('Chưa tạo được file: ' + (err && err.message ? err.message : err)
      + ' Anh thử lại, hoặc mở trên máy tính nếu đang dùng điện thoại.', 'err');
  } finally {
    exportGo.disabled = false;
    exportGo.textContent = 'Tải ' + exportOpts.format.toUpperCase() + ' ' + exportOpts.size;
  }
});

