/* =========================================================
   perspective.js — Xem gia phả theo chính người đăng nhập
   - Tài khoản được admin gắn với một người (cột gp_persons.account_username)
   - Bên nội / Bên ngoại: mở cây từ cụ (lên 3 bậc: cha/mẹ → ông → cụ)
   - "Xem từ": bấm người nào thì lấy người đó làm gốc, vẽ các chi từ đó xuống
   Nạp sau admin.js (dùng GPAdmin.session), trước app.js.
   ========================================================= */
var GPView = (function(){
  var SIDE_KEY = 'gp_side';
  var UP_LEVELS = 3;                       // cha/mẹ → ông → cụ
  var SIDE_LABEL = { noi:'Bên nội', ngoai:'Bên ngoại' };
  var side = 'noi';
  try { side = localStorage.getItem(SIDE_KEY) === 'ngoai' ? 'ngoai' : 'noi'; } catch (e) {}
  var m = /[?&]from=([^&#]+)/.exec(location.search);
  var urlFrom = m ? decodeURIComponent(m[1]) : null;
  var started = false;
  var bar = document.getElementById('viewBar');
  var query = '';

  /* ---------- Người đăng nhập là ai trong gia phả ---------- */
  function session(){ return (window.GPAdmin && GPAdmin.session) ? GPAdmin.session() : null; }
  function me(){ var s = session(); return s ? GP.personByAccount(s.username) : null; }
  function homeOf(sd){ var p = me(); return p ? GP.ancestorUp(p.id, sd, UP_LEVELS) : null; }
  /* Gốc "cây của tôi": theo bên đang chọn; bên đó chưa có dữ liệu thì thử bên kia */
  function home(){
    if (!me()) return null;
    var h = homeOf(side);
    if (h) return { id:h.id, side:side };
    var other = side === 'noi' ? 'ngoai' : 'noi', h2 = homeOf(other);
    return h2 ? { id:h2.id, side:other } : null;
  }

  /* ---------- Đổi gốc ---------- */
  function go(id, opts){
    opts = opts || {};
    if (id && !people[id]) id = null;
    openNodes = {};
    treeFilter = 'all';
    GP.setView(id, true);
    closeMenu();
    if (opts.scroll && typeof showMainTab === 'function' && currentTab !== 'tree') showMainTab('tree');
    refreshAll();
    if (opts.scroll && typeof scrollToMain === 'function') scrollToMain();
  }
  /* Gọi khi tải xong lần đầu và mỗi lần đăng nhập / đăng xuất */
  function start(){
    var id = null;
    if (!started && urlFrom && people[urlFrom]) id = urlFrom;
    else { var h = home(); id = h ? h.id : null; }
    started = true;
    go(id);
  }
  function setSide(s){
    side = s === 'ngoai' ? 'ngoai' : 'noi';
    try { localStorage.setItem(SIDE_KEY, side); } catch (e) {}
    var h = homeOf(side);
    if (h) go(h.id);
    else {
      renderBar();
      if (window.GPAdmin) GPAdmin.toast('Chưa có dữ liệu ' + SIDE_LABEL[side].toLowerCase() + ' của bạn trong gia phả.', 'err');
    }
  }
  function goHome(){ var h = home(); go(h ? h.id : null); }

  /* ---------- Thanh chọn: Bên nội | Bên ngoại · Xem từ … · Cây của tôi ---------- */
  function activeSide(){
    var h = home(); if (!h) return null;
    var cur = GP.viewRootId;
    if (homeOf('noi') && homeOf('noi').id === cur) return 'noi';
    if (homeOf('ngoai') && homeOf('ngoai').id === cur) return 'ngoai';
    return null;
  }
  function renderBar(){
    if (!bar) return;
    if (!all.length) { bar.hidden = true; return; }
    bar.hidden = false;
    var p = me(), s = session(), root = people[GP.viewRootId], act = activeSide(), h = home();
    var html = '';
    if (p) {
      html += '<div class="vb-side" role="group" aria-label="Chọn bên nội hoặc bên ngoại">'
        + ['noi', 'ngoai'].map(function(k){
            var has = !!homeOf(k);
            return '<button type="button" class="vb-side-btn' + (act === k ? ' on' : '') + (has ? '' : ' empty') + '" data-vb-side="' + k + '"'
              + ' aria-pressed="' + (act === k) + '" title="' + (has ? 'Xem từ cụ ' + (k === 'noi' ? 'nội' : 'ngoại') + ': ' + esc(homeOf(k).name) : 'Chưa có dữ liệu ' + SIDE_LABEL[k].toLowerCase()) + '">'
              + SIDE_LABEL[k] + '</button>';
          }).join('') + '</div>';
    }
    html += '<div class="vb-pick">'
      + '<button type="button" class="tf-btn vb-btn" data-vb="menu" aria-haspopup="listbox" aria-expanded="false">'
      + '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2.5" width="6" height="5" rx="1.2"/><rect x="2.5" y="16.5" width="6" height="5" rx="1.2"/><rect x="15.5" y="16.5" width="6" height="5" rx="1.2"/><path d="M12 7.5v4.5M5.5 16.5V12h13v4.5"/></svg>'
      + '<span class="tf-label">Xem từ: <b>' + (root ? esc(root.name) : '—') + '</b></span>'
      + '<svg class="tf-caret" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>'
      + '</button>'
      + '<div class="tf-menu vb-menu" hidden>'
      + '<div class="vb-search"><input type="search" placeholder="Gõ tên để chọn người làm gốc…" autocomplete="off" aria-label="Tìm người làm gốc" data-vb-q></div>'
      + '<div class="vb-list" role="listbox"></div>'
      + '<button type="button" class="tf-item vb-copy" data-vb="copy"><span class="tf-text"><b>🔗 Sao chép link xem từ ' + (root ? esc(root.name) : '') + '</b><small>Gửi cho người nhà mở đúng chỗ này</small></span></button>'
      + '</div></div>';
    if (h && h.id !== GP.viewRootId) {
      html += '<button type="button" class="tool-btn vb-home" data-vb="home" title="Về cây bắt đầu từ cụ của bạn">⌂ Cây của tôi</button>';
    }
    html += '<span class="vb-me">' + (p
      ? 'Bạn: <b>' + esc(p.name) + '</b>' + (h ? '' : ' · chưa có cha mẹ trên cây')
      : (s ? 'Tài khoản <b>' + esc(s.username) + '</b> chưa được gắn với ai trong gia phả'
           : 'Đăng nhập để xem theo gia đình của bạn')) + '</span>';
    bar.innerHTML = html;
  }

  /* Danh sách chọn gốc: đời trên của gốc hiện tại + mọi người trong cây đang xem theo đời; gõ tên = tìm cả gia phả */
  function item(p, meta, on){
    return '<button type="button" class="tf-item vb-item' + (on ? ' on' : '') + '" role="option" data-view-root="' + p.id + '">'
      + '<span class="photo' + (p.died ? ' deceased' : '') + '">' + avatar(p) + '</span>'
      + '<span class="tf-text"><b>' + esc(p.name) + '</b><small>' + esc(meta) + '</small></span></button>';
  }
  function renderList(){
    var box = bar.querySelector('.vb-list'); if (!box) return;
    var nq = norm(query.trim()), cur = GP.viewRootId, html = '';
    if (nq) {
      var hits = all.filter(function(p){ return norm(p.name + ' ' + (p.raw.other_names || '')).indexOf(nq) >= 0; })
        .sort(function(a, b){ return (b.inView - a.inView) || a.gen - b.gen; }).slice(0, 40);
      html = hits.length ? hits.map(function(p){
        return item(p, p.inView ? 'Đời ' + p.gen + ' · ' + p.role : 'Ngoài cây đang xem' + (p.born ? ' · sinh ' + p.born : ''), p.id === cur);
      }).join('') : '<div class="vb-none">Không thấy ai tên như vậy.</div>';
      box.innerHTML = html; return;
    }
    var p0 = me(), h = home();
    if (p0 && h && h.id !== cur) html += '<div class="tf-group">Của bạn</div>' + item(people[h.id], 'Cụ ' + (h.side === 'noi' ? 'nội' : 'ngoại') + ' của ' + p0.name, false);
    // Đời trên: đi lên từ gốc hiện tại (cả đường cha và đường mẹ)
    var ups = [], seen = {}, queue = cur ? [{ id:cur, label:'' }] : [];
    while (queue.length && ups.length < 12) {
      var x = queue.shift();
      GP.parentsOf(x.id).sort(function(a, b){ return a.sex === b.sex ? 0 : (a.sex === 'male' ? -1 : 1); }).forEach(function(par){
        if (seen[par.id]) return; seen[par.id] = 1;
        var lbl = (par.sex === 'male' ? 'Cha' : 'Mẹ') + ' của ' + people[x.id].name;
        ups.push({ p:par, label:lbl }); queue.push({ id:par.id });
      });
    }
    if (ups.length) html += '<div class="tf-group">Đời trên</div>' + ups.map(function(u){ return item(u.p, u.label, false); }).join('');
    // Cây đang xem: người trong họ theo từng đời
    var inTree = all.filter(function(p){ return p.inView && !p.inlaw; }).sort(function(a, b){ return a.gen - b.gen || GP.cmpSiblings(a, b); });
    var lastGen = 0;
    inTree.forEach(function(p){
      if (p.gen !== lastGen) { lastGen = p.gen; html += '<div class="tf-group">Đời ' + p.gen + (p.gen === 1 ? ' · đang làm gốc' : '') + '</div>'; }
      var kids = p.childIds.length;
      html += item(p, p.role + (kids ? ' · ' + kids + ' con' : ''), p.id === cur);
    });
    box.innerHTML = html;
  }
  function openMenu(){
    var menu = bar.querySelector('.vb-menu'), btn = bar.querySelector('[data-vb="menu"]');
    if (!menu) return;
    query = '';
    menu.hidden = false; btn.setAttribute('aria-expanded', 'true');
    var inp = menu.querySelector('[data-vb-q]'); inp.value = '';
    renderList();
    var on = menu.querySelector('.vb-item.on');
    if (on) on.scrollIntoView({ block:'nearest' });
    setTimeout(function(){ inp.focus({ preventScroll:true }); }, 0);
  }
  function closeMenu(){
    if (!bar) return;
    var menu = bar.querySelector('.vb-menu'), btn = bar.querySelector('[data-vb="menu"]');
    if (!menu || menu.hidden) return;
    menu.hidden = true; if (btn) btn.setAttribute('aria-expanded', 'false');
  }
  function copyLink(){
    var u;
    try {
      var url = new URL(location.href);
      url.searchParams.set('from', GP.viewRootId || '');
      url.hash = '';
      u = url.toString();
    } catch (e) {
      u = location.href.split('#')[0].replace(/([?&])from=[^&]*&?/, '$1').replace(/[?&]$/, '');
      u += (u.indexOf('?') >= 0 ? '&' : '?') + 'from=' + encodeURIComponent(GP.viewRootId || '');
    }
    var done = function(){ if (window.GPAdmin) GPAdmin.toast('Đã sao chép link', 'ok'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(u).then(done, function(){ prompt('Sao chép link:', u); });
    else prompt('Sao chép link:', u);
    closeMenu();
  }

  if (bar) {
    bar.addEventListener('click', function(e){
      var sd = e.target.closest('[data-vb-side]');
      if (sd) { setSide(sd.dataset.vbSide); return; }
      var b = e.target.closest('[data-vb]'); if (!b) return;
      var a = b.dataset.vb;
      if (a === 'menu') { if (bar.querySelector('.vb-menu').hidden) openMenu(); else closeMenu(); }
      else if (a === 'home') goHome();
      else if (a === 'copy') copyLink();
    });
    bar.addEventListener('input', function(e){
      if (!e.target.matches('[data-vb-q]')) return;
      query = e.target.value; renderList();
    });
    bar.addEventListener('keydown', function(e){
      if (e.key === 'Escape') { e.stopPropagation(); closeMenu(); }
      else if (e.key === 'Enter' && e.target.matches('[data-vb-q]')) {
        e.preventDefault();
        var first = bar.querySelector('.vb-item'); if (first) go(first.dataset.viewRoot);
      }
    });
    document.addEventListener('click', function(e){ if (!e.target.closest('.vb-pick')) closeMenu(); });
  }

  return { start:start, go:go, goHome:goHome, setSide:setSide, renderBar:renderBar, me:me, home:home,
           get side(){ return side; } };
})();
