/* =========================================================
   config.js — Cấu hình riêng của trang gia phả
   Supabase dùng chung js/supabase-config.js của E-WorkSheet.
   ========================================================= */
window.GP_CONFIG = {
  // Bucket Supabase Storage lưu ảnh gia phả (tạo sẵn bởi db/gia-pha-schema.sql, miễn phí 1GB, không cần thẻ).
  storageBucket: 'gia-pha-media',

  // Tuỳ chọn nâng cao: nếu sau này chuyển sang Cloudflare R2 Worker, điền URL vào đây sẽ ưu tiên dùng R2.
  mediaUrl: '',
  uploadKey: '',

  // Nén ảnh trên trình duyệt trước khi tải lên
  photoMax: 1600,   // cạnh dài ảnh lớn (px)
  thumbMax: 480,    // cạnh dài ảnh nhỏ (px)
  avatarMax: 512,   // ảnh chân dung (px, cắt vuông)
  coverMax: 2000,   // ảnh bìa (px)
  quality: 0.82,

  // Màu các chi (người đời 2), dùng khi chưa tự chọn màu
  branchColors: ['#a63d2a', '#1f6f5b', '#a5761f', '#375a8c', '#7a4a6b', '#4f7a3a', '#8c5a2b', '#2f6f86', '#9a3f5f', '#5b5b8c'],

  // Các loại sự kiện gợi ý ở dòng thời gian (vẫn gõ loại khác được)
  eventTypes: ['Tổ tiên', 'Nhà thờ họ', 'Giỗ họ', 'Cưới hỏi', 'Tết sum họp', 'Mừng thọ', 'Khuyến học', 'Sự kiện dòng họ']
};
