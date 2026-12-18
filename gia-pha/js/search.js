/* =========================================================
   search.js — Tìm thành viên: mở đúng chi, zoom và kéo cây tới người đó
   ========================================================= */

var input = document.getElementById('searchInput'), results = document.getElementById('results');
input.addEventListener('input', function(){
  var q = norm(input.value.trim());
  if (!q) { results.classList.remove('open'); results.innerHTML = ''; return; }
  var hits = all.filter(function(p){ return norm(p.name + ' ' + (p.raw.other_names || '')).indexOf(q) !== -1; }).slice(0, 7);
  results.innerHTML = hits.length ? hits.map(function(p){
    return '<button type="button" class="result" data-jump="' + p.id + '"><span class="photo' + (p.died ? ' deceased' : '') + '">' + avatar(p) + '</span>'
      + '<span><b>' + esc(p.name) + '</b><span>Đời ' + p.gen + ' · ' + esc(p.role)
      + (p.branch ? ' · Chi ' + p.branch.n : '') + '</span></span></button>';
  }).join('') : '<div class="no-result">Không thấy ai tên như vậy trong gia phả.</div>';
  results.classList.add('open');
});
function focusPerson(p){
  var el = document.getElementById('person-' + p.id);
  if (!el) return;
  var pos = offsetWithin(el, canvas);
  view.s = Math.min(1.1, Math.max(fitScale(), 0.95));
  view.tx = viewport.clientWidth / 2 - (pos.x + el.offsetWidth / 2) * view.s;
  if (isTreeFullscreen()) {
    // Toàn màn hình: đưa người đó vào giữa khung, không cuộn trang phía sau.
    view.ty = viewport.clientHeight / 2 - (pos.y + el.offsetHeight / 2) * view.s;
    applyView();
  } else {
    applyView();
    var y = window.scrollY + viewport.getBoundingClientRect().top + pos.y * view.s - 170;
    window.scrollTo({top: Math.max(0, y), behavior:'smooth'});
  }
  el.classList.add('highlight');
  setTimeout(function(){ el.classList.remove('highlight'); }, 2800);
}
/* Mở đúng đường tới một người, vẽ lại cây rồi kéo tới thẻ của họ */
function jumpToPerson(id){
  var p = people[id]; if (!p) return;
  revealPerson(id, true);
  renderTree(false);
  focusPerson(p);
}
results.addEventListener('click', function(e){
  var r = e.target.closest('[data-jump]'); if (!r) return;
  var p = people[r.dataset.jump];
  results.classList.remove('open'); input.value = p.name;
  jumpToPerson(p.id);
});
document.addEventListener('click', function(e){
  if (!e.target.closest('.search')) results.classList.remove('open');
});

