/* =========================================================
   utils.js — Hàm tiện ích dùng chung: ảnh minh họa, escape, chuẩn hoá chữ
   ========================================================= */

/* ---------- Ảnh chân dung: ảnh thật nếu có, không thì hình minh họa ---------- */
function hash(s){ s = String(s); var h=0; for (var i=0;i<s.length;i++) h=(h*31 + s.charCodeAt(i)) >>> 0; return h; }
function avatar(p){
  if (p.photo) return '<img src="' + esc(p.photo) + '" alt="' + esc(p.name) + '" loading="lazy" decoding="async" draggable="false">';
  return avatarSvg(p);
}
function avatarSvg(p){
  var h = hash(p.id);
  var skins = ['#f0c8a4','#e8b98f','#f4d2b0','#dfa97c'];
  var skin = skins[h % skins.length];
  var clothesM = ['#33566e','#4a5d3a','#5d4a6e','#6e4a35','#2f5f5a','#44506b'];
  var clothesF = ['#a65a6e','#7a5a8c','#3f6f6a','#b07a3f','#8c4a4a','#5a6e8c'];
  var cloth = p.elder ? (p.sex==='male' ? '#3d332a' : '#5a3a3a')
            : (p.sex==='male' ? clothesM[h % 6] : clothesF[h % 6]);
  var hair = p.elder ? '#c9c9c4' : (h % 5 === 0 ? '#4a3423' : '#241a14');
  var bg = p.sex==='male' ? '#cfe1f2' : '#f6d7e0';
  var bg2 = p.sex==='male' ? '#a9c6e4' : '#eeb9ca';
  var child = p.gen >= 4 && !p.inlaw;
  var headY = child ? 44 : 42, headR = child ? 19 : 17.5;
  var s = '<svg viewBox="0 0 100 100" role="img" aria-label="Ảnh minh họa ' + esc(p.name) + '">';
  s += '<rect width="100" height="100" fill="' + bg + '"/>';
  s += '<circle cx="50" cy="46" r="36" fill="' + bg2 + '" opacity=".65"/>';
  if (p.sex==='female' && !p.elder)
    s += '<path d="M29 82 C25 52 28 24 50 22 C72 24 75 52 71 82 L60 82 C64 58 63 40 50 38 C37 40 36 58 40 82 Z" fill="' + hair + '"/>';
  if (p.elder && p.sex==='female')
    s += '<circle cx="50" cy="20" r="9" fill="' + hair + '"/>';
  s += '<path d="M14 100 C16 78 30 68 50 68 C70 68 84 78 86 100 Z" fill="' + cloth + '"/>';
  if (p.sex==='female')
    s += '<path d="M40 69 L50 84 L60 69 L55 67 L50 75 L45 67 Z" fill="rgba(255,255,255,.82)"/>';
  else
    s += '<path d="M41 68 L50 78 L59 68 L59 100 L41 100 Z" fill="rgba(255,255,255,.16)"/>';
  s += '<rect x="44" y="56" width="12" height="14" rx="5" fill="' + skin + '"/>';
  s += '<ellipse cx="50" cy="' + headY + '" rx="' + headR + '" ry="' + (headR+2) + '" fill="' + skin + '"/>';
  if (p.sex==='male') {
    s += p.elder
      ? '<path d="M32 40 C31 24 40 20 50 20 C60 20 69 24 68 40 C64 30 58 27 50 27 C42 27 36 30 32 40 Z" fill="' + hair + '"/><path d="M40 58 C44 68 56 68 60 58 C56 62 44 62 40 58 Z" fill="' + hair + '"/>'
      : '<path d="M31 42 C29 23 39 19 50 19 C62 19 71 24 69 42 C66 31 60 28 50 28 C40 28 34 31 31 42 Z" fill="' + hair + '"/>';
  } else {
    s += '<path d="M31 44 C29 24 39 19 50 19 C61 19 71 24 69 44 C67 32 61 27 50 27 C39 27 33 32 31 44 Z" fill="' + hair + '"/>';
    if (child) s += '<circle cx="30" cy="28" r="6" fill="' + hair + '"/><circle cx="70" cy="28" r="6" fill="' + hair + '"/>';
  }
  s += '<circle cx="43.5" cy="44" r="1.7" fill="#2b2019"/><circle cx="56.5" cy="44" r="1.7" fill="#2b2019"/>';
  s += '<path d="M39.5 39.5 Q43.5 37.8 47 39.5 M53 39.5 Q56.5 37.8 60.5 39.5" stroke="#4a382a" stroke-width="1.5" fill="none" stroke-linecap="round"/>';
  s += '<path d="M45 53 Q50 56.5 55 53" stroke="#9c5a4a" stroke-width="1.8" fill="none" stroke-linecap="round"/>';
  if (p.elder || h % 7 === 0)
    s += '<g stroke="#3a3a3a" stroke-width="1.5" fill="none"><circle cx="43.5" cy="44" r="6"/><circle cx="56.5" cy="44" r="6"/><path d="M49.5 44 h1"/></g>';
  return s + '</svg>';
}

function years(p){
  if (p.died) return (p.born || p.diedYear) ? (p.born || '?') + ' – ' + (p.diedYear || '?') : 'Đã mất';
  return p.born ? 'Sinh ' + p.born : 'Chưa rõ';
}
/* Số năm tròn giữa hai ngày 'YYYY-MM-DD' (tuổi = ngày mất − ngày sinh) */
function fullYears(a, b){
  var x = String(a).slice(0, 10).split('-').map(Number), y = String(b).slice(0, 10).split('-').map(Number);
  var n = y[0] - x[0];
  if (y[1] < x[1] || (y[1] === x[1] && y[2] < x[2])) n--;
  return n;
}
function esc(s){
  return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
/* Văn bản nhiều dòng → các đoạn <p> */
function paragraphs(text){
  return String(text || '').split(/\n{2,}/).map(function(par){
    return '<p>' + esc(par.trim()).replace(/\n/g, '<br>') + '</p>';
  }).join('');
}

/* Bỏ dấu tiếng Việt để tìm kiếm */

function norm(s){
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
}

