/* =========================================================
   detail.js — Panel tiểu sử / album ảnh + xem ảnh lớn (lightbox, lật ảnh)
   ========================================================= */

/* ---------- Tab dưới: tiểu sử | hình ảnh gia đình ---------- */
var detailPanel = document.getElementById('detailPanel');
var detailTab = 'bio';
var currentPhotos = [];     // ảnh thật của người đang xem
var currentAlbums = [];     // khung minh họa khi chưa có ảnh thật

function namesOf(ids){
  return ids.map(function(id){ return people[id].name; }).join(', ');
}
function relBlock(title, ids){
  if (!ids || !ids.length) return '';
  return '<div class="rel"><h3>' + title + '</h3><div class="rel-list">'
    + ids.map(function(id){
        var p = people[id];
        return '<button type="button" class="rel-btn ' + p.sex + '" data-person="' + p.id + '">' + esc(p.name) + '</button>';
      }).join('') + '</div></div>';
}
function fmtDate(d){
  if (!d) return '';
  var x = String(d).slice(0, 10).split('-');
  return x.length === 3 ? x[2] + '/' + x[1] + '/' + x[0] : String(d);
}
function siblingsOf(p){
  if (!p.parentUnionId) return [];
  var out = [];
  p.parentIds.forEach(function(pid){
    people[pid].childIds.forEach(function(c){ if (c !== p.id && out.indexOf(c) < 0) out.push(c); });
  });
  return out.sort(function(a, b){ return GP.cmpSiblings(people[a], people[b]); });
}
function autoBio(p){
  var role = p.role.charAt(0).toLowerCase() + p.role.slice(1);
  var s = [p.name + ' là ' + role + ', đời ' + p.gen
    + (p.branch ? ', thuộc Chi ' + p.branch.n + (p.branch.name ? ' (' + p.branch.name + ')' : '') : (p.gen === 1 ? ' — gốc của cả dòng họ' : '')) + '.'];
  if (p.order && !p.inlaw) s.push('Thứ ' + p.order + ' trong gia đình.');
  if (p.parentIds.length) s.push('Cha mẹ là ' + namesOf(p.parentIds) + '.');
  if (p.spouseIds.length) s.push((p.sex === 'male' ? 'Vợ' : 'Chồng') + ' là ' + namesOf(p.spouseIds) + '.');
  if (p.childIds.length) s.push('Có ' + p.childIds.length + ' người con: ' + namesOf(p.childIds) + '.');
  return s.join(' ');
}
/* Ngày dương lịch kèm âm lịch: "15/03/2020 (22/2 Canh Tý)" */
function dualDate(date, year){
  if (!date) return year ? String(year) : '';
  var x = String(date).slice(0, 10).split('-').map(Number);
  var l = Lunar.toLunar(x[2], x[1], x[0]);
  return fmtDate(date) + ' · âm lịch ' + l.d + '/' + l.m + (l.leap ? ' nhuận' : '') + ' ' + canChi(l.y);
}
function bioHtml(p){
  var r = p.raw, admin = document.body.classList.contains('gp-admin');
  var born = dualDate(r.birth_date, p.born);
  var facts = [
    ['Vai vế', p.role],
    ['Đời', 'Đời ' + p.gen + (p.gen === 1 ? ' — các cụ' : '')],
    ['Chi', p.branch ? 'Chi ' + p.branch.n + (p.branch.name ? ' — ' + p.branch.name : '') : (p.gen === 1 ? 'Gốc của cả dòng họ' : '—')],
    ['Ngày sinh', born || 'Chưa rõ'],
    ['Giới tính', p.sex === 'male' ? 'Nam' : 'Nữ'],
    ['Thứ tự', p.order && !p.inlaw ? 'Thứ ' + p.order + ' trong gia đình' : (p.inlaw ? 'Dâu / rể của dòng họ' : '—')]
  ];
  // Quan hệ với người đang đăng nhập (tài khoản đã gắn với một người trong gia phả)
  var me = window.GPView ? GPView.me() : null;
  if (me && typeof relate === 'function') {
    if (me.id === p.id) facts.unshift(['Quan hệ với bạn', 'Chính là bạn']);
    else { var rl = relate(p.id, me.id); if (rl && rl.rel) facts.unshift(['Quan hệ với bạn', rl.rel.charAt(0).toUpperCase() + rl.rel.slice(1) + ' của bạn']); }
  }
  if (r.other_names) facts.splice(1, 0, ['Tên khác', r.other_names]);
  if (p.died) {
    var deathTxt = r.death_date ? dualDate(r.death_date)
      : (p.gio ? 'âm lịch ' + p.gio.d + '/' + p.gio.m + (p.diedYear ? ' · năm ' + p.diedYear : '') : (p.diedYear || 'Chưa rõ'));
    facts.push(['Ngày mất', deathTxt]);
    if (p.age != null && p.age >= 0) facts.push(['Hưởng thọ', p.age + ' tuổi']);
  } else if (p.age != null && p.age >= 0) {
    facts.push(['Tuổi', p.age + ' tuổi']);
  }
  if (r.hometown) facts.push(['Quê quán', r.hometown]);
  if (r.residence) facts.push([p.died ? 'Nơi ở lúc sinh thời' : 'Nơi ở', r.residence]);
  if (r.occupation) facts.push(['Nghề nghiệp', r.occupation]);
  if (r.phone && admin) facts.push(['Điện thoại', r.phone]);

  var bio = r.biography
    ? '<div class="bio-text bio-rich">' + paragraphs(r.biography) + '</div>'
    : '<p class="bio-text">' + esc(autoBio(p)) + '</p>'
      + '<p class="detail-note">Chưa có tiểu sử chi tiết của ' + esc(p.name) + '.'
      + '<span class="admin-only"> Bấm <b>Sửa thông tin</b> để viết quê quán, nghề nghiệp, những chuyện đáng nhớ…</span></p>';

  return '<div class="bio-layout"><div class="bio-main">'
    + bio
    + relBlock(p.sex === 'male' ? 'Vợ' : 'Chồng', p.spouseIds)
    + relBlock('Cha mẹ', p.parentIds)
    + relBlock('Anh chị em', siblingsOf(p))
    + relBlock('Con', p.childIds)
    + '</div><div class="bio-side"><div class="facts">'
    + facts.map(function(f){ return '<div class="fact"><span>' + f[0] + '</span><b>' + esc(f[1]) + '</b></div>'; }).join('')
    + '</div></div></div>';
}

