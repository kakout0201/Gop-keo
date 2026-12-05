// Request giả cho Server Action trong test (thay next/headers): cookie jar và header x-real-ip.
// Dời từ slice 00 sang 02a (chủ dự án đồng ý 2026-10-25).

type CookieOptions = {
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: string;
  path?: string;
  maxAge?: number;
};

const state = {
  cookies: new Map<string, { value: string; options?: CookieOptions }>(),
  headers: new Headers(),
};

export const fakeCookies = {
  get: (name: string) => {
    const entry = state.cookies.get(name);
    return entry ? { name, value: entry.value } : undefined;
  },
  set: (name: string, value: string, options?: CookieOptions) => {
    state.cookies.set(name, { value, options });
  },
  delete: (name: string) => {
    state.cookies.delete(name);
  },
};

export const fakeHeaders = () => state.headers;

// Bắt đầu một "máy" mới: không cookie, IP cho trước (mặc định ngẫu nhiên để test không đụng nhau).
export function newDevice(ip = randomIp()): void {
  state.cookies = new Map();
  state.headers = new Headers({ "x-real-ip": ip });
}

// Đổi IP nhưng giữ cookie (cùng máy, mạng khác).
export function setIp(ip: string): void {
  state.headers = new Headers({ "x-real-ip": ip });
}

export function cookieValue(name: string): string | undefined {
  return state.cookies.get(name)?.value;
}

export function cookieOptions(name: string): CookieOptions | undefined {
  return state.cookies.get(name)?.options;
}

// Đặt cookie thủ công (vd chuyển cookie của máy A sang để giả lập cùng máy).
export function useCookie(name: string, value: string): void {
  state.cookies.set(name, { value });
}

export function randomIp(): string {
  const b = () => Math.floor(Math.random() * 254) + 1;
  return `10.${b()}.${b()}.${b()}`;
}
