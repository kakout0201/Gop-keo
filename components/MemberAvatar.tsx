// Avatar theo thứ tự vào kèo (tokens.md): 7 cặp màu nền nhạt / chữ đậm, lặp lại từ người thứ 8 (Q10).
const COLORS = [
  "bg-[#FFE2C2] text-[#7A3A00]",
  "bg-[#FAD4E4] text-[#7D1D4A]",
  "bg-[#D3E5FF] text-[#123E7C]",
  "bg-[#DDF2D3] text-[#235A14]",
  "bg-[#E8DAFF] text-[#4A2382]",
  "bg-[#FFF0B3] text-[#6A5200]",
  "bg-[#CFF0EC] text-[#0E5650]",
];

export type AvatarMember = { name: string; initials: string; colorIndex: number; isNew?: boolean };

export function MemberAvatar({
  member,
  size = 28,
  showNew = false,
}: {
  member: AvatarMember;
  size?: number;
  showNew?: boolean;
}) {
  return (
    <span className="relative inline-flex shrink-0">
      <span
        role="img"
        aria-label={member.name}
        style={{
          width: size,
          height: size,
          fontSize: Math.round(size * (member.initials.length > 2 ? 0.32 : 0.42)), // "B10" không chạm viền
        }}
        className={`inline-flex items-center justify-center rounded-full border-2 border-surface font-extrabold ${
          COLORS[member.colorIndex % COLORS.length]
        }`}
      >
        {member.initials}
      </span>
      {showNew && member.isNew ? (
        <span className="absolute -top-1.5 -right-2 rounded-full bg-primary px-1 text-[11px] leading-[14px] font-extrabold text-on-primary">
          mới
        </span>
      ) : null}
    </span>
  );
}

// Nhóm đông thì xuống hàng, không gộp "+N": ở S3 avatar là chỗ duy nhất cho biết ai đã vote.
export function AvatarStack({ members, size = 28 }: { members: AvatarMember[]; size?: number }) {
  if (members.length === 0) return null;
  return (
    <span className="flex flex-wrap items-center gap-y-1 pl-1.5">
      {members.map((m, i) => (
        <span key={`${m.name}-${i}`} className="-ml-1.5">
          <MemberAvatar member={m} size={size} />
        </span>
      ))}
    </span>
  );
}