/* ---------- Ảnh: ảnh album riêng + ảnh các mốc có mặt người này ---------- */
function photosOf(p){
  var list = p.photos.map(function(ph){
    return { ph:ph, url:ph.url, thumb:ph.thumb, title:ph.caption || 'Ảnh của ' + p.name,
             meta:ph.year ? 'Năm ' + ph.year : '', own:true };
  });
  timelineEvents.forEach(function(e){
    if (e.people.indexOf(p.id) < 0) return;
    e.photos.forEach(function(ph){
      list.push({ ph:ph, url:ph.url, thumb:ph.thumb, title:e.year + ' — ' + e.title,
                  meta:ph.caption || e.type, own:false });
    });
  });
  return list;
}

/* Album minh họa (khi chưa có ảnh thật) dựng theo quan hệ của người đang xem. */
function uniq(list){
  var seen = {}, out = [];
  list.forEach(function(p){ if (p && !seen[p.id]) { seen[p.id] = 1; out.push(p); } });
  return out;
}
function photoAlbums(p){
  var albums = [{title:'Ảnh chân dung', people:[p], scene:'portrait'}];
  var small = uniq([p].concat(p.spouseIds.map(function(id){ return people[id]; }))
    .concat(p.childIds.map(function(id){ return people[id]; })));
  if (small.length > 1) albums.push({ title:p.childIds.length ? 'Gia đình nhỏ' : 'Ảnh hai vợ chồng', people:small, scene:'home' });
  if (p.parentIds.length) {
    albums.push({ title:'Cùng cha mẹ', people:uniq(p.parentIds.map(function(id){ return people[id]; }).concat([p])), scene:'garden' });
  }
  if (p.branch) {
    albums.push({ title:'Cả Chi ' + p.branch.n, people:all.filter(function(x){ return x.branch === p.branch; }).slice(0, 24), scene:'clan' });
  }
  albums.forEach(function(a){
    a.desc = a.people.length <= 5 ? a.people.map(function(x){ return x.name; }).join(' · ') : a.people.length + ' thành viên';
  });
  return albums;
}
function sceneSvg(kind){
  var tree = function(x, y, s, c){
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">'
      + '<rect x="-4" y="34" width="8" height="52" rx="3" fill="#7a5a3d"/>'
      + '<circle cx="0" cy="8" r="38" fill="' + c + '"/><circle cx="-30" cy="30" r="26" fill="' + c + '" opacity=".82"/>'
      + '<circle cx="30" cy="30" r="26" fill="' + c + '" opacity=".82"/></g>';
  };
  if (kind === 'portrait') {
    return '<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'
      + '<rect width="400" height="300" fill="#e7dfd0"/><circle cx="200" cy="138" r="104" fill="#d9c9a8"/>'
      + '<circle cx="200" cy="138" r="104" fill="none" stroke="#c39a4a" stroke-width="3"/>'
      + '<rect y="252" width="400" height="48" fill="#cbb894"/></svg>';
  }
  if (kind === 'home') {
    return '<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'
      + '<rect width="400" height="300" fill="#f0e3cc"/><circle cx="336" cy="52" r="27" fill="#e4b95e"/>'
      + '<rect y="214" width="400" height="86" fill="#c9b28a"/>'
      + '<rect x="118" y="118" width="164" height="100" fill="#fff7e8"/>'
      + '<path d="M100 122 L200 62 L300 122 Z" fill="#a63d2a"/>'
      + '<rect x="182" y="158" width="36" height="60" rx="3" fill="#6d4a32"/>'
      + '<rect x="136" y="146" width="30" height="30" fill="#b9cdd6"/><rect x="234" y="146" width="30" height="30" fill="#b9cdd6"/>'
      + tree(48, 128, 1, '#5d7a52') + tree(356, 140, .82, '#6b875e') + '</svg>';
  }
  if (kind === 'garden') {
    return '<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'
      + '<rect width="400" height="300" fill="#dde8dc"/><circle cx="62" cy="50" r="26" fill="#e4b95e"/>'
      + '<rect y="212" width="400" height="88" fill="#a9bd97"/>'
      + tree(70, 116, 1.1, '#55704c') + tree(200, 96, .8, '#6b875e') + tree(334, 120, 1.05, '#5d7a52')
      + '<g fill="#c75d7d"><circle cx="40" cy="246" r="5"/><circle cx="120" cy="262" r="5"/><circle cx="300" cy="250" r="5"/><circle cx="368" cy="268" r="5"/></g></svg>';
  }
  return '<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'
    + '<rect width="400" height="300" fill="#e3e7da"/><circle cx="200" cy="46" r="24" fill="#e4b95e"/>'
    + '<rect y="216" width="400" height="84" fill="#b3a37f"/>'
    + tree(200, 62, 1.75, '#46604a') + tree(38, 146, .72, '#6b875e') + tree(366, 146, .72, '#6b875e')
    + '</svg>';
}
function photoScene(a, large){
  var n = a.people.length;
  var size = n === 1 ? 126 : n === 2 ? 92 : n === 3 ? 82 : n === 4 ? 74 : n <= 6 ? 64 : n <= 9 ? 54 : 46;
  if (large) size = Math.round(size * 1.55);
  return '<span class="photo-scene">' + sceneSvg(a.scene)
    + '<span class="photo-people">' + a.people.map(function(p){
        return '<span class="photo' + (p.died ? ' deceased' : '') + '" title="' + esc(p.name) + '"'
          + ' style="width:' + size + 'px;height:' + size + 'px">' + avatar(p) + '</span>';
      }).join('') + '</span></span>';
}
function photosHtml(p){
  var admin = '<div class="admin-only photo-admin">'
    + '<label class="tool-btn primary"><input type="file" accept="image/*" multiple data-admin-upload="album" hidden>'
    + '<span class="plus">+</span> Thêm ảnh vào album của ' + esc(p.name) + '</label>'
    + '<span class="photo-admin-hint">Ảnh được tự động nén gọn (~200KB) rồi lưu lên Supabase Storage.</span></div>';
  if (currentPhotos.length) {
    return admin + '<div class="photos-grid real">' + currentPhotos.map(function(x, i){
        return '<div class="photo-tile real">'
          + '<button type="button" class="photo-open" data-photo="' + i + '"><img src="' + esc(x.thumb) + '" alt="' + esc(x.title) + '" loading="lazy"></button>'
          + '<span class="photo-cap"><b>' + esc(x.title) + '</b>' + (x.meta ? '<span>' + esc(x.meta) + '</span>' : '') + '</span>'
          + (x.own ? '<span class="admin-only tile-actions"><button type="button" class="mini-btn" data-photo-caption="' + x.ph.id + '">Sửa chú thích</button>'
                   + '<button type="button" class="mini-btn danger" data-photo-delete="' + x.ph.id + '">Xoá</button></span>' : '')
          + '</div>';
      }).join('') + '</div>';
  }
  return admin + '<p class="photos-intro">Chưa có ảnh thật của ' + esc(p.name) + '. Các khung dưới đây là ảnh minh họa giữ chỗ theo từng nhóm gia đình.</p>'
    + '<div class="photos-grid">' + currentAlbums.map(function(a, i){
        return '<button type="button" class="photo-tile" data-album="' + i + '">'
          + photoScene(a, false)
          + '<span class="photo-cap"><b>' + esc(a.title) + '</b><span>' + esc(a.desc) + '</span></span>'
          + '</button>';
      }).join('') + '</div>';
}

