// Demo data: a believable working portal for showing Oakmere round, loaded and removed as one set.
// Everything it adds is recorded in settings.demo_ids, so removing it leaves real data untouched.
// While it is loaded, tick() keeps "today" alive: the demo operatives sign in each weekday morning
// and out each afternoon, so the portal looks in use whenever it is opened.
const { pool, q } = require('./db');

const SITES = [
  { code: 'DEMO-FM', name: 'Fellside Meadows, Kendal (demo)', address: 'Fellside Lane, Kendal, Cumbria', lat: 54.3371, lng: -2.7512, manager: 'Mark Dawson', phone: '07700 900101' },
  { code: 'DEMO-BR', name: 'Brookfield Rise, Ulverston (demo)', address: 'Brookfield Road, Ulverston, Cumbria', lat: 54.1987, lng: -3.1021, manager: 'Paul Hargreaves', phone: '07700 900102' },
  { code: 'DEMO-LV', name: 'Lune View, Kirkby Lonsdale (demo)', address: 'Lune View, Kirkby Lonsdale, Cumbria', lat: 54.2046, lng: -2.6012, manager: 'Steve Ellwood', phone: '07700 900103' },
];
const SITE_INFO = {
  muster: 'Site entrance, beside the sales cabin car park. Stay there until the site manager has taken the roll.',
  first_aid: 'First aid kit and eye wash in the site office. The site manager and assistant site manager are first aiders.',
  welfare: 'Canteen, drying room and toilets in the welfare cabins next to the site office. Drinking water in the canteen.',
  rules: 'Hard hat, hi-vis, safety boots and gloves at all times beyond the cabins. Glasses when cutting or drilling.\nKeep to the marked pedestrian routes. Plant has priority on haul roads: make eye contact before passing.\n5 mph site speed limit. Park only in the contractor car park.\nNo work at height without the scaffold tag showing green. Never alter scaffold yourself.\nReport anything unsafe, and every near miss, to the site manager the same day.',
};

// [company, trade, which demo sites they are working on (index into SITES)]
const COMPANIES = [
  ['Hartbeck Groundworks Ltd', 'Groundworks', [1, 2]],
  ['Thornrigg Brickwork Ltd', 'Bricklaying', [0, 1]],
  ['Fellgate Joinery Ltd', 'Joinery', [0, 1]],
  ['Stonecroft Roofing Ltd', 'Roofing', [0]],
  ['Ashgill Scaffolding Ltd', 'Scaffolding', [0, 1]],
  ['Beckfoot Plumbing & Heating Ltd', 'Plumbing and heating', [0]],
  ['Linthwaite Electrical Ltd', 'Electrical', [0]],
  ['Greyrigg Plastering Ltd', 'Plastering', [0]],
];
const GREEN = 'Green (labourer)', BLUE = 'Blue (skilled worker)', GOLD = 'Gold (advanced craft or supervisor)', RED = 'Red (trainee or experienced worker)', OTHER = 'Other skills card (CPCS, NPORS, ECS, JIB and similar)';
// [name, company index, role, card, months until the card expires (decimals = days/30), home site, inducted]
const PEOPLE = [
  ['Liam Atkinson', 0, 'Groundworker', BLUE, 22, 2, 1], ['Craig Benson', 0, 'Plant operator', OTHER, 14, 2, 1], ['Dean Capstick', 0, 'Groundworker', GREEN, 0.5, 2, 1],
  ['Ryan Dixon', 0, 'Ganger', GOLD, 31, 1, 1], ['Josh Fleming', 0, 'Groundworker', GREEN, 9, 1, 1], ['Nathan Gibson', 0, 'Plant operator', OTHER, 27, 1, 1],
  ['Andy Holmes', 1, 'Bricklayer', BLUE, 18, 0, 1], ['Tom Ireland', 1, 'Bricklayer', BLUE, 40, 0, 1], ['Kyle Jackson', 1, 'Hod carrier', GREEN, 6, 0, 1],
  ['Lee Kirkby', 1, 'Bricklayer', BLUE, 0.8, 1, 1], ['Sam Lowther', 1, 'Apprentice bricklayer', RED, 11, 1, 1], ['Gary Metcalfe', 1, 'Foreman bricklayer', GOLD, 25, 1, 1],
  ['Chris Nelson', 2, 'Joiner', BLUE, 33, 0, 1], ['Danny Oldham', 2, 'Joiner', BLUE, 15, 0, 1], ['Jack Parkinson', 2, 'Apprentice joiner', RED, 20, 0, 1],
  ['Martin Quayle', 2, 'Joiner', BLUE, -0.2, 1, 1], ['Ben Robinson', 2, 'Joiner', BLUE, 12, 1, 1],
  ['Scott Sharples', 3, 'Roofer', BLUE, 29, 0, 1], ['Wayne Tyson', 3, 'Roofer', BLUE, 8, 0, 1], ['Adam Usher', 3, 'Roofing labourer', GREEN, 16, 0, 1],
  ['Carl Varley', 4, 'Scaffolder', OTHER, 21, 0, 1], ['Darren Walker', 4, 'Advanced scaffolder', OTHER, 36, 0, 1], ['Luke Yates', 4, 'Scaffolding labourer', GREEN, 5, 1, 1],
  ['Neil Armer', 5, 'Plumber', BLUE, 19, 0, 1], ['Rob Braithwaite', 5, 'Heating engineer', BLUE, 28, 0, 1], ['Connor Dobson', 5, 'Apprentice plumber', RED, 13, 0, 1],
  ['Ian Escolme', 6, 'Electrician', OTHER, 24, 0, 1], ['Matty Fell', 6, 'Electrician', OTHER, 10, 0, 1], ['Owen Garnett', 6, 'Electrical improver', OTHER, 17, 0, 0],
  ['Pete Hodgson', 7, 'Plasterer', BLUE, 30, 0, 1], ['Shaun Inman', 7, 'Plasterer', BLUE, 7, 0, 1], ['Jamie Kitchen', 7, 'Plastering labourer', GREEN, 23, 0, 0],
];

