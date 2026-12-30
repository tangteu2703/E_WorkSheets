/* =========================================================
   gio.js — Tab "Ngày giỗ (âm lịch)"
   - Đổi âm lịch ⇄ dương lịch (thuật toán Hồ Ngọc Đức, múi giờ +7)
   - Ngày giỗ sắp tới nhất ở hàng đầu, còn bao nhiêu ngày
   - Danh sách ngày giỗ các cụ, xếp theo ngày sắp tới
   Dữ liệu giỗ khai ở data.js (trường gio của từng người).
   ========================================================= */

/* ---------- Lịch âm (Hồ Ngọc Đức) ---------- */
var Lunar = (function(){
  var INT = Math.floor, PI = Math.PI, TZ = 7;
  function jdFromDate(dd, mm, yy){
    var a = INT((14 - mm) / 12), y = yy + 4800 - a, m = mm + 12 * a - 3;
    var jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - INT(y / 100) + INT(y / 400) - 32045;
    if (jd < 2299161) jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - 32083;
    return jd;
  }
  function jdToDate(jd){
    var a, b, c;
    if (jd > 2299160) { a = jd + 32044; b = INT((4 * a + 3) / 146097); c = a - INT((b * 146097) / 4); }
    else { b = 0; c = jd + 32082; }
    var d = INT((4 * c + 3) / 1461), e = c - INT((1461 * d) / 4), m = INT((5 * e + 2) / 153);
    return [e - INT((153 * m + 2) / 5) + 1, m + 3 - 12 * INT(m / 10), b * 100 + d - 4800 + INT(m / 10)];
  }
  function newMoon(k){
    var T = k / 1236.85, T2 = T * T, T3 = T2 * T, dr = PI / 180;
    var Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
    Jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
    var M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
    var Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
    var F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
    var C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
    C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
    C1 = C1 - 0.0004 * Math.sin(dr * 3 * Mpr);
    C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
    C1 = C1 - 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
    C1 = C1 - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
    C1 = C1 + 0.0010 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
    var deltat = T < -11
      ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3
      : -0.000278 + 0.000265 * T + 0.000262 * T2;
    return INT(Jd1 + C1 - deltat + 0.5 + TZ / 24);
  }
  function sunLongitude(jdn){
    var T = (jdn - 2451545.5 - TZ / 24) / 36525, T2 = T * T, dr = PI / 180;
    var M = 357.52910 + 35999.05030 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
    var L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
    var DL = (1.914600 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
    DL += (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.000290 * Math.sin(dr * 3 * M);
    var L = (L0 + DL) * dr;
    L = L - PI * 2 * INT(L / (PI * 2));
    return INT(L / PI * 6);
  }
  function month11(yy){
    var off = jdFromDate(31, 12, yy) - 2415021, k = INT(off / 29.530588853), nm = newMoon(k);
    if (sunLongitude(nm) >= 9) nm = newMoon(k - 1);
    return nm;
  }
  function leapOffset(a11){
    var k = INT((a11 - 2415021.076998695) / 29.530588853 + 0.5), last, i = 1;
    var arc = sunLongitude(newMoon(k + i));
    do { last = arc; i++; arc = sunLongitude(newMoon(k + i)); } while (arc !== last && i < 14);
    return i - 1;
  }
  function toLunar(dd, mm, yy){
    var day = jdFromDate(dd, mm, yy), k = INT((day - 2415021.076998695) / 29.530588853);
    var start = newMoon(k + 1);
    if (start > day) start = newMoon(k);
    var a11 = month11(yy), b11 = a11, ly;
    if (a11 >= start) { ly = yy; a11 = month11(yy - 1); }
    else { ly = yy + 1; b11 = month11(yy + 1); }
    var ld = day - start + 1, diff = INT((start - a11) / 29), leap = 0, lm = diff + 11;
    if (b11 - a11 > 365) {
      var lo = leapOffset(a11);
      if (diff >= lo) { lm = diff + 10; if (diff === lo) leap = 1; }
    }
    if (lm > 12) lm -= 12;
    if (lm >= 11 && diff < 4) ly -= 1;
    return {d:ld, m:lm, y:ly, leap:leap};
  }
  // Trả về số ngày Julius của ngày âm (tháng thường, không nhuận)
  function lunarToJd(ld, lm, ly){
    var a11, b11;
    if (lm < 11) { a11 = month11(ly - 1); b11 = month11(ly); }
    else { a11 = month11(ly); b11 = month11(ly + 1); }
    var k = INT(0.5 + (a11 - 2415021.076998695) / 29.530588853), off = lm - 11;
    if (off < 0) off += 12;
    if (b11 - a11 > 365 && off >= leapOffset(a11)) off += 1;
    return newMoon(k + off) + ld - 1;
  }
  return {jdFromDate:jdFromDate, jdToDate:jdToDate, toLunar:toLunar, lunarToJd:lunarToJd};
})();

/* ---------- Gọi tên ngày tháng ---------- */
var LUNAR_MONTHS = ['', 'Giêng', 'Hai', 'Ba', 'Tư', 'Năm', 'Sáu', 'Bảy', 'Tám', 'Chín', 'Mười', 'Mười một', 'Chạp'];
var WEEKDAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
var WEEKDAYS_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
function lunarDayName(d){ return d <= 10 ? 'Mùng ' + d : String(d); }
function canChi(y){
  return ['Giáp','Ất','Bính','Đinh','Mậu','Kỷ','Canh','Tân','Nhâm','Quý'][(y + 6) % 10] + ' '
       + ['Tý','Sửu','Dần','Mão','Thìn','Tỵ','Ngọ','Mùi','Thân','Dậu','Tuất','Hợi'][(y + 8) % 12];
}
function pad2(n){ return n < 10 ? '0' + n : String(n); }
function solarText(jd, short){
  var s = Lunar.jdToDate(jd), i = (jd + 1) % 7;
  return (short ? WEEKDAYS_SHORT[i] : WEEKDAYS[i]) + ', ' + pad2(s[0]) + '/' + pad2(s[1]) + '/' + s[2];
}

/* ---------- Tính lần giỗ sắp tới ---------- */
function nextGio(p, todayJd, todayLunar){
  var g = p.gio;
  function occur(ly){
    var d = g.d, jd = Lunar.lunarToJd(d, g.m, ly);
    // Tháng thiếu không có ngày 30 thì làm giỗ ngày 29
    if (d === 30 && Lunar.toLunar.apply(null, Lunar.jdToDate(jd)).d !== 30) { d = 29; jd = Lunar.lunarToJd(29, g.m, ly); }
    return {jd:jd, d:d, ly:ly};
  }
  var o = occur(todayLunar.y);
  if (o.jd < todayJd) o = occur(todayLunar.y + 1);
  var nth = g.year ? o.ly - g.year : null;   // giỗ lần thứ mấy (tính theo năm)
  return {
    person:p, gio:g, jd:o.jd, lunarDay:o.d, lunarYear:o.ly, days:o.jd - todayJd, nth:nth,
    kind: nth === 1 ? 'Giỗ đầu (tiểu tường)' : nth === 2 ? 'Giỗ hết (đại tường)' : nth ? 'Giỗ thường · năm thứ ' + nth : 'Giỗ thường'
  };
}
function countdownText(days){
  if (days === 0) return 'Hôm nay';
  if (days === 1) return 'Ngày mai';
  return 'Còn ' + days + ' ngày';
}

/* ---------- Vẽ tab ---------- */
function renderGio(){
  var view = document.getElementById('gioList');
  var now = new Date();
  var todayJd = Lunar.jdFromDate(now.getDate(), now.getMonth() + 1, now.getFullYear());
  var todayLunar = Lunar.toLunar(now.getDate(), now.getMonth() + 1, now.getFullYear());
  // Chỉ ngày giỗ của những người trên cây đang xem (bên nội / bên ngoại, từ gốc đang chọn xuống)
  var list = all.filter(function(p){ return p.gio && p.inView; })
    .map(function(p){ return nextGio(p, todayJd, todayLunar); })
    .sort(function(a, b){ return a.days - b.days; });

  document.getElementById('gioToday').innerHTML =
    'Hôm nay: <b>' + solarText(todayJd) + '</b> · âm lịch <b>' + lunarDayName(todayLunar.d).toLowerCase()
    + ' tháng ' + LUNAR_MONTHS[todayLunar.m] + (todayLunar.leap ? ' (nhuận)' : '') + '</b> năm ' + canChi(todayLunar.y);

  var badge = document.getElementById('gioCount');
  if (!list.length) {
    badge.textContent = '';
    view.innerHTML = '<div class="gio-empty">Chưa có ngày giỗ nào trên cây đang xem. Ngày giỗ hiện ở đây khi người đã mất được ghi <b>ngày mất</b> (dương hoặc âm lịch).'
      + '<span class="admin-only"> Mở hồ sơ một người → Sửa thông tin → tab “Ngày sinh · mất”.</span></div>';
    return;
  }
  var next = list[0];
  badge.textContent = next.days === 0 ? 'Hôm nay' : next.days + ' ngày';

  function facts(x){
    var g = x.gio, r = x.person.raw, out = [];
    out.push(['Ngày mất', (r.death_date ? fmtDate(r.death_date) : (g.year || 'Chưa rõ năm'))
      + (g.age != null && g.age >= 0 ? ' · hưởng thọ ' + g.age + ' tuổi' : '')]);
    return out.map(function(f){ return '<li><span>' + f[0] + '</span><b>' + esc(f[1]) + '</b></li>'; }).join('');
  }
  function who(p){
    return 'Đời ' + p.gen + (p.branch ? ' · Chi ' + p.branch.n : '') + ' · ' + esc(p.role);
  }

  var p = next.person, g = next.gio;
  var hero =
      '<article class="gio-hero' + (next.days <= 7 ? ' soon' : '') + '">'
    +   '<div class="gio-count">'
    +     (next.days > 1
          ? '<b>' + next.days + '</b><span>ngày nữa</span>'
          : '<b class="word">' + countdownText(next.days) + '</b><span>là ngày giỗ</span>')
    +   '</div>'
    +   '<div class="gio-hero-body">'
    +     '<span class="gio-kicker">Ngày giỗ sắp tới</span>'
    +     '<h3>Giỗ <button type="button" class="gio-name" data-person="' + p.id + '">' + esc(p.name) + '</button></h3>'
    +     '<p class="gio-lunar">' + lunarDayName(next.lunarDay) + ' tháng ' + LUNAR_MONTHS[g.m] + ' <small>âm lịch · năm ' + canChi(next.lunarYear) + '</small></p>'
    +     '<p class="gio-solar">Nhằm <b>' + solarText(next.jd) + '</b> dương lịch</p>'
    +     '<div class="gio-tags">'
    +       '<span>' + next.kind + '</span>'
    +       '<span>Tiên thường: ' + solarText(next.jd - 1, true) + '</span>'
    +     '</div>'
    +   '</div>'
    +   '<div class="gio-hero-person">'
    +     '<span class="photo deceased">' + avatar(p) + '</span>'
    +     '<small>' + who(p) + '</small>'
    +   '</div>'
    + '</article>';

  var rows = list.map(function(x, i){
    var q = x.person;
    return '<li class="gio-item' + (i === 0 ? ' next' : '') + '">'
      + '<div class="gio-date"><b>' + x.lunarDay + '</b><span>tháng ' + x.gio.m + '</span><small>âm lịch</small></div>'
      + '<span class="photo deceased">' + avatar(q) + '</span>'
      + '<div class="gio-info">'
      +   '<h4><button type="button" class="gio-name" data-person="' + q.id + '">' + esc(q.name) + '</button></h4>'
      +   '<p class="gio-who">' + who(q) + '</p>'
      +   '<ul class="gio-facts">' + facts(x) + '</ul>'
      + '</div>'
      + '<div class="gio-when">'
      +   '<span class="gio-pill' + (x.days <= 7 ? ' soon' : '') + '">' + countdownText(x.days) + '</span>'
      +   '<span class="gio-when-date">' + solarText(x.jd, true) + '</span>'
      +   '<span class="gio-when-kind">' + x.kind + '</span>'
      + '</div>'
      + '</li>';
  }).join('');

  view.innerHTML = hero
    + '<div class="gio-list-head"><h3>Danh sách ngày giỗ</h3><span>' + list.length + ' ngày giỗ · xếp theo ngày sắp tới</span></div>'
    + '<ol class="gio-list">' + rows + '</ol>';
}
/* renderGio() được gọi từ app.js sau khi tải dữ liệu */