function adminBar(p){
  return '<div class="detail-admin admin-only">'
    + '<button type="button" class="tool-btn primary" data-admin="edit" data-id="' + p.id + '">Sửa thông tin</button>'
    + '<button type="button" class="tool-btn" data-admin="add-child" data-id="' + p.id + '"><span class="plus">+</span> Thêm con</button>'
    + '<button type="button" class="tool-btn" data-admin="add-spouse" data-id="' + p.id + '"><span class="plus">+</span> Thêm ' + (p.sex === 'male' ? 'vợ' : 'chồng') + '</button>'
    + (p.parentIds.length < 2
        ? '<button type="button" class="tool-btn" data-admin="add-parent" data-id="' + p.id + '"><span class="plus">+</span> Thêm ' + (p.parentIds.length ? (people[p.parentIds[0]].sex === 'male' ? 'mẹ' : 'cha') : 'cha/mẹ') + '</button>'
        : '<button type="button" class="tool-btn secondary" data-admin="add-parent" data-id="' + p.id + '">Đổi cha/mẹ</button>')
    + '<label class="tool-btn"><input type="file" accept="image/*" data-admin-upload="avatar" hidden>Đổi ảnh chân dung</label>'
    + (p.photo ? '<button type="button" class="tool-btn secondary" data-admin="remove-avatar" data-id="' + p.id + '">Bỏ ảnh</button>' : '')
    + (p.parentUnionId ? '<button type="button" class="tool-btn secondary" data-admin="detach" data-id="' + p.id + '">Tách khỏi cha mẹ</button>' : '')
    + '<button type="button" class="tool-btn danger" data-admin="delete" data-id="' + p.id + '">Xoá</button>'
    + '</div>';
}

