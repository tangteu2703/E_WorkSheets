/* =========================================================
   kinship.js — Tra cứu vai vế: người A là gì của người B,
   và hai người gọi nhau thế nào (cách gọi miền Bắc).

   Nguyên tắc:
   - Tìm tổ tiên chung gần nhất qua cha mẹ (huyết thống).
   - Không chung máu thì đi qua hôn nhân: dâu/rể, thím, mợ,
     bố/mẹ chồng, chị em dâu, anh em cọc chèo…
   - Vai trên/dưới giữa các nhánh tính theo ngôi thứ của nhánh
     (con nhà anh là vai anh dù ít tuổi hơn), không theo tuổi thật.
   ========================================================= */

/* ---------- Đường huyết thống ---------- */

// Mọi tổ tiên của một người, kèm đường đi ngắn nhất [người, cha/mẹ, ông/bà, …].
function ancestorPaths(id){
  var map = {}; map[id] = [id];
  var queue = [id];
  while (queue.length) {
    var cur = queue.shift();
    (people[cur].parentIds || []).forEach(function(pid){
      if (!map[pid] && people[pid]) { map[pid] = map[cur].concat(pid); queue.push(pid); }
    });
  }
  return map;
}
// Tổ tiên chung gần nhất của a và b; ưu tiên người trong họ hơn dâu/rể khi ngang nhau.
function bloodLink(aId, bId){
  var A = ancestorPaths(aId), B = ancestorPaths(bId), best = null;
  Object.keys(A).forEach(function(k){
    if (!B[k]) return;
    var d = A[k].length + B[k].length;
    if (!best || d < best.d || (d === best.d && people[best.k].inlaw && !people[k].inlaw)) best = {k:k, d:d};
  });
  if (!best) return null;
  var pa = A[best.k], pb = B[best.k];
  return {pathA:pa, pathB:pb, dA:pa.length - 1, dB:pb.length - 1};
}
// x có phải anh/chị (ngôi trên) của y không — theo thứ tự trong nhà, rồi năm sinh.
function elderOf(xId, yId){
  var x = people[xId], y = people[yId];
  if (x.order && y.order && x.order !== y.order) return x.order < y.order;
  if (x.born && y.born && x.born !== y.born) return x.born < y.born;
  return null;
}
function sideOf(id){ return people[id].sex === 'male' ? 'nội' : 'ngoại'; }

/* ---------- Gọi tên theo vị trí trên cây ----------
   L: đường huyết thống giữa người "máu" X (phía A) và B.
   bloodSex: giới tính của X. subjSex: giới tính người được gọi tên (A).
   married: A là vợ/chồng của X (dâu/rể), không phải chính X.
   Trả về {rel: A là gì của B, call: B gọi A là gì}. */
