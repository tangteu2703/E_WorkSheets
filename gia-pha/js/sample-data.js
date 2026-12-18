/* =========================================================
   sample-data.js — Dữ liệu mẫu (1 cặp cụ → 5 chi → cháu → chắt)
   Dùng cho: chế độ xem thử ?demo=1, khi chưa kết nối được database,
   và nút "Nạp dữ liệu mẫu" của admin khi database còn trống.
   Trả về đúng dạng các dòng của bảng gp_* (xem db/gia-pha-schema.sql).
   ========================================================= */
function gpSampleRows(){
  var persons = [], unions = [], seq = 0;
  function P(id, name, sex, opts){
    opts = opts || {};
    var r = { id:id, full_name:name, gender:sex, is_inlaw:!!opts.inlaw, birth_order:opts.order || null,
              is_deceased:!!opts.gio || !!opts.died, parent_union_id:opts.parent || null,
              created_at:new Date(Date.UTC(2025, 0, 1, 0, 0, seq++)).toISOString() };
    if (opts.gio) {
      var g = opts.gio;
      r.death_lunar_day = g.d; r.death_lunar_month = g.m; r.death_year = g.year;
    }
    if (opts.branch) { r.branch_name = opts.branch; }
    persons.push(r);
    return id;
  }
  function U(a, b){
    var id = 'u-' + a; unions.push({ id:id, partner1_id:a, partner2_id:b || null, union_order:1, status:b ? 'married' : 'single' });
    return id;
  }

  P('cu-ong', 'Cụ ông A', 'male', { gio:{d:25, m:11, year:1989} });
  P('cu-ba', 'Cụ bà B', 'female', { inlaw:true, gio:{d:8, m:3, year:1996} });
  var root = U('cu-ong', 'cu-ba');

  var tree = [
    { c:['hung','Con thứ 1','male'], s:['mai','Vợ con thứ 1'], branch:'Chi trưởng', fam:[
      { c:['tuan','Cháu 1.1','male'], s:['huong','Vợ cháu 1.1'], kids:[['khang','Chắt 1.1.1','male'],['khanh-linh','Chắt 1.1.2','female']] },
      { c:['thu-ha','Cháu 1.2','female'], s:['nam','Chồng cháu 1.2'], kids:[['gia-bao','Chắt 1.2.1','male'],['bao-ngoc','Chắt 1.2.2','female']] } ] },
    { c:['hoa','Con thứ 2','female'], s:['son','Chồng con thứ 2', {gio:{d:20, m:7, year:2021}}], fam:[
      { c:['ngoc-anh','Cháu 2.1','female'], s:['long','Chồng cháu 2.1'], kids:[['minh-chau','Chắt 2.1.1','female']] },
      { c:['duc-anh','Cháu 2.2','male'], s:['thao','Vợ cháu 2.2'], kids:[['minh-quan','Chắt 2.2.1','male']] },
      { c:['phuong-linh','Cháu 2.3','female'] } ] },
    { c:['dung','Con thứ 3','male'], s:['hong','Vợ con thứ 3'], fam:[
      { c:['cuong','Cháu 3.1','male'], s:['trang','Vợ cháu 3.1'], kids:[['gia-huy','Chắt 3.1.1','male'],['tue-nhi','Chắt 3.1.2','female']] },
      { c:['mai-anh','Cháu 3.2','female'], s:['dat','Chồng cháu 3.2'], kids:[['khanh-an','Chắt 3.2.1','female']] },
      { c:['phuc','Cháu 3.3','male'] } ] },
    { c:['thu','Con thứ 4','female'], s:['binh','Chồng con thứ 4'], fam:[
      { c:['yen','Cháu 4.1','female'], s:['quang-huy','Chồng cháu 4.1'], kids:[['minh-khoi','Chắt 4.1.1','male']] },
      { c:['minh-duc','Cháu 4.2','male'], s:['linh','Vợ cháu 4.2'], kids:[['bao-an','Chắt 4.2.1','female']] } ] },
    { c:['hai','Con thứ 5','male'], s:['phuong','Vợ con thứ 5'], branch:'Chi út', fam:[
      { c:['khanh-vy','Cháu 5.1','female'], s:['khoa','Chồng cháu 5.1'], kids:[['tue-lam','Chắt 5.1.1','female']] },
      { c:['minh-nhat','Cháu 5.2','male'] },
      { c:['thao-nhi','Cháu 5.3','female'] } ] }
  ];
  function other(sex){ return sex === 'male' ? 'female' : 'male'; }
  tree.forEach(function(b, i){
    P(b.c[0], b.c[1], b.c[2], { order:i + 1, parent:root, branch:b.branch });
    P(b.s[0], b.s[1], other(b.c[2]), Object.assign({ inlaw:true }, b.s[2] || {}));
    var u2 = U(b.c[0], b.s[0]);
    b.fam.forEach(function(f, j){
      P(f.c[0], f.c[1], f.c[2], { order:j + 1, parent:u2 });
      if (!f.s) return;
      P(f.s[0], f.s[1], other(f.c[2]), { inlaw:true });
      var u3 = U(f.c[0], f.s[0]);
      (f.kids || []).forEach(function(k, n){ P(k[0], k[1], k[2], { order:n + 1, parent:u3 }); });
    });
  });

  var ev = [
    [1946,'Tổ tiên',null,['cu-ong','cu-ba'],'Ảnh hai cụ thời trẻ','Tấm ảnh sớm nhất của họ: hai cụ chụp chung trước khi các con lập gia đình riêng.'],
    [1953,'Tổ tiên',null,['cu-ong','cu-ba'],'Ngôi nhà cũ của hai cụ','Ngôi nhà nơi năm người con lớn lên, sau này là nơi con cháu về giỗ Tết.'],
    [1961,'Giỗ họ',null,['cu-ong','cu-ba','hung','hoa','dung','thu','hai'],'Ngày giỗ ở nhà cũ','Hai cụ cùng năm người con quây quần trong ngày giỗ — gốc của cả năm chi sau này.'],
    [1972,'Cưới hỏi','hung',['hung','mai','cu-ong','cu-ba'],'Ngày cưới nhà Chi 1','Con trai trưởng lập gia đình — từ đây chi trưởng bắt đầu có đời cháu.'],
    [1978,'Cưới hỏi','dung',['dung','hong','hung','mai'],'Ngày vui nhà Chi 3','Cả họ sang giúp dựng rạp, nấu cỗ — ảnh chụp trước cửa nhà mới.'],
    [1982,'Tết sum họp',null,['hung','mai','hoa','son','dung','hong','thu','binh','hai','phuong'],'Tết sum họp cả năm nhà','Năm anh chị em cùng vợ chồng về đủ mặt chúc Tết hai cụ.'],
    [1993,'Nhà thờ họ',null,['hung','dung','hai','hoa','thu'],'Tu sửa nhà thờ họ','Các chi cùng góp công góp của lợp lại mái, sửa lại gian thờ tổ tiên.'],
    [2004,'Nhà thờ họ',null,['hung','mai','dung','hong','hai','phuong','tuan','cuong'],'Khánh thành nhà thờ họ','Nhà thờ mới hoàn thành sau nhiều năm các chi cùng chung tay xây dựng.'],
    [2012,'Cưới hỏi','hung',['tuan','huong','hung','mai','thu-ha','nam'],'Lễ cưới đời cháu Chi 1','Đời thứ ba lập gia đình — họ bắt đầu đón thêm dâu rể và các chắt.'],
    [2016,'Sự kiện dòng họ',null,['hung','hoa','dung','thu','hai','tuan','ngoc-anh','cuong','yen','khanh-vy'],'Đại hội dòng họ và trao thưởng học tập','Các chi họp mặt, mừng thọ các cụ cao tuổi và trao thưởng cho con cháu học giỏi.'],
    [2019,'Tết sum họp','thu',['thu','binh','yen','quang-huy','minh-duc','linh','minh-khoi','bao-an'],'Tết ba đời nhà Chi 4','Từ ông bà tới các chắt cùng có mặt trong một khung hình ngày đầu năm.'],
    [2025,'Sự kiện dòng họ',null,['hung','mai','hoa','dung','hong','thu','binh','hai','phuong'],'Đại hội họ — ảnh toàn thể','Năm chi cùng chụp ảnh lưu niệm, thống nhất sửa lại gia phả để con cháu đời sau biết gốc gác.']
  ];
  var events = [], eventPeople = [];
  ev.forEach(function(e, i){
    var id = 'ev-' + i;
    events.push({ id:id, year:e[0], event_type:e[1], branch_root_id:e[2], title:e[4], caption:e[5] });
    e[3].forEach(function(pid){ eventPeople.push({ event_id:id, person_id:pid }); });
  });

  return { persons:persons, unions:unions, events:events, eventPeople:eventPeople, photos:[],
           settings:[{ key:'site', value:{ title:'Gia phả đại gia đình (dữ liệu mẫu)', subtitle:'', cover_url:null } }] };
}