function renderDetail(){
  var p = people[selectedId];
  if (!p) { detailPanel.hidden = true; selectedId = null; return; }
  currentPhotos = photosOf(p);
  currentAlbums = currentPhotos.length ? [] : photoAlbums(p);
  var count = currentPhotos.length || currentAlbums.length;
  detailPanel.innerHTML =
      '<div class="detail-head ' + p.sex + (p.died ? ' deceased' : '') + '">'
    + '<button type="button" class="close" id="closeDetail" aria-label="Đóng phần chi tiết">×</button>'
    + '<div class="detail-person"><span class="photo' + (p.died ? ' deceased' : '') + '">' + avatar(p) + '</span><div>'
    + '<span class="gen-chip">Đời ' + p.gen + (p.branch ? ' · Chi ' + p.branch.n : '') + '</span>'
    + '<h2>' + esc(p.name) + '</h2><p>' + esc(p.role) + ' · ' + esc(years(p)) + '</p>'
    + (p.id !== GP.viewRootId
        ? '<button type="button" class="tool-btn vr-btn" data-view-root="' + p.id + '" title="Vẽ cây bắt đầu từ ' + esc(p.name) + ', các con là các chi">'
          + '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2.5" width="6" height="5" rx="1.2"/><rect x="2.5" y="16.5" width="6" height="5" rx="1.2"/><rect x="15.5" y="16.5" width="6" height="5" rx="1.2"/><path d="M12 7.5v4.5M5.5 16.5V12h13v4.5"/></svg>'
          + ' Xem cây từ người này</button>'
        : '<span class="vr-on">Đang làm gốc của cây</span>')
    + '</div></div>'
    + adminBar(p)
    + '</div>'
    + '<div class="detail-tabs" role="tablist">'
    + '<button type="button" class="dtab" role="tab" data-dtab="bio" aria-selected="' + (detailTab === 'bio') + '">Tiểu sử</button>'
    + '<button type="button" class="dtab" role="tab" data-dtab="photos" aria-selected="' + (detailTab === 'photos') + '">Hình ảnh gia đình <span class="count">' + (currentPhotos.length ? count : 0) + '</span></button>'
    + '</div>'
    + '<div class="detail-body">' + (detailTab === 'bio' ? bioHtml(p) : photosHtml(p)) + '</div>';
  detailPanel.hidden = false;
}
function openDetail(id, keepTab){
  if (!people[id]) return;
  selectedId = id;
  if (!keepTab) detailTab = 'bio';
  renderDetail();
  markSelected();
}
detailPanel.addEventListener('click', function(e){
  if (e.target.closest('#closeDetail')) {
    detailPanel.hidden = true;
    selectedId = null;
    markSelected();
    return;
  }
  var t = e.target.closest('[data-dtab]');
  if (t) { detailTab = t.dataset.dtab; renderDetail(); return; }
  var tile = e.target.closest('[data-album]');
  if (tile) { openAlbum(Number(tile.dataset.album)); return; }
  var ph = e.target.closest('[data-photo]');
  if (ph) {
    openGallery(currentPhotos.map(function(x){ return { url:x.url, title:x.title, meta:x.meta }; }), Number(ph.dataset.photo));
  }
});