function kinTerm(L, bloodSex, subjSex, married){
  var dA = L.dA, dB = L.dB, g = dB - dA;
  var m = bloodSex === 'male', s = subjSex === 'male';
  var tg = s ? ' trai' : ' gái', dr = s ? ' rể' : ' dâu';
  var oa = s ? 'ông' : 'bà';

  // A là tổ tiên trực hệ của B
  if (dA === 0) {
    var up = dB, sd = sideOf(L.pathB[1]);
    if (up === 1) return {rel:s ? 'bố' : 'mẹ', call:s ? 'bố' : 'mẹ'};
    if (up === 2) return {rel:oa + ' ' + sd, call:oa};
    if (up === 3) return {rel:(s ? 'cụ ông' : 'cụ bà') + ' (bên ' + sd + ')', call:'cụ'};
    if (up === 4) return {rel:(s ? 'kỵ ông' : 'kỵ bà'), call:'kỵ'};
    return {rel:'tổ tiên trên ' + up + ' đời', call:'cụ tổ'};
  }
  // A là con cháu trực hệ của B
  if (dB === 0) {
    var names = ['', 'con', 'cháu', 'chắt', 'chút', 'chít'];
    var base = names[Math.min(dA, 5)];
    if (married) return {rel:base + dr, call:base};
    var sd2 = dA === 2 ? ' ' + sideOf(L.pathA[1]) : '';
    return {rel:base + sd2 + tg, call:base};
  }

  // Khác nhánh: so ngôi thứ của hai người con của tổ tiên chung
  var e = elderOf(L.pathA[dA - 1], L.pathB[dB - 1]);

  // Anh chị em ruột / họ
  if (g === 0) {
    var ho = (dA === 1) ? (married ? '' : ' ruột') : ' họ';
    if (married) {
      var t0 = e === true ? (s ? 'anh rể' : 'chị dâu') : e === false ? (s ? 'em rể' : 'em dâu') : (s ? 'anh/em rể' : 'chị/em dâu');
      return {rel:t0 + (dA === 1 ? '' : ' họ'), call:e === true ? (s ? 'anh' : 'chị') : e === false ? 'em' : (s ? 'anh/em' : 'chị/em')};
    }
    if (e === true)  return {rel:(s ? 'anh' : 'chị') + ho, call:s ? 'anh' : 'chị'};
    if (e === false) return {rel:'em' + tg + ho, call:'em'};
    return {rel:(s ? 'anh/em trai' : 'chị/em gái') + ho, call:s ? 'anh/em' : 'chị/em'};
  }

  // A vai trên B (bác, chú, cô, cậu, dì, ông bác, bà cô…)
  if (g > 0) {
    var side = sideOf(L.pathB[1]);
    var hoUp = dA >= 2 ? ' họ' : '';
    if (g === 1) {
      if (e === true) return {rel:'bác' + tg + hoUp + ' (bên ' + side + ')', call:'bác'};
      if (e === false) {
        if (!married) {
          var t1 = side === 'nội' ? (m ? 'chú' : 'cô') : (m ? 'cậu' : 'dì');
          return {rel:t1 + hoUp, call:t1};
        }
        if (side === 'nội') return m ? {rel:'thím' + hoUp, call:'thím'} : {rel:'chú' + hoUp + ' (chồng của cô)', call:'chú'};
        return m ? {rel:'mợ' + hoUp, call:'mợ'} : {rel:'chú' + hoUp + ' (chồng của dì)', call:'chú'};
      }
      return {rel:(side === 'nội' ? 'bác/chú/cô' : 'bác/cậu/dì') + hoUp + ' (chưa rõ ngôi thứ)', call:'bác/chú'};
    }
    if (g === 2) {
      if (e === true) return {rel:oa + ' bác' + hoUp + ' (bên ' + side + ')', call:oa};
      if (e === false) {
        var t2;
        if (!married) t2 = (side === 'nội' ? (m ? 'ông chú' : 'bà cô') : (m ? 'ông cậu' : 'bà dì')) + hoUp + ' — ' + oa + ' trẻ';
        else t2 = side === 'nội' ? (m ? 'bà thím' : 'ông chú (chồng bà cô)') : (m ? 'bà mợ' : 'ông chú (chồng bà dì)');
        return {rel:t2, call:oa};
      }
      return {rel:oa + hoUp + ' (bên ' + side + ', chưa rõ ngôi thứ)', call:oa};
    }
    return {rel:(s ? 'cụ ông' : 'cụ bà') + hoUp + ' (bên ' + side + ')', call:'cụ'};
  }

  // A vai dưới B (cháu, chắt)
  var down = -g, hoDown = dB >= 2 ? ' họ' : '';
  var base2 = down <= 2 ? 'cháu' : 'chắt';
  return {rel:base2 + (married ? dr : tg) + hoDown, call:base2};
}

/* ---------- Ghép lại: A là gì của B ---------- */
function chainOf(L){ return L.pathA.concat(L.pathB.slice(0, -1).reverse()); }

