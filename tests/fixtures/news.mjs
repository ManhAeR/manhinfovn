// A valid article as the assistant sends it; over: the fields to change
export const article = (over = {}) => ({
  title: 'Windows 11 thêm cách khôi phục máy không khởi động được',
  summary: 'Bài mẫu dùng cho kiểm thử, giải thích ngắn gọn thay đổi mới và việc người dùng nên làm ngay.',
  body: 'Đoạn mở đầu đủ dài để qua phần kiểm tra. '.repeat(10) + '\n\n## Nên làm gì\n\n- Sao lưu\n- Cập nhật',
  category: 'windows-office',
  tags: ['Windows 11'],
  sources: [{ title: 'Microsoft', url: 'https://www.microsoft.com/vi-vn/' }],
  ...over,
});
