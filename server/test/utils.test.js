// Test các thuật toán thuần phía client: âm lịch. Chạy cùng `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lunarToSolar, solarToLunar, nextLunarAnniversary, canChiYear } from '../../client/src/utils/lunar.js';

test('âm lịch: Tết Nguyên đán & tháng nhuận', () => {
  assert.deepEqual(lunarToSolar(1, 1, 2024), { day: 10, month: 2, year: 2024 });
  assert.deepEqual(lunarToSolar(1, 1, 2025), { day: 29, month: 1, year: 2025 });
  assert.deepEqual(lunarToSolar(1, 1, 2026), { day: 17, month: 2, year: 2026 });
  assert.deepEqual(lunarToSolar(1, 1, 2027), { day: 6, month: 2, year: 2027 });
  assert.deepEqual(lunarToSolar(1, 2, 2023, true), { day: 22, month: 3, year: 2023 }); // tháng 2 nhuận
  assert.deepEqual(lunarToSolar(1, 6, 2025, true), { day: 25, month: 7, year: 2025 }); // tháng 6 nhuận
  assert.equal(lunarToSolar(1, 3, 2025, true), null); // 2025 không nhuận tháng 3
  assert.deepEqual(solarToLunar(17, 2, 2026), { day: 1, month: 1, year: 2026, leap: false });
  assert.equal(canChiYear(2026), 'Bính Ngọ');
  assert.equal(canChiYear(2024), 'Giáp Thìn');
  // giỗ tổ Hùng Vương 10/3 sau ngày 23/12/2026 -> 16/4/2027
  const next = nextLunarAnniversary(10, 3, new Date(2026, 11, 23));
  assert.equal(next.date.toDateString(), new Date(2027, 3, 16).toDateString());
});