function relate(aId, bId){
  var A = people[aId], B = people[bId], L, r;
  if (aId === bId) return {same:true};
  if (A.spouseIds.indexOf(bId) >= 0) return {rel:A.sex === 'male' ? 'chồng' : 'vợ', call:A.sex === 'male' ? 'anh' : 'em', chain:[aId, bId]};

  // 1. Cùng huyết thống
  L = bloodLink(aId, bId);
  if (L) { r = kinTerm(L, A.sex, A.sex, false); r.chain = chainOf(L); return r; }

  // 2. A là dâu/rể: đi qua vợ/chồng của A
  for (var i = 0; i < A.spouseIds.length; i++) {
    var AS = A.spouseIds[i];
    L = bloodLink(AS, bId);
    if (L) {
      r = kinTerm(L, people[AS].sex, A.sex, true);
      r.chain = [aId].concat(chainOf(L));
      return r;
    }
  }

  // 3. B là dâu/rể: A là người bên chồng/vợ của B
  for (var j = 0; j < B.spouseIds.length; j++) {
    var T = people[B.spouseIds[j]];
    L = bloodLink(aId, T.id);
    if (L) {
      var bs = T.sex === 'male' ? 'chồng' : 'vợ';
      if (L.dA === 0 && L.dB === 1) r = {rel:(A.sex === 'male' ? 'bố ' : 'mẹ ') + bs, call:A.sex === 'male' ? 'bố' : 'mẹ'};
      else if (L.dA === 1 && L.dB === 1) {
        var e = elderOf(aId, T.id);
        var t = e === true ? (A.sex === 'male' ? 'anh' : 'chị') : e === false ? 'em' : (A.sex === 'male' ? 'anh/em' : 'chị/em');
        r = {rel:t + ' ' + bs, call:t};
      } else {
        r = kinTerm(L, A.sex, A.sex, false);
        r = {rel:r.rel + ' bên ' + bs, call:r.call};
      }
      r.chain = chainOf(L).concat(bId);
      return r;
    }
  }

  // 4. Cả hai đều là dâu/rể: chị em dâu, anh em cọc chèo, …
  for (var x = 0; x < A.spouseIds.length; x++) for (var y = 0; y < B.spouseIds.length; y++) {
    var S = people[A.spouseIds[x]], T2 = people[B.spouseIds[y]];
    L = bloodLink(S.id, T2.id);
    if (L) {
      r = kinTerm(L, S.sex, A.sex, true);
      r.rel += ' bên ' + (T2.sex === 'male' ? 'chồng' : 'vợ');
      if (L.dA === 1 && L.dB === 1 && A.sex === B.sex)
        r.rel += A.sex === 'female' ? ' (chị em dâu)' : ' (anh em cọc chèo)';
      r.chain = [aId].concat(chainOf(L), [bId]);
      return r;
    }
  }
  return null;
}

/* ---------- Hộp thoại tra cứu ---------- */
var kinOverlay = document.getElementById('kinOverlay');
var kinResult = document.getElementById('kinResult');

function personMeta(p){ return 'Đời ' + p.gen + (p.branch ? ' · Chi ' + p.branch.n : ''); }

/* Ô chọn người có gõ tìm: gõ tới đâu gợi ý tới đó (không cần gõ dấu).
   Chọn xong hiện ảnh + tên ngay trong ô. */
