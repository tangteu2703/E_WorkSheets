/* =========================================================
   store.js — Lớp dữ liệu gia phả
   - Đọc toàn bộ bảng gp_* từ Supabase một lần (gia phả vài trăm người → rất nhẹ)
   - Dựng lại mô hình cây trong bộ nhớ: people / all / branches / roots / unions / timelineEvents
   - Các thao tác ghi (chỉ admin): thêm/sửa/xoá người, gắn con, vợ chồng, mốc thời gian, ảnh
   - ?demo=1 hoặc không kết nối được DB: dùng dữ liệu mẫu trong bộ nhớ (sửa được, không lưu)
   ========================================================= */

/* ---------- Biến toàn cục các phần khác đang dùng ---------- */
var people = {};          // id → người
var all = [];             // mảng mọi người
var unions = {};          // id → cặp vợ chồng {id, a, b, host, kids[]}
var roots = [];           // [người đang làm gốc khi xem] — cây vẽ từ người này xuống
var topRoots = [];        // gốc thật của dữ liệu: người không có cha mẹ trên cây (cụ ngoại, cụ nội…)
var looseRoots = [];      // nhánh không nối gì với cây đang xem (chỉ admin thấy để kéo thả gắn lại)
var viewRootId = null;    // id người đang làm gốc
var branches = [];        // các chi = con của người đang làm gốc {n, color, name, rootId, child}
var timelineEvents = [];  // mốc dòng thời gian
var siteSettings = { title:'Gia phả đại gia đình', subtitle:'', cover_url:null };
var maxGen = 0;