const INDUCTION = {
  title: 'Oakmere Homes site induction (demo)',
  intro: 'Welcome to site. This induction covers the rules that apply on every Oakmere Homes development. It takes about ten minutes. Your site manager will cover anything particular to this site when you arrive.',
  sections: [
    { heading: 'Arriving and signing in', body: 'Sign in every time you arrive and sign out every time you leave, using the QR code at the site cabin. This is our fire roll, so it has to be right.\n\nReport to the site manager on your first day. Park only in the contractor car park and keep the estate roads clear for residents.' },
    { heading: 'What to wear', body: 'Hard hat, hi-vis vest or jacket, safety boots and gloves are needed everywhere beyond the cabins.\n\nWear safety glasses when cutting, drilling or breaking out. Wear hearing protection and a fitted dust mask when the task calls for them. Your employer provides your PPE; tell your supervisor if anything is worn out.' },
    { heading: 'Moving around site', body: 'Keep to the marked pedestrian routes. Plant has priority on the haul roads, so stop, make eye contact with the driver and wait to be waved on.\n\nThe site speed limit is 5 mph. Homes that are occupied are not part of the site: keep materials, vehicles and noise away from residents.' },
    { heading: 'Working at height and scaffold', body: 'Only use scaffold that shows a green tag. Never remove ties, boards or guard rails, and never alter scaffold yourself: ask the site manager, who will bring the scaffolder back.\n\nUse podiums or hop-ups for low-level work inside plots. Stairwells and openings stay protected until the permanent protection is in.' },
    { heading: 'Your RAMS', body: 'Your company\'s risk assessments and method statements are accepted by Oakmere before you start. Your supervisor will brief you on them, and you will be asked to confirm that when you sign in.\n\nIf the job changes, or the method does not match what is in front of you, stop and speak to your supervisor before carrying on.' },
    { heading: 'Housekeeping, dust and waste', body: 'Clear up as you go and leave each plot tidy at the end of the shift. Use the skips provided and keep waste types separate.\n\nCut with water suppression or on-tool extraction. Dry sweeping is not allowed inside plots: use the vacuum provided.' },
    { heading: 'Fire, first aid and reporting', body: 'If you hear the alarm, stop work, leave by the nearest safe route and go to the assembly point shown on the site information page.\n\nFirst aiders and the first aid kit are at the site office. Report every accident and near miss to the site manager the same day, however small. Reporting helps us put things right and nobody is criticised for it.' },
  ],
  questions: [
    { question: 'When do you need to sign in and out?', options: ['Only on your first day', 'Every time you arrive and every time you leave', 'Once a week'], answer: 1 },
    { question: 'A scaffold has no green tag. What do you do?', options: ['Use it carefully', 'Fix it yourself', 'Stay off it and tell the site manager'], answer: 2 },
    { question: 'Who has priority on the haul roads?', options: ['Plant', 'Pedestrians', 'Whoever gets there first'], answer: 0 },
    { question: 'The job in front of you does not match your method statement. What do you do?', options: ['Carry on and mention it later', 'Stop and speak to your supervisor', 'Work it out as you go'], answer: 1 },
    { question: 'When should a near miss be reported?', options: ['Only if someone was hurt', 'At the end of the job', 'The same day, to the site manager'], answer: 2 },
  ],
};