/* ---------- Xem ảnh lớn ---------- */
var overlay = document.getElementById('overlay');
var gallery = null;   // {items, i}
function openAlbum(i){
  var a = currentAlbums[i]; if (!a) return;
  gallery = null;
  document.getElementById('lightbox').innerHTML =
      '<button type="button" class="close" id="closeLightbox" aria-label="Đóng ảnh">×</button>'
    + photoScene(a, true)
    + '<span class="photo-cap"><b>' + esc(a.title) + '</b><span>'
    + esc(a.people.map(function(p){ return p.name; }).join(' · '))
    + '</span><span>Khung minh họa — thay bằng ảnh chụp thật trong album.</span></span>';
  overlay.classList.add('open');
  document.getElementById('closeLightbox').addEventListener('click', closeAlbum);
}
/* items: [{url, title, meta, extraHtml}] — lật trái/phải bằng nút hoặc phím mũi tên */
function openGallery(items, i){
  if (!items.length) return;
  gallery = { items:items, i:Math.max(0, Math.min(i || 0, items.length - 1)) };
  renderGallery();
  overlay.classList.add('open');
}
function renderGallery(){
  var g = gallery, x = g.items[g.i], many = g.items.length > 1;
  document.getElementById('lightbox').innerHTML =
      '<button type="button" class="close" id="closeLightbox" aria-label="Đóng ảnh">×</button>'
    + '<div class="lb-stage">'
    + '<img src="' + esc(x.url) + '" alt="' + esc(x.title) + '">'
    + (many ? '<button type="button" class="lb-nav prev" data-lb="-1" aria-label="Ảnh trước">‹</button>'
            + '<button type="button" class="lb-nav next" data-lb="1" aria-label="Ảnh sau">›</button>'
            + '<span class="lb-count">' + (g.i + 1) + ' / ' + g.items.length + '</span>' : '')
    + '</div>'
    + '<span class="photo-cap"><b>' + esc(x.title) + '</b>' + (x.meta ? '<span>' + esc(x.meta) + '</span>' : '')
    + (x.extraHtml || '') + '</span>';
  document.getElementById('closeLightbox').addEventListener('click', closeAlbum);
}
function stepGallery(d){
  if (!gallery || gallery.items.length < 2) return;
  gallery.i = (gallery.i + d + gallery.items.length) % gallery.items.length;
  renderGallery();
}
function closeAlbum(){ overlay.classList.remove('open'); gallery = null; }
overlay.addEventListener('click', function(e){
  if (e.target === overlay) { closeAlbum(); return; }
  var nav = e.target.closest('[data-lb]');
  if (nav) stepGallery(Number(nav.dataset.lb));
});
document.addEventListener('keydown', function(e){
  if (!overlay.classList.contains('open')) return;
  if (e.key === 'Escape') closeAlbum();
  else if (e.key === 'ArrowLeft') stepGallery(-1);
  else if (e.key === 'ArrowRight') stepGallery(1);
});
/* Vuốt ngang trên điện thoại để lật ảnh */
(function(){
  var sx = null;
  overlay.addEventListener('touchstart', function(e){ if (gallery) sx = e.touches[0].clientX; }, {passive:true});
  overlay.addEventListener('touchend', function(e){
    if (sx === null || !gallery) return;
    var dx = e.changedTouches[0].clientX - sx; sx = null;
    if (Math.abs(dx) > 50) stepGallery(dx < 0 ? 1 : -1);
  });
})();
