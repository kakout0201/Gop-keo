// "★ Nhiều người chọn nhất" (R2): số người chọn cao nhất (> 0) trong nhóm; hòa thì gắn cả. Cả nhóm bằng nhau, hoặc chỉ có
// một lựa chọn, thì không gắn: dấu sao lúc đó không nói gì. Chỗ ở so trong cùng một nơi đi.
export function withLeading<T extends { voterIds: string[] }>(
  options: T[],
  groupOf: (option: T) => string | null,
): (T & { leading: boolean })[] {
  return options.map((option) => {
    const counts = options
      .filter((o) => groupOf(o) === groupOf(option))
      .map((o) => o.voterIds.length);
    const top = Math.max(...counts);
    return {
      ...option,
      leading: option.voterIds.length === top && counts.some((n) => n < top),
    };
  });
}
