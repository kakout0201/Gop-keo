// Tên miền để ghi cạnh link; link hỏng thì hiện nguyên chữ, không làm lỗi cả trang.
export function safeHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}
