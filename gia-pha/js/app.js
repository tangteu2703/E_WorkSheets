/* =========================================================
   app.js — Khởi động trang: tải dữ liệu từ Supabase, header (số liệu,
   dãy ảnh thành viên, ảnh bìa), tab chính, bắt click toàn trang.
   Nạp sau cùng — các file khác đã khai báo đủ hàm/biến.
   ========================================================= */

/* ---------- Header: tiêu đề, số liệu + dãy ảnh thành viên ---------- */
function renderHeader(){
  var inView = all.filter(function(p){ return p.inView; });
  var inlawCount = inView.filter(function(p){ return p.inlaw && p.gen > 1; }).length;
  document.getElementById('stats').innerHTML =
    [[maxGen,'đời'],[branches.length,'chi'],[inView.length,'thành viên'],[inlawCount,'dâu & rể']]
    .map(function(x){ return '<div class="stat"><b>' + x[0] + '</b><span>' + esc(x[1]) + '</span></div>'; }).join('');

  var shown = inView.filter(function(p){ return !p.inlaw || p.gen === 1; })
    .sort(function(a, b){ return a.gen - b.gen; }).slice(0, 8);
  var rest = inView.length - shown.length;
  document.getElementById('facepile').innerHTML = shown.map(function(p){
      return '<span class="photo' + (p.died ? ' deceased' : '') + '" title="' + esc(p.name) + '">' + avatar(p) + '</span>';
    }).join('') + (rest > 0 ? '<span class="more" title="Còn ' + rest + ' thành viên">+' + rest + '</span>' : '');

  var title = siteSettings.title || 'Gia phả đại gia đình';
  document.querySelector('.profile-info h1').textContent = title;
  document.title = title;
  var sub = siteSettings.subtitle;
  if (!sub && roots.length) {
    var top = [roots[0]].concat(roots[0].spouseIds.map(function(id){ return people[id]; }));
    sub = 'Con cháu ' + (roots[0].parentIds.length ? '' : 'cụ ') + '<b>' + top.map(function(p){ return esc(p.name); }).join(' · ') + '</b>';
    var me = window.GPView ? GPView.me() : null, h = me ? GPView.home() : null;
    if (me && h && h.id === roots[0].id) sub += ' — ' + (h.side === 'noi' ? 'bên nội' : 'bên ngoại') + ' của <b>' + esc(me.name) + '</b>';
  } else sub = esc(sub || '');
  document.querySelector('.profile-sub').innerHTML = sub;

  // Ảnh đại diện dòng họ: ảnh thật nếu admin đã tải lên, không thì biểu tượng cây
  var av = document.getElementById('siteAvatar'), avImg = document.getElementById('siteAvatarImg');
  if (siteSettings.avatar_url) {
    if (avImg.getAttribute('src') !== siteSettings.avatar_url) avImg.src = siteSettings.avatar_url;
    avImg.hidden = false; av.classList.add('has-photo');
  } else {
    avImg.hidden = true; avImg.removeAttribute('src'); av.classList.remove('has-photo');
  }

  var exportAll = document.querySelector('[data-exp-value="all"] small');
  if (exportAll) exportAll.textContent = 'Mở hết ' + maxGen + ' đời, đủ ' + branches.length + ' chi trong một khung';
}

/* ---------- Ảnh bìa ----------
   Lấy từ cấu hình trang (Supabase Storage). Chưa có thì thử gia-pha/img/cover.jpg.
   Chỉ admin mới đổi được ảnh bìa (lưu thẳng lên kho ảnh). */
var coverEl = document.getElementById('cover');
var coverImg = coverEl.querySelector('.cover-img');
function renderCover(){
  if (siteSettings.cover_url) {
    coverImg.style.backgroundImage = 'url("' + siteSettings.cover_url + '")';
    coverEl.classList.add('has-photo');
    return;
  }
  coverImg.style.backgroundImage = '';
  // Chỉ thử ảnh mặc định một lần, không gọi lại mỗi lần vẽ lại trang
  if (localCover === null) {
    localCover = 'pending';
    var probe = new Image();
    probe.onload = function(){ localCover = true; renderCover(); };
    probe.onerror = function(){ localCover = false; };
    probe.src = 'gia-pha/img/cover.jpg';
  }
  coverEl.classList.toggle('has-photo', localCover === true);
}
var localCover = null;

/* ---------- Tab chính: cây gia phả | dòng thời gian | ngày giỗ ----------
   Quay lại cây thì đo và co lại cho vừa khung, các nhà đang mở giữ nguyên. */
