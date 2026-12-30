/* =========================================================
   tree.js — Vẽ cây gia phả, mở/thu từng nhà, zoom & kéo cây
   ========================================================= */

/* ---------- Thẻ người ----------
   Chế độ sửa (admin): thêm tay nắm ⠿ để kéo thả và nút + để thêm con ngay trên thẻ. */

function isEditMode(){ return document.body.classList.contains('gp-edit'); }
function card(p, cls, anchor, linked, note){
  var edit = isEditMode();
  var fcls = (treeFilter === 'all' || selectedChi()) ? '' : (filterMatch(p) ? ' match' : ' dim');
  return '<button type="button" class="person ' + p.sex + (p.inlaw ? ' inlaw' : '')
    + (p.died ? ' deceased' : '') + (linked ? ' linked' : '') + fcls + ' ' + (cls||'') + '"'
    + (anchor ? ' id="person-' + p.id + '"' : '')
    + ' data-person="' + p.id + '" aria-label="Xem hồ sơ ' + esc(p.name) + '">'
    + (p.order && !p.inlaw ? '<span class="order" title="Thứ ' + p.order + ' trong gia đình">' + p.order + '</span>' : '')
    + (edit ? '<span class="drag-handle" data-drag="' + p.id + '" title="Kéo thả vào thẻ cha/mẹ để đổi cha mẹ" aria-hidden="true">⠿</span>'
            + '<span class="card-add" data-add-child="' + p.id + '" title="Thêm con của ' + esc(p.name) + '" aria-hidden="true">+</span>' : '')
    + '<span class="photo">' + avatar(p) + '</span>'
    + '<span class="p-name">' + esc(p.name) + '</span>'
    + '<span class="p-role">' + esc(p.role) + '</span>'
    + '<span class="p-years" style="display:block">Đời ' + p.gen + ' · ' + esc(years(p)) + '</span>'
    + (note ? '<span class="p-note">' + esc(note) + '</span>' : '')
    + '</button>';
}
/* Một người trong họ cùng (các) vợ/chồng. Đường huyết thống chỉ cắm vào người trong họ.
   Một vợ/chồng: chồng bên trái, vợ bên phải. Nhiều vợ/chồng: người trong họ đứng đầu. */
function coupleHtml(p, cls, linkBlood, note){
  var spouses = p.unionIds.map(function(id){ return unions[id]; })
    .sort(function(a, b){ return a.order - b.order; })
    .map(function(u){ return people[u.a === p.id ? u.b : u.a]; })
    .filter(Boolean);
  if (!spouses.length) return '<div class="couple">' + card(p, cls, true, linkBlood, note) + '</div>';
  if (spouses.length === 1) {
    var s = spouses[0];
    var left = p.sex === 'male' ? p : s, right = p.sex === 'male' ? s : p;
    return '<div class="couple">' + card(left, cls, true, linkBlood && left === p, left === p ? note : '')
         + '<span class="bond" aria-hidden="true">♥</span>'
         + card(right, cls, true, linkBlood && right === p, right === p ? note : '') + '</div>';
  }
  return '<div class="couple">' + card(p, cls, true, linkBlood, note) + spouses.map(function(s, i){
      return '<span class="bond" aria-hidden="true" title="Vợ/chồng thứ ' + (i + 1) + '">' + (i + 1) + '</span>' + card(s, cls, true, false);
    }).join('') + '</div>';
}
function branchCount(b){
  return all.filter(function(p){ return p.branch === b; }).length;
}
function kidsOf(p){
  var out = [];
  GP.hostUnions(p).forEach(function(u){ u.kids.forEach(function(k){ out.push({id:k, union:u}); }); });
  return out;
}
var GEN_LABEL = {2:'Con', 3:'Cháu & dâu rể', 4:'Chắt', 5:'Chút', 6:'Chít'};

/* ---------- Một cây duy nhất: nhánh mở ngay tại chỗ ---------- */
var viewport = document.getElementById('treeViewport');
var canvas = document.getElementById('treeCanvas');
var zoomLabel = document.getElementById('zoomLabel');
// Mặc định không mở nhà nào: chỉ Đời 1 + Đời 2. Khóa = id người đang mở xem con.
var openNodes = {};
var selectedId = null;
var view = {s:1, tx:0, ty:0};
var treeViewEl = document.getElementById('treeView');
// Chế độ toàn màn hình (trình chiếu): khung cây chiếm trọn màn hình, kéo được cả dọc.
function isTreeFullscreen(){ return treeViewEl.classList.contains('is-fullscreen'); }

