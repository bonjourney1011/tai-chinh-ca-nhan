// "Tiến độ & small win" card of one goal: milestones, this month vs plan, race against last month
// and the record month, 6-month deposit bars, and how much sooner a bigger deposit finishes.
import { el, card, formatShort, formatMoney, formatMonths, formatDate, clampPct } from './dom-and-format-helpers.js';

const MILESTONES = [25, 50, 75, 100];
const BOOSTS = [0.1, 0.2, 0.3];
const QUIET_DAYS = 30;

function cheer(pct, hasDeposits) {
  if (pct >= 100) return '🏆 Mo làm được rồi! Kỷ luật đã thành hiện thực.';
  if (pct >= 75) return '🚀 Chặng nước rút. Chỉ còn một chút nữa thôi.';
  if (pct >= 50) return '💪 Đã qua nửa đường. Giữ đà này.';
  if (pct >= 25) return '🌱 Hạt giống đang lớn. Mỗi khoản nhỏ đều được tính.';
  return hasDeposits ? '✨ Khởi đầu khó nhất là bắt đầu, và Mo đã bắt đầu.' : '🌟 Hôm nay là ngày đẹp để ghi khoản gửi đầu tiên.';
}

function milestoneRow(goal) {
  const pct = Number(goal.tien_do_pct) || 0;
  const next = MILESTONES.find((m) => pct < m);
  const chips = MILESTONES.map((m) => el('span', { class: `milestone${pct >= m ? ' milestone--done' : ''}`, text: `${pct >= m ? '✓ ' : ''}${m}%` }));
  const need = next ? Math.max(0, goal.so_tien_dich * next / 100 - goal.gia_tri_hien_tai) : 0;
  return [el('div', { class: 'milestones' }, chips),
    next ? el('p', { class: 'muted', text: `Còn ${formatMoney(need, goal.tien_te)} nữa là chạm mốc ${next}%.` }) : null];
}

function monthBanner(goal) {
  const { de_xuat: plan = 0, da_gui: done = 0 } = goal.gui_thang_nay || {};
  if (!(plan > 0)) return null;
  if (done >= plan) return el('p', { class: 'win', text: `🏅 Small win! Tháng này đã gửi ${formatShort(done)}, đạt mức đề xuất ${formatShort(plan)}.` });
  return el('p', { class: 'chase', text: `🎯 Tháng này đã gửi ${formatShort(done)} trên ${formatShort(plan)} đề xuất. Còn ${formatShort(plan - done)}.` });
}

function daysLeftInMonth(todayIso) {
  const d = new Date(`${todayIso}T00:00:00`);
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - d.getDate();
}

function raceBlock(nhip, todayIso) {
  const months = nhip.gui_6_thang || [];
  const cur = months[months.length - 1] || 0;
  const last = months[months.length - 2] || 0;
  const best = nhip.ky_luc?.gui || 0;
  const boxes = el('div', { class: 'race' },
    el('div', {}, el('small', { text: 'Tháng trước' }), el('b', { text: formatShort(last) })),
    el('div', {}, el('small', { text: 'Tháng này' }), el('b', { text: formatShort(cur) })),
    el('div', {}, el('small', { text: `Kỷ lục${nhip.ky_luc ? ` (${nhip.ky_luc.thang.slice(5)}/${nhip.ky_luc.thang.slice(0, 4)})` : ''}` }), el('b', { text: formatShort(best) })));
  let banner;
  if (last > 0 && cur > last) banner = el('p', { class: 'win', text: `🏅 Đã vượt tháng trước ${formatShort(cur - last)}. Giữ vững nhé!` });
  else if (last > 0) banner = el('p', { class: 'chase', text: `⚔️ Gửi thêm ${formatShort(last - cur + 1000)} là vượt chính mình tháng trước. Còn ${daysLeftInMonth(todayIso)} ngày.` });
  else banner = el('p', { class: 'chase', text: 'Tháng trước chưa có khoản gửi. Tháng này đặt mốc đầu tiên để tháng sau có cái mà vượt.' });
  const record = best > 0 && cur >= best && cur > 0 ? el('p', { class: 'win', text: '🏆 Kỷ lục mới! Tháng này là tháng gửi nhiều nhất từ trước tới giờ.' }) : null;
  return [boxes, banner, record];
}

