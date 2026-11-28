/**
 * Standard CRC-32 of the UTF-8 bytes of a text, the same value as `crc32` in PHP,
 * `zlib.crc32` in Python and `crc32.ChecksumIEEE` in Go.
 */
export function crc32(text: string): number {
  let crc = 0xffffffff;
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }

  return (crc ^ 0xffffffff) >>> 0;
}