function isChiOpen(b){ return !!openNodes[b.rootId]; }
function isOpen(p){ return !!openNodes[p.id]; }
/* Nút của riêng một nhà, nằm dưới cặp vợ chồng — không dính tới click vào thẻ người.
   Đang thu: chỉ hứa mở đúng đời con ngay sau. Đang mở: thu lại toàn bộ đời sau của nhà này. */
function nodeToggle(open, kidCount, nextGen, attr){
  return '<div class="node-toggle-wrap"><button type="button" class="node-toggle" ' + attr
    + ' aria-expanded="' + open + '">'
    + (open
        ? '<span class="sign">－</span> Thu lại nhà này'
        : '<span class="sign">＋</span> Xem con (' + kidCount + ') · Đời ' + nextGen)
    + '</button></div>';
}
/* Một nhà bất kỳ đời nào: cặp vợ chồng + nút mở con + (khi mở) hàng con, mỗi con lại là một nhà.
   Người đời 2 của cụ tổ chính được bọc trong khung màu của chi. */
function nodeHtml(p, note){
  var kids = kidsOf(p), open = kids.length && isOpen(p);
  var isChi = p.branch && p.branch.rootId === p.id;
  var multi = GP.hostUnions(p).filter(function(u){ return u.kids.length; }).length > 1;
  var html = coupleHtml(p, '', !!p.parentUnionId, note);
  if (isChi) {
    var b = p.branch;
    html += '<div class="chi-title"><b>Chi ' + b.n + '</b><span>· ' + branchCount(b) + ' người'
          + (b.name ? ' · ' + esc(b.name) : '') + '</span></div>';
  }
  if (kids.length) {
    html += nodeToggle(open, kids.length, p.gen + 1, 'data-toggle="' + p.id + '"');
    if (open) {
      var g = p.gen + 1;
      html += '<div class="stem colored"><span class="vline"></span>'
            + '<span class="gen-chip' + (g >= 4 ? ' small' : '') + '">Đời ' + g + (GEN_LABEL[g] ? ' · ' + GEN_LABEL[g] : '') + '</span>'
            + '<span class="vline"></span></div>'
            + '<div class="families" data-bus><span class="bus"></span>'
            + kids.map(function(k){
                var other = k.union.a === p.id ? k.union.b : k.union.a;
                var tag = multi ? (other ? 'Con ' + (people[other].sex === 'female' ? 'bà ' : 'ông ') + people[other].name : 'Con riêng') : '';
                return nodeHtml(people[k.id], tag);
              }).join('') + '</div>';
    }
  }
  if (isChi) {
    return '<div class="chi-col' + (open ? ' open' : '') + '" style="--chi:' + p.branch.color + '"><div class="chi-box">'
         + html + '</div></div>';
  }
  return '<div class="family' + (open ? ' open' : '') + '">' + html + '</div>';
}
/* Phía trên đỉnh cây: cha / mẹ của người đang làm gốc — bấm để lên một đời (đi được cả đường cha lẫn đường mẹ).
   Admin: thêm cha/mẹ ngay tại đây khi còn thiếu. */
