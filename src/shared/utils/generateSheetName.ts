/**
 * Sinh sheet name hợp lệ cho Excel (tối đa 31 ký tự)
 * Tự động nhận biết suffix dạng "_1", "_2" hoặc " (A)_1", " (B)_2"
 * Nếu tên quá dài, rút gọn phần giữa thành "..."
 * VD: "Trịnh Thị Hoa Thiên Lý (A)_1" -> "Trịnh...Thiên Lý (A)_1"
 */
export function generateSheetName(fullSheetName: string, maxLen: number = 31): string {
  const INVALID_CHARS = /[\\/?*[\]:]/g;
  const ELLIPSIS = '...';
  const SUFFIX_PATTERN = /(\s\([A-Z]\))?_\d+$/;

  const cleanInput = fullSheetName.replace(INVALID_CHARS, '').trim();

  if (cleanInput.length <= maxLen) return cleanInput;

  const suffixMatch = cleanInput.match(SUFFIX_PATTERN);
  const suffix = suffixMatch ? suffixMatch[0] : '';
  const name = suffixMatch ? cleanInput.slice(0, -suffix.length) : cleanInput;

  const available = maxLen - suffix.length - ELLIPSIS.length;

  if (available <= 2) {
    return `${ELLIPSIS}${suffix}`.substring(0, maxLen);
  }

  const frontLen = Math.floor(available / 2);
  const backLen = available - frontLen;

  const front = name.substring(0, frontLen);
  const back = name.substring(name.length - backLen);

  return `${front}${ELLIPSIS}${back}${suffix}`;
}