var treeView = document.getElementById('treeView');
var timelineView = document.getElementById('timelineView');
var tabTree = document.getElementById('tabTree');
var tabTimeline = document.getElementById('tabTimeline');
var mainTabs = {
  tree:     {tab:tabTree,     view:treeView},
  timeline: {tab:tabTimeline, view:timelineView},
  gio:      {tab:document.getElementById('tabGio'), view:document.getElementById('gioView')}
};
var currentTab = 'tree';
function showMainTab(name){
  currentTab = name;
  Object.keys(mainTabs).forEach(function(k){
    mainTabs[k].tab.setAttribute('aria-selected', String(k === name));
    mainTabs[k].view.hidden = k !== name;
  });
  var tree = name === 'tree';
  detailPanel.hidden = !(tree && selectedId);
  if (name === 'gio') renderGio();   // tính lại số ngày theo hôm nay
  if (tree) {
    requestAnimationFrame(function(){ positionBuses(); defaultTreeView(); });
  }
}
function scrollToMain(){
  var main = document.getElementById('mainView');
  var navH = document.querySelector('.profile-nav').offsetHeight;
  if (main.getBoundingClientRect().top < navH) {
    window.scrollTo({top: window.scrollY + main.getBoundingClientRect().top - navH - 10, behavior:'smooth'});
  }
}
tabTree.addEventListener('click', function(){ showMainTab('tree'); scrollToMain(); });
tabTimeline.addEventListener('click', function(){ showMainTab('timeline'); scrollToMain(); });
mainTabs.gio.tab.addEventListener('click', function(){ showMainTab('gio'); scrollToMain(); });

/* ---------- Nút hành động ở header ---------- */
document.querySelectorAll('[data-action="export"]').forEach(function(btn){
  btn.addEventListener('click', openExport);
});
document.querySelectorAll('[data-action="kinship"]').forEach(function(btn){
  btn.addEventListener('click', openKinship);
});

/* ---------- Bấm vào ai trên cây mới hiện tab tiểu sử ở dưới;
   bấm tên người thân thì đổi người ngay tại tab; bấm tên ở dòng thời gian
   hay ngày giỗ thì quay về cây và mở đúng người đó ---------- */
document.addEventListener('click', function(e){
  if (suppressClick) return;
  // Chọn người làm gốc: chip cha/mẹ trên cây, danh sách "Xem từ", nút trong bảng chi tiết
  var vr = e.target.closest('[data-view-root]');
  if (vr && !vr.closest('.gp-modal')) {
    e.preventDefault();
    GPView.go(vr.dataset.viewRoot, { scroll:!vr.closest('#treeView') });
    return;
  }
  var tg = e.target.closest('#treeCanvas [data-toggle]');
  if (tg) { toggleNode(tg.dataset.toggle); return; }
  var c = e.target.closest('[data-person]');
  if (!c || c.closest('.gp-modal')) return;
  var id = c.dataset.person;
  var inTree = !!c.closest('#treeViewport');
  var fromOtherTab = !!c.closest('#timelineView, #gioView, #overlay');
  if (fromOtherTab) {
    if (document.getElementById('overlay').classList.contains('open')) closeAlbum();
    showMainTab('tree');
    revealPerson(id);
    renderTree(false);
  }
  openDetail(id, !inTree && !fromOtherTab);
  // Đang trình chiếu toàn màn hình thì không cuộn trang phía sau — thu gọn sẽ thấy tiểu sử.
  if ((inTree || fromOtherTab) && !isTreeFullscreen()) detailPanel.scrollIntoView({behavior:'smooth', block:'start'});
});

/* ---------- Vẽ lại toàn bộ sau khi tải / sửa dữ liệu / đổi gốc xem ---------- */
function refreshAround(){
  renderHeader();
  renderCover();
  refreshTreeFilter();
  refreshTimelineFilters();
  renderTimeline();
  renderGio();
  if (window.GPView) GPView.renderBar();
}
function refreshAll(fit){
  refreshAround();
  renderTree(fit);
  if (selectedId) {
    if (people[selectedId]) { if (currentTab === 'tree') renderDetail(); }
    else { selectedId = null; detailPanel.hidden = true; }
  }
}

/* ---------- Banner trạng thái dữ liệu ---------- */
function renderStatusBanner(){
  var el = document.getElementById('gpStatus');
  if (GP.mode === 'live' && !GP.error) { el.hidden = true; return; }
  el.hidden = false;
  el.className = 'gp-status' + (GP.error ? ' warn' : '');
  el.innerHTML = GP.error
    ? '<b>Chưa kết nối được dữ liệu thật.</b> ' + esc(GP.error) + ' Đang hiện <b>dữ liệu mẫu</b> (sửa thử được nhưng không lưu).'
    : '<b>Chế độ thử (?demo=1):</b> dữ liệu mẫu trong trình duyệt, mọi thay đổi mất khi tải lại trang.';
}

/* ---------- Khởi động ---------- */
var firstLoad = true;
GP.on(function(){
  if (firstLoad) {
    firstLoad = false;
    renderStatusBanner();
    GPAdmin.applyRole();   // gọi GPView.start() → mở cây từ cụ của người đăng nhập
    return;
  }
  refreshAll(false);
});
canvas.innerHTML = '<div class="tree-loading"><span class="spinner"></span> Đang tải gia phả…</div>';
GP.load();