function upChipsHtml(r){
  var ps = r.parentIds.map(function(id){ return people[id]; }).filter(Boolean)
    .sort(function(a, b){ return a.sex === b.sex ? 0 : (a.sex === 'male' ? -1 : 1); });
  var html = ps.map(function(p){
    return '<button type="button" class="up-chip ' + p.sex + '" data-view-root="' + p.id + '" title="Xem cây từ ' + esc(p.name) + '">'
      + '<span class="up-arrow" aria-hidden="true">↑</span><span class="photo">' + avatar(p) + '</span>'
      + '<span class="up-text"><small>' + (p.sex === 'male' ? 'Cha' : 'Mẹ') + ' của ' + esc(r.name) + '</small><b>' + esc(p.name) + '</b></span></button>';
  }).join('');
  if (ps.length < 2) {
    html += '<button type="button" class="up-chip add admin-only" data-admin="add-parent" data-id="' + r.id + '">'
      + '<span class="up-arrow" aria-hidden="true">↑</span><span class="up-text"><b>Thêm ' + (ps.length ? (ps[0].sex === 'male' ? 'mẹ' : 'cha') : 'cha / mẹ') + '</b><small>Đời trên của ' + esc(r.name) + '</small></span></button>';
  }
  // Chưa có cha mẹ: chỉ còn nút thêm của admin → cả hàng ẩn với người xem thường
  return html ? '<div class="up-chips' + (ps.length ? '' : ' admin-only') + '">' + html + '</div>' : '';
}
/* Một gốc: luôn hiện sẵn đời con. Gốc phụ = nhánh chưa gắn vào cây chính.
   chi: khi lọc theo chi, người đứng đầu chi được vẽ làm gốc của cây. */
function rootHtml(r, main, chi){
  var kids = kidsOf(r);
  var label = chi ? 'Chi ' + chi.n + (chi.name ? ' · ' + esc(chi.name) : '') + ' · Đời ' + r.gen
            : (main ? 'Đời 1 · ' + (r.parentIds.length ? 'Gốc đang xem' : 'Các cụ') : 'Nhánh chưa gắn vào cây chính');
  var html = '<div class="tree-root' + (main ? ' main' : ' loose') + (chi ? ' chi-view' : '') + '"'
    + (chi ? ' style="--chi:' + chi.color + '"' : '') + '>'
    + (main && !chi ? upChipsHtml(r) : '')
    + '<div class="gen-center"><span class="gen-chip">' + label + '</span></div>'
    + (main ? '' : '<p class="loose-hint admin-only">Kéo tay nắm ⠿ của người này thả vào thẻ cha/mẹ để gắn vào cây.</p>')
    + coupleHtml(r, main ? 'big' : '', false);
  if (kids.length) {
    html += '<div class="stem' + (chi ? ' colored' : '') + '"><span class="vline"></span><span class="gen-chip">Đời ' + (r.gen + 1) + ' · '
          + kids.length + ' người con</span><span class="vline"></span></div>'
          + '<div class="chi-row" data-bus><span class="bus"></span>'
          + kids.map(function(k){ return nodeHtml(people[k.id]); }).join('') + '</div>';
  }
  return html + '</div>';
}

// Tọa độ trong cây theo kích thước gốc (chưa co giãn) — đúng cả khi cây đang thu nhỏ.
function offsetWithin(el, ancestor){
  var x = 0, y = 0;
  while (el && el !== ancestor) {
    x += el.offsetLeft; y += el.offsetTop;
    el = el.offsetParent;
  }
  return {x:x, y:y};
}
// Kẻ thanh ngang nối từ trục của cha mẹ tới đúng tâm thẻ của từng người con đẻ.
function positionBuses(){
  canvas.querySelectorAll('[data-bus]').forEach(function(box){
    var bus = box.querySelector(':scope > .bus'); if (!bus) return;
    var targets = Array.prototype.filter.call(
      box.querySelectorAll('.person.linked'),
      function(el){ return el.closest('[data-bus]') === box; });
    if (!targets.length) { bus.style.display = 'none'; return; }
    var points = targets.map(function(el){
      return offsetWithin(el, box).x + el.offsetWidth / 2;
    });
    points.push(box.offsetWidth / 2);   // trục dọc từ cặp cha mẹ ở đời trên
    var min = Math.min.apply(null, points), max = Math.max.apply(null, points);
    bus.style.display = '';
    bus.style.left = min + 'px';
    bus.style.width = Math.max(max - min, 0) + 'px';
  });
}

