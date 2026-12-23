/**
 * Ngày giỗ / sinh nhật / sự kiện sắp tới — dựa trên utils/lunar.js.
 */
import {
  canChiYear,
  daysBetween,
  lunarToSolar,
  nextLunarAnniversary,
  nextSolarAnniversary,
  solarToLunar,
} from './lunar.js';

/**
 * Ngày giỗ âm lịch của 1 người đã mất.
 * Ưu tiên ngày âm đã nhập; nếu không có mà biết đủ ngày/tháng/năm mất dương lịch thì tự quy đổi.
 * @returns {{ day, month, leap, year?: number, derived: boolean } | null}
 */
export function getDeathLunar(p) {
  if (!p?.isDeceased) return null;
  if (p.deathLunarDay && p.deathLunarMonth) {
    let year = null;
    if (p.deathYear) {
      // Đoán năm âm của ngày mất: thường trùng năm dương, trừ tháng 11-12 âm rơi vào đầu năm dương sau.
      year = p.deathYear;
      if (p.deathMonth && p.deathMonth <= 2 && p.deathLunarMonth >= 10) year -= 1;
    }
    return { day: p.deathLunarDay, month: p.deathLunarMonth, leap: !!p.deathLunarLeap, year, derived: false };
  }
  if (p.deathDay && p.deathMonth && p.deathYear) {
    const l = solarToLunar(p.deathDay, p.deathMonth, p.deathYear);
    return { day: l.day, month: l.month, leap: l.leap, year: l.year, derived: true };
  }
  return null;
}

/** Thông tin ngày giỗ sắp tới của 1 người. */
export function nextMemorial(p, from = new Date()) {
  const dl = getDeathLunar(p);
  if (!dl) return null;
  const { date, lunarYear } = nextLunarAnniversary(dl.day, dl.month, from);
  return {
    kind: 'gio',
    person: p,
    date,
    daysLeft: daysBetween(from, date),
    lunar: dl,
    lunarYear,
    anniversary: dl.year ? lunarYear - dl.year : null, // giỗ lần thứ n
  };
}

export function nextBirthday(p, from = new Date()) {
  if (p.isDeceased || !p.birthDay || !p.birthMonth) return null;
  const r = nextSolarAnniversary(p.birthDay, p.birthMonth, from);
  if (!r) return null;
  return { kind: 'birthday', person: p, date: r.date, daysLeft: daysBetween(from, r.date), age: p.birthYear ? r.year - p.birthYear : null };
}

/** Lần diễn ra tiếp theo của 1 sự kiện dòng họ (lặp hằng năm nếu không có năm). */
export function nextEventOccurrence(ev, from = new Date()) {
  let date = null;
  if (ev.calendar === 'lunar') {
    if (ev.year) {
      const s = lunarToSolar(ev.day, ev.month, ev.year);
      date = s ? new Date(s.year, s.month - 1, s.day) : null;
    } else {
      date = nextLunarAnniversary(ev.day, ev.month, from).date;
    }
  } else if (ev.year) {
    date = new Date(ev.year, ev.month - 1, ev.day);
  } else {
    date = nextSolarAnniversary(ev.day, ev.month, from)?.date ?? null;
  }
  if (!date) return null;
  return { kind: 'event', event: ev, date, daysLeft: daysBetween(from, date) };
}

export function countdownLabel(days) {
  if (days === 0) return 'Hôm nay';
  if (days === 1) return 'Ngày mai';
  if (days < 0) return `Đã qua ${-days} ngày`;
  return `Còn ${days} ngày`;
}

export function lunarDateText(day, month, leap) {
  return `ngày ${day} tháng ${month}${leap ? ' nhuận' : ''} âm lịch`;
}

/** Văn khấn ngày giỗ (mẫu phổ thông) điền sẵn thông tin. */
export function buildPrayer({ person, memorial, clanName, origin, host }) {
  const today = new Date(memorial.date);
  const l = solarToLunar(today.getDate(), today.getMonth() + 1, today.getFullYear());
  const honor = person.gender === 'female' ? 'Hiển tỷ' : person.gender === 'male' ? 'Hiển khảo' : 'Hương linh';
  const names = [person.fullName, person.aliasName && `tên húy ${person.aliasName}`, person.posthumousName && `thụy hiệu ${person.posthumousName}`]
    .filter(Boolean)
    .join(', ');
  const solar = today.toLocaleDateString('vi-VN');
  return [
    'Nam mô A Di Đà Phật! (3 lần)',
    '',
    'Con lạy chín phương Trời, mười phương Chư Phật, Chư Phật mười phương.',
    'Con kính lạy Hoàng thiên Hậu thổ, chư vị Tôn thần.',
    `Con kính lạy các cụ Tổ khảo, Tổ tỷ, Hiển khảo, Hiển tỷ nội ngoại ${clanName ? `họ ${clanName.replace(/^(dòng )?họ /i, '')}` : 'dòng họ'}.`,
    '',
    `Hôm nay là ngày ${l.day} tháng ${l.month}${l.leap ? ' nhuận' : ''} năm ${canChiYear(l.year)} (tức ngày ${solar} dương lịch).`,
    `Nhằm ngày giỗ${memorial.anniversary ? ` lần thứ ${memorial.anniversary}` : ''} của ${honor} ${names}.`,
    person.deathYear ? `Mất năm ${person.deathYear}${memorial.lunar ? `, ${lunarDateText(memorial.lunar.day, memorial.lunar.month, memorial.lunar.leap)}` : ''}.` : '',
    person.burialPlace ? `An táng tại: ${person.burialPlace}.` : '',
    '',
    `Tín chủ (chúng) con là: ${host || '……………………'}`,
    `Ngụ tại: ${origin || '……………………'}`,
    '',
    'Ngày nay nhân ngày giỗ, chúng con cùng toàn thể gia quyến thành tâm sắm sửa hương hoa, lễ vật, kim ngân,',
    `trà quả và các thứ cúng dâng, bày lên trước án, kính mời ${honor} ${person.fullName} về chứng giám, thụ hưởng lễ vật.`,
    'Chúng con kính mời các vị Tổ tiên, nội ngoại cùng về hâm hưởng.',
    'Cúi xin phù hộ độ trì cho con cháu được mạnh khỏe, bình an, gia đạo hưng long, mọi việc hanh thông.',
    '',
    'Chúng con lễ bạc tâm thành, trước án kính lễ, cúi xin phù hộ độ trì.',
    '',
    'Nam mô A Di Đà Phật! (3 lần)',
  ]
    .filter((line, i, arr) => !(line === '' && arr[i - 1] === ''))
    .join('\n');
}
