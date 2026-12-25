// Minimal stand-in for supabase-js: tables in window.DB, records inserts in window.LOG.
(function () {
  const U = { id: 'me', email: 'me@test.com', user_metadata: { currency: 'EGP' } };
  window.LOG = [];
  function q(table) {
    let rows = () => (window.DB[table] || []).slice(); const f = []; let op = 'select', payload = null, single = false, head = false, cnt = false;
    const api = {
      select(cols, o) { if (o && o.head) head = true; if (o && o.count) cnt = true; return api; },
      insert(v) { op = 'insert'; payload = v; return api; }, upsert(v) { op = 'upsert'; payload = v; return api; },
      update(v) { op = 'update'; payload = v; return api; }, delete() { op = 'delete'; return api; },
      eq(k, v) { f.push((r) => r[k] === v); return api; }, neq(k, v) { f.push((r) => r[k] !== v); return api; },
      in(k, v) { f.push((r) => v.includes(r[k])); return api; }, not() { return api; }, or() { return api; }, ilike() { return api; },
      is() { return api; }, gte() { return api; }, lt() { return api; }, order() { return api; }, limit() { return api; }, range() { return api; },
      maybeSingle() { single = true; return api; }, single() { single = true; return api; },
      then(res, rej) {
        let out;
        if (op === 'insert' || op === 'upsert') {
          window.LOG.push([op, table, payload]);
          if (window.FAIL && window.FAIL[table]) out = { data: null, error: { message: window.FAIL[table] } };
          else { (window.DB[table] = window.DB[table] || []).push(...[].concat(payload)); out = { data: payload, error: null }; }
        } else if (op === 'delete') {
          window.LOG.push(['delete', table]); const keep = rows().filter((r) => !f.every((g) => g(r))); window.DB[table] = keep; out = { data: null, error: null };
        } else if (op === 'update') { window.LOG.push(['update', table, payload]); out = { data: null, error: null }; }
        else { let r = rows().filter((x) => f.every((g) => g(x))); out = { data: head ? null : single ? (r[0] || null) : r, error: null, count: r.length }; }
        return Promise.resolve(out).then(res, rej);
      },
    };
    return api;
  }
  window.supabase = { createClient() {
    return {
      from: q,
      rpc(name, args) { window.LOG.push(['rpc', name, args]); const fn = (window.RPC || {})[name]; return Promise.resolve(fn ? fn(args) : { data: null, error: null }); },
      auth: {
        onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; },
        getSession() { return Promise.resolve({ data: { session: window.SIGNED_OUT ? null : { user: U, access_token: 'x' } } }); },
        getUser() { return Promise.resolve({ data: { user: U } }); }, signOut() { return Promise.resolve({}); },
      },
      storage: { from() { return { list: async () => ({ data: [] }), upload: async () => ({}), getPublicUrl: () => ({ data: { publicUrl: '' } }) }; } },
      functions: { invoke: async () => ({ data: null }) },
    };
  } };
})();
