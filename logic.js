// お金と日付の計算だけを置く場所（画面のことは app.js）
(function (root) {
  const pad = n => String(n).padStart(2, '0');
  const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const today = () => fmt(new Date());
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return fmt(d); };
  const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
  // 31日ばらいは、短い月では月末にする
  const dateIn = (y, m, day) => fmt(new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate()), 12));
  const nextDue = (from, day) => {
    const d = parse(from);
    const s = dateIn(d.getFullYear(), d.getMonth(), day);
    return s >= from ? s : dateIn(d.getFullYear(), d.getMonth() + 1, day);
  };
  const addMonth = (s, day) => { const d = parse(s); return dateIn(d.getFullYear(), d.getMonth() + 1, day || d.getDate()); };

  // 次のお金の日まで（当日ふくむ）に出ていく、まだ払っていないお金
  function reserved(bills, payday) {
    let sum = 0;
    for (const b of bills) for (let d = b.due; d <= payday; d = addMonth(d, b.day)) sum += b.amount;
    return sum;
  }
  function summary(s, t = today()) {
    const spent = s.log.filter(l => l.type === 'spend' && l.date === t).reduce((a, l) => a + l.amount, 0);
    const keep = reserved(s.bills, s.payday);
    const free = s.balance - keep;
    const days = Math.max(1, diffDays(t, s.payday));
    // 朝の時点の残りを日数で割る。今日使った分は今日の枠からだけ引く
    const budget = Math.max(0, Math.floor((free + spent) / days));
    return {
      spent, keep, free, days, budget,
      left: Math.max(0, budget - spent),
      tomorrow: days > 1 ? Math.max(0, Math.floor(free / (days - 1))) : null,
      short: Math.max(0, -free),
      isPayday: t >= s.payday,
    };
  }
  root.Logic = { today, addDays, diffDays, nextDue, addMonth, reserved, summary, parse };
})(globalThis);
