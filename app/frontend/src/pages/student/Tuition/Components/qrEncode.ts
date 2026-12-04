// Bộ mã hóa QR tối giản, KHÔNG dùng thư viện (luật nhóm: không tự cài thư viện).
// Cố định: QR phiên bản 5 (37×37 ô), mức sửa lỗi L, chế độ byte, mặt nạ 0 — đủ cho chuỗi ≤ 106 byte
// (đường dẫn thanh toán ~70 byte). Thuật toán theo chuẩn ISO/IEC 18004 (cách làm như thư viện Nayuki QR Code generator).
const VERSION = 5;
export const QR_SIZE = 17 + 4 * VERSION;   // 37
const SIZE = QR_SIZE;
const DATA_CODEWORDS = 108;             // phiên bản 5-L: 1 khối, 108 byte dữ liệu + 26 byte sửa lỗi
const ECC_CODEWORDS = 26;
const ALIGNMENT_CENTER = 30;            // phiên bản 5 có đúng một mẫu căn chỉnh ở (30, 30)
export const QR_MAX_BYTES = 106;        // (108·8 − 4 bit chế độ − 8 bit độ dài) / 8

// Nhân trong trường GF(256) với đa thức 0x11D
function gfMultiply(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}

function reedSolomonDivisor(degree: number): number[] {
  const result = new Array<number>(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < result.length; j++) {
      result[j] = gfMultiply(result[j], root);
      if (j + 1 < result.length) result[j] ^= result[j + 1];
    }
    root = gfMultiply(root, 0x02);
  }
  return result;
}

function reedSolomonRemainder(data: number[], divisor: number[]): number[] {
  const result = divisor.map(() => 0);
  for (const b of data) {
    const factor = b ^ (result.shift() as number);
    result.push(0);
    divisor.forEach((coef, i) => { result[i] ^= gfMultiply(coef, factor); });
  }
  return result;
}

/** Ma trận ô QR (true = ô đen), hoặc null nếu chuỗi dài quá QR_MAX_BYTES */
export function encodeQr(text: string): boolean[][] | null {
  const bytes = Array.from(new TextEncoder().encode(text));
  if (bytes.length > QR_MAX_BYTES) return null;

  // 1. Chuỗi bit: chế độ byte (0100) + độ dài 8 bit + dữ liệu + kết thúc + đệm
  const bits: number[] = [];
  const push = (value: number, length: number) => { for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1); };
  push(0b0100, 4);
  push(bytes.length, 8);
  bytes.forEach(b => push(b, 8));
  push(0, Math.min(4, DATA_CODEWORDS * 8 - bits.length));
  push(0, (8 - (bits.length % 8)) % 8);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((acc, bit) => acc * 2 + bit, 0));
  for (let pad = 0xec; data.length < DATA_CODEWORDS; pad ^= 0xec ^ 0x11) data.push(pad);
  const codewords = [...data, ...reedSolomonRemainder(data, reedSolomonDivisor(ECC_CODEWORDS))];

  // 2. Các mẫu cố định (định vị, căn chỉnh, đường nhịp, thông tin định dạng)
  const modules = Array.from({ length: SIZE }, () => new Array<boolean>(SIZE).fill(false));
  const isFunction = Array.from({ length: SIZE }, () => new Array<boolean>(SIZE).fill(false));
  const set = (x: number, y: number, dark: boolean) => { modules[y][x] = dark; isFunction[y][x] = true; };

  for (let i = 0; i < SIZE; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const finder = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const dist = Math.max(Math.abs(dx), Math.abs(dy));
      const x = cx + dx, y = cy + dy;
      if (x >= 0 && x < SIZE && y >= 0 && y < SIZE) set(x, y, dist !== 2 && dist !== 4);
    }
  };
  finder(3, 3); finder(SIZE - 4, 3); finder(3, SIZE - 4);
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++)
    set(ALIGNMENT_CENTER + dx, ALIGNMENT_CENTER + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);

  // Thông tin định dạng: mức L (01) + mặt nạ 0 (000), mã BCH(15,5), XOR 0x5412
  const formatData = (0b01 << 3) | 0;
  let rem = formatData;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  const format = ((formatData << 10) | rem) ^ 0x5412;
  const bit = (i: number) => ((format >>> i) & 1) !== 0;
  for (let i = 0; i <= 5; i++) set(8, i, bit(i));
  set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) set(SIZE - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) set(8, SIZE - 15 + i, bit(i));
  set(8, SIZE - 8, true);   // ô luôn đen

  // 3. Đặt dữ liệu theo đường zíc-zắc 2 cột từ góc dưới phải, bỏ qua cột nhịp 6
  let k = 0;
  for (let right = SIZE - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < SIZE; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? SIZE - 1 - vert : vert;
        if (!isFunction[y][x] && k < codewords.length * 8) {
          modules[y][x] = ((codewords[k >>> 3] >>> (7 - (k & 7))) & 1) !== 0;
          k++;
        }
      }
    }
  }

  // 4. Mặt nạ 0: đảo ô dữ liệu có (x + y) chẵn
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++)
    if (!isFunction[y][x] && (x + y) % 2 === 0) modules[y][x] = !modules[y][x];
  return modules;
}
