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
  const PREFS = '北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県'.split(' ');
  const ROMAJI = 'hokkaido aomori iwate miyagi akita yamagata fukushima ibaraki tochigi gunma saitama chiba tokyo kanagawa niigata toyama ishikawa fukui yamanashi nagano gifu shizuoka aichi mie shiga kyoto osaka hyogo nara wakayama tottori shimane okayama hiroshima yamaguchi tokushima kagawa ehime kochi fukuoka saga nagasaki kumamoto oita miyazaki kagoshima okinawa'.split(' ');
  // 役所さがし。自治体専用の lg.jp と、古い形（city.○○.tokyo.jp など）の両方を対象にする
  function office({ pref, city }) {
    const place = `${pref} ${city}`, last = city.slice(-1);
    const hall = '市区'.includes(last) ? city + '役所' : '町村'.includes(last) ? city + '役場' : city + ' 役所';
    const q = encodeURIComponent;
    return {
      web: 'https://www.google.com/search?q=' + q(`${place} 生活困窮 自立相談支援 窓口 (site:lg.jp OR site:${ROMAJI[PREFS.indexOf(pref)]}.jp)`),
      map: 'https://www.google.com/maps/search/?api=1&query=' + q(`${pref} ${hall}`),
    };
  }
  root.Logic = { PREFS, office, today, addDays, diffDays, nextDue, addMonth, reserved, summary, parse };
})(globalThis);
