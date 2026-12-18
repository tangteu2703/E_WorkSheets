/* =========================================================
   timeline.js — Tab dòng thời gian: lọc + danh sách mốc + ảnh thật
   Admin: thêm / sửa / xoá mốc, tải nhiều ảnh cho từng mốc.
   ========================================================= */

function tlBranchLabel(n){ return n ? 'Chi ' + n : 'Cả dòng họ'; }
function tlEra(year){ return year < 1990 ? 'era-old' : year < 2000 ? 'era-mid' : 'era-new'; }
function tlPeople(e){ return e.people.map(function(id){ return people[id]; }).filter(Boolean); }
function tlById(id){ return timelineEvents.filter(function(x){ return x.id === id; })[0]; }
function tlTags(e){
  var b = e.branch ? branches[e.branch - 1] : null;
  return '<span class="tl-tag"' + (b ? ' style="--chi:' + b.color + '"' : '') + '><i></i>'
    + tlBranchLabel(e.branch) + '</span>'
    + '<span class="tl-tag">' + esc(e.type) + '</span>'
    + (e.date ? '<span class="tl-tag">' + fmtDate(e.date) + '</span>' : '');
}
/* Có ảnh thật thì hiện ảnh đầu (bản nhỏ) + số ảnh; chưa có thì khung minh họa theo thời kỳ */
function tlPhoto(e, large){
  if (e.photos.length) {
    var ph = e.photos[0];
    return '<span class="tl-real"><img src="' + esc(large ? ph.url : ph.thumb) + '" alt="' + esc(e.title) + '" loading="lazy"></span>';
  }
  return '<span class="sample-badge">Chưa có ảnh</span>'
    + '<span class="' + tlEra(e.year) + '">'
    + photoScene({people:tlPeople(e).slice(0, 14), scene:e.scene}, large) + '</span>';
}
/* Lưới ảnh kiểu Facebook: 1 ảnh to; 2–5 ảnh chia ô; >5 ảnh hiện 5 ô, ô cuối "+n" */
function tlGallery(e){
  var list = e.photos, shown = list.slice(0, 5), more = list.length - shown.length;
  // Ảnh hiển thị nhỏ nên luôn dùng bản thu nhỏ cho nhẹ
  return '<div class="tl-gallery n' + shown.length + '">' + shown.map(function(ph, i){
      var last = i === shown.length - 1 && more > 0;
      return '<button type="button" class="tl-cell" data-tl="' + e.id + '" data-idx="' + i + '" aria-label="Xem ảnh ' + (i + 1) + ' / ' + list.length + ': ' + esc(e.title) + '">'
        + '<img src="' + esc(ph.thumb) + '" alt="" loading="lazy" decoding="async">'
        + (last ? '<span class="tl-more">+' + more + '</span>' : '')
        + '</button>';
    }).join('') + '</div>';
}

var tlDecadeSel = document.getElementById('tlDecade');
var tlBranchSel = document.getElementById('tlBranch');
var tlTypeSel = document.getElementById('tlType');
var timelineList = document.getElementById('timelineList');
function tlOptions(sel, items){
  var keep = sel.value;
  sel.innerHTML = items.map(function(x){
    return '<option value="' + esc(String(x[0])) + '">' + esc(x[1]) + '</option>';
  }).join('');
  if (items.some(function(x){ return String(x[0]) === keep; })) sel.value = keep;
}
/* Dựng lại các ô lọc theo dữ liệu hiện có (gọi lại sau mỗi lần sửa) */
function refreshTimelineFilters(){
  var decades = [];
  timelineEvents.forEach(function(e){
    var d = Math.floor(e.year / 10) * 10;
    if (decades.indexOf(d) === -1) decades.push(d);
  });
  decades.sort(function(a, b){ return a - b; });
  tlOptions(tlDecadeSel, [['all','Tất cả thập kỷ']].concat(decades.map(function(d){ return [d, 'Thập kỷ ' + d]; })));
  tlOptions(tlBranchSel, [['all','Tất cả các chi'], ['0','Cả dòng họ']].concat(branches.map(function(b){
    return [b.n, 'Chi ' + b.n + (b.name ? ' — ' + b.name : '')];
  })));
  var types = [];
  ((window.GP_CONFIG && GP_CONFIG.eventTypes) || []).concat(timelineEvents.map(function(e){ return e.type; }))
    .forEach(function(t){ if (types.indexOf(t) < 0 && timelineEvents.some(function(e){ return e.type === t; })) types.push(t); });
  tlOptions(tlTypeSel, [['all','Mọi sự kiện']].concat(types.map(function(t){ return [t, t]; })));
  document.getElementById('timelineCount').textContent = timelineEvents.length || '';
}

