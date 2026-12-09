// Constants synced verbatim with firebase-blueprint.json
export const MAX_OWNER_ID_LENGTH = 128;
export const MAX_ITEM_NAME_LENGTH = 100;
export const MAX_CATEGORY_LENGTH = 60;
export const MAX_FOUND_LOCATION_LENGTH = 120;
export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export type LostItemStatus = '보관중' | '반환 완료';

export interface LostItemRecord {
  id: string;
  ownerId: string;
  itemName: string;
  category: string;
  foundLocation: string;
  status: LostItemStatus;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface StorageCalculationResult {
  elapsedDays: number;
  retentionDays: number;
  isTransferTarget: boolean;
  remainingDays: number;
  statusLabel: '이관 대상' | '보관 중';
}

export function validateLostItemInput(input: {
  itemName: string;
  category: string;
  foundLocation: string;
}): { valid: true; sanitized: { itemName: string; category: string; foundLocation: string } } | { valid: false; message: string } {
  const itemName = input.itemName.trim();
  const category = input.category.trim();
  const foundLocation = input.foundLocation.trim();

  if (!itemName) {
    return { valid: false, message: '물품명을 입력해 주세요.' };
  }
  if (itemName.length > MAX_ITEM_NAME_LENGTH) {
    return { valid: false, message: `물품명은 ${MAX_ITEM_NAME_LENGTH}자 이하로 입력해 주세요.` };
  }
  if (!category) {
    return { valid: false, message: '분류를 입력해 주세요.' };
  }
  if (category.length > MAX_CATEGORY_LENGTH) {
    return { valid: false, message: `분류는 ${MAX_CATEGORY_LENGTH}자 이하로 입력해 주세요.` };
  }
  if (!foundLocation) {
    return { valid: false, message: '발견 장소를 입력해 주세요.' };
  }
  if (foundLocation.length > MAX_FOUND_LOCATION_LENGTH) {
    return { valid: false, message: `발견 장소는 ${MAX_FOUND_LOCATION_LENGTH}자 이하로 입력해 주세요.` };
  }

  return {
    valid: true,
    sanitized: { itemName, category, foundLocation },
  };
}

function parseUtcDateMs(dateStr: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return null;
  }
  const [year, month, day] = dateStr.split('-').map(Number);
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return ms;
}

export function calculateStorageDeadline(
  foundDateStr: string,
  referenceDateStr: string,
  retentionDaysRaw: string,
): { ok: true; result: StorageCalculationResult } | { ok: false; message: string } {
  const foundMs = parseUtcDateMs(foundDateStr);
  if (foundMs === null) {
    return { ok: false, message: '습득일을 올바른 날짜 형식으로 선택해 주세요.' };
  }

  const refMs = parseUtcDateMs(referenceDateStr);
  if (refMs === null) {
    return { ok: false, message: '기준일을 올바른 날짜 형식으로 선택해 주세요.' };
  }

  const retentionDays = Number(retentionDaysRaw);
  if (!Number.isInteger(retentionDays) || retentionDays < 1) {
    return { ok: false, message: '보관 기한(일)은 1 이상의 정수로 입력해 주세요.' };
  }

  const MS_PER_DAY = 86_400_000;
  const elapsedDays = Math.round((refMs - foundMs) / MS_PER_DAY);

  if (elapsedDays < 0) {
    return { ok: false, message: '기준일은 습득일과 같거나 그 이후 날짜여야 합니다.' };
  }

  const isTransferTarget = elapsedDays >= retentionDays;
  const remainingDays = isTransferTarget ? 0 : retentionDays - elapsedDays;

  return {
    ok: true,
    result: {
      elapsedDays,
      retentionDays,
      isTransferTarget,
      remainingDays,
      statusLabel: isTransferTarget ? '이관 대상' : '보관 중',
    },
  };
}

export function getTodayDateInputValue(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getOffsetDateInputValue(daysOffset: number): string {
  const now = new Date();
  now.setDate(now.getDate() + daysOffset);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