var GP = (function(){
  var cfg = window.GP_CONFIG || {};
  var listeners = [];
  var raw = { persons:[], unions:[], events:[], eventPeople:[], photos:[], settings:[] };

  /* =====================================================
     Backend: Supabase hoặc bộ nhớ (demo)
     ===================================================== */
  function uuid(){
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c){
      var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16);
    });
  }
  var TABLES = { persons:'gp_persons', unions:'gp_unions', events:'gp_events',
                 eventPeople:'gp_event_people', photos:'gp_photos', settings:'gp_settings' };

  function SupabaseBackend(client){
    function check(res){
      if (res.error) {
        var msg = res.error.message || String(res.error);
        if (/account_username/.test(msg)) msg += ' — hãy chạy lệnh SQL thêm cột account_username (cuối file db/gia-pha-schema.sql).';
        throw new Error(msg);
      }
      return res.data;
    }
    return {
      kind:'supabase',
      fetchAll: async function(){
        var q = await Promise.all([
          client.from(TABLES.persons).select('*'),
          client.from(TABLES.unions).select('*'),
          client.from(TABLES.events).select('*'),
          client.from(TABLES.eventPeople).select('*'),
          client.from(TABLES.photos).select('*').order('sort_order').order('created_at'),
          client.from(TABLES.settings).select('*')
        ]);
        return { persons:check(q[0]), unions:check(q[1]), events:check(q[2]),
                 eventPeople:check(q[3]), photos:check(q[4]), settings:check(q[5]) };
      },
      insert: async function(t, rows){
        var many = Array.isArray(rows);
        var data = check(await client.from(TABLES[t]).insert(many ? rows : [rows]).select());
        return many ? data : data[0];
      },
      upsert: async function(t, rows, onConflict){
        return check(await client.from(TABLES[t]).upsert(rows, onConflict ? {onConflict:onConflict} : undefined).select());
      },
      update: async function(t, id, patch){
        return check(await client.from(TABLES[t]).update(patch).eq('id', id).select())[0];
      },
      remove: async function(t, id){ check(await client.from(TABLES[t]).delete().eq('id', id)); },
      removeWhere: async function(t, col, val){ check(await client.from(TABLES[t]).delete().eq(col, val)); },
      listAccounts: async function(){
        return check(await client.from('accounts').select('username, fullname, role').order('username'));
      }
    };
  }

  function MemoryBackend(seed){
    var db = JSON.parse(JSON.stringify(seed));
    ['persons','unions','events','eventPeople','photos','settings'].forEach(function(k){ db[k] = db[k] || []; });
    function now(){ return new Date().toISOString(); }
    function withDefaults(t, r){
      r = Object.assign({}, r);
      if (t !== 'eventPeople' && t !== 'settings' && !r.id) r.id = uuid();
      if (!r.created_at) r.created_at = now();
      return r;
    }
    function cleanupUnions(){
      db.unions.forEach(function(u){
        if (!u.partner1_id && u.partner2_id) { u.partner1_id = u.partner2_id; u.partner2_id = null; }
      });
      var dead = db.unions.filter(function(u){ return !u.partner1_id && !u.partner2_id; }).map(function(u){ return u.id; });
      db.unions = db.unions.filter(function(u){ return dead.indexOf(u.id) < 0; });
      db.persons.forEach(function(p){ if (dead.indexOf(p.parent_union_id) >= 0) p.parent_union_id = null; });
    }
    return {
      kind:'memory',
      fetchAll: async function(){ return JSON.parse(JSON.stringify(db)); },
      insert: async function(t, rows){
        var many = Array.isArray(rows);
        var out = (many ? rows : [rows]).map(function(r){ var x = withDefaults(t, r); db[t].push(x); return x; });
        return many ? out : out[0];
      },
      upsert: async function(t, rows, onConflict){
        var key = onConflict || 'id';
        return rows.map(function(r){
          var ex = db[t].filter(function(x){ return x[key] === r[key]; })[0];
          if (ex) { Object.assign(ex, r); return ex; }
          var x = withDefaults(t, r); db[t].push(x); return x;
        });
      },
      update: async function(t, id, patch){
        var ex = db[t].filter(function(x){ return x.id === id; })[0];
        if (ex) Object.assign(ex, patch);
        return ex;
      },
      remove: async function(t, id){
        db[t] = db[t].filter(function(x){ return x.id !== id; });
        if (t === 'persons') {
          db.unions.forEach(function(u){
            if (u.partner1_id === id) u.partner1_id = null;
            if (u.partner2_id === id) u.partner2_id = null;
          });
          db.eventPeople = db.eventPeople.filter(function(x){ return x.person_id !== id; });
          db.photos = db.photos.filter(function(x){ return x.person_id !== id; });
          db.events.forEach(function(e){ if (e.branch_root_id === id) e.branch_root_id = null; });
          cleanupUnions();
        }
        if (t === 'unions') db.persons.forEach(function(p){ if (p.parent_union_id === id) p.parent_union_id = null; });
        if (t === 'events') {
          db.eventPeople = db.eventPeople.filter(function(x){ return x.event_id !== id; });
          db.photos = db.photos.filter(function(x){ return x.event_id !== id; });
        }
      },
      removeWhere: async function(t, col, val){
        db[t] = db[t].filter(function(x){ return x[col] !== val; });
      },
      listAccounts: async function(){
        var s = null;
        try { s = JSON.parse(sessionStorage.getItem('gp_demo_admin')); } catch (e) {}
        return s && s.username ? [{ username:s.username, fullname:s.fullname || s.username, role:'admin' }] : [];
      }
    };
  }

  var backend = null, mode = 'loading', loadError = null;
  function pickBackend(){
    var demo = /[?&]demo=1\b/.test(location.search);
    if (!demo && window.supabaseClient) return SupabaseBackend(window.supabaseClient);
    if (!demo) loadError = 'Không tải được thư viện Supabase (kiểm tra mạng).';
    return MemoryBackend(window.gpSampleRows ? gpSampleRows() : {});
  }

  /* =====================================================
     Dựng mô hình cây từ các dòng dữ liệu
     ===================================================== */
  function num(v){ return v === null || v === undefined || v === '' ? null : Number(v); }
  function yearOf(y, date){
    if (y) return Number(y);
    if (date) return Number(String(date).slice(0, 4));
    return null;
  }

  function personFromRow(r){
    var born = yearOf(r.birth_year, r.birth_date);
    var dy = yearOf(r.death_year, r.death_date);
    // Có ngày mất (dương hoặc âm) tức là đã mất
    var died = !!(r.is_deceased || r.death_date || r.death_year || (r.death_lunar_day && r.death_lunar_month));
    // Tuổi = ngày mất dương lịch − ngày sinh (thiếu ngày thì lấy theo năm)
    var age = died
      ? (r.birth_date && r.death_date ? fullYears(r.birth_date, r.death_date) : (born && dy ? dy - born : null))
      : (r.birth_date ? fullYears(r.birth_date, new Date().toISOString().slice(0, 10)) : (born ? new Date().getFullYear() - born : null));
    var p = {
      id:r.id, name:r.full_name || '(chưa có tên)', sex:r.gender === 'female' ? 'female' : 'male',
      inlaw:!!r.is_inlaw, order:num(r.birth_order), born:born, died:died, diedYear:dy, age:age,
      photo:r.avatar_url || null, roleLabel:r.role_label || '',
      parentUnionId:r.parent_union_id || null,
      unionIds:[], parentIds:[], childIds:[], spouseIds:[], spouseId:null,
      gen:0, branch:null, elder:false, inView:false, gio:null, photos:[], raw:r
    };
    var ld = r.death_lunar_day, lm = r.death_lunar_month;
    if (died && !(ld && lm) && r.death_date && typeof Lunar !== 'undefined') {
      var x = String(r.death_date).split('-').map(Number), l = Lunar.toLunar(x[2], x[1], x[0]);
      ld = l.d; lm = l.m;
    }
    if (died && ld && lm) {
      p.gio = { d:Number(ld), m:Number(lm), year:dy || null, age:age };
    }
    return p;
  }

  function cmpSiblings(a, b){
    var ao = a.order == null ? 999 : a.order, bo = b.order == null ? 999 : b.order;
    if (ao !== bo) return ao - bo;
    var ay = a.born || 9999, by = b.born || 9999;
    if (ay !== by) return ay - by;
    return String(a.raw.created_at || '').localeCompare(String(b.raw.created_at || ''));
  }

  var GEN_NAMES = ['', 'Con', 'Cháu', 'Chắt', 'Chút', 'Chít'];
  function autoRole(p){
    if (p.roleLabel) return p.roleLabel;
    var d = p.gen - 1;
    if (d <= 0) return p.sex === 'male' ? 'Cụ ông' : 'Cụ bà';
    if (p.inlaw) {
      var base = GEN_NAMES[d] || ('Đời ' + p.gen);
      return base + (p.sex === 'male' ? ' rể' : ' dâu');
    }
    if (d === 1) {
      var r = p.sex === 'male' ? 'Con trai' : 'Con gái';
      if (p.order === 1) return r + (p.sex === 'male' ? ' trưởng' : ' cả');
      return p.order ? r + ' thứ ' + p.order : r;
    }
    if (d === 2) {
      var bp = p.parentIds.map(function(id){ return people[id]; }).filter(function(x){ return x && !x.inlaw; })[0];
      var side = bp ? (bp.sex === 'male' ? ' nội' : ' ngoại') : '';
      return 'Cháu' + side + (p.sex === 'male' ? ' trai' : ' gái');
    }
    if (d <= 5) return GEN_NAMES[d] + (p.sex === 'male' ? ' trai' : ' gái');
    return 'Hậu duệ đời ' + p.gen;
  }

  function build(d){
    raw = d;
    people = {}; unions = {}; roots = []; topRoots = []; looseRoots = []; branches = []; maxGen = 0;

    d.persons.forEach(function(r){ people[r.id] = personFromRow(r); });

    d.unions.slice().sort(function(a, b){ return (a.union_order || 1) - (b.union_order || 1); }).forEach(function(r){
      var a = r.partner1_id && people[r.partner1_id] ? r.partner1_id : null;
      var b = r.partner2_id && people[r.partner2_id] ? r.partner2_id : null;
      if (!a) { a = b; b = null; }
      if (!a) return;
      unions[r.id] = { id:r.id, a:a, b:b, order:r.union_order || 1, status:r.status || 'married',
                       marriedYear:r.married_year || null, kids:[], host:a, raw:r };
      people[a].unionIds.push(r.id);
      if (b) people[b].unionIds.push(r.id);
    });

    all = Object.keys(people).map(function(k){ return people[k]; });
    all.forEach(function(p){
      var u = p.parentUnionId && unions[p.parentUnionId];
      if (!u) { p.parentUnionId = null; return; }
      u.kids.push(p.id);
      p.parentIds = [u.a, u.b].filter(Boolean);
    });
    Object.keys(unions).forEach(function(id){
      var u = unions[id];
      u.kids.sort(function(x, y){ return cmpSiblings(people[x], people[y]); });
    });
    all.forEach(function(p){
      p.unionIds.forEach(function(uid){
        var u = unions[uid];
        var sp = u.a === p.id ? u.b : u.a;
        if (sp && p.spouseIds.indexOf(sp) < 0) p.spouseIds.push(sp);
        u.kids.forEach(function(k){ if (p.childIds.indexOf(k) < 0) p.childIds.push(k); });
      });
      p.spouseId = p.spouseIds[0] || null;
    });

    /* Gốc thật của dữ liệu: không có cha mẹ trên cây, và không phải vợ/chồng của người đã có cha mẹ.
       Cột is_inlaw chỉ còn là gợi ý để chọn ai đứng đầu cặp cụ (cụ ông trước cụ bà). */
    var anchored = function(p){ return !!p.parentUnionId; };
    var candidates = all.filter(function(p){ return !p.parentUnionId; }).sort(function(a, b){
      if (a.inlaw !== b.inlaw) return a.inlaw ? 1 : -1;
      if (a.sex !== b.sex) return a.sex === 'male' ? -1 : 1;
      return String(a.raw.created_at || '').localeCompare(String(b.raw.created_at || ''));
    });
    var placed = {};
    candidates.forEach(function(c){
      if (placed[c.id]) return;
      var hostSpouse = c.spouseIds.map(function(id){ return people[id]; }).filter(anchored)[0];
      if (hostSpouse) { placed[c.id] = true; return; }
      topRoots.push(c); placed[c.id] = true;
      c.spouseIds.forEach(function(id){ if (!anchored(people[id])) placed[id] = true; });
    });
    /* Gốc có nhiều con cháu nhất xếp lên đầu (là gốc mặc định khi chưa đăng nhập) */
    var size = {};
    topRoots.forEach(function(r){ size[r.id] = subtree(r.id).order.length; });
    topRoots.sort(function(a, b){ return size[b.id] - size[a.id]; });

    /* Ảnh */
    var photoObjs = (d.photos || []).map(function(r){
      return { id:r.id, url:r.url, thumb:r.thumb_url || r.url, key:r.storage_key, thumbKey:r.thumb_key,
               caption:r.caption || '', year:r.taken_year, eventId:r.event_id, personId:r.person_id,
               w:r.width, h:r.height, raw:r };
    });
    photoObjs.forEach(function(ph){ if (ph.personId && people[ph.personId]) people[ph.personId].photos.push(ph); });

    /* Dòng thời gian */
    var byEvent = {};
    (d.eventPeople || []).forEach(function(r){
      if (!people[r.person_id]) return;
      (byEvent[r.event_id] = byEvent[r.event_id] || []).push(r.person_id);
    });
    timelineEvents = (d.events || []).map(function(r){
      return {
        id:r.id, year:Number(r.year), date:r.event_date || null, title:r.title || '', caption:r.caption || '',
        type:r.event_type || 'Sự kiện dòng họ', branch:0, branchRootId:null,   // chi tính lại theo gốc đang xem
        people:(byEvent[r.id] || []),
        photos:photoObjs.filter(function(ph){ return ph.eventId === r.id; }),
        scene:['portrait','home','garden','clan'][Math.abs(hash(r.id)) % 4], raw:r
      };
    }).sort(function(a, b){ return a.year - b.year || String(a.date || '').localeCompare(String(b.date || '')); });

    var s = (d.settings || []).filter(function(x){ return x.key === 'site'; })[0];
    siteSettings = Object.assign({ title:'Gia phả đại gia đình', subtitle:'', cover_url:null }, s ? s.value : {});

    applyView(viewRootId);
  }

  /* =====================================================
     Gốc đang xem: mọi thứ "trong họ / dâu rể / đời / chi / vai vế" tính theo người này.
     Cùng một người (vd. chồng của con gái) xem bên ngoại là rể, xem bên nội là con trai.
     ===================================================== */
  // Con cháu của rootId (kể cả chính nó) + vợ/chồng của họ; đời tính từ rootId = 1.
  function subtree(rootId){
    var blood = {}, inlaw = {}, gen = {}, order = [rootId];
    blood[rootId] = true; gen[rootId] = 1;
    for (var i = 0; i < order.length; i++) {
      var p = people[order[i]];
      p.childIds.forEach(function(k){
        if (blood[k]) return;
        blood[k] = true; gen[k] = gen[p.id] + 1; order.push(k);
      });
    }
    order.forEach(function(id){
      people[id].spouseIds.forEach(function(s){
        if (blood[s] || inlaw[s]) return;
        inlaw[s] = true; gen[s] = gen[id];
      });
    });
    return { root:rootId, blood:blood, inlaw:inlaw, gen:gen, order:order };
  }
  // Ghi kết quả một cây vào người/cặp. force = ghi đè (cây đang xem), không thì ai có trước giữ trước.
  function applyTree(t, force){
    function setP(id, isInlaw){
      var p = people[id];
      if (!force && p._done) return;
      p._done = true; p.gen = t.gen[id]; p.inlaw = isInlaw;
    }
    t.order.forEach(function(id){ setP(id, false); });
    Object.keys(t.inlaw).forEach(function(id){ setP(id, true); });
    Object.keys(unions).forEach(function(uid){
      var u = unions[uid], ab = !!t.blood[u.a], bb = !!(u.b && t.blood[u.b]);
      if (!ab && !bb) return;
      if (!force && u._done) return;
      u._done = true;
      // Chủ cặp = người trong họ của cây này → con vẽ dưới người đó
      u.host = ab && bb ? (t.gen[u.b] < t.gen[u.a] ? u.b : u.a) : (ab ? u.a : u.b);
    });
  }
  // Mọi người nối với id qua cha mẹ / con / vợ chồng
  function component(id){
    var seen = {}, stack = [id];
    while (stack.length) {
      var x = stack.pop(); if (seen[x] || !people[x]) continue; seen[x] = true;
      var p = people[x];
      p.parentIds.concat(p.childIds, p.spouseIds).forEach(function(y){ if (!seen[y]) stack.push(y); });
    }
    return seen;
  }
  function applyView(rootId){
    all.forEach(function(p){ p._done = false; p.gen = 0; p.inlaw = !!p.raw.is_inlaw; p.inView = false; p.branch = null; p.elder = false; });
    Object.keys(unions).forEach(function(id){ unions[id]._done = false; unions[id].host = unions[id].a; });
    roots = []; branches = []; looseRoots = []; maxGen = 0;

    // Lượt 1: mọi người có đời/vai vế theo gốc thật của mình (để tìm kiếm, ngày giỗ… vẫn có thông tin)
    topRoots.forEach(function(r){ applyTree(subtree(r.id), false); });
    all.forEach(function(p){ if (!p.gen) p.gen = 1; });

    if (!rootId || !people[rootId]) {
      // Mặc định (chưa đăng nhập / chưa gắn tài khoản): người admin chọn, không có thì gốc có nhiều con cháu nhất
      var def = siteSettings && siteSettings.default_view_id;
      rootId = def && people[def] ? def : (topRoots[0] ? topRoots[0].id : (all[0] ? all[0].id : null));
    }
    viewRootId = rootId;
    if (rootId) {
      // Lượt 2: cây đang xem ghi đè
      var t = subtree(rootId);
      applyTree(t, true);
      t.order.concat(Object.keys(t.inlaw)).forEach(function(id){
        var p = people[id]; p.inView = true;
        if (p.gen > maxGen) maxGen = p.gen;
      });
      roots = [people[rootId]];
      var comp = component(rootId);
      looseRoots = topRoots.filter(function(r){ return !comp[r.id]; });

      /* Chi = mỗi người con của người đang làm gốc */
      var colors = cfg.branchColors || ['#a63d2a'];
      var kids = [];
      hostUnions(roots[0]).forEach(function(u){ u.kids.forEach(function(k){ kids.push(people[k]); }); });
      kids.sort(cmpSiblings);
      kids.forEach(function(child, i){
        var b = { n:i + 1, color:child.raw.branch_color || colors[i % colors.length],
                  name:child.raw.branch_name || '', rootId:child.id, child:child };
        branches.push(b);
        var stack = [child];
        while (stack.length) {
          var x = stack.pop();
          if (x.branch) continue;
          x.branch = b;
          x.spouseIds.forEach(function(s){ if (!people[s].branch && people[s].inlaw && people[s].gen === x.gen) people[s].branch = b; });
          hostUnions(x).forEach(function(u){ u.kids.forEach(function(k){ stack.push(people[k]); }); });
        }
      });
    }
    all.forEach(function(p){ p.role = autoRole(p); p.elder = p.gen === 1; });   // elder: ảnh minh họa tóc bạc cho đời các cụ

    timelineEvents.forEach(function(e){
      var b = branches.filter(function(x){ return x.rootId === e.raw.branch_root_id; })[0];
      e.branch = b ? b.n : 0; e.branchRootId = b ? b.rootId : null;
      e.people.sort(function(x, y){ return people[x].gen - people[y].gen || cmpSiblings(people[x], people[y]); });
    });
  }
  /* Đổi gốc xem. silent = không báo các phần khác vẽ lại (người gọi tự vẽ). */
  function setView(id, silent){
    applyView(id);
    if (!silent) emit();
  }
  function inViewOf(rootId, id){
    var t = subtree(rootId);
    return !!(t.blood[id] || t.inlaw[id]);
  }
  function parentsOf(id){ return people[id] ? people[id].parentIds.map(function(x){ return people[x]; }) : []; }
  function fatherOf(id){ return parentsOf(id).filter(function(x){ return x.sex === 'male'; })[0] || null; }
  function motherOf(id){ return parentsOf(id).filter(function(x){ return x.sex === 'female'; })[0] || null; }
  /* Lên n bậc: bước đầu theo bên (nội = cha, ngoại = mẹ), các bước sau theo đường cha
     (thiếu cha thì theo mẹ). Thiếu dữ liệu thì dừng ở người cao nhất đã có. */
  function ancestorUp(id, side, n){
    var cur = side === 'ngoai' ? motherOf(id) : fatherOf(id);
    if (!cur) return null;
    for (var i = 1; i < n; i++) {
      var up = fatherOf(cur.id) || motherOf(cur.id);
      if (!up) break;
      cur = up;
    }
    return cur;
  }
  /* Gốc nên dùng để thấy được id: tổ tiên gần nhất của gốc hiện tại có chứa id,
     không có thì tổ tiên cao nhất của chính id (đi theo đường cha). */
  function rootContaining(id){
    if (!people[id]) return viewRootId;
    if (viewRootId && inViewOf(viewRootId, id)) return viewRootId;
    var seen = {}, queue = viewRootId ? parentsOf(viewRootId).map(function(p){ return p.id; }) : [];
    while (queue.length) {
      var x = queue.shift(); if (seen[x]) continue; seen[x] = true;
      if (inViewOf(x, id)) return x;
      parentsOf(x).forEach(function(p){ queue.push(p.id); });
    }
    var cur = people[id], guard = 0;
    if (cur.inlaw && cur.spouseIds.length && !cur.parentIds.length) cur = people[cur.spouseIds[0]];
    while (guard++ < 200) {
      var up = fatherOf(cur.id) || motherOf(cur.id);
      if (!up) break;
      cur = up;
    }
    return cur.id;
  }
  function personByAccount(username){
    if (!username) return null;
    var u = String(username).trim().toLowerCase();
    return all.filter(function(p){ return p.raw.account_username && String(p.raw.account_username).trim().toLowerCase() === u; })[0] || null;
  }

  /* Các cặp mà người này "chủ" — con của các cặp đó vẽ dưới người này */
  function hostUnions(p){
    return p.unionIds.map(function(id){ return unions[id]; })
      .filter(function(u){ return u.host === p.id; })
      .sort(function(a, b){ return a.order - b.order; });
  }
  function isDescendant(ancestorId, id){
    var stack = [ancestorId], seen = {};
    while (stack.length) {
      var x = stack.pop(); if (seen[x]) continue; seen[x] = 1;
      var p = people[x]; if (!p) continue;
      for (var i = 0; i < p.childIds.length; i++) {
        if (p.childIds[i] === id) return true;
        stack.push(p.childIds[i]);
      }
    }
    return false;
  }

  /* =====================================================
     Tải + phát sự kiện thay đổi
     ===================================================== */
  async function load(){
    if (!backend) backend = pickBackend();
    try {
      build(await backend.fetchAll());
      mode = backend.kind === 'memory' ? 'demo' : 'live';
    } catch (err) {
      console.error('[GP] load error', err);
      loadError = 'Không đọc được dữ liệu gia phả: ' + err.message
        + (/gp_|relation|schema/i.test(err.message) ? ' — hãy chạy file db/gia-pha-schema.sql trong Supabase.' : '');
      backend = MemoryBackend(window.gpSampleRows ? gpSampleRows() : {});
      build(await backend.fetchAll());
      mode = 'demo';
    }
    emit();
  }
  async function reload(){ build(await backend.fetchAll()); emit(); }
  function on(fn){ listeners.push(fn); }
  function emit(){ listeners.forEach(function(fn){ try { fn(); } catch (e) { console.error(e); } }); }

  /* =====================================================
     Ảnh: nén trên trình duyệt → lưu lên Supabase Storage (mặc định)
     hoặc Cloudflare R2 Worker (nếu có cấu hình GP_CONFIG.mediaUrl)
     ===================================================== */
  function loadImage(file){
    return new Promise(function(resolve, reject){
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function(){ resolve({img:img, url:url}); };
      img.onerror = function(){ URL.revokeObjectURL(url); reject(new Error('File không phải ảnh hợp lệ')); };
      img.src = url;
    });
  }
  function canvasToBlob(c, q){
    return new Promise(function(resolve){
      c.toBlob(function(b){
        if (b && b.type === 'image/webp') return resolve(b);
        c.toBlob(function(j){ resolve(j); }, 'image/jpeg', q);   // Safari cũ không nén được WebP
      }, 'image/webp', q);
    });
  }
  async function resize(loaded, max, square){
    var img = loaded.img, sw = img.naturalWidth, sh = img.naturalHeight, sx = 0, sy = 0;
    if (square) { var m = Math.min(sw, sh); sx = (sw - m) / 2; sy = (sh - m) / 2; sw = sh = m; }
    var scale = Math.min(1, max / Math.max(sw, sh));
    var c = document.createElement('canvas');
    c.width = Math.round(sw * scale); c.height = Math.round(sh * scale);
    var g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
    var blob = await canvasToBlob(c, cfg.quality || 0.82);
    return { blob:blob, w:c.width, h:c.height };
  }
  function mediaBucket(){ return cfg.storageBucket || 'gia-pha-media'; }
  async function uploadBlob(blob, folder){
    if (mode === 'demo') return { key:null, url:URL.createObjectURL(blob) };
    if (cfg.mediaUrl) {
      var headers = { 'Content-Type':blob.type };
      if (cfg.uploadKey) headers['X-Upload-Key'] = cfg.uploadKey;
      var res = await fetch(cfg.mediaUrl.replace(/\/$/, '') + '/upload?folder=' + folder, { method:'PUT', headers:headers, body:blob });
      var data = await res.json().catch(function(){ return {}; });
      if (!res.ok) throw new Error(data.error || ('Tải ảnh lỗi ' + res.status));
      return data;
    }
    if (!window.supabaseClient) throw new Error('Chưa kết nối được Supabase Storage.');
    var ext = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
    var d = new Date();
    var key = folder + '/' + d.getUTCFullYear() + '/' + String(d.getUTCMonth() + 1).padStart(2, '0')
            + '/' + uuid() + '.' + ext;
    var bucket = mediaBucket();
    var up = await window.supabaseClient.storage.from(bucket).upload(key, blob, {
      contentType:blob.type, cacheControl:'31536000', upsert:false
    });
    if (up.error) {
      var msg = up.error.message || String(up.error);
      if (/bucket|not found/i.test(msg)) msg += ' — hãy chạy db/gia-pha-schema.sql (hoặc tạo bucket public "' + bucket + '" trong Supabase Storage).';
      throw new Error('Tải ảnh lỗi: ' + msg);
    }
    var pub = window.supabaseClient.storage.from(bucket).getPublicUrl(key);
    return { key:key, url:pub.data.publicUrl };
  }
  function deleteMedia(key){
    if (!key || mode === 'demo') return Promise.resolve();
    if (cfg.mediaUrl) {
      var headers = {};
      if (cfg.uploadKey) headers['X-Upload-Key'] = cfg.uploadKey;
      return fetch(cfg.mediaUrl.replace(/\/$/, '') + '/img/' + encodeURIComponent(key).replace(/%2F/g, '/'),
        { method:'DELETE', headers:headers }).catch(function(){});
    }
    if (window.supabaseClient) {
      return window.supabaseClient.storage.from(mediaBucket()).remove([key]).catch(function(){});
    }
    return Promise.resolve();
  }
  async function uploadPhoto(file, folder){
    var loaded = await loadImage(file);
    try {
      var big = await resize(loaded, cfg.photoMax || 1600, false);
      var small = await resize(loaded, cfg.thumbMax || 480, false);
      var a = await uploadBlob(big.blob, folder);
      var b = await uploadBlob(small.blob, folder);
      return { url:a.url, key:a.key, thumb:b.url, thumbKey:b.key, w:big.w, h:big.h };
    } finally { URL.revokeObjectURL(loaded.url); }
  }

  /* =====================================================
     Thao tác ghi
     ===================================================== */
  var PERSON_COLS = ['full_name','other_names','gender','is_inlaw','birth_order','role_label','parent_union_id',
    'birth_year','birth_date','is_deceased','death_year','death_date','death_lunar_day','death_lunar_month',
    'hometown','residence','occupation','phone',
    'biography','avatar_url','avatar_key','branch_name','branch_color','account_username'];
  function cleanPerson(f){
    var out = {};
    PERSON_COLS.forEach(function(k){
      if (!(k in f)) return;
      var v = f[k];
      if (typeof v === 'string') { v = v.trim(); if (v === '') v = null; }
      out[k] = v;
    });
    return out;
  }
  function unionsOf(personId){
    return Object.keys(unions).map(function(id){ return unions[id]; })
      .filter(function(u){ return u.a === personId || u.b === personId; })
      .sort(function(a, b){ return a.order - b.order; });
  }
  async function ensureUnionFor(personId, unionId){
    if (unionId) return unionId;
    var list = unionsOf(personId);
    if (list.length) return list[0].id;
    var u = await backend.insert('unions', { partner1_id:personId, partner2_id:null, union_order:1, status:'single' });
    return u.id;
  }

  async function savePerson(id, fields){
    var row = cleanPerson(fields);
    if (id) { await backend.update('persons', id, row); }
    else { id = (await backend.insert('persons', row)).id; }
    await reload();
    return id;
  }
  async function addChild(parentId, unionId, fields){
    var uid = await ensureUnionFor(parentId, unionId);
    var row = cleanPerson(Object.assign({}, fields, { parent_union_id:uid, is_inlaw:false }));
    var created = await backend.insert('persons', row);
    await reload();
    return created.id;
  }
  async function addSpouse(personId, fields){
    var row = cleanPerson(Object.assign({}, fields, { is_inlaw:fields.is_inlaw !== false }));
    var sp = await backend.insert('persons', row);
    var single = unionsOf(personId).filter(function(u){ return !u.b; })[0];
    if (single) await backend.update('unions', single.id, { partner1_id:personId, partner2_id:sp.id, status:'married' });
    else await backend.insert('unions', { partner1_id:personId, partner2_id:sp.id, union_order:unionsOf(personId).length + 1, status:'married' });
    await reload();
    return sp.id;
  }
  /* Gắn cha / mẹ cho một người. spec.father / spec.mother = {id} (người có sẵn) | {fields} (tạo mới) | null.
     Tự tìm cặp vợ chồng có sẵn của hai người, không có thì tạo. Không đổi dâu/rể (tính theo gốc đang xem). */
  async function setParents(childId, spec){
    var child = people[childId];
    if (!child) throw new Error('Không tìm thấy người này.');
    spec = spec || {};
    [spec.father, spec.mother].forEach(function(x){
      if (!x || !x.id) return;
      if (!people[x.id]) throw new Error('Người được chọn không còn trong gia phả.');
      if (x.id === childId) throw new Error('Không thể chọn chính ' + child.name + ' làm cha/mẹ.');
      if (child.spouseIds.indexOf(x.id) >= 0) throw new Error(people[x.id].name + ' đang là vợ/chồng của ' + child.name + '.');
      if (isDescendant(childId, x.id)) throw new Error(people[x.id].name + ' đang là con cháu của ' + child.name + ' — sẽ tạo vòng lặp.');
    });
    if (spec.father && spec.mother && spec.father.id && spec.father.id === spec.mother.id) throw new Error('Cha và mẹ đang là cùng một người.');
    if (!spec.father && !spec.mother) throw new Error('Chưa chọn cha hoặc mẹ.');

    async function resolve(x, sex){
      if (!x) return null;
      if (x.id) return x.id;
      var row = cleanPerson(Object.assign({}, x.fields, { gender:sex, is_inlaw:false }));
      if (!row.full_name) throw new Error('Chưa nhập tên ' + (sex === 'male' ? 'cha' : 'mẹ') + '.');
      return (await backend.insert('persons', row)).id;
    }
    var f = await resolve(spec.father, 'male'), m = await resolve(spec.mother, 'female');
    function others(u){ return u.kids.filter(function(k){ return k !== childId; }).length; }
    var cur = child.parentUnionId ? unions[child.parentUnionId] : null, uid = null;
    if (f && m) {
      var both = unionsOf(f).filter(function(u){ return (u.a === f && u.b === m) || (u.a === m && u.b === f); })[0];
      if (both) uid = both.id;
      else {
        // Cặp hiện tại chỉ có một người (đã biết cha hoặc mẹ) → bổ sung người còn lại, anh chị em cũng có đủ cha mẹ
        var lone = (cur && !cur.b && (cur.a === f || cur.a === m)) ? cur
          : unionsOf(f).concat(unionsOf(m)).filter(function(u){ return !u.b && !others(u); })[0];
        if (lone) {
          await backend.update('unions', lone.id, { partner1_id:f, partner2_id:m, status:'married' });
          uid = lone.id;
        } else {
          uid = (await backend.insert('unions', { partner1_id:f, partner2_id:m, union_order:unionsOf(f).length + 1, status:'married' })).id;
        }
      }
    } else {
      var one = f || m;
      var single = unionsOf(one).filter(function(u){ return !u.b; })[0];
      uid = single ? single.id
        : (await backend.insert('unions', { partner1_id:one, partner2_id:null, union_order:unionsOf(one).length + 1, status:'single' })).id;
    }
    if (child.parentUnionId !== uid) await backend.update('persons', childId, { parent_union_id:uid });
    await reload();
    return uid;
  }
  /* Giữ tên cũ: thêm một người làm cha/mẹ (theo giới tính trong fields) */
  async function addParent(childId, fields){
    var sex = fields.gender === 'female' ? 'female' : 'male';
    var spec = {}; spec[sex === 'male' ? 'father' : 'mother'] = { fields:fields };
    var before = all.map(function(p){ return p.id; });
    await setParents(childId, spec);
    return all.filter(function(p){ return before.indexOf(p.id) < 0; }).map(function(p){ return p.id; })[0] || childId;
  }
  async function listAccounts(){
    if (!backend || !backend.listAccounts) return [];
    try { return await backend.listAccounts(); } catch (e) { console.warn('[GP] accounts', e); return []; }
  }
  /* Kéo thả: đặt childId làm con của targetId (cặp unionId nếu target có nhiều vợ/chồng) */
  function canMove(childId, targetId){
    if (childId === targetId) return 'Không thể làm con của chính mình.';
    if (isDescendant(childId, targetId)) return 'Người đích đang là con cháu của người được kéo — sẽ tạo vòng lặp.';
    if (people[childId].spouseIds.indexOf(targetId) >= 0) return 'Hai người đang là vợ chồng.';
    return null;
  }
  async function moveChild(childId, targetId, unionId){
    var err = canMove(childId, targetId);
    if (err) throw new Error(err);
    var uid = await ensureUnionFor(targetId, unionId);
    // Không đổi dâu/rể thành người trong họ: vai dâu/rể tính theo gốc đang xem
    await backend.update('persons', childId, { parent_union_id:uid });
    await reload();
  }
  async function detachChild(childId){
    await backend.update('persons', childId, { parent_union_id:null });
    await reload();
  }
  async function updateUnion(unionId, patch){
    await backend.update('unions', unionId, patch);
    await reload();
  }
  async function deletePerson(id){
    var p = people[id]; if (!p) return;
    await backend.remove('persons', id);
    deleteMedia(p.raw.avatar_key);
    p.photos.forEach(function(ph){ deleteMedia(ph.key); deleteMedia(ph.thumbKey); });
    await reload();
  }
  async function setAvatar(personId, file){
    var loaded = await loadImage(file), old = people[personId].raw.avatar_key;
    try {
      var r = await resize(loaded, cfg.avatarMax || 512, true);
      var up = await uploadBlob(r.blob, 'persons');
      await backend.update('persons', personId, { avatar_url:up.url, avatar_key:up.key });
      deleteMedia(old);
    } finally { URL.revokeObjectURL(loaded.url); }
    await reload();
  }
  async function removeAvatar(personId){
    var old = people[personId].raw.avatar_key;
    await backend.update('persons', personId, { avatar_url:null, avatar_key:null });
    deleteMedia(old);
    await reload();
  }

  async function saveEvent(id, fields, personIds){
    var row = {
      year:Number(fields.year), event_date:fields.event_date || null, title:(fields.title || '').trim(),
      caption:(fields.caption || '').trim() || null, event_type:(fields.event_type || '').trim() || 'Sự kiện dòng họ',
      branch_root_id:fields.branch_root_id || null
    };
    if (id) await backend.update('events', id, row);
    else id = (await backend.insert('events', row)).id;
    await backend.removeWhere('eventPeople', 'event_id', id);
    if (personIds && personIds.length) {
      await backend.insert('eventPeople', personIds.map(function(pid){ return { event_id:id, person_id:pid }; }));
    }
    await reload();
    return id;
  }
  async function deleteEvent(id){
    var e = timelineEvents.filter(function(x){ return x.id === id; })[0];
    await backend.remove('events', id);
    if (e) e.photos.forEach(function(ph){ deleteMedia(ph.key); deleteMedia(ph.thumbKey); });
    await reload();
  }
  /* Thêm nhiều ảnh: target = {eventId} hoặc {personId}; onProgress(i, n) */
  async function addPhotos(files, target, onProgress){
    var list = Array.prototype.slice.call(files), base = Date.now() % 100000;
    for (var i = 0; i < list.length; i++) {
      if (onProgress) onProgress(i, list.length);
      var up = await uploadPhoto(list[i], target.eventId ? 'events' : 'albums');
      await backend.insert('photos', {
        event_id:target.eventId || null, person_id:target.personId || null,
        url:up.url, thumb_url:up.thumb, storage_key:up.key, thumb_key:up.thumbKey,
        width:up.w, height:up.h, caption:target.caption || null, taken_year:target.year || null,
        sort_order:base + i
      });
    }
    if (onProgress) onProgress(list.length, list.length);
    await reload();
  }
  async function updatePhoto(id, patch){ await backend.update('photos', id, patch); await reload(); }
  async function deletePhoto(ph){
    await backend.remove('photos', ph.id);
    deleteMedia(ph.key); deleteMedia(ph.thumbKey);
    await reload();
  }
  async function saveSettings(patch){
    var value = Object.assign({}, siteSettings, patch);
    await backend.upsert('settings', [{ key:'site', value:value, updated_at:new Date().toISOString() }], 'key');
    await reload();
  }
  async function setCover(file){
    var loaded = await loadImage(file);
    try {
      var r = await resize(loaded, cfg.coverMax || 2000, false);
      var up = await uploadBlob(r.blob, 'cover');
      var old = siteSettings.cover_key;
      await saveSettings({ cover_url:up.url, cover_key:up.key });
      deleteMedia(old);
    } finally { URL.revokeObjectURL(loaded.url); }
  }

  /* Ảnh đại diện dòng họ (vòng tròn cạnh tiêu đề) */
  async function setSiteAvatar(file){
    var loaded = await loadImage(file);
    try {
      var r = await resize(loaded, cfg.avatarMax || 512, true);
      var up = await uploadBlob(r.blob, 'cover');
      var old = siteSettings.avatar_key;
      await saveSettings({ avatar_url:up.url, avatar_key:up.key });
      deleteMedia(old);
    } finally { URL.revokeObjectURL(loaded.url); }
  }
  async function removeSiteAvatar(){
    var old = siteSettings.avatar_key;
    await saveSettings({ avatar_url:null, avatar_key:null });
    deleteMedia(old);
  }

  /* Nạp dữ liệu mẫu vào database đang trống (để thử nhanh) */
  async function importSample(){
    if (!window.gpSampleRows) throw new Error('Thiếu file sample-data.js');
    if (all.length) throw new Error('Database đã có dữ liệu — chỉ nạp mẫu khi đang trống.');
    var s = gpSampleRows(), map = {};
    function id(x){ if (!x) return null; if (!map[x]) map[x] = uuid(); return map[x]; }
    var persons = s.persons.map(function(r){
      var x = Object.assign({}, r, { id:id(r.id), parent_union_id:null }); delete x.created_at; return x;
    });
    await backend.insert('persons', persons);
    await backend.insert('unions', s.unions.map(function(u){
      return { id:id(u.id), partner1_id:id(u.partner1_id), partner2_id:id(u.partner2_id), union_order:u.union_order || 1, status:u.status || 'married' };
    }));
    var withParents = s.persons.filter(function(r){ return r.parent_union_id; });
    for (var i = 0; i < withParents.length; i++) {
      await backend.update('persons', id(withParents[i].id), { parent_union_id:id(withParents[i].parent_union_id) });
    }
    await backend.insert('events', s.events.map(function(e){
      var x = Object.assign({}, e, { id:id(e.id), branch_root_id:id(e.branch_root_id) }); delete x.created_at; return x;
    }));
    await backend.insert('eventPeople', s.eventPeople.map(function(r){ return { event_id:id(r.event_id), person_id:id(r.person_id) }; }));
    await reload();
  }

  return {
    load:load, reload:reload, on:on, build:build, hostUnions:hostUnions, unionsOf:unionsOf,
    isDescendant:isDescendant, canMove:canMove, cmpSiblings:cmpSiblings,
    savePerson:savePerson, addChild:addChild, addSpouse:addSpouse, addParent:addParent, setParents:setParents, moveChild:moveChild, detachChild:detachChild,
    setView:setView, inViewOf:inViewOf, parentsOf:parentsOf, fatherOf:fatherOf, motherOf:motherOf, ancestorUp:ancestorUp,
    rootContaining:rootContaining, personByAccount:personByAccount, listAccounts:listAccounts,
    get viewRootId(){ return viewRootId; },
    updateUnion:updateUnion, deletePerson:deletePerson, setAvatar:setAvatar, removeAvatar:removeAvatar,
    saveEvent:saveEvent, deleteEvent:deleteEvent, addPhotos:addPhotos, updatePhoto:updatePhoto, deletePhoto:deletePhoto,
    saveSettings:saveSettings, setCover:setCover, setSiteAvatar:setSiteAvatar, removeSiteAvatar:removeSiteAvatar, importSample:importSample,
    get mode(){ return mode; }, get error(){ return loadError; }, get raw(){ return raw; },
    get mediaReady(){ return mode === 'demo' || !!cfg.mediaUrl || !!window.supabaseClient; }
  };
})();