function renderTimeline(){
  var decade = tlDecadeSel.value || 'all', branch = tlBranchSel.value || 'all', type = tlTypeSel.value || 'all';
  var list = timelineEvents.filter(function(e){
    return (decade === 'all' || Math.floor(e.year / 10) * 10 === Number(decade))
      && (branch === 'all' || e.branch === Number(branch))
      && (type === 'all' || e.type === type);
  });
  var countEl = document.getElementById('tlResultCount');
  if (!timelineEvents.length) {
    countEl.textContent = '';
    timelineList.innerHTML = '<div class="tl-empty">Chưa có mốc nào trên dòng thời gian.'
      + '<span class="admin-only"><br><button type="button" class="tool-btn primary" data-admin="add-event"><span class="plus">+</span> Thêm mốc đầu tiên</button></span></div>';
    return;
  }
  countEl.textContent = list.length === timelineEvents.length
    ? list.length + ' mốc, từ ' + timelineEvents[0].year + ' tới ' + timelineEvents[timelineEvents.length - 1].year
    : list.length + ' / ' + timelineEvents.length + ' mốc';
  if (!list.length) {
    timelineList.innerHTML = '<div class="tl-empty">Chưa có mốc nào khớp với bộ lọc này.<br>Bấm “Xoá lọc” để xem lại toàn bộ dòng thời gian.</div>';
    return;
  }
  var html = '<div class="timeline">', current = null;
  list.forEach(function(e){
    var d = Math.floor(e.year / 10) * 10;
    if (d !== current) {
      current = d;
      var inDecade = list.filter(function(x){ return Math.floor(x.year / 10) * 10 === d; }).length;
      html += '<h2 class="tl-decade">Thập kỷ ' + d + '<span>' + inDecade + ' mốc</span></h2>';
    }
    var ppl = tlPeople(e), hasPh = e.photos.length > 0;
    html += '<article class="tl-item">'
      + '<div class="tl-year">' + e.year + '</div><span class="tl-dot" aria-hidden="true"></span>'
      + '<div class="tl-card' + (hasPh ? ' has-photos' : '') + '">'
      + (hasPh ? tlGallery(e)
        : '<button type="button" class="tl-photo" data-tl="' + e.id + '" aria-label="Xem mốc năm ' + e.year + ': ' + esc(e.title) + '">'
          + tlPhoto(e, false) + '</button>')
      + '<div class="tl-body"><div class="tl-meta">' + tlTags(e) + '</div>'
      + '<h3>' + esc(e.title) + '</h3>' + (e.caption ? '<p>' + esc(e.caption) + '</p>' : '')
      + (ppl.length ? '<div class="tl-people"><span>Có mặt: </span>' + ppl.map(function(p){
          return '<button type="button" class="tl-person" data-person="' + p.id + '">' + esc(p.name) + '</button>';
        }).join(' · ') + '</div>' : '')
      + '<div class="tl-actions">'
      + (e.photos.length ? '<button type="button" class="tl-open" data-tl="' + e.id + '">Xem ' + e.photos.length + ' ảnh</button>' : '')
      + '<span class="admin-only">'
      + '<label class="tl-open"><input type="file" accept="image/*" multiple data-admin-upload="event" data-id="' + e.id + '" hidden>+ Thêm ảnh</label>'
      + '<button type="button" class="tl-open" data-admin="edit-event" data-id="' + e.id + '">Sửa</button>'
      + '<button type="button" class="tl-open danger" data-admin="delete-event" data-id="' + e.id + '">Xoá</button>'
      + '</span></div>'
      + '</div></div></article>';
  });
  timelineList.innerHTML = html + '</div>';
}
[tlDecadeSel, tlBranchSel, tlTypeSel].forEach(function(sel){
  sel.addEventListener('change', renderTimeline);
});
document.getElementById('tlReset').addEventListener('click', function(){
  tlDecadeSel.value = 'all'; tlBranchSel.value = 'all'; tlTypeSel.value = 'all';
  renderTimeline();
});
function openTimelinePhoto(id, idx){
  var e = tlById(id);
  if (!e) return;
  var who = tlPeople(e).map(function(p){ return p.name; }).join(' · ');
  if (e.photos.length) {
    openGallery(e.photos.map(function(ph){
      return {
        url:ph.url, title:e.year + ' — ' + e.title, meta:ph.caption || e.caption,
        extraHtml:'<span class="lightbox-meta">' + tlTags(e) + '</span>'
          + (who ? '<span><b style="display:inline;font-size:12px">Có mặt:</b> ' + esc(who) + '</span>' : '')
          + '<span class="admin-only lb-admin"><button type="button" class="mini-btn" data-photo-caption="' + ph.id + '">Sửa chú thích</button>'
          + '<button type="button" class="mini-btn danger" data-photo-delete="' + ph.id + '">Xoá ảnh này</button></span>'
      };
    }), idx || 0);
    return;
  }
  gallery = null;
  document.getElementById('lightbox').innerHTML =
      '<button type="button" class="close" id="closeLightbox" aria-label="Đóng, quay về dòng thời gian">×</button>'
    + '<span class="tl-photo">' + tlPhoto(e, true) + '</span>'
    + '<span class="photo-cap"><b>' + e.year + ' — ' + esc(e.title) + '</b>'
    + '<span class="lightbox-meta">' + tlTags(e) + '</span>'
    + (e.caption ? '<span>' + esc(e.caption) + '</span>' : '')
    + (who ? '<span><b style="display:inline;font-size:12px">Có mặt:</b> ' + esc(who) + '</span>' : '')
    + '<span>Mốc này chưa có ảnh thật.</span></span>';
  overlay.classList.add('open');
  document.getElementById('closeLightbox').addEventListener('click', closeAlbum);
}
timelineList.addEventListener('click', function(e){
  if (e.target.closest('[data-admin], label, [data-person]')) return;   // nút admin / tên người xử lý ở nơi khác
  var btn = e.target.closest('[data-tl]');
  if (btn) openTimelinePhoto(btn.dataset.tl, Number(btn.dataset.idx || 0));
});
