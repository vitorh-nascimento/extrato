// Sincroniza o estado com o Firestore. O localStorage continua sendo a cópia de trabalho.
// Fotos de recibo NÃO sobem: o documento do Firestore tem limite de 1 MiB.
import config from './firebase-config.js';
import { limpar, vazio } from './dados.js';
import { loja, avisar } from './ui.js';

const SDK = 'https://www.gstatic.com/firebasejs/11.10.0/';
const DONO = 'despensa.uid';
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
  let espera;

  const falhou = (e) => avisarEstado(e?.code === 'permission-denied'
    ? 'O Firestore recusou o acesso. Publique as regras de firestore.rules.'
    : 'Não deu para sincronizar agora. Os dados seguem neste aparelho.', !!user);

  async function enviar() {
    if (!user || !pronto) return;
    const json = JSON.stringify(semFotos(loja.e));
    if (json.length > 900_000) return avisarEstado('Dados grandes demais para sincronizar. Exporte um backup.', true);
    await store.setDoc(ref(user.uid), { json, atualizado: loja.e.atualizado });
    avisarEstado(`Sincronizado em ${user.email}. Fotos de recibo ficam só neste aparelho.`, true);
  }

  function aplicar(remoto) {
    const fotos = new Map(loja.e.recibos.map((r) => [r.id, r.foto]));
    const novo = limpar(remoto);
    for (const r of novo.recibos) r.foto = fotos.get(r.id) ?? '';
    loja.e = novo;
    loja.salvar({ remoto: true });
  }

  auth.onAuthStateChanged(sessao, (u) => {
    parar?.();
    user = u;
    pronto = false;
    if (!u) return avisarEstado('Entre para ter os mesmos dados em outros aparelhos.');
    avisarEstado('Sincronizando…', true);
    parar = store.onSnapshot(ref(u.uid), { includeMetadataChanges: true }, (snap) => {
      // Só o que o servidor confirmou: um cache vazio (sem internet) não pode sobrescrever a nuvem.
      if (snap.metadata.hasPendingWrites || snap.metadata.fromCache) return;
      let remoto = null;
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
        pronto = true;
        enviar().catch(falhou);
      } else if (remoto && remoto.atualizado > loja.e.atualizado) {
        aplicar(remoto);
      }
    }, falhou);
  });

  addEventListener('despensa:mudou', () => {
    clearTimeout(espera);
    espera = setTimeout(() => enviar().catch(falhou), 1500);
  });
  addEventListener('despensa:entrar', async () => {
    const google = new auth.GoogleAuthProvider();
    google.setCustomParameters({ prompt: 'select_account' });
    // O emulador aceita uma credencial de mentira, sem janela do Google.
    if (EMU) return auth.signInWithCredential(sessao, auth.GoogleAuthProvider.credential('{"sub":"teste","email":"teste@exemplo.test","email_verified":true}'));
    // No celular e no app instalado a janela costuma falhar: redireciona.
    const celular = /iPhone|iPad|iPod|Android/.test(navigator.userAgent) || matchMedia('(display-mode: standalone)').matches;
    try {
      if (celular) await auth.signInWithRedirect(sessao, google);
      else await auth.signInWithPopup(sessao, google);
    } catch (e) {
      if (e.code === 'auth/popup-blocked') return auth.signInWithRedirect(sessao, google);
      if (e.code !== 'auth/popup-closed-by-user') avisar('Não consegui entrar. Confira a internet e o domínio autorizado.');
    }
  });
  addEventListener('despensa:sair', () => auth.signOut(sessao));
  // Usado pela leitura de folhetos, que confere o login no servidor.
  addEventListener('despensa:token', (ev) => ev.detail.dar(user?.getIdToken() ?? null));
}

// Sem configuração, nada é carregado e a tela mostra o texto padrão.
if (config?.apiKey || EMU) {
  iniciar().catch(() => avisarEstado('Não deu para carregar a nuvem. Os dados seguem neste aparelho.'));
}
