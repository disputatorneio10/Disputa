/* Ligação com o Supabase: contas, leitura e gravação dos torneios. */
const Nuvem = (() => {
  const c = window.CONFIG || {}, ativa = !!(c.SUPABASE_URL && c.SUPABASE_KEY && window.supabase);
  const sb = ativa ? supabase.createClient(c.SUPABASE_URL, c.SUPABASE_KEY, { auth: { flowType: 'implicit' } }) : null;
  const volta = () => location.origin + location.pathname;
  const ok = ({ data, error }) => { if (error) throw error; return data; };
  let usuario = null, canal = null, tempo, avisos = {};

  async function carrega() {
    const u = usuario?.id;
    if (!u) return;
    try {
      const linhas = ok(await sb.from('torneios').select('id,dados'));
      if (u === usuario?.id) avisos.dados(Object.fromEntries(linhas.map(l => [l.id, l.dados])));
    } catch (e) { avisos.erro(e); }
  }
  const depois = () => { clearTimeout(tempo); tempo = setTimeout(carrega, 400); };

  function mudou(s) {
    const novo = s?.user || null;
    if (novo?.id === usuario?.id) return;
    usuario = novo;
    if (canal) { sb.removeChannel(canal); canal = null; }
    avisos.sessao(novo);
    if (!novo) return;
    carrega();
    // mudanças feitas em outro aparelho chegam sozinhas
    canal = sb.channel('torneios-' + novo.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'torneios' }, depois).subscribe();
  }

  return {
    ativa, google: c.GOOGLE !== false, carrega,
    inicia(a) {
      avisos = a;
      const h = new URLSearchParams(location.hash.slice(1) || location.search);
      if (h.get('error_description')) a.link(h.get('error_code') || h.get('error'));
      let primeira = true;
      sb.auth.onAuthStateChange((ev, s) => setTimeout(() => {   // setTimeout: o Supabase trava se for chamado aqui dentro
        mudou(s);
        if (primeira) { primeira = false; if (!s) a.sessao(null); }
        if (ev === 'PASSWORD_RECOVERY') a.recupera();
      }, 0));
      document.addEventListener('visibilitychange', () => { if (!document.hidden) depois(); });
    },
    async entrar(email, password) { ok(await sb.auth.signInWithPassword({ email, password })); },
    async criar(email, password, nome) {
      const d = ok(await sb.auth.signUp({ email, password, options: { data: { full_name: nome }, emailRedirectTo: volta() } }));
      return !!d.session;   // falso: falta confirmar o e-mail
    },
    async entrarGoogle() { ok(await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: volta() } })); },
    async esqueci(email) { ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: volta() })); },
    async novaSenha(password) { ok(await sb.auth.updateUser({ password })); },
    async sair() { await sb.auth.signOut({ scope: 'local' }); },
    /* devolve o torneio como ficou no banco */
    async salva(id, dado, modo) {
      if (modo === 'del') { ok(await sb.from('torneios').delete().eq('id', id)); return null; }
      if (modo === 'cheio') return ok(await sb.from('torneios').upsert({ id, dados: dado }).select('dados').single()).dados;
      const r = ok(await sb.rpc('mesclar_torneio', { p_id: id, p_dados: dado }));
      if (!r) throw { code: '42501' };
      return r;
    },
    async eu() { return ok(await sb.rpc('minha_conta')); },
    async vitrine() { return ok(await sb.rpc('vitrine')); },
    async painel() { return ok(await sb.rpc('admin_painel')); },
    async bloquear(id, sim) { ok(await sb.rpc('admin_bloquear', { p_conta: id, p_sim: sim })); },
    async ocultar(id, sim) { ok(await sb.rpc('admin_ocultar', { p_id: id, p_sim: sim })); },
    async ver(id) { return ok(await sb.rpc('ver_torneio', { p_id: id })); }
  };
})();
