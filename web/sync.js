// Sincroniza o estado com o Firestore. O localStorage continua sendo a cópia de trabalho.
// Fotos de recibo NÃO sobem: o documento do Firestore tem limite de 1 MiB.
import config from './firebase-config.js';
import { limpar, vazio } from './dados.js';
import { loja, avisar, DONO } from './ui.js';

const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/';
// O Firebase só exclui a conta de quem entrou há menos de 5 minutos. A margem cobre a própria exclusão.
const LOGIN_RECENTE = 4 * 60;
// ?emu em localhost usa os emuladores do Firebase (teste sem tocar no projeto real).
const EMU = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('emu');

const avisarEstado = (texto, logado = false) => dispatchEvent(new CustomEvent('despensa:sync', { detail: { temNuvem: true, logado, texto } }));
const semFotos = (e) => ({ ...e, recibos: e.recibos.map((r) => ({ ...r, foto: '' })) });
const temDados = (e) => e.estoque.length || e.compras.length || e.lista.length || e.recibos.length;

async function iniciar() {
  const [{ initializeApp }, auth, store] = await Promise.all(
    ['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'].map((f) => import(SDK + f)),
  );
  const app = initializeApp(EMU ? { apiKey: 'demo', projectId: 'demo-despensa', authDomain: location.host, appId: 'demo' } : config);
  const sessao = auth.getAuth(app);
  const db = store.getFirestore(app);
  const ref = (uid) => store.doc(db, 'users', uid, 'despensa', 'estado');
  if (EMU) {
    auth.connectAuthEmulator(sessao, 'http://127.0.0.1:9099', { disableWarnings: true });
    store.connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }

  let user = null;
  let parar = null;
  let pronto = false;
  let existia = false; // o servidor já confirmou o documento nesta sessão
  let espera;

  function falhou(e) {
    if (e?.code === 'not-found') return; // conta excluída em outro aparelho: ouvir() cuida disso
    avisarEstado(e?.code === 'permission-denied'
      ? 'O Firestore recusou o acesso. Publique as regras de firestore.rules.'
      : 'Não deu para sincronizar agora. Os dados seguem neste aparelho.', !!user);
  }

  async function enviar() {
    if (!user || !pronto) return;
    const json = JSON.stringify(semFotos(loja.e));
    if (json.length > 900_000) return avisarEstado('Dados grandes demais para sincronizar. Exporte um backup.', true);
    // updateDoc não recria o documento de uma conta excluída, nem quando sai da fila depois de ficar sem internet.
    await (existia ? store.updateDoc : store.setDoc)(ref(user.uid), { json, atualizado: loja.e.atualizado });
    avisarEstado(`Sincronizado em ${user.email}. Fotos de recibo ficam só neste aparelho.`, true);
  }

  function aplicar(remoto) {
    const fotos = new Map(loja.e.recibos.map((r) => [r.id, r.foto]));
    const novo = limpar(remoto);
    for (const r of novo.recibos) r.foto = fotos.get(r.id) ?? '';
    loja.e = novo;
    loja.salvar({ remoto: true });
  }

  // No celular e no app instalado a janela do Google costuma falhar: redireciona.
  const celular = () => /iPhone|iPad|iPod|Android/.test(navigator.userAgent) || matchMedia('(display-mode: standalone)').matches;
  const google = () => {
    const g = new auth.GoogleAuthProvider();
    g.setCustomParameters({ prompt: 'select_account' });
    return g;
  };

  function pausar() {
    parar?.();
    parar = null;
    pronto = false;
    clearTimeout(espera);
  }

  function ouvir(u) {
    pausar();
    avisarEstado('Sincronizando…', true);
    existia = false;
    parar = store.onSnapshot(ref(u.uid), { includeMetadataChanges: true }, (snap) => {
      // Só o que o servidor confirmou: um cache vazio (sem internet) não pode sobrescrever a nuvem.
      if (snap.metadata.hasPendingWrites || snap.metadata.fromCache) return;
      let remoto = null;
      // O app nunca apaga o documento sozinho: se ele sumiu, a conta foi excluída em outro aparelho.
      if (existia && !snap.exists()) {
        pausar();
        localStorage.removeItem(DONO); // a cópia daqui fica livre para uma conta nova
        avisar('Esta conta foi excluída em outro aparelho. Os dados daqui continuam só aqui.');
        return auth.signOut(sessao);
      }
      existia = snap.exists();
      try { remoto = snap.exists() ? JSON.parse(snap.data().json) : null; } catch { return falhou(); }
      const dono = localStorage.getItem(DONO);
      if (!pronto) {
        // Primeira leitura deste login: não sobrescrever nada sem perguntar.
        if (dono && dono !== u.uid) {
          if (!confirm('Este aparelho tem dados de outra conta. Trocar pelos dados desta conta?')) return auth.signOut(sessao);
          aplicar(remoto ?? vazio());
        } else if (remoto && !dono && temDados(loja.e)) {
          if (confirm('Há dados na nuvem e neste aparelho. OK usa os da nuvem; Cancelar envia os deste aparelho.')) aplicar(remoto);
          else loja.e.atualizado = Date.now();
        } else if (remoto && (!dono || remoto.atualizado > loja.e.atualizado)) {
          aplicar(remoto);
        }
        localStorage.setItem(DONO, u.uid);
        // Sem documento, a conta pode ser nova ou já excluída. O login vale por até 1 hora depois da
        // exclusão, então só o servidor sabe: renovar falha e encerra a sessão se a conta não existe mais.
        (remoto ? Promise.resolve() : u.getIdToken(true)).then(() => {
          if (user !== u || !parar) return;
          pronto = true;
          return enviar();
        }).catch((e) => {
          if (['auth/user-token-expired', 'auth/user-not-found'].includes(e?.code)) localStorage.removeItem(DONO);
          falhou(e);
        });
      } else if (remoto && remoto.atualizado > loja.e.atualizado) {
        aplicar(remoto);
      }
    }, falhou);
  }

  /** Confirma o login se ele não for recente. Devolve false quando a página vai para o Google. */
  async function confirmarLogin(u) {
    // Renovar também testa a internet: sem ela, deleteDoc esperaria para sempre.
    const { claims } = await u.getIdTokenResult(true);
    if (claims.iat - claims.auth_time < LOGIN_RECENTE) return true;
    if (!celular()) {
      try {
        await auth.reauthenticateWithPopup(u, google());
        return true;
      } catch (e) {
        if (e.code !== 'auth/popup-blocked') throw e;
      }
    }
    if (confirm('Por segurança, o Google vai pedir seu login. Na volta, toque em “Excluir conta e dados” de novo para concluir.')) {
      await auth.reauthenticateWithRedirect(u, google());
    }
    return false;
  }

  let excluindo = false;
  async function excluirConta() {
    const u = user;
    if (!u || excluindo) return;
    if (!confirm(`Excluir a conta ${u.email} e todos os dados dela, na nuvem e neste aparelho? Fotos e folhetos daqui também saem. Não dá para desfazer. Se quiser uma cópia, cancele e use “Exportar backup” antes.`)) return;
    excluindo = true;
    let apagou = false;
    try {
      if (!(await confirmarLogin(u))) return;
      avisarEstado('Excluindo…', true);
      pausar();
      // Dados antes do login: as regras do Firestore só deixam a própria conta apagar.
      await store.deleteDoc(ref(u.uid));
      apagou = true;
      loja.apagar();
      await auth.deleteUser(u);
      avisar('Conta e dados excluídos.');
    } catch (e) {
      if (apagou) {
        avisarEstado('Seus dados foram apagados, mas o login ainda existe. Toque em “Excluir conta e dados” de novo para concluir.', true);
        return avisar('A exclusão parou no fim. Tente de novo.');
      }
      avisar(e?.code === 'auth/user-mismatch' ? 'Essa é outra conta do Google. Nada foi apagado.'
        : 'Não deu para excluir a conta. Nada foi apagado. Confira a internet e tente de novo.');
      if (user && !parar) ouvir(u);
    } finally {
      excluindo = false;
    }
  }

  auth.onAuthStateChanged(sessao, (u) => {
    pausar();
    user = u;
    if (!u) return avisarEstado('Entre para ter os mesmos dados em outros aparelhos.');
    ouvir(u);
  });

  addEventListener('despensa:mudou', () => {
    clearTimeout(espera);
    espera = setTimeout(() => enviar().catch(falhou), 1500);
  });
  addEventListener('despensa:entrar', async () => {
    // O emulador aceita uma credencial de mentira, sem janela do Google.
    if (EMU) return auth.signInWithCredential(sessao, auth.GoogleAuthProvider.credential('{"sub":"teste","email":"teste@exemplo.test","email_verified":true}'));
    try {
      if (celular()) await auth.signInWithRedirect(sessao, google());
      else await auth.signInWithPopup(sessao, google());
    } catch (e) {
      if (e.code === 'auth/popup-blocked') return auth.signInWithRedirect(sessao, google());
      if (e.code !== 'auth/popup-closed-by-user') avisar('Não consegui entrar. Confira a internet e o domínio autorizado.');
    }
  });
  addEventListener('despensa:sair', () => auth.signOut(sessao));
  addEventListener('despensa:excluir', excluirConta);
}

// Sem configuração, nada é carregado e a tela mostra o texto padrão.
if (config?.apiKey || EMU) {
  iniciar().catch(() => avisarEstado('Não deu para carregar a nuvem. Os dados seguem neste aparelho.'));
}