/* Cây tự co nhỏ lại cho vừa màn hình; zoom tay thì kéo để xem từng nhà. */
function fitScale(){
  if (isTreeFullscreen()) {
    // Trình chiếu: vừa cả chiều ngang lẫn chiều cao, cho phép phóng to hơn 100% để chữ to, rõ.
    return Math.min(1.5,
      viewport.clientWidth / canvas.offsetWidth,
      viewport.clientHeight / canvas.offsetHeight);
  }
  return Math.min(1, viewport.clientWidth / canvas.offsetWidth);
}
function applyView(){
  var w = canvas.offsetWidth * view.s, vw = viewport.clientWidth;
  view.tx = w <= vw ? (vw - w) / 2 : Math.min(0, Math.max(vw - w, view.tx));
  if (isTreeFullscreen()) {
    var h = canvas.offsetHeight * view.s, vh = viewport.clientHeight;
    view.ty = h <= vh ? (vh - h) / 2 : Math.min(0, Math.max(vh - h, view.ty));
    viewport.style.height = '';
  } else {
    view.ty = 0;
    // Trên điện thoại chừa thêm dải trống ở đáy cho cụm zoom nổi, không che cây.
    viewport.style.height = (canvas.offsetHeight * view.s + (window.innerWidth <= 640 ? 48 : 0)) + 'px';
  }
  canvas.style.transform = 'translate(' + view.tx + 'px,' + view.ty + 'px) scale(' + view.s + ')';
  zoomLabel.textContent = Math.round(view.s * 100) + '%';
}
function fitTree(){ view.s = fitScale(); view.tx = 0; view.ty = 0; applyView(); }
/* Điện thoại: không ép cả 5 chi vào màn hình nhỏ (chữ còn ~26%, không bấm nổi).
   Mặc định mở ở cỡ đọc/bấm được, căn giữa các cụ hoặc nhà đang mở, kéo ngang
   hay chụm tay để xem tiếp; nút "Vừa khung" mới là xem toàn cảnh.
   Mở nhiều chi cùng lúc (Show all) thì tự co toàn cảnh như máy tính. */
function defaultTreeView(){
  if (window.innerWidth > 640 || isTreeFullscreen()) { fitTree(); return; }
  var openChis = branches.filter(isChiOpen).length;
  if (openChis > 1) { fitTree(); return; }
  view.s = Math.max(fitScale(), Math.min(0.95, viewport.clientWidth / 385));
  var opened = canvas.querySelectorAll('.family.open');
  var target = opened[opened.length - 1] || canvas.querySelector('.chi-col.open');
  var cx = target
    ? offsetWithin(target, canvas).x + target.offsetWidth / 2
    : canvas.offsetWidth / 2;
  view.tx = viewport.clientWidth / 2 - cx * view.s;
  applyView();
}
function zoomBy(factor, centerX, centerY){
  var c = centerX == null ? viewport.clientWidth / 2 : centerX;
  var cy = centerY == null ? viewport.clientHeight / 2 : centerY;
  var old = view.s;
  view.s = Math.min(isTreeFullscreen() ? 2.5 : 1.5, Math.max(0.12, view.s * factor));
  view.tx = c - (c - view.tx) * (view.s / old);
  view.ty = cy - (cy - view.ty) * (view.s / old);
  applyView();
}

function renderTree(fit){
  if (!all.length) {
    canvas.innerHTML = '<div class="tree-empty"><b>Gia phả chưa có ai.</b>'
      + '<span class="admin-hide">Quản trị viên đăng nhập để bắt đầu nhập dữ liệu.</span>'
      + '<span class="admin-only"><button type="button" class="tool-btn primary" data-admin="add-root"><span class="plus">+</span> Thêm cụ tổ (đời 1)</button>'
      + ' <button type="button" class="tool-btn secondary" data-admin="import-sample">Nạp dữ liệu mẫu để thử</button></span></div>';
    if (fit === false) applyView(); else fitTree();
    return;
  }
  var chi = selectedChi();
  var loose = document.body.classList.contains('gp-admin') ? looseRoots : [];
  canvas.innerHTML = '<div class="tree-forest">'
    + (chi ? rootHtml(chi.child, true, chi)
           : roots.concat(loose).map(function(r, i){ return rootHtml(r, i === 0); }).join('')) + '</div>';
  markSelected();
  positionBuses();
  if (fit === false) applyView(); else defaultTreeView();
}
function markSelected(){
  canvas.querySelectorAll('.person.selected').forEach(function(el){ el.classList.remove('selected'); });
  if (!selectedId) return;
  var el = document.getElementById('person-' + selectedId);
  if (el) el.classList.add('selected');
}

/* Mở một nhà thì chỉ mở thêm nhà đó — các nhà khác đang mở vẫn giữ nguyên.
   Thu lại thì đóng luôn mọi đời sau của nhà đó. */