function makePicker(rootId, onPick){
  var root = document.getElementById(rootId);
  var input = root.querySelector('input');
  var list = root.querySelector('.kin-list');
  var photo = root.querySelector('.kin-combo-photo');
  var value = null, items = [], active = -1, curNq = '', curQ = '';

  function set(id){
    value = id;
    var p = people[id];
    input.value = p.name;
    photo.innerHTML = avatar(p);
    photo.className = 'kin-combo-photo photo' + (p.died ? ' deceased' : '');
    root.dataset.sex = p.sex;
  }
  function highlight(name, nq){
    if (!nq) return esc(name);
    var i = norm(name).indexOf(nq);   // bỏ dấu không đổi độ dài chuỗi nên vị trí khớp đúng
    if (i < 0) return esc(name);
    return esc(name.slice(0, i)) + '<mark>' + esc(name.slice(i, i + nq.length)) + '</mark>' + esc(name.slice(i + nq.length));
  }
  function render(nq, q){
    if (!items.length) {
      list.innerHTML = '<li class="kin-none">Không tìm thấy “' + esc(q) + '”</li>';
      return;
    }
    var html = '', lastGen = 0;
    items.forEach(function(p, i){
      if (!nq && p.gen !== lastGen) {
        lastGen = p.gen;
        html += '<li class="kin-group" role="presentation">Đời ' + p.gen + '</li>';
      }
      html += '<li role="option" id="' + rootId + '-opt-' + i + '" data-i="' + i + '" class="kin-opt ' + p.sex
        + (i === active ? ' active' : '') + (p.id === value ? ' chosen' : '') + '" aria-selected="' + (i === active) + '">'
        + '<span class="photo' + (p.died ? ' deceased' : '') + '">' + avatar(p) + '</span>'
        + '<span class="kin-opt-text"><b>' + highlight(p.name, nq) + '</b><small>' + personMeta(p) + ' · ' + esc(p.role) + '</small></span>'
        + '</li>';
    });
    list.innerHTML = html;
    var el = list.querySelector('.kin-opt.active');
    if (el) { el.scrollIntoView({block:'nearest'}); input.setAttribute('aria-activedescendant', el.id); }
  }
  function open(q){
    var nq = norm((q || '').trim());
    items = all.filter(function(p){
      if (!nq) return true;
      return norm(p.name + ' ' + p.role + ' ' + (p.branch ? 'chi ' + p.branch.n : '') + ' doi ' + p.gen).indexOf(nq) >= 0;
    }).sort(function(x, y){ return x.gen - y.gen; });
    active = nq ? 0 : Math.max(0, items.map(function(p){ return p.id; }).indexOf(value));
    curNq = nq; curQ = q || '';
    render(curNq, curQ);
    list.hidden = false;
    root.classList.add('open');
    input.setAttribute('aria-expanded', 'true');
  }
  function close(){
    list.hidden = true;
    root.classList.remove('open');
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    if (value && people[value]) input.value = people[value].name;   // bỏ dở thì trả lại tên đang chọn
  }
  function pick(i){
    var p = items[i]; if (!p) return;
    set(p.id); close(); onPick();
  }
  function move(step){
    if (!items.length) return;
    active = (active + step + items.length) % items.length;
    render(curNq, curQ);
  }

  input.addEventListener('focus', function(){ input.select(); open(''); });
  input.addEventListener('click', function(){ if (list.hidden) open(''); });
  input.addEventListener('input', function(){ open(input.value); });
  input.addEventListener('blur', function(){ setTimeout(close, 120); });
  input.addEventListener('keydown', function(e){
    if (e.key === 'ArrowDown') { e.preventDefault(); if (list.hidden) open(''); else move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (!list.hidden) move(-1); }
    else if (e.key === 'Enter') { if (!list.hidden) { e.preventDefault(); pick(active); input.blur(); } }
    else if (e.key === 'Escape') { if (!list.hidden) { e.stopPropagation(); close(); input.blur(); } }
  });
  // mousedown để chọn trước khi ô nhập mất focus
  list.addEventListener('mousedown', function(e){
    var li = e.target.closest('.kin-opt');
    e.preventDefault();
    if (li) { pick(Number(li.dataset.i)); input.blur(); }
  });
  root.querySelector('.kin-combo-caret').addEventListener('mousedown', function(e){
    e.preventDefault();
    if (list.hidden) input.focus(); else input.blur();
  });

  return { get:function(){ return value && people[value] ? value : null; }, set:set };
}

var pickA = makePicker('kinA', renderKin);
var pickB = makePicker('kinB', renderKin);
// Mặc định: người đời sâu nhất với người con trưởng của cụ tổ
function kinDefaults(){
  if (all.length < 2) return false;
  if (!pickB.get()) pickB.set(branches.length ? branches[0].rootId : all[0].id);
  if (!pickA.get() || pickA.get() === pickB.get()) {
    var deep = all.filter(function(p){ return !p.inlaw && p.id !== pickB.get(); })
      .sort(function(a, b){ return b.gen - a.gen; })[0] || all.filter(function(p){ return p.id !== pickB.get(); })[0];
    pickA.set(deep.id);
  }
  return true;
}