// ---------- small helpers ----------
const pad = n => String(n).padStart(2, '0');
const londonParts = (d = new Date()) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'short' }).formatToParts(d).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, mins: (Number(p.hour) % 24) * 60 + Number(p.minute), weekday: p.weekday };
};
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const isWeekday = iso => { const g = new Date(iso + 'T12:00:00Z').getUTCDay(); return g >= 1 && g <= 5; };
const hhmm = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
// A steady pseudo-random number from text, so the same person has the same day every time this runs.
function rnd(seed) { let h = 2166136261; for (const c of String(seed)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; }
// What one demo operative does on one day: null (not in), or sign-in and sign-out times in minutes after midnight.
function dayPlan(personIndex, iso) {
  if (!isWeekday(iso) || !PEOPLE[personIndex][6]) return null;
  if (rnd(`in${personIndex}${iso}`) < 0.22) return null;
  return { in: 430 + Math.floor(rnd(`a${personIndex}${iso}`) * 55), out: 960 + Math.floor(rnd(`b${personIndex}${iso}`) * 60), kiosk: rnd(`k${personIndex}${iso}`) < 0.2, dist: 8 + Math.floor(rnd(`d${personIndex}${iso}`) * 110) };
}
const LONDON = "($1::date + $2::time) AT TIME ZONE 'Europe/London'";

async function ids() {
  const r = await q("SELECT value FROM settings WHERE key = 'demo_ids'");
  return r.rows[0] ? JSON.parse(r.rows[0].value) : null;
}
const loaded = async () => !!(await ids());

// ---------- load ----------
async function load() {
  if (await ids()) return { ok: true, already: true };
  const today = londonParts().date, year = Number(today.slice(0, 4));
  const c = await pool.connect();
  const out = { sites: [], companies: [], operatives: [], inductions: [] };
  try {
    await c.query('BEGIN');
    for (const s of SITES) {
      out.sites.push((await c.query(`INSERT INTO sites (code, name, address, lat, lng, radius_m, site_manager, site_phone, muster_point, first_aid, welfare, site_rules)
        VALUES ($1,$2,$3,$4,$5,300,$6,$7,$8,$9,$10,$11) RETURNING id`, [s.code, s.name, s.address, s.lat, s.lng, s.manager, s.phone, SITE_INFO.muster, SITE_INFO.first_aid, SITE_INFO.welfare, SITE_INFO.rules])).rows[0].id);
    }
    for (const [name, trade] of COMPANIES) {
      const slug = name.split(' ')[0].toLowerCase();
      out.companies.push((await c.query('INSERT INTO companies (name, trade, contact_name, contact_email, contact_phone) VALUES ($1,$2,$3,$4,$5) RETURNING id',
        [name, trade, 'Office', `office@${slug}.example`, `01539 4960${pad(out.companies.length + 10)}`])).rows[0].id);
    }
    // The induction: use the live one if Oakmere have already published theirs, otherwise publish the demo one.
    let ind = (await c.query("SELECT id FROM inductions WHERE status = 'published' ORDER BY published_at DESC LIMIT 1")).rows[0];
    if (!ind) {
      ind = (await c.query("INSERT INTO inductions (title, year, intro, sections, questions, status, published_at) VALUES ($1,$2,$3,$4,$5,'published', NOW() - INTERVAL '40 days') RETURNING id",
        [INDUCTION.title, year, INDUCTION.intro, JSON.stringify(INDUCTION.sections), JSON.stringify(INDUCTION.questions)])).rows[0];
      out.inductions.push(ind.id);
    }
    for (let i = 0; i < PEOPLE.length; i++) {
      const [name, co, role, card, months, home, inducted] = PEOPLE[i];
      const id = (await c.query(`INSERT INTO operatives (full_name, phone, company_id, trade, cscs_type, cscs_number, cscs_expiry, emergency_name, emergency_phone, created_at)
        VALUES ($1,$2,$3,$4,$5,$6, $7::date + $8::int, $9, $10, NOW() - ($11::int * INTERVAL '1 day')) RETURNING id`,
        [name, `0770090${200 + i}`, out.companies[co], role, card, String(100000 + Math.floor(rnd('n' + i) * 899999)), today, Math.round(months * 30),
          'Next of kin (demo)', `0770090${300 + i}`, 12 + Math.floor(rnd('c' + i) * 25)])).rows[0].id;
      out.operatives.push(id);
      if (inducted) {
        const when = 11 + Math.floor(rnd('i' + i) * 24);
        await c.query(`INSERT INTO induction_records (operative_id, induction_id, site_id, attempts, completed_at) VALUES ($1,$2,$3,$4, NOW() - ($5::int * INTERVAL '1 day')) ON CONFLICT DO NOTHING`,
          [id, ind.id, out.sites[home], rnd('t' + i) < 0.15 ? 2 : 1, when]);
        await c.query(`INSERT INTO site_briefings (operative_id, site_id, confirmed_at) VALUES ($1,$2, NOW() - ($3::int * INTERVAL '1 day')) ON CONFLICT DO NOTHING`, [id, out.sites[home], when]);
      }
    }
    // RAMS register: accepted for most company and site pairings, with a few at other stages to show the workflow.
    const special = { '7:0': ['under_review', null], '3:0b': ['received', null], '0:2b': ['returned', 'Lifting plan for the kerb grab is missing. Add it and send the pack back in.'] };
    let n = 0;
    const addRams = async (co, site, title, key, daysAgo) => {
      const [status, comments] = special[key] || ['accepted', null];
      const accepted = status === 'accepted';
      const id = (await c.query(`INSERT INTO rams (site_id, company_id, title, reference, revision, received_on, status, review_comments, reviewed_by, reviewed_at, review_due, uploaded_by)
        VALUES ($1,$2,$3,$4,$5, $6::date - $7::int, $8,$9,$10, CASE WHEN $11 THEN NOW() - (($7::int - 2) * INTERVAL '1 day') END, CASE WHEN $11 THEN $6::date + $12::int END, 'Safety Simplified') RETURNING id`,
        [out.sites[site], out.companies[co], title, `${COMPANIES[co][0].slice(0, 3).toUpperCase()}-RAMS-${pad(++n)}`, accepted ? 'Rev 1' : 'Rev 0', today, daysAgo, status, comments,
          status === 'received' ? null : 'Safety Simplified', accepted, key === '4:0' ? -3 : 150 + n * 9])).rows[0].id;
      if (accepted) for (let i = 0; i < PEOPLE.length; i++) if (PEOPLE[i][1] === co && PEOPLE[i][5] === site && PEOPLE[i][6])
        await c.query(`INSERT INTO rams_briefings (rams_id, operative_id, confirmed_at) VALUES ($1,$2, NOW() - ($3::int * INTERVAL '1 day')) ON CONFLICT DO NOTHING`, [id, out.operatives[i], Math.max(1, daysAgo - 3)]);
    };
    const work = ['Groundworks, drainage and external works', 'Brickwork and blockwork to plots', 'First and second fix joinery', 'Roof tiling and leadwork', 'Scaffold erection, alteration and dismantle', 'First and second fix plumbing and heating', 'First and second fix electrical', 'Plastering and dry lining'];
    for (let co = 0; co < COMPANIES.length; co++) for (const site of COMPANIES[co][2]) await addRams(co, site, work[co], `${co}:${site}`, 20 + co * 2 + site);
    await addRams(3, 0, 'Solar panel installation to plots 14 to 22', '3:0b', 1);
    await addRams(0, 2, 'Kerb laying with vacuum lifter', '0:2b', 4);

    // Attendance for the last three weeks, up to yesterday. Today is filled in by tick().
    for (let back = 21; back >= 1; back--) {
      const day = addDays(today, -back);
      for (let i = 0; i < PEOPLE.length; i++) {
        const p = dayPlan(i, day); if (!p) continue;
        const forgot = back === 6 && i === 9; // one person who forgot to sign out, to show the flag
        await c.query(`INSERT INTO attendance (operative_id, site_id, company_name, method, in_at, in_distance_m, out_at, out_distance_m, auto_closed)
          VALUES ($1,$2,$3,$4, ($5::date + $6::time) AT TIME ZONE 'Europe/London', $7, ($5::date + $8::time) AT TIME ZONE 'Europe/London', $9, $10)`,
          [out.operatives[i], out.sites[PEOPLE[i][5]], COMPANIES[PEOPLE[i][1]][0], p.kiosk ? 'kiosk' : 'mobile', day, hhmm(p.in), p.kiosk ? null : p.dist, forgot ? '23:59' : hhmm(p.out), forgot || p.kiosk ? null : p.dist + 6, forgot]);
      }
    }
    // A few refused sign-ins, the ordinary kind.
    const lastWorkday = n => { let d = today, k = 0; while (k < n) { d = addDays(d, -1); if (isWeekday(d)) k++; } return d; };
    for (const [i, n2, time, reason, dist] of [[28, 1, '07:42', 'Induction not completed', null], [4, 2, '07:31', 'Outside site boundary', 640], [17, 4, '07:55', 'No photo taken', null]])
      await c.query(`INSERT INTO refusals (operative_id, site_id, action, reason, distance_m, at) VALUES ($1,$2,'sign-in',$3,$4, ($5::date + $6::time) AT TIME ZONE 'Europe/London')`,
        [out.operatives[i], out.sites[PEOPLE[i][5]], reason, dist, lastWorkday(n2), time]);

    await c.query("INSERT INTO settings (key, value) VALUES ('demo_ids', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", [JSON.stringify(out)]);
    await c.query("DELETE FROM settings WHERE key = 'demo_removed'");
    await c.query('COMMIT');
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  await tick();
  return { ok: true };
}

// ---------- remove ----------
async function remove() {
  const d = await ids();
  if (!d) return { ok: true, already: true };
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    // Deleting the operatives, sites and companies takes their attendance, induction records, briefings, RAMS and refusals with them.
    await c.query('DELETE FROM operatives WHERE id = ANY($1::int[])', [d.operatives]);
    await c.query('DELETE FROM sites WHERE id = ANY($1::int[])', [d.sites]);
    await c.query('DELETE FROM companies WHERE id = ANY($1::int[])', [d.companies]);
    await c.query('DELETE FROM inductions WHERE id = ANY($1::int[])', [d.inductions]);
    await c.query("DELETE FROM settings WHERE key = 'demo_ids'");
    await c.query("INSERT INTO settings (key, value) VALUES ('demo_removed', '1') ON CONFLICT (key) DO NOTHING");
    await c.query('COMMIT');
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  return { ok: true };
}

// ---------- keep today alive ----------
async function tick() {
  const d = await ids();
  if (!d) return;
  const { date, mins } = londonParts();
  for (let i = 0; i < PEOPLE.length && i < d.operatives.length; i++) {
    const op = d.operatives[i], p = dayPlan(i, date);
    // Anyone left signed in from an earlier day went home at their usual time.
    await q(`UPDATE attendance SET out_at = ((in_at AT TIME ZONE 'Europe/London')::date + $2::time) AT TIME ZONE 'Europe/London'
      WHERE operative_id = $1 AND out_at IS NULL AND (in_at AT TIME ZONE 'Europe/London')::date < $3::date`, [op, hhmm(960 + Math.floor(rnd('o' + i) * 60)), date]);
    if (!p) continue;
    if (mins >= p.in) await q(`INSERT INTO attendance (operative_id, site_id, company_name, method, in_at, in_distance_m)
      SELECT $1,$2,$3,$4, ${LONDON.replace('$1', '$5').replace('$2', '$6')}, $7
      WHERE NOT EXISTS (SELECT 1 FROM attendance WHERE operative_id = $1 AND (in_at AT TIME ZONE 'Europe/London')::date = $5::date)`,
      [op, d.sites[PEOPLE[i][5]], COMPANIES[PEOPLE[i][1]][0], p.kiosk ? 'kiosk' : 'mobile', date, hhmm(p.in), p.kiosk ? null : p.dist]);
    if (mins >= p.out) await q(`UPDATE attendance SET out_at = ${LONDON.replace('$1', '$2').replace('$2::time', '$3::time')}, out_distance_m = $4
      WHERE operative_id = $1 AND out_at IS NULL AND (in_at AT TIME ZONE 'Europe/London')::date = $2::date`, [op, date, hhmm(p.out), p.kiosk ? null : p.dist + 6]);
  }
}

// On start: DEMO_DATA=1 loads the demo once. If it has since been removed in the portal it stays removed.
async function boot() {
  if (process.env.DEMO_DATA === '1' && !(await ids()) && !(await q("SELECT 1 FROM settings WHERE key = 'demo_removed'")).rows[0]) {
    await load(); console.log('Demo data loaded');
  }
  await tick();
}

module.exports = { load, remove, tick, boot, loaded };
