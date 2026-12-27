// Configuração web do projeto Firebase helian-despensa. É pública; quem protege os dados são
// as regras em firestore.rules. Com null, o app funciona sem conta. Detalhes em docs/FIREBASE.md.
// authDomain é o endereço do próprio app (o vercel.json repassa /__/auth), por causa do Safari no iPhone.
// O endereço antigo segue no ar, então o login dele continua passando por ele mesmo.
const ANTIGO = 'helian-extrato.vercel.app';
export default {
  apiKey: 'AIzaSyCo1ARfQg36NkxQAxp0HlZmS8mXolV76YY',
  authDomain: globalThis.location?.host === ANTIGO ? ANTIGO : 'falta-em-casa.vercel.app',
  projectId: 'helian-despensa',
  appId: '1:174158700926:web:6e5afe7750d1cde98a532f',
  messagingSenderId: '174158700926',
};