function closeNode(id){
  delete openNodes[id];
  (people[id] ? people[id].childIds : []).forEach(closeNode);
}
function toggleNode(id){
  if (openNodes[id]) closeNode(id);
  else openNodes[id] = true;
  renderTree(true);
}
/* Người đứng "chủ" thẻ: chính họ nếu là người trong họ (theo gốc đang xem), không thì người vợ/chồng trong họ. */
function ownerOf(p){
  if (!p.inlaw || roots.indexOf(p) >= 0) return p;
  for (var i = 0; i < p.unionIds.length; i++) {
    var u = unions[p.unionIds[i]];
    if (u.host !== p.id) return people[u.host];
  }
  return p;
}
/* Mở đúng đường từ gốc tới một người để thẻ của họ hiện trên cây.
   Người nằm ngoài cây đang xem (đời trên, họ bên kia…) → tự đổi gốc sang tổ tiên chứa họ. */
function revealPerson(id, only){
  if (!people[id]) return;
  // Người thuộc nhánh rời đang vẽ cho admin (vừa thêm "người gốc mới") → giữ nguyên gốc, không nhảy cây
  var inLoose = document.body.classList.contains('gp-admin')
    && looseRoots.some(function(r){ return GP.inViewOf(r.id, id); });
  if (!people[id].inView && !inLoose) {
    var nr = GP.rootContaining(id);
    if (nr && nr !== GP.viewRootId) {
      GP.setView(nr, true);
      openNodes = {}; treeFilter = 'all';
      if (typeof refreshAround === 'function') refreshAround();
    }
  }
  var chi = selectedChi();
  if (chi && people[id] && people[id].branch !== chi) {   // người ngoài chi đang lọc → về cây đầy đủ
    treeFilter = 'all'; updateFilterCount();
  }
  if (only) openNodes = {};
  var q = ownerOf(people[id]), guard = 0;
  while (q && q.parentUnionId && roots.indexOf(q) < 0 && guard++ < 200) {
    var host = people[unions[q.parentUnionId].host];
    openNodes[host.id] = true;
    q = ownerOf(host);
  }
}
document.getElementById('showAllBtn').addEventListener('click', function(){
  all.forEach(function(p){ if (kidsOf(p).length) openNodes[p.id] = true; });
  renderTree(true);
});
document.getElementById('collapseBtn').addEventListener('click', function(){
  openNodes = {};
  renderTree(true);
});

/* ---------- Lọc thành viên: người khớp được làm nổi, người khác mờ đi,
   tự mở các nhà cần thiết để thấy hết người khớp. Cấu trúc cây giữ nguyên. ---------- */
