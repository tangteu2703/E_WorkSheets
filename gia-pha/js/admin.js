/* =========================================================
   admin.js — Quản trị gia phả (chỉ tài khoản role = 'admin')
   - Đăng nhập bằng bảng accounts của E-WorkSheet (js/auth.js)
   - Thanh quản trị nổi, chế độ sửa cây (tay nắm ⠿ kéo thả, nút + thêm con)
   - Form người: thông tin cá nhân, ngày sinh/mất, ngày giỗ âm lịch, tiểu sử, ảnh
   - Form mốc dòng thời gian: người có mặt, nhiều ảnh
   ========================================================= */
var GPAdmin = (function(){
  var SESSION_KEY = 'ew_session', TOKEN_KEY = 'ew_token';
  var DEMO_KEY = 'gp_demo_admin';
  var body = document.body;

  /* =====================================================
     Tiện ích giao diện: thông báo, hộp xác nhận, hộp chọn
     ===================================================== */
  var toastBox = document.createElement('div');
  toastBox.className = 'gp-toasts'; toastBox.setAttribute('aria-live', 'polite');
  body.appendChild(toastBox);
  function toast(msg, kind, ms){
    var t = document.createElement('div');
    t.className = 'gp-toast ' + (kind || '');
    t.textContent = msg;
    toastBox.appendChild(t);
    setTimeout(function(){ t.classList.add('out'); setTimeout(function(){ t.remove(); }, 300); }, ms || (kind === 'err' ? 6000 : 2600));
    return t;
  }
  function modal(html, cls){
    var ov = document.createElement('div');
    ov.className = 'overlay open gp-modal-overlay';
    ov.innerHTML = '<div class="gp-modal ' + (cls || '') + '" role="dialog" aria-modal="true">' + html + '</div>';
    body.appendChild(ov);
    return ov;
  }
  function confirmBox(msg, okText, danger){
    return new Promise(function(resolve){
      var ov = modal('<p class="gp-confirm-msg">' + msg + '</p><div class="gp-modal-actions">'
        + '<button type="button" class="tool-btn" data-v="0">Huỷ</button>'
        + '<button type="button" class="tool-btn ' + (danger ? 'danger-solid' : 'primary') + '" data-v="1">' + esc(okText || 'Đồng ý') + '</button></div>', 'small');
      ov.addEventListener('click', function(e){
        var b = e.target.closest('[data-v]');
        if (!b && e.target !== ov) return;
        ov.remove(); resolve(!!(b && b.dataset.v === '1'));
      });
      ov.querySelector('[data-v="1"]').focus();
    });
  }
  function chooseBox(title, options){
    return new Promise(function(resolve){
      var ov = modal('<h3 class="gp-modal-title">' + title + '</h3><div class="gp-choices">'
        + options.map(function(o, i){ return '<button type="button" class="gp-choice" data-i="' + i + '">' + o.label + '</button>'; }).join('')
        + '</div><div class="gp-modal-actions"><button type="button" class="tool-btn" data-cancel>Huỷ</button></div>', 'small');
      ov.addEventListener('click', function(e){
        var b = e.target.closest('[data-i]');
        if (b) { ov.remove(); resolve(options[Number(b.dataset.i)].value); return; }
        if (e.target === ov || e.target.closest('[data-cancel]')) { ov.remove(); resolve(null); }
      });
    });
  }
  function promptBox(title, value){
    return new Promise(function(resolve){
      var ov = modal('<h3 class="gp-modal-title">' + title + '</h3>'
        + '<textarea class="gp-input" rows="3">' + esc(value || '') + '</textarea>'
        + '<div class="gp-modal-actions"><button type="button" class="tool-btn" data-v="0">Huỷ</button>'
        + '<button type="button" class="tool-btn primary" data-v="1">Lưu</button></div>', 'small');
      var ta = ov.querySelector('textarea'); ta.focus();
      ov.addEventListener('click', function(e){
        var b = e.target.closest('[data-v]');
        if (!b && e.target !== ov) return;
        ov.remove(); resolve(b && b.dataset.v === '1' ? ta.value : null);
      });
    });
  }
  var busyCount = 0;
  async function busy(msg, fn){
    busyCount++; body.classList.add('gp-busy');
    var t = toast(msg || 'Đang lưu…', 'busy', 600000);
    try { var r = await fn(); return r; }
    catch (err) { console.error(err); toast(err.message || String(err), 'err'); throw err; }
    finally { t.remove(); if (--busyCount <= 0) { busyCount = 0; body.classList.remove('gp-busy'); } }
  }

  /* =====================================================
     Đăng nhập
     ===================================================== */
  function isDemoLogin(){ return GP.mode === 'demo'; }
  function session(){
    if (isDemoLogin()) {
      try { return JSON.parse(sessionStorage.getItem(DEMO_KEY)); } catch (e) { return null; }
    }
    try {
      var s = JSON.parse(sessionStorage.getItem(SESSION_KEY));
      var tok = sessionStorage.getItem(TOKEN_KEY);
      if (!s || !tok || s.token !== tok || Date.now() > s.expiresAt) return null;
      return s;
    } catch (e) { return null; }
  }
  function isAdmin(){ var s = session(); return !!(s && s.role === 'admin'); }

  function openLogin(){
    var demo = isDemoLogin();
    var ov = modal('<button type="button" class="close" data-close aria-label="Đóng">×</button>'
      + '<h3 class="gp-modal-title">Đăng nhập quản trị</h3>'
      + (demo ? '<p class="gp-note">Đang ở <b>chế độ thử</b> (dữ liệu mẫu, không lưu lên database) — nhập tên bất kỳ để thử các tính năng sửa.</p>'
              : '<p class="gp-note">Dùng tài khoản E-WorkSheet có quyền <b>admin</b>.</p>')
      + '<form class="gp-login"><label>Tên đăng nhập<input class="gp-input" name="u" autocomplete="username" required></label>'
      + '<label>Mật khẩu<input class="gp-input" name="p" type="password" autocomplete="current-password"' + (demo ? '' : ' required') + '></label>'
      + '<p class="gp-error" hidden></p>'
      + '<div class="gp-modal-actions"><button type="submit" class="tool-btn primary">Đăng nhập</button></div></form>', 'small');
    var form = ov.querySelector('form'), err = ov.querySelector('.gp-error');
    form.u.focus();
    ov.addEventListener('click', function(e){ if (e.target === ov || e.target.closest('[data-close]')) ov.remove(); });
    form.addEventListener('submit', async function(e){
      e.preventDefault();
      err.hidden = true;
      if (demo) {
        sessionStorage.setItem(DEMO_KEY, JSON.stringify({ username:form.u.value, fullname:form.u.value, role:'admin' }));
        ov.remove(); applyRole(); toast('Đã vào chế độ quản trị (thử)', 'ok');
        return;
      }
      if (typeof authLogin !== 'function') { err.textContent = 'Thiếu js/auth.js'; err.hidden = false; return; }
      var btn = form.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'Đang kiểm tra…';
      var s = await authLogin(form.u.value, form.p.value);
      btn.disabled = false; btn.textContent = 'Đăng nhập';
      if (!s) { err.textContent = 'Sai tên đăng nhập hoặc mật khẩu.'; err.hidden = false; return; }
      if (s.role !== 'admin') {
        err.textContent = 'Tài khoản này không có quyền admin — chỉ xem được gia phả.'; err.hidden = false;
        return;
      }
      ov.remove(); applyRole(); toast('Xin chào ' + (s.fullname || s.username) + ' — đã vào chế độ quản trị', 'ok');
    });
  }
  function logout(){
    sessionStorage.removeItem(DEMO_KEY);
    if (!isDemoLogin()) { sessionStorage.removeItem(SESSION_KEY); sessionStorage.removeItem(TOKEN_KEY); }
    setEdit(false);
    applyRole();
    toast('Đã đăng xuất quản trị');
  }

  /* =====================================================
     Thanh quản trị + chế độ sửa
     ===================================================== */
  var dock = document.createElement('div');
  dock.className = 'gp-dock';
  body.appendChild(dock);
  function renderDock(){
    var s = session();
    if (!isAdmin()) {
      dock.innerHTML = '<button type="button" class="gp-dock-login" data-dock="login" title="Đăng nhập quản trị">'
        + '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>'
        + '<span>Quản trị</span></button>';
      return;
    }
    var edit = body.classList.contains('gp-edit');
    dock.innerHTML = '<div class="gp-dock-bar">'
      + '<span class="gp-dock-who"><i></i>' + esc(s.fullname || s.username) + (GP.mode === 'demo' ? ' · thử' : '') + '</span>'
      + '<button type="button" class="gp-dock-btn' + (edit ? ' on' : '') + '" data-dock="edit" aria-pressed="' + edit + '">'
      + (edit ? '✓ Đang sửa cây' : '✎ Sửa cây') + '</button>'
      + '<button type="button" class="gp-dock-btn" data-dock="add-person">+ Người</button>'
      + '<button type="button" class="gp-dock-btn" data-dock="add-event">+ Mốc thời gian</button>'
      + '<button type="button" class="gp-dock-btn" data-dock="settings" title="Tiêu đề trang">⚙</button>'
      + '<button type="button" class="gp-dock-btn ghost" data-dock="logout">Đăng xuất</button>'
      + '</div>';
  }
  function setEdit(on){
    body.classList.toggle('gp-edit', !!on);
    renderDock();
    if (typeof renderTree === 'function' && all.length) renderTree(false);
  }
  function applyRole(){
    var admin = isAdmin();
    body.classList.toggle('gp-admin', admin);
    if (!admin) body.classList.remove('gp-edit');
    renderDock();
    if (typeof refreshAll === 'function') refreshAll(false);
  }
  dock.addEventListener('click', function(e){
    var b = e.target.closest('[data-dock]'); if (!b) return;
    var a = b.dataset.dock;
    if (a === 'login') openLogin();
    else if (a === 'logout') logout();
    else if (a === 'edit') {
      setEdit(!body.classList.contains('gp-edit'));
      if (body.classList.contains('gp-edit')) {
        if (typeof showMainTab === 'function') showMainTab('tree');
        toast('Chế độ sửa: kéo tay nắm ⠿ thả vào cha/mẹ để đổi cha mẹ · bấm + trên thẻ để thêm con', 'ok', 5000);
      }
    }
    else if (a === 'add-person') addPersonMenu();
    else if (a === 'add-event') { if (typeof showMainTab === 'function') showMainTab('timeline'); openEventEditor(null); }
    else if (a === 'settings') openSettings();
  });

  async function addPersonMenu(){
    var opts = [{ label:'<b>Người gốc / nhánh mới</b><small>Chưa gắn với ai — kéo thả vào cây sau</small>', value:'root' }];
    if (selectedId && people[selectedId]) {
      var p = people[selectedId];
      opts.unshift(
        { label:'<b>Con của ' + esc(p.name) + '</b><small>Người đang chọn trên cây</small>', value:'child' },
        { label:'<b>' + (p.sex === 'male' ? 'Vợ' : 'Chồng') + ' của ' + esc(p.name) + '</b>', value:'spouse' });
    }
    var v = await chooseBox('Thêm người', opts);
    if (v === 'child') openPersonEditor({ mode:'child', parentId:selectedId });
    else if (v === 'spouse') openPersonEditor({ mode:'spouse', personId:selectedId });
    else if (v === 'root') openPersonEditor({ mode:'root' });
  }

  function openSettings(){
    var ov = modal('<button type="button" class="close" data-close aria-label="Đóng">×</button>'
      + '<h3 class="gp-modal-title">Thông tin trang</h3>'
      + '<form class="gp-form-grid one"><label>Tiêu đề<input class="gp-input" name="title" value="' + esc(siteSettings.title || '') + '"></label>'
      + '<label>Dòng phụ (để trống = tự ghi "Con cháu …" theo tên các cụ)<input class="gp-input" name="subtitle" value="' + esc(siteSettings.subtitle || '') + '"></label>'
      + (siteSettings.avatar_url ? '<button type="button" class="tool-btn secondary" data-rm-site-avatar>Bỏ ảnh đại diện (về biểu tượng cây)</button>' : '')
      + '<div class="gp-modal-actions"><button type="submit" class="tool-btn primary">Lưu</button></div></form>', 'small');
    var form = ov.querySelector('form');
    ov.addEventListener('click', async function(e){
      if (e.target === ov || e.target.closest('[data-close]')) { ov.remove(); return; }
      if (e.target.closest('[data-rm-site-avatar]')) {
        ov.remove();
        await busy('Đang lưu…', function(){ return GP.removeSiteAvatar(); });
        toast('Đã bỏ ảnh đại diện', 'ok');
      }
    });
    form.addEventListener('submit', async function(e){
      e.preventDefault();
      await busy('Đang lưu…', function(){ return GP.saveSettings({ title:form.title.value.trim(), subtitle:form.subtitle.value.trim() }); });
      ov.remove(); toast('Đã lưu', 'ok');
    });
  }

  /* =====================================================
     Form người
     ctx.mode: 'edit' {id} | 'child' {parentId, unionId?} | 'spouse' {personId} | 'parent' {childId} | 'root'
     ===================================================== */
  function field(label, name, value, attrs, hint){
    return '<label class="gp-field"><span>' + label + '</span><input class="gp-input" name="' + name + '" value="' + esc(value == null ? '' : value) + '" ' + (attrs || '') + '>'
      + (hint ? '<small>' + hint + '</small>' : '') + '</label>';
  }
  function area(label, name, value, rows, hint){
    return '<label class="gp-field wide"><span>' + label + '</span><textarea class="gp-input" name="' + name + '" rows="' + (rows || 3) + '">' + esc(value || '') + '</textarea>'
      + (hint ? '<small>' + hint + '</small>' : '') + '</label>';
  }
  /* Một hàng ngày: Năm (đủ dùng) | ngày dương lịch (tuỳ chọn) | ngày/tháng âm lịch (tuỳ chọn) */
  function dateRow(label, k){
    return '<div class="gp-date-row"><span class="gp-date-label">' + label + '</span>'
      + '<label class="gp-field"><span>Năm <em class="gp-canchi" data-canchi="' + k + '"></em></span>'
      + '<input class="gp-input" name="' + k + '_year" type="number" min="1000" max="2100" placeholder="Không rõ" inputmode="numeric"></label>'
      + '<label class="gp-field"><span>Ngày dương lịch <small>(nếu biết)</small></span><input class="gp-input" type="date" name="' + k + '_date"></label>'
      + '<div class="gp-field"><span>Ngày âm lịch <small>(nếu biết)</small> <em class="gp-leap" data-leap="' + k + '"></em></span><div class="gp-inline">'
      + '<input class="gp-input" name="' + k + '_ld" type="number" min="1" max="30" placeholder="Ngày" aria-label="Ngày âm lịch">'
      + '<span>/</span><input class="gp-input" name="' + k + '_lm" type="number" min="1" max="12" placeholder="Tháng" aria-label="Tháng âm lịch">'
      + '</div></div></div>';
  }
  function unionLabel(u, pid){
    var other = u.a === pid ? u.b : u.a;
    return other ? 'Với ' + (people[other].sex === 'female' ? 'vợ ' : 'chồng ') + people[other].name + (u.order > 1 ? ' (thứ ' + u.order + ')' : '')
                 : 'Không rõ ' + (people[pid].sex === 'male' ? 'mẹ' : 'cha') + ' / con riêng';
  }

  function openPersonEditor(ctx){
    var editing = ctx.mode === 'edit';
    var p = editing ? people[ctx.id] : null;
    var r = p ? p.raw : {};
    var title, context = '', sexDefault = 'male', unionSel = '';
    if (ctx.mode === 'edit') title = 'Sửa thông tin — ' + esc(p.name);
    if (ctx.mode === 'root') title = all.length ? 'Thêm người gốc / nhánh mới' : 'Thêm cụ tổ (đời 1)';
    if (ctx.mode === 'parent') { title = 'Thêm cha / mẹ của ' + esc(people[ctx.childId].name); }
    if (ctx.mode === 'spouse') {
      var sp = people[ctx.personId];
      title = 'Thêm ' + (sp.sex === 'male' ? 'vợ' : 'chồng') + ' của ' + esc(sp.name);
      sexDefault = sp.sex === 'male' ? 'female' : 'male';
      if (sp.spouseIds.length) context = sp.name + ' đã có ' + sp.spouseIds.length + ' vợ/chồng — người này sẽ là thứ ' + (sp.spouseIds.length + 1) + '.';
    }
    if (ctx.mode === 'child') {
      var par = people[ctx.parentId];
      var us = GP.unionsOf(par.id);
      title = 'Thêm con của ' + esc(par.name);
      if (us.length > 1) {
        unionSel = '<label class="gp-field wide"><span>Con của cặp</span><select class="gp-input" name="_union">'
          + us.map(function(u){ return '<option value="' + u.id + '"' + (u.id === ctx.unionId ? ' selected' : '') + '>' + esc(unionLabel(u, par.id)) + '</option>'; }).join('')
          + '</select></label>';
      } else if (us.length === 1 && us[0].b) {
        context = 'Con của ' + people[us[0].a].name + ' & ' + people[us[0].b].name + '.';
      } else {
        context = 'Con của ' + par.name + ' (chưa có ' + (par.sex === 'male' ? 'vợ' : 'chồng') + ' trên cây — thêm sau cũng được).';
      }
      var sib = GP.hostUnions(par).reduce(function(s, u){ return s + u.kids.length; }, 0);
      r = { birth_order:sib + 1 };
    }
    var isChiPerson = (editing && p.branch && p.branch.rootId === p.id)
      || (ctx.mode === 'child' && roots[0] && ctx.parentId === roots[0].id);
    var sex = r.gender || sexDefault;
    var inlawDefault = editing ? !!r.is_inlaw : ctx.mode === 'spouse';

    var html = '<button type="button" class="close" data-close aria-label="Đóng">×</button>'
      + '<h3 class="gp-modal-title">' + title + '</h3>'
      + (context ? '<p class="gp-note">' + esc(context) + '</p>' : '')
      + '<div class="gp-tabs" role="tablist">'
      + ['Cơ bản', 'Ngày sinh · mất', 'Quê quán · nghề', 'Tiểu sử'].map(function(t, i){
          return '<button type="button" class="gp-tab" data-tab="' + i + '" aria-selected="' + (i === 0) + '">' + t + '</button>';
        }).join('')
      + '</div><form class="gp-person-form" novalidate>'
      /* --- Cơ bản --- */
      + '<div class="gp-pane" data-pane="0"><div class="gp-form-grid">'
      + '<div class="gp-avatar-pick wide"><span class="photo">' + (p ? avatar(p) : '<svg viewBox="0 0 100 100"><rect width="100" height="100" fill="#e6ebe6"/><circle cx="50" cy="40" r="17" fill="#c3ccc5"/><path d="M18 96c3-22 16-30 32-30s29 8 32 30z" fill="#c3ccc5"/></svg>') + '</span>'
      + '<div><label class="tool-btn"><input type="file" accept="image/*" name="_avatar" hidden>Chọn ảnh chân dung</label>'
      + '<small>Ảnh được cắt vuông, nén ~50KB.</small></div></div>'
      + field('Họ và tên *', 'full_name', r.full_name, 'required autocomplete="off"')
      + field('Tên khác', 'other_names', r.other_names, '', 'Tên húy, tên tự, tên thường gọi…')
      + '<div class="gp-field"><span>Giới tính</span><div class="gp-seg">'
      + '<label><input type="radio" name="gender" value="male"' + (sex === 'male' ? ' checked' : '') + '> Nam</label>'
      + '<label><input type="radio" name="gender" value="female"' + (sex === 'female' ? ' checked' : '') + '> Nữ</label></div></div>'
      + field('Thứ mấy trong nhà', 'birth_order', r.birth_order, 'type="number" min="1" max="30"', '1 = trưởng / cả. Dùng để xếp anh chị em.')
      + '<label class="gp-check"><input type="checkbox" name="is_inlaw"' + (inlawDefault ? ' checked' : '') + '> Là dâu / rể (không cùng huyết thống)</label>'
      + field('Vai vế hiển thị', 'role_label', r.role_label, '', 'Để trống = tự tính (vd. "Con trai trưởng", "Cháu dâu").')
      + unionSel
      + (isChiPerson ? field('Tên chi', 'branch_name', r.branch_name, '', 'Vd. "Chi trưởng", "Chi út"') + field('Màu chi', 'branch_color', r.branch_color || (p && p.branch ? p.branch.color : '#a63d2a'), 'type="color"') : '')
      + '</div></div>'
      /* --- Ngày tháng --- */
      + '<div class="gp-pane" data-pane="1" hidden>'
      + dateRow('Sinh', 'birth')
      + '<label class="gp-switch"><input type="checkbox" name="is_deceased"><span class="gp-switch-ui" aria-hidden="true"></span>'
      + '<b>Đã mất</b><small>Bật lên cả khi không nhớ ngày mất (các cụ xa đời)</small></label>'
      + '<div class="gp-death" hidden>' + dateRow('Mất', 'death') + '</div>'
      + '<p class="gp-age"></p>'
      + '<p class="gp-note">Không bắt buộc ô nào: biết tới đâu điền tới đó. Chỉ biết năm thì điền ô <b>Năm</b>. '
      + 'Nhập ngày dương thì ngày âm tự điền và ngược lại. Ngày giỗ lấy theo ngày/tháng âm lịch lúc mất — không cần biết năm.</p>'
      + '</div>'
      /* --- Thông tin --- */
      + '<div class="gp-pane" data-pane="2" hidden><div class="gp-form-grid">'
      + field('Quê quán', 'hometown', r.hometown)
      + field('Nơi ở', 'residence', r.residence)
      + field('Nghề nghiệp / chức vụ', 'occupation', r.occupation)
      + field('Điện thoại', 'phone', r.phone, 'type="tel"', 'Chỉ admin nhìn thấy')
      + '</div></div>'
      /* --- Tiểu sử --- */
      + '<div class="gp-pane" data-pane="3" hidden>'
      + area('Tiểu sử', 'biography', r.biography, 12, 'Viết tự do. Cách một dòng trống để sang đoạn mới.')
      + '</div>'
      + '<p class="gp-error" hidden></p>'
      + '<div class="gp-modal-actions">'
      + (editing ? '<button type="button" class="tool-btn danger" data-del>Xoá người này</button><span class="spacer"></span>' : '')
      + '<button type="button" class="tool-btn" data-close>Huỷ</button>'
      + '<button type="submit" class="tool-btn primary">' + (editing ? 'Lưu thay đổi' : 'Thêm vào gia phả') + '</button>'
      + '</div></form>';

    var ov = modal(html, 'wide');
    var form = ov.querySelector('form'), err = ov.querySelector('.gp-error');
    var avatarFile = null;
    form.full_name.focus();

    ov.addEventListener('click', function(e){
      if (e.target === ov || e.target.closest('[data-close]')) { ov.remove(); return; }
      var tab = e.target.closest('[data-tab]');
      if (tab) {
        ov.querySelectorAll('[data-tab]').forEach(function(t){ t.setAttribute('aria-selected', String(t === tab)); });
        ov.querySelectorAll('[data-pane]').forEach(function(pn){ pn.hidden = pn.dataset.pane !== tab.dataset.tab; });
        return;
      }
      if (e.target.closest('[data-del]')) { ov.remove(); deletePerson(ctx.id); }
    });
    /* Năm · dương lịch ⇄ âm lịch, bật/tắt đã mất, tính tuổi */
    function leapEl(k){ return ov.querySelector('[data-leap="' + k + '"]'); }
    function showCanChi(k){
      var y = Number(form[k + '_year'].value);
      ov.querySelector('[data-canchi="' + k + '"]').textContent = y >= 1000 ? '(' + canChi(y) + ')' : '';
    }
    form.birth_date.value = r.birth_date || '';
    form.death_date.value = r.death_date || '';
    form.birth_year.value = r.birth_year || (r.birth_date ? r.birth_date.slice(0, 4) : '');
    form.death_year.value = r.death_year || (r.death_date ? r.death_date.slice(0, 4) : '');
    if (r.death_lunar_day) form.death_ld.value = r.death_lunar_day;
    if (r.death_lunar_month) form.death_lm.value = r.death_lunar_month;
    form.is_deceased.checked = !!(r.is_deceased || r.death_date || r.death_year || r.death_lunar_day);
    function syncDeadUI(){ ov.querySelector('.gp-death').hidden = !form.is_deceased.checked; }
    form.is_deceased.addEventListener('change', function(){ syncDeadUI(); updateAge(); });
    syncDeadUI();

    function solarToLunarFill(k){
      var v = form[k + '_date'].value;
      if (!v) return;
      var x = v.split('-').map(Number), l = Lunar.toLunar(x[2], x[1], x[0]);
      form[k + '_ld'].value = l.d; form[k + '_lm'].value = l.m;
      form[k + '_year'].value = x[0];
      leapEl(k).textContent = l.leap ? '(tháng nhuận)' : (l.y !== x[0] ? '(năm âm ' + l.y + ')' : '');
      showCanChi(k);
    }
    function lunarToSolarFill(k){
      var d = Number(form[k + '_ld'].value), m = Number(form[k + '_lm'].value), y = Number(form[k + '_year'].value);
      leapEl(k).textContent = '';
      if (!d || !m || !y || y < 1000) return;   // thiếu năm: vẫn giữ ngày/tháng âm (đủ để tính giỗ)
      var s = Lunar.jdToDate(Lunar.lunarToJd(d, m, y));
      var back = Lunar.toLunar(s[0], s[1], s[2]);
      if (back.d !== d) { leapEl(k).textContent = 'Tháng ' + m + ' năm ' + y + ' không có ngày ' + d; return; }
      form[k + '_date'].value = s[2] + '-' + pad2(s[1]) + '-' + pad2(s[0]);
    }
    function updateAge(){
      var dead = form.is_deceased.checked;
      var b = form.birth_date.value, d = dead ? form.death_date.value : '';
      var by = Number(form.birth_year.value) || null, dy = dead ? (Number(form.death_year.value) || null) : null;
      var age = dead ? (b && d ? fullYears(b, d) : (by && dy ? dy - by : null))
                     : (b ? fullYears(b, new Date().toISOString().slice(0, 10)) : (by ? new Date().getFullYear() - by : null));
      ov.querySelector('.gp-age').innerHTML = dead
        ? '<b>Đã mất</b>' + (age != null && age >= 0 ? ' · hưởng thọ <b>' + age + '</b> tuổi' : ' · chưa rõ tuổi')
        : (age != null && age >= 0 ? 'Còn sống · <b>' + age + '</b> tuổi' : '');
    }
    ['birth', 'death'].forEach(function(k){
      form[k + '_date'].addEventListener('change', function(){ solarToLunarFill(k); updateAge(); });
      [k + '_ld', k + '_lm'].forEach(function(n){
        form[n].addEventListener('input', function(){ lunarToSolarFill(k); updateAge(); });
      });
      form[k + '_year'].addEventListener('input', function(){
        showCanChi(k);
        var dv = form[k + '_date'].value;
        if (dv && dv.slice(0, 4) !== form[k + '_year'].value) {
          form[k + '_date'].value = '';          // đổi năm → ngày dương cũ không còn đúng
          lunarToSolarFill(k);                    // có sẵn ngày/tháng âm thì tính lại
        }
        updateAge();
      });
      if (form[k + '_date'].value) solarToLunarFill(k);
      showCanChi(k);
    });
    updateAge();
    form._avatar.addEventListener('change', function(){
      avatarFile = form._avatar.files[0] || null;
      if (avatarFile) ov.querySelector('.gp-avatar-pick .photo').innerHTML = '<img src="' + URL.createObjectURL(avatarFile) + '" alt="">';
    });

    form.addEventListener('submit', async function(e){
      e.preventDefault();
      err.hidden = true;
      var f = {};
      ['full_name','other_names','role_label','birth_date','death_date',
       'hometown','residence','occupation','phone','biography'].forEach(function(k){ f[k] = form[k].value; });
      f.birth_order = form.birth_order.value === '' ? null : Number(form.birth_order.value);
      var n = function(name){ return form[name].value === '' ? null : Number(form[name].value); };
      f.birth_year = n('birth_year') || (f.birth_date ? Number(f.birth_date.slice(0, 4)) : null);
      f.is_deceased = form.is_deceased.checked;
      if (f.is_deceased) {
        f.death_year = n('death_year') || (f.death_date ? Number(f.death_date.slice(0, 4)) : null);
        f.death_lunar_day = n('death_ld'); f.death_lunar_month = n('death_lm');
      } else {
        f.death_date = null; f.death_year = null; f.death_lunar_day = null; f.death_lunar_month = null;
      }
      if (form.branch_name) { f.branch_name = form.branch_name.value; f.branch_color = form.branch_color.value; }
      f.gender = form.querySelector('[name=gender]:checked').value;
      f.is_inlaw = form.is_inlaw.checked;

      var problem = !f.full_name.trim() ? 'Chưa nhập họ tên.'
        : (f.birth_date && f.death_date && f.death_date < f.birth_date) ? 'Ngày mất trước ngày sinh.'
        : (f.birth_year && f.death_year && f.death_year < f.birth_year) ? 'Năm mất nhỏ hơn năm sinh.'
        : (!!f.death_lunar_day !== !!f.death_lunar_month) ? 'Ngày mất âm lịch cần cả ngày và tháng.'
        : null;
      if (problem) { err.textContent = problem; err.hidden = false; return; }

      var submit = form.querySelector('[type=submit]'); submit.disabled = true;
      try {
        var id = await busy('Đang lưu…', async function(){
          var newId;
          if (ctx.mode === 'edit') newId = await GP.savePerson(ctx.id, f);
          else if (ctx.mode === 'child') newId = await GP.addChild(ctx.parentId, form._union ? form._union.value : (ctx.unionId || null), f);
          else if (ctx.mode === 'spouse') newId = await GP.addSpouse(ctx.personId, f);
          else if (ctx.mode === 'parent') newId = await GP.addParent(ctx.childId, f);
          else newId = await GP.savePerson(null, f);
          if (avatarFile) await GP.setAvatar(newId, avatarFile);
          return newId;
        });
        ov.remove();
        toast(editing ? 'Đã lưu ' + f.full_name : 'Đã thêm ' + f.full_name, 'ok');
        afterPersonChange(id);
      } catch (e2) {
        submit.disabled = false;
        err.textContent = e2.message; err.hidden = false;
      }
    });
  }
  function afterPersonChange(id){
    if (!people[id]) return;
    revealPerson(id);
    renderTree(false);
    openDetail(id, true);
    var el = document.getElementById('person-' + id);
    if (el) { el.classList.add('highlight'); setTimeout(function(){ el.classList.remove('highlight'); }, 2400); }
  }

  async function deletePerson(id){
    var p = people[id]; if (!p) return;
    var kids = p.childIds.length;
    var lone = GP.hostUnions(p).filter(function(u){ return !u.b && u.kids.length; }).length;
    var msg = 'Xoá <b>' + esc(p.name) + '</b> khỏi gia phả?'
      + (kids ? '<br><small>' + kids + ' người con vẫn được giữ lại'
        + (p.spouseIds.length && !lone ? ' (vẫn là con của ' + esc(namesOf(p.spouseIds)) + ')' : ' — sẽ tách thành nhánh riêng, kéo thả để gắn lại') + '.</small>' : '')
      + '<br><small>Ảnh chân dung và album riêng của người này cũng bị xoá.</small>';
    if (!(await confirmBox(msg, 'Xoá', true))) return;
    await busy('Đang xoá…', function(){ return GP.deletePerson(id); });
    if (selectedId === id) { selectedId = null; detailPanel.hidden = true; }
    toast('Đã xoá ' + p.name, 'ok');
  }

  /* =====================================================
     Kéo thả đổi cha mẹ (chuột và cảm ứng)
     ===================================================== */
  var drag = null;
  function dropTargetAt(x, y){
    var el = document.elementFromPoint(x, y);
    var card = el && el.closest('#treeCanvas .person');
    if (!card || card.dataset.person === drag.id) return null;
    return card;
  }
  function clearTarget(){
    if (drag && drag.target) drag.target.classList.remove('drop-ok', 'drop-bad');
    if (drag) drag.target = null;
  }
  document.addEventListener('pointerdown', function(e){
    var h = e.target.closest('.drag-handle');
    if (!h || !body.classList.contains('gp-edit')) return;
    e.preventDefault(); e.stopPropagation();
    var id = h.dataset.drag, p = people[id];
    var ghost = document.createElement('div');
    ghost.className = 'gp-drag-ghost ' + p.sex;
    ghost.innerHTML = '<span class="photo">' + avatar(p) + '</span><b>' + esc(p.name) + '</b><small>Thả vào thẻ cha hoặc mẹ</small>';
    body.appendChild(ghost);
    drag = { id:id, ghost:ghost, target:null, x:e.clientX, y:e.clientY, pointer:e.pointerId };
    body.classList.add('gp-dragging');
    document.getElementById('person-' + id) && document.getElementById('person-' + id).classList.add('dragging-src');
    moveGhost(e.clientX, e.clientY);
  }, true);
  function moveGhost(x, y){
    drag.ghost.style.transform = 'translate(' + (x + 14) + 'px,' + (y + 10) + 'px)';
  }
  var autoPan = null;
  function edgePan(x, y){
    var r = viewport.getBoundingClientRect(), dx = 0, dy = 0, m = 48;
    if (x < r.left + m) dx = 14; else if (x > r.right - m) dx = -14;
    if (isTreeFullscreen()) { if (y < r.top + m) dy = 14; else if (y > r.bottom - m) dy = -14; }
    clearInterval(autoPan); autoPan = null;
    if ((dx || dy) && x > r.left - 40 && x < r.right + 40) {
      autoPan = setInterval(function(){ view.tx += dx; view.ty += dy; applyView(); }, 30);
    }
    if (!isTreeFullscreen()) {
      if (y < 60) window.scrollBy(0, -16); else if (y > window.innerHeight - 60) window.scrollBy(0, 16);
    }
  }
  document.addEventListener('pointermove', function(e){
    if (!drag) return;
    e.preventDefault();
    moveGhost(e.clientX, e.clientY);
    edgePan(e.clientX, e.clientY);
    var t = dropTargetAt(e.clientX, e.clientY);
    if (t === drag.target) return;
    clearTarget();
    if (!t) { drag.ghost.querySelector('small').textContent = 'Thả vào thẻ cha hoặc mẹ'; return; }
    var problem = GP.canMove(drag.id, t.dataset.person);
    var tp = people[t.dataset.person];
    if (!problem && people[drag.id].parentIds.indexOf(tp.id) >= 0 && GP.unionsOf(tp.id).length < 2) problem = 'Đã là con của người này.';
    t.classList.add(problem ? 'drop-bad' : 'drop-ok');
    drag.target = t; drag.problem = problem;
    drag.ghost.querySelector('small').textContent = problem || ('→ làm con của ' + tp.name);
  }, {passive:false});
  async function endDrag(e, cancel){
    if (!drag) return;
    var d = drag; drag = null;
    clearInterval(autoPan); autoPan = null;
    d.ghost.remove();
    body.classList.remove('gp-dragging');
    var src = document.getElementById('person-' + d.id); if (src) src.classList.remove('dragging-src');
    var t = d.target;
    if (t) t.classList.remove('drop-ok', 'drop-bad');
    if (cancel || !t) return;
    if (d.problem) { toast(d.problem, 'err'); return; }
    var child = people[d.id], target = people[t.dataset.person];
    var us = GP.unionsOf(target.id), unionId = null;
    if (us.length > 1) {
      unionId = await chooseBox('Con của cặp nào?', us.map(function(u){ return { label:esc(unionLabel(u, target.id)), value:u.id }; }));
      if (!unionId) return;
    } else if (us.length === 1) unionId = us[0].id;
    var u = unionId ? unions[unionId] : null;
    var parentsTxt = u ? [u.a, u.b].filter(Boolean).map(function(x){ return people[x].name; }).join(' & ') : target.name;
    var msg = 'Đặt <b>' + esc(child.name) + '</b> làm con của <b>' + esc(parentsTxt) + '</b>?'
      + (child.parentIds.length ? '<br><small>Hiện đang là con của ' + esc(namesOf(child.parentIds)) + '.</small>' : '')
      + (child.inlaw ? '<br><small>Người này đang ghi là dâu/rể — sẽ chuyển thành người trong họ.</small>' : '');
    if (!(await confirmBox(msg, 'Đặt làm con'))) return;
    await busy('Đang cập nhật cây…', function(){ return GP.moveChild(child.id, target.id, unionId); });
    toast('Đã chuyển ' + child.name, 'ok');
    afterPersonChange(child.id);
  }
  document.addEventListener('pointerup', function(e){ endDrag(e, false); });
  document.addEventListener('pointercancel', function(e){ endDrag(e, true); });
  document.addEventListener('keydown', function(e){ if (e.key === 'Escape' && drag) endDrag(e, true); });

  /* =====================================================
     Form mốc dòng thời gian
     ===================================================== */
  function openEventEditor(id){
    var e = id ? tlById(id) : null;
    var r = e ? e.raw : { year:new Date().getFullYear() };
    var chosen = e ? e.people.slice() : [];
    var types = (GP_CONFIG.eventTypes || []).slice();
    timelineEvents.forEach(function(x){ if (types.indexOf(x.type) < 0) types.push(x.type); });

    var html = '<button type="button" class="close" data-close aria-label="Đóng">×</button>'
      + '<h3 class="gp-modal-title">' + (e ? 'Sửa mốc — ' + esc(e.title) : 'Thêm mốc dòng thời gian') + '</h3>'
      + '<form class="gp-event-form" novalidate><div class="gp-form-grid">'
      + field('Năm *', 'year', r.year, 'type="number" min="1000" max="2100" required')
      + field('Ngày cụ thể', 'event_date', r.event_date, 'type="date"')
      + '<label class="gp-field wide"><span>Tiêu đề *</span><input class="gp-input" name="title" value="' + esc(r.title || '') + '" required></label>'
      + '<label class="gp-field"><span>Loại sự kiện</span><input class="gp-input" name="event_type" list="gpEventTypes" value="' + esc(r.event_type || '') + '" placeholder="Chọn hoặc gõ mới">'
      + '<datalist id="gpEventTypes">' + types.map(function(t){ return '<option value="' + esc(t) + '">'; }).join('') + '</datalist></label>'
      + '<label class="gp-field"><span>Thuộc chi</span><select class="gp-input" name="branch_root_id"><option value="">Cả dòng họ</option>'
      + branches.map(function(b){ return '<option value="' + b.rootId + '"' + (r.branch_root_id === b.rootId ? ' selected' : '') + '>Chi ' + b.n + ' — ' + esc(b.child.name) + '</option>'; }).join('')
      + '</select></label>'
      + area('Chú thích', 'caption', r.caption, 3)
      + '<div class="gp-field wide"><span>Người có mặt <b class="gp-count"></b></span>'
      + '<div class="gp-chips"></div>'
      + '<div class="gp-people-tools"><input class="gp-input" type="search" placeholder="Gõ tên để thêm người…" data-people-search>'
      + '<button type="button" class="tool-btn" data-add-branch>+ Cả chi đã chọn</button></div>'
      + '<div class="gp-people-list" hidden></div></div>'
      + '<div class="gp-field wide"><span>Ảnh của mốc này</span>'
      + '<div class="gp-photo-strip">' + (e ? e.photos.map(function(ph){
          return '<span class="gp-thumb"><img src="' + esc(ph.thumb) + '" alt=""><button type="button" data-rm-photo="' + ph.id + '" title="Xoá ảnh">×</button></span>';
        }).join('') : '') + '</div>'
      + '<label class="tool-btn"><input type="file" accept="image/*" multiple name="_photos" hidden>+ Chọn ảnh (chọn được nhiều)</label>'
      + '<small class="gp-files-note"></small></div>'
      + '</div><p class="gp-error" hidden></p>'
      + '<div class="gp-modal-actions">'
      + (e ? '<button type="button" class="tool-btn danger" data-del>Xoá mốc</button><span class="spacer"></span>' : '')
      + '<button type="button" class="tool-btn" data-close>Huỷ</button>'
      + '<button type="submit" class="tool-btn primary">' + (e ? 'Lưu thay đổi' : 'Thêm mốc') + '</button></div></form>';
    var ov = modal(html, 'wide');
    var form = ov.querySelector('form'), err = ov.querySelector('.gp-error');
    var chips = ov.querySelector('.gp-chips'), list = ov.querySelector('.gp-people-list'), search = ov.querySelector('[data-people-search]');
    var files = [];
    (e ? form.title : form.year).focus();

    function renderChips(){
      chips.innerHTML = chosen.length ? chosen.map(function(pid){
        var p = people[pid];
        return '<span class="gp-chip ' + p.sex + '">' + esc(p.name) + '<button type="button" data-unpick="' + pid + '" aria-label="Bỏ">×</button></span>';
      }).join('') : '<small class="muted">Chưa chọn ai.</small>';
      ov.querySelector('.gp-count').textContent = chosen.length ? '(' + chosen.length + ')' : '';
    }
    function renderList(){
      var q = norm(search.value.trim());
      if (!q) { list.hidden = true; return; }
      var hits = all.filter(function(p){ return chosen.indexOf(p.id) < 0 && norm(p.name).indexOf(q) >= 0; }).slice(0, 8);
      list.innerHTML = hits.length ? hits.map(function(p){
        return '<button type="button" class="gp-pick" data-pick="' + p.id + '"><span class="photo">' + avatar(p) + '</span>'
          + '<b>' + esc(p.name) + '</b><small>Đời ' + p.gen + (p.branch ? ' · Chi ' + p.branch.n : '') + '</small></button>';
      }).join('') : '<small class="muted">Không thấy ai.</small>';
      list.hidden = false;
    }
    renderChips();
    search.addEventListener('input', renderList);
    search.addEventListener('keydown', function(ev){
      if (ev.key === 'Enter') { ev.preventDefault(); var first = list.querySelector('[data-pick]'); if (first) first.click(); }
    });
    form._photos.addEventListener('change', function(){
      files = Array.prototype.slice.call(form._photos.files);
      ov.querySelector('.gp-files-note').textContent = files.length ? 'Sẽ tải lên ' + files.length + ' ảnh khi lưu.' : '';
    });
    ov.addEventListener('click', async function(ev){
      if (ev.target === ov || ev.target.closest('[data-close]')) { ov.remove(); return; }
      var pk = ev.target.closest('[data-pick]');
      if (pk) { chosen.push(pk.dataset.pick); search.value = ''; renderList(); renderChips(); search.focus(); return; }
      var up = ev.target.closest('[data-unpick]');
      if (up) { chosen.splice(chosen.indexOf(up.dataset.unpick), 1); renderChips(); return; }
      if (ev.target.closest('[data-add-branch]')) {
        var bid = form.branch_root_id.value;
        var members = all.filter(function(p){ return bid ? (p.branch && p.branch.rootId === bid) : true; });
        if (!bid && !(await confirmBox('Chưa chọn chi — thêm <b>tất cả ' + members.length + ' người</b> trong gia phả?', 'Thêm hết'))) return;
        members.forEach(function(p){ if (chosen.indexOf(p.id) < 0) chosen.push(p.id); });
        renderChips(); return;
      }
      var rm = ev.target.closest('[data-rm-photo]');
      if (rm) {
        var ph = e.photos.filter(function(x){ return x.id === rm.dataset.rmPhoto; })[0];
        if (!ph || !(await confirmBox('Xoá ảnh này?', 'Xoá', true))) return;
        await busy('Đang xoá ảnh…', function(){ return GP.deletePhoto(ph); });
        rm.parentNode.remove();
        return;
      }
      if (ev.target.closest('[data-del]')) { ov.remove(); deleteEvent(id); }
    });
    form.addEventListener('submit', async function(ev){
      ev.preventDefault();
      err.hidden = true;
      var f = { year:form.year.value, event_date:form.event_date.value, title:form.title.value, caption:form.caption.value,
                event_type:form.event_type.value, branch_root_id:form.branch_root_id.value };
      if (!f.title.trim() || !f.year) { err.textContent = 'Cần nhập năm và tiêu đề.'; err.hidden = false; return; }
      if (f.event_date && !form.year.value) f.year = f.event_date.slice(0, 4);
      if (files.length && !GP.mediaReady) { err.textContent = 'Chưa kết nối được kho ảnh Supabase Storage.'; err.hidden = false; return; }
      var submit = form.querySelector('[type=submit]'); submit.disabled = true;
      try {
        var t = null;
        await busy('Đang lưu mốc…', async function(){
          var eid = await GP.saveEvent(id, f, chosen);
          if (files.length) {
            await GP.addPhotos(files, { eventId:eid, year:Number(f.year) }, function(i, n){
              if (!t) t = toast('', 'busy', 600000);
              t.textContent = 'Đang tải ảnh ' + Math.min(i + 1, n) + ' / ' + n + '…';
            });
          }
        });
        if (t) t.remove();
        ov.remove();
        toast(id ? 'Đã lưu mốc' : 'Đã thêm mốc ' + f.year, 'ok');
      } catch (e2) {
        submit.disabled = false; err.textContent = e2.message; err.hidden = false;
      }
    });
  }
  async function deleteEvent(id){
    var e = tlById(id); if (!e) return;
    if (!(await confirmBox('Xoá mốc <b>' + e.year + ' — ' + esc(e.title) + '</b>' + (e.photos.length ? ' cùng ' + e.photos.length + ' ảnh' : '') + '?', 'Xoá', true))) return;
    await busy('Đang xoá…', function(){ return GP.deleteEvent(id); });
    toast('Đã xoá mốc', 'ok');
  }

  /* =====================================================
     Bắt các nút admin trên toàn trang
     ===================================================== */
  function findPhoto(id){
    var hit = null;
    all.forEach(function(p){ p.photos.forEach(function(ph){ if (ph.id === id) hit = ph; }); });
    timelineEvents.forEach(function(e){ e.photos.forEach(function(ph){ if (ph.id === id) hit = ph; }); });
    return hit;
  }
  // Pha bắt (capture): nút + và tay nắm nằm trong thẻ người — không để mở hồ sơ
  document.addEventListener('click', async function(e){
    if (!body.classList.contains('gp-admin')) return;
    var add = e.target.closest('[data-add-child]');
    if (add) { e.stopPropagation(); e.preventDefault(); openPersonEditor({ mode:'child', parentId:add.dataset.addChild }); return; }
    if (e.target.closest('.drag-handle')) { e.stopPropagation(); e.preventDefault(); return; }

    var cap = e.target.closest('[data-photo-caption]');
    if (cap) {
      e.stopPropagation();
      var ph = findPhoto(cap.dataset.photoCaption); if (!ph) return;
      var v = await promptBox('Chú thích ảnh', ph.caption);
      if (v === null) return;
      await busy('Đang lưu…', function(){ return GP.updatePhoto(ph.id, { caption:v.trim() || null }); });
      if (gallery) closeAlbum();
      return;
    }
    var del = e.target.closest('[data-photo-delete]');
    if (del) {
      e.stopPropagation();
      var ph2 = findPhoto(del.dataset.photoDelete); if (!ph2) return;
      if (!(await confirmBox('Xoá ảnh này? File trên kho ảnh cũng bị xoá.', 'Xoá', true))) return;
      await busy('Đang xoá ảnh…', function(){ return GP.deletePhoto(ph2); });
      if (gallery) closeAlbum();
      return;
    }

    var b = e.target.closest('[data-admin]');
    if (!b) return;
    e.stopPropagation();
    var a = b.dataset.admin, id = b.dataset.id;
    if (a === 'edit') openPersonEditor({ mode:'edit', id:id });
    else if (a === 'add-child') openPersonEditor({ mode:'child', parentId:id });
    else if (a === 'add-spouse') openPersonEditor({ mode:'spouse', personId:id });
    else if (a === 'add-parent') openPersonEditor({ mode:'parent', childId:id });
    else if (a === 'add-root') openPersonEditor({ mode:'root' });
    else if (a === 'delete') deletePerson(id);
    else if (a === 'remove-avatar') {
      if (await confirmBox('Bỏ ảnh chân dung của ' + esc(people[id].name) + '?', 'Bỏ ảnh', true))
        await busy('Đang lưu…', function(){ return GP.removeAvatar(id); });
    }
    else if (a === 'detach') {
      var p = people[id];
      if (!(await confirmBox('Tách <b>' + esc(p.name) + '</b> khỏi cha mẹ (' + esc(namesOf(p.parentIds)) + ')?<br><small>Người này và con cháu thành nhánh riêng — kéo thả để gắn lại.</small>', 'Tách ra'))) return;
      await busy('Đang cập nhật…', function(){ return GP.detachChild(id); });
      afterPersonChange(id);
    }
    else if (a === 'import-sample') {
      if (!(await confirmBox('Nạp dữ liệu mẫu (46 người, 12 mốc) vào database đang trống?<br><small>Xoá được từng người sau đó.</small>', 'Nạp mẫu'))) return;
      await busy('Đang nạp dữ liệu mẫu…', function(){ return GP.importSample(); });
      toast('Đã nạp dữ liệu mẫu', 'ok');
    }
    else if (a === 'add-event') openEventEditor(null);
    else if (a === 'edit-event') openEventEditor(id);
    else if (a === 'delete-event') deleteEvent(id);
  }, true);

  document.addEventListener('change', async function(e){
    var inp = e.target.closest('[data-admin-upload]');
    if (!inp || !inp.files || !inp.files.length || !body.classList.contains('gp-admin')) return;
    var kind = inp.dataset.adminUpload, files = Array.prototype.slice.call(inp.files);
    inp.value = '';
    if (!GP.mediaReady) { toast('Chưa kết nối được kho ảnh Supabase Storage.', 'err'); return; }
    try {
      if (kind === 'avatar') {
        await busy('Đang tải ảnh chân dung…', function(){ return GP.setAvatar(selectedId, files[0]); });
      } else if (kind === 'album' || kind === 'event') {
        var target = kind === 'album' ? { personId:selectedId } : { eventId:inp.dataset.id, year:(tlById(inp.dataset.id) || {}).year };
        var t = toast('Đang chuẩn bị ảnh…', 'busy', 600000);
        try {
          await GP.addPhotos(files, target, function(i, n){ t.textContent = 'Đang tải ảnh ' + Math.min(i + 1, n) + ' / ' + n + '…'; });
        } finally { t.remove(); }
        if (kind === 'album') { detailTab = 'photos'; renderDetail(); }
      } else if (kind === 'cover') {
        await busy('Đang tải ảnh bìa…', function(){ return GP.setCover(files[0]); });
      } else if (kind === 'site-avatar') {
        await busy('Đang tải ảnh đại diện…', function(){ return GP.setSiteAvatar(files[0]); });
      }
      toast('Đã tải ' + files.length + ' ảnh', 'ok');
    } catch (err) { toast(err.message, 'err'); }
  });

  window.addEventListener('beforeunload', function(e){
    if (busyCount > 0) { e.preventDefault(); e.returnValue = ''; }
  });

  return { applyRole:applyRole, isAdmin:isAdmin, toast:toast, openPersonEditor:openPersonEditor, openEventEditor:openEventEditor };
})();