function monthLabels(todayIso, count) {
  const d = new Date(`${todayIso}T00:00:00`);
  return Array.from({ length: count }, (_, i) => `T${new Date(d.getFullYear(), d.getMonth() - count + 1 + i, 1).getMonth() + 1}`);
}

function bars(nhip, todayIso) {
  const months = nhip.gui_6_thang || [];
  const top = Math.max(...months, 1);
  const labels = monthLabels(todayIso, months.length);
  return el('div', { class: 'mbars', 'aria-label': 'Tiền gửi ròng 6 tháng gần nhất' }, months.map((v, i) => {
    const bar = el('i', { class: `mbars__bar${i === months.length - 1 ? ' mbars__bar--now' : ''}` });
    bar.style.height = `${Math.max(2, clampPct(v / top * 100))}%`;
    return el('div', { class: 'mbars__col', title: formatShort(v) }, el('small', { text: v ? formatShort(v) : '' }), el('div', { class: 'mbars__track' }, bar), el('small', { text: labels[i] }));
  }));
}

function signals(nhip, todayIso) {
  const out = [];
  if (nhip.chuoi_thang > 0) out.push(el('p', { class: nhip.chuoi_thang >= 3 ? 'win' : 'chase', text: `🔥 Chuỗi ${nhip.chuoi_thang} tháng liên tiếp có gửi.` }));
  if (nhip.ngay_gui_cuoi) {
    const quiet = Math.floor((new Date(`${todayIso}T00:00:00`) - new Date(`${nhip.ngay_gui_cuoi}T00:00:00`)) / 86400000);
    if (quiet > QUIET_DAYS) out.push(el('p', { class: 'chase', text: `⚠️ ${quiet} ngày chưa có khoản gửi mới (lần cuối ${formatDate(nhip.ngay_gui_cuoi)}).` }));
  }
  return out;
}

/** VND goals only: remaining / monthly deposit, no interest, so it reads as a rough guide. */
function boostTable(goal) {
  const base = goal.gui_thang_nay?.de_xuat || 0;
  const rem = goal.so_tien_dich - goal.gia_tri_hien_tai;
  if (goal.tien_te !== 'VND' || !(base > 0) || !(rem > 0)) return null;
  const m0 = rem / base;
  const row = (label, pmt, months, sooner) => el('tr', {}, el('td', { text: label }), el('td', { text: formatShort(pmt) }), el('td', { text: formatMonths(months) }), el('td', {}, el('b', { text: sooner })));
  return [el('p', { class: 'card__hint', text: 'Gửi thêm mỗi tháng thì về đích sớm hơn bao lâu:' }),
    el('table', { class: 'boost' },
      el('tr', {}, el('th', { text: 'Mức' }), el('th', { text: 'Mỗi tháng' }), el('th', { text: 'Về đích sau' }), el('th', { text: 'Sớm hơn' })),
      row('Như đề xuất', base, m0, '·'),
      BOOSTS.map((p) => { const m = rem / (base * (1 + p)); return row(`+${p * 100}%`, base * (1 + p), m, m0 - m < 0.5 ? 'dưới 1 tháng' : formatMonths(m0 - m)); })),
    el('small', { class: 'muted', text: 'Ước tính theo mức gửi đều, chưa tính lãi.' })];
}

export function renderSmallWinsCard(goal, payload) {
  const nhip = goal.nhip;
  if (!nhip || goal.trang_thai !== 'dang') return null;
  const today = payload.today;
  const hasDeposits = (nhip.gui_6_thang || []).some((v) => v > 0) || Boolean(nhip.ky_luc);
  return card('Tiến độ & small win',
    el('p', { class: 'cheer', text: cheer(Number(goal.tien_do_pct) || 0, hasDeposits) }),
    milestoneRow(goal),
    monthBanner(goal),
    raceBlock(nhip, today),
    bars(nhip, today),
    signals(nhip, today),
    boostTable(goal),
    hasDeposits ? null : el('p', { class: 'card__hint', text: 'Ghi mỗi lần gửi bằng "Ghi khoản gửi" để mở khoá phần đua với tháng trước và chuỗi tháng. "Cập nhật số giữ" chỉ sửa số dư, không tính là một lần gửi.' }));
}