var treeFilter = 'all';
var TREE_FILTERS = {
  'all':       { label:'Tất cả',               test:function(){ return true; } },
  'blood':     { label:'Con cháu trong họ',     test:function(p){ return !p.inlaw; } },
  'inlaw':     { label:'Dâu / rể',             test:function(p){ return p.inlaw; } },
  'alive':     { label:'Còn sống',             test:function(p){ return !p.died; } },
  'dead':      { label:'Đã mất',              test:function(p){ return p.died; } }
};
function filterMatch(p){
  var f = treeFilter;
  if (f.indexOf('chi:') === 0) return !!p.branch && p.branch.n === Number(f.slice(4));
  return (TREE_FILTERS[f] || TREE_FILTERS.all).test(p);
}
/* Đang lọc theo chi → trả về chi đó (cây chỉ vẽ riêng chi này) */
function selectedChi(){
  if (typeof treeFilter !== 'string' || treeFilter.indexOf('chi:') !== 0) return null;
  return branches[Number(treeFilter.slice(4)) - 1] || null;
}
/* Ô lọc tự vẽ (không dùng <select> mặc định của trình duyệt để có giao diện đồng bộ) */
var treeFilterBox = document.getElementById('treeFilterBox');
var treeFilterBtn = document.getElementById('treeFilterBtn');
var treeFilterMenu = document.getElementById('treeFilterMenu');
var treeFilterLabel = document.getElementById('treeFilterLabel');
var treeFilterCount = document.getElementById('treeFilterCount');
var treeFilterItems = [];   // [{v, label, n, color, group}]
function countFor(v){
  var keep = treeFilter; treeFilter = v;
  var n = all.filter(function(p){ return p.inView && filterMatch(p); }).length;
  treeFilter = keep;
  return n;
}
/* Dựng lại danh sách lựa chọn (số chi, số người thay đổi theo dữ liệu và gốc đang xem) */
function refreshTreeFilter(){
  treeFilterItems = [{ v:'all', label:'Tất cả thành viên', n:countFor('all'), icon:'all' }];
  [['Quan hệ', ['blood','inlaw']], ['Tình trạng', ['alive','dead']]].forEach(function(g){
    g[1].forEach(function(k){ treeFilterItems.push({ v:k, label:TREE_FILTERS[k].label, n:countFor(k), group:g[0], icon:k }); });
  });
  branches.forEach(function(b){
    treeFilterItems.push({ v:'chi:' + b.n, label:'Chi ' + b.n, sub:b.child.name, n:countFor('chi:' + b.n), group:'Theo chi', color:b.color });
  });
  if (!treeFilterItems.some(function(x){ return x.v === treeFilter; })) treeFilter = 'all';
  renderFilterMenu();
  updateFilterCount();
}
var TF_ICONS = {
  all:'<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.4"/><path d="M3 19c.6-3.3 3-5 6-5s5.4 1.7 6 5M14.5 14.2c2.6-.4 5 .9 5.8 4.3"/>',
  blood:'<path d="M12 3v6M12 9c-3 0-5 2-5 5v1M12 9c3 0 5 2 5 5v1"/><circle cx="7" cy="18" r="2.2"/><circle cx="17" cy="18" r="2.2"/>',
  inlaw:'<circle cx="8.5" cy="12" r="4.5"/><circle cx="15.5" cy="12" r="4.5"/>',
  alive:'<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  dead:'<path d="M12 3c-1.6 2-2.4 3.4-2.4 4.6A2.4 2.4 0 0 0 12 10a2.4 2.4 0 0 0 2.4-2.4C14.4 6.4 13.6 5 12 3z"/><path d="M9.5 10h5v10h-5zM6 21h12"/>'
};
function renderFilterMenu(){
  var html = '', lastGroup = null;
  treeFilterItems.forEach(function(x, i){
    if (x.group && x.group !== lastGroup) { lastGroup = x.group; html += '<div class="tf-group">' + esc(x.group) + '</div>'; }
    var on = x.v === treeFilter;
    var mark = x.color
      ? '<i class="tf-dot" style="background:' + x.color + '"></i>'
      : '<svg class="tf-ico" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (TF_ICONS[x.icon] || '') + '</svg>';
    html += '<button type="button" class="tf-item' + (on ? ' on' : '') + '" role="option" aria-selected="' + on + '" data-tf="' + esc(x.v) + '" data-i="' + i + '">'
      + mark + '<span class="tf-text"><b>' + esc(x.label) + '</b>' + (x.sub ? '<small>' + esc(x.sub) + '</small>' : '') + '</span>'
      + '<span class="tf-n">' + x.n + '</span>'
      + '<svg class="tf-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>'
      + '</button>';
  });
  treeFilterMenu.innerHTML = html;
}
function updateFilterCount(){
  var on = treeFilter !== 'all';
  var cur = treeFilterItems.filter(function(x){ return x.v === treeFilter; })[0];
  treeFilterLabel.textContent = cur ? (cur.sub ? cur.label + ' — ' + cur.sub : cur.label) : 'Tất cả thành viên';
  treeFilterBox.classList.toggle('active', on);
  var chi = selectedChi();
  treeFilterBox.style.setProperty('--tf-color', chi ? chi.color : '');
  treeFilterCount.textContent = on ? countFor(treeFilter) + ' người' : '';
  treeFilterMenu.querySelectorAll('.tf-item').forEach(function(el){
    var sel = el.dataset.tf === treeFilter;
    el.classList.toggle('on', sel); el.setAttribute('aria-selected', String(sel));
  });
}
function setTreeFilter(v){
  treeFilter = v;
  if (selectedChi()) openNodes = {};          // lọc theo chi: vẽ riêng chi, mở từ đời con
  else if (treeFilter !== 'all') {
    openNodes = {};
    all.filter(function(p){ return p.inView && filterMatch(p); }).forEach(function(p){ revealPerson(p.id); });
  }
  updateFilterCount();
  renderTree(true);
}
function openFilterMenu(){
  treeFilterMenu.hidden = false;
  treeFilterBtn.setAttribute('aria-expanded', 'true');
  var cur = treeFilterMenu.querySelector('.tf-item.on') || treeFilterMenu.querySelector('.tf-item');
  if (cur) cur.focus({preventScroll:true});
}
function closeFilterMenu(focusBtn){
  if (treeFilterMenu.hidden) return;
  treeFilterMenu.hidden = true;
  treeFilterBtn.setAttribute('aria-expanded', 'false');
  if (focusBtn) treeFilterBtn.focus({preventScroll:true});
}
treeFilterBtn.addEventListener('click', function(){
  if (treeFilterMenu.hidden) openFilterMenu(); else closeFilterMenu();
});
treeFilterMenu.addEventListener('click', function(e){
  var it = e.target.closest('[data-tf]'); if (!it) return;
  closeFilterMenu(true);
  if (it.dataset.tf !== treeFilter) setTreeFilter(it.dataset.tf);
});
treeFilterMenu.addEventListener('keydown', function(e){
  var items = Array.prototype.slice.call(treeFilterMenu.querySelectorAll('.tf-item'));
  var i = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown') { e.preventDefault(); items[Math.min(items.length - 1, i + 1)].focus(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); items[Math.max(0, i - 1)].focus(); }
  else if (e.key === 'Escape') { e.stopPropagation(); closeFilterMenu(true); }
  else if (e.key === 'Tab') closeFilterMenu();
});
treeFilterBtn.addEventListener('keydown', function(e){
  if (e.key === 'ArrowDown' && treeFilterMenu.hidden) { e.preventDefault(); openFilterMenu(); }
});
document.addEventListener('click', function(e){
  if (!e.target.closest('#treeFilterBox')) closeFilterMenu();
});
document.getElementById('zoomIn').addEventListener('click', function(){ zoomBy(1.3); });
document.getElementById('zoomOut').addEventListener('click', function(){ zoomBy(1 / 1.3); });
document.getElementById('fitBtn').addEventListener('click', fitTree);