function personChip(id){
  var p = people[id];
  return '<button type="button" class="kin-chip ' + p.sex + '" data-kin-pick="' + id + '" title="' + esc(p.name) + '">'
    + '<span class="photo' + (p.died ? ' deceased' : '') + '">' + avatar(p) + '</span>'
    + '<span><b>' + esc(p.name) + '</b><small>' + personMeta(p) + '</small></span></button>';
}
function linkLabel(x, y){
  var X = people[x];
  if (X.spouseIds.indexOf(y) >= 0) return X.sex === 'male' ? 'chồng của' : 'vợ của';
  if ((X.parentIds || []).indexOf(y) >= 0) return 'con của';
  return X.sex === 'male' ? 'bố của' : 'mẹ của';
}
// Thẻ một bên: ảnh lớn + tên + đời/chi + cách gọi người bên kia
function sideCard(p, callOther, selfCall, otherName, cls){
  return '<div class="kin-side ' + cls + ' ' + p.sex + '">'
    + '<span class="photo' + (p.died ? ' deceased' : '') + '">' + avatar(p) + '</span>'
    + '<b class="kin-side-name">' + esc(p.name) + '</b>'
    + '<small class="kin-side-meta">' + personMeta(p) + ' · ' + esc(p.role) + '</small>'
    + '<span class="kin-side-call">Gọi ' + esc(otherName) + ' là <b>“' + esc(callOther) + '”</b><br>xưng <b>“' + esc(selfCall) + '”</b></span>'
    + '</div>';
}
function renderKin(){
  var a = pickA.get(), b = pickB.get();
  if (!a || !b) return;
  var A = people[a], B = people[b];
  if (a === b) { kinResult.innerHTML = '<p class="kin-empty">Hãy chọn hai người khác nhau.</p>'; return; }
  var r1 = relate(a, b), r2 = relate(b, a);
  if (!r1 || !r2) {
    kinResult.innerHTML = '<p class="kin-empty">Chưa tìm thấy quan hệ giữa hai người này trong gia phả.</p>';
    return;
  }
  var chain = r1.chain.map(function(id, i){
    return (i ? '<span class="kin-link">' + linkLabel(r1.chain[i - 1], id) + ' →</span>' : '') + personChip(id);
  }).join('');
  kinResult.innerHTML =
      '<div class="kin-vs">'
    +   sideCard(A, r2.call, r1.call, B.name, 'side-a')
    +   '<div class="kin-rel">'
    +     '<div class="kin-rel-row to-right">'
    +       '<small>' + esc(A.name) + ' là</small>'
    +       '<em>' + esc(r1.rel) + '</em>'
    +       '<i class="kin-arrow" aria-hidden="true"></i>'
    +       '<small>của ' + esc(B.name) + '</small>'
    +     '</div>'
    +     '<div class="kin-rel-row to-left">'
    +       '<small>' + esc(B.name) + ' là</small>'
    +       '<em>' + esc(r2.rel) + '</em>'
    +       '<i class="kin-arrow" aria-hidden="true"></i>'
    +       '<small>của ' + esc(A.name) + '</small>'
    +     '</div>'
    +   '</div>'
    +   sideCard(B, r1.call, r2.call, A.name, 'side-b')
    + '</div>'
    + '<div class="kin-chain-wrap"><span class="kin-label">Đường quan hệ trên cây</span><div class="kin-chain">' + chain + '</div></div>';
}

function openKinship(){
  if (!kinDefaults()) {
    kinResult.innerHTML = '<p class="kin-empty">Gia phả cần ít nhất hai người để tra cứu vai vế.</p>';
    kinOverlay.classList.add('open');
    return;
  }
  if (typeof selectedId !== 'undefined' && selectedId && people[selectedId] && selectedId !== pickB.get()) pickA.set(selectedId);
  renderKin();
  kinOverlay.classList.add('open');
}
function closeKinship(){ kinOverlay.classList.remove('open'); }

document.getElementById('kinSwap').addEventListener('click', function(){
  var t = pickA.get(); pickA.set(pickB.get()); pickB.set(t); renderKin();
});
document.getElementById('closeKin').addEventListener('click', closeKinship);
kinOverlay.addEventListener('click', function(e){
  if (e.target === kinOverlay) { closeKinship(); return; }
  // Bấm một người trên đường quan hệ: đưa người đó vào ô A (giữ B)
  var chip = e.target.closest('[data-kin-pick]');
  if (chip && chip.dataset.kinPick !== pickB.get()) { pickA.set(chip.dataset.kinPick); renderKin(); }
});
document.addEventListener('keydown', function(e){ if (e.key === 'Escape') closeKinship(); });
