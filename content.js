/* Problems, test cases and stories come from Supabase (tables `problems` and `test_cases`), so you can
   edit them in the Supabase Table Editor. If Supabase can't be reached, the last copy this device
   loaded is used, and failing that the built-in files in data/. */
window.loadContent = async function loadContent(fileLoad) {
  const CACHE = 'routine-content-v1';
  const fromFiles = async () => [await fileLoad('data/problems.json'), await fileLoad('data/stories.json').catch(() => ({}))];
  const sb = window.routineSB;
  if (sb) {
    try {
      const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 8000));
      const fetchAll = async (table, cols, order) => {
        const rows = [];
        for (let from = 0; ; from += 1000) {
          let qy = sb.from(table).select(cols).range(from, from + 999);
          for (const o of order) qy = qy.order(o);
          const { data, error } = await qy;
          if (error) throw error;
          rows.push(...data);
          if (data.length < 1000) return rows;
        }
      };
      const [probs, cases] = await Promise.race([Promise.all([
        fetchAll('problems', '*', ['sort', 'id']),
        fetchAll('test_cases', 'problem_id,position,input,expected', ['problem_id', 'position', 'id']),
      ]), timeout]);
      if (probs.length) {
        const byProb = {};
        for (const c of cases) (byProb[c.problem_id] ||= []).push(c.expected === null ? { in: c.input } : { in: c.input, out: c.expected });
        const P = {}, ST = {};
        for (const r of probs) {
          P[r.id] = {
            title: r.title, link: r.link, question: r.question, hint: r.hint, steps: r.steps || [], edgeCases: r.edge_cases,
            time: r.time_complexity, space: r.space_complexity, solution: (r.solution || '').split('\n'), starter: (r.starter || '').split('\n'),
            test: { fn: r.test_fn, mode: r.test_mode, ...(r.test_options || {}), cases: byProb[r.id] || [] },
            ...(r.leetcode ? { leetcode: r.leetcode } : {}),
          };
          if (r.story) ST[r.id] = r.story;
        }
        try { localStorage.setItem(CACHE, JSON.stringify([P, ST])); } catch (e) {}
        return [P, ST];
      }
    } catch (e) { console.warn('Problems from Supabase failed, using a saved copy:', e.message || e); }
  }
  try { const c = JSON.parse(localStorage.getItem(CACHE) || 'null'); if (c) return c; } catch (e) {}
  return fromFiles();
};