var lastWidth = viewport.clientWidth, lastHeight = viewport.clientHeight;
window.addEventListener('resize', function(){
  var fs = isTreeFullscreen();
  if (viewport.clientWidth === lastWidth && (!fs || viewport.clientHeight === lastHeight)) return;
  lastWidth = viewport.clientWidth; lastHeight = viewport.clientHeight;
  positionBuses(); defaultTreeView();
});

/* ---------- Toàn màn hình: trình chiếu cây cho cả nhà cùng xem ----------
   Dùng Fullscreen API nếu trình duyệt hỗ trợ; iPhone không hỗ trợ thì vẫn
   phủ kín cửa sổ bằng CSS. Nút "Thu gọn" chỉ hiện khi đang toàn màn hình. */
var fsBtn = document.getElementById('fullscreenBtn');
var fsExitBtn = document.getElementById('exitFullscreenBtn');
function fsElement(){ return document.fullscreenElement || document.webkitFullscreenElement || null; }
function refitAfterLayout(){
  requestAnimationFrame(function(){
    lastWidth = viewport.clientWidth; lastHeight = viewport.clientHeight;
    positionBuses(); defaultTreeView();
  });
}
function setFullscreenClass(on){
  if (on === isTreeFullscreen()) return;
  treeViewEl.classList.toggle('is-fullscreen', on);
  document.documentElement.classList.toggle('tree-fs-lock', on);
  fsBtn.setAttribute('aria-pressed', String(on));
  view.ty = 0;
  refitAfterLayout();
  if (on) fsExitBtn.focus({preventScroll:true}); else fsBtn.focus({preventScroll:true});
}
function enterTreeFullscreen(){
  setFullscreenClass(true);
  var req = treeViewEl.requestFullscreen || treeViewEl.webkitRequestFullscreen;
  if (req) {
    try {
      var r = req.call(treeViewEl);
      if (r && r.catch) r.catch(function(){ /* bị chặn: vẫn giữ chế độ phủ kín cửa sổ */ });
    } catch (err) {}
  }
}
function exitTreeFullscreen(){
  if (fsElement()) {
    var ex = document.exitFullscreen || document.webkitExitFullscreen;
    if (ex) { try { var r = ex.call(document); if (r && r.catch) r.catch(function(){}); } catch (err) {} }
  }
  setFullscreenClass(false);
}
fsBtn.addEventListener('click', enterTreeFullscreen);
fsExitBtn.addEventListener('click', exitTreeFullscreen);
['fullscreenchange', 'webkitfullscreenchange'].forEach(function(ev){
  document.addEventListener(ev, function(){
    // Bấm Esc của trình duyệt để thoát thì cũng thu gọn lại như cũ.
    if (!fsElement() && isTreeFullscreen()) setFullscreenClass(false);
    else refitAfterLayout();
  });
});
document.addEventListener('keydown', function(e){
  if (e.key === 'Escape' && isTreeFullscreen() && !fsElement()) exitTreeFullscreen();
});
// Trình chiếu: lăn chuột để phóng to / thu nhỏ quanh vị trí con trỏ.
viewport.addEventListener('wheel', function(e){
  if (!isTreeFullscreen()) return;
  e.preventDefault();
  var rect = viewport.getBoundingClientRect();
  zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - rect.left, e.clientY - rect.top);
}, {passive:false});
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(function(){ positionBuses(); defaultTreeView(); });
}

