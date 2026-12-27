// O pedaço do SDK do Firebase que sync.js usa, com um Map no lugar do Firestore.
// Imita o serviço real no que importa aqui: deleteUser exige login recente, e as regras do Firestore
// só olham o token. Uma sessão já aberta continua gravando por até 1 h depois que a conta some.
const f = globalThis.firebaseFalso;
const { nuvem } = f;
const erro = (code) => Object.assign(new Error(code), { code });
const anotar = (nome) => {
  nuvem.chamadas.push(nome);
  if (nuvem.falhas[nome]) throw erro(nuvem.falhas[nome]);
};

export const initializeApp = () => ({});

// ---------- auth ----------
let recente = !f.loginAntigo;
let aoMudar = () => {};
const usuario = (uid) => ({
  uid,
  email: `${uid}@exemplo.test`,
  async getIdToken(renovar) {
    anotar('getIdToken');
    if (renovar && !nuvem.contas.has(uid)) { sessao.currentUser = null; aoMudar(null); throw erro('auth/user-token-expired'); }
  },
  async getIdTokenResult(renovar) {
    await this.getIdToken(renovar);
    return { claims: { iat: 10_000, auth_time: recente ? 9_990 : 1_000 } };
  },
});
const sessao = { currentUser: f.conta ? usuario(f.conta) : null };
export const getAuth = () => sessao;
export class GoogleAuthProvider { setCustomParameters() {} }
export function onAuthStateChanged(_, fn) { aoMudar = fn; queueMicrotask(() => fn(sessao.currentUser)); }
export async function signOut() { anotar('signOut'); sessao.currentUser = null; aoMudar(null); }
export async function signInWithPopup() { sessao.currentUser = usuario('ana'); recente = true; aoMudar(sessao.currentUser); }
export const signInWithRedirect = async () => anotar('signInWithRedirect');
export async function reauthenticateWithPopup() { anotar('reauthenticateWithPopup'); recente = true; }
export const reauthenticateWithRedirect = async () => anotar('reauthenticateWithRedirect');
export async function deleteUser(u) {
  anotar('deleteUser');
  if (!recente) throw erro('auth/requires-recent-login');
  nuvem.contas.delete(u.uid);
  sessao.currentUser = null;
  aoMudar(null);
}

// ---------- firestore ----------
export const getFirestore = () => ({});
export const doc = (_, ...partes) => partes.join('/');
const foto = (dados) => ({ metadata: { hasPendingWrites: false, fromCache: false }, exists: () => !!dados, data: () => dados });
const espalhar = (caminho) => { for (const o of nuvem.ouvintes) if (o.caminho === caminho) queueMicrotask(() => nuvem.ouvintes.has(o) && o.fn(foto(nuvem.docs.get(caminho)))); };
const permitido = (caminho) => { if (sessao.currentUser?.uid !== caminho.split('/')[1]) throw erro('permission-denied'); };
export function onSnapshot(caminho, _, fn) {
  const o = { caminho, fn };
  nuvem.ouvintes.add(o);
  queueMicrotask(() => nuvem.ouvintes.has(o) && fn(foto(nuvem.docs.get(caminho))));
  return () => nuvem.ouvintes.delete(o);
}
export async function setDoc(caminho, dados) { anotar('setDoc'); permitido(caminho); nuvem.docs.set(caminho, dados); espalhar(caminho); }
export async function updateDoc(caminho, dados) {
  anotar('updateDoc');
  permitido(caminho);
  if (!nuvem.docs.has(caminho)) throw erro('not-found');
  nuvem.docs.set(caminho, dados);
  espalhar(caminho);
}
export async function deleteDoc(caminho) { anotar('deleteDoc'); permitido(caminho); nuvem.docs.delete(caminho); espalhar(caminho); }