/* ---------- Kéo cây + chụm hai ngón tay để zoom ---------- */
var pointers = {}, drag = null, pinch = null, suppressClick = false;
function pointerList(){ return Object.keys(pointers).map(function(k){ return pointers[k]; }); }
function pinchInfo(){
  var p = pointerList(), rect = viewport.getBoundingClientRect();
  return {
    dist: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1,
    mid: (p[0].x + p[1].x) / 2 - rect.left,
    midY: (p[0].y + p[1].y) / 2 - rect.top
  };
}
viewport.addEventListener('pointerdown', function(e){
  if (e.target.closest('.drag-handle')) return;   // kéo thẻ (admin) — không kéo cây
  pointers[e.pointerId] = {x:e.clientX, y:e.clientY};
  if (pointerList().length === 2) {
    var info = pinchInfo();
    pinch = {dist:info.dist, mid:info.mid, midY:info.midY, s:view.s, tx:view.tx, ty:view.ty};
    drag = null;
    viewport.classList.add('dragging');
  } else {
    drag = {id:e.pointerId, startX:e.clientX, startY:e.clientY, tx:view.tx, ty:view.ty, moved:false};
  }
});
viewport.addEventListener('pointermove', function(e){
  if (!pointers[e.pointerId]) return;
  pointers[e.pointerId] = {x:e.clientX, y:e.clientY};
  if (pinch && pointerList().length === 2) {
    var info = pinchInfo();
    view.s = Math.min(isTreeFullscreen() ? 2.5 : 1.5, Math.max(0.12, pinch.s * info.dist / pinch.dist));
    view.tx = info.mid - (pinch.mid - pinch.tx) * (view.s / pinch.s);
    view.ty = info.midY - (pinch.midY - pinch.ty) * (view.s / pinch.s);
    applyView();
    return;
  }
  if (!drag || drag.id !== e.pointerId) return;
  var dx = e.clientX - drag.startX;
  var dy = isTreeFullscreen() ? e.clientY - drag.startY : 0;
  if (!drag.moved && Math.hypot(dx, dy) > 6) {
    drag.moved = true;
    viewport.classList.add('dragging');
    try { viewport.setPointerCapture(e.pointerId); } catch (err) {}
  }
  if (drag.moved) { view.tx = drag.tx + dx; view.ty = drag.ty + dy; applyView(); }
});
function endPointer(e){
  var wasGesture = (drag && drag.moved) || !!pinch;
  delete pointers[e.pointerId];
  if (pointerList().length < 2) pinch = null;
  if (drag && drag.id === e.pointerId) drag = null;
  if (!pointerList().length) viewport.classList.remove('dragging');
  if (wasGesture) {
    suppressClick = true;
    setTimeout(function(){ suppressClick = false; }, 90);
  }
}
viewport.addEventListener('pointerup', endPointer);
viewport.addEventListener('pointercancel', endPointer);

