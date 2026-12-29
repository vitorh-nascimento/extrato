# Roadmap

## Versão 2 (guardada, ainda não começou)

O novo design está em [prototipo/v2.html](../prototipo/v2.html). Abra o arquivo no navegador: as telas funcionam, com dados e mercados inventados. As contas são as de `web/dados.js` e `web/logic.js` em 28/12/2026, copiadas com uma mudança: `usar()` aceita a quantidade, para itens de peso. Sem ela, continua valendo 1.

**Já está no protótipo**

- Quatro abas (Início, Lista, Estoque e Gastos) e um menu com Preços, Folhetos, Recibos, Metas, Ajustes e Como usar. Hoje são nove seções.
- O símbolo: a casa do ícone aberta, com uma prateleira por lugar. Cada produto esvazia com o uso, deixa um espaço com etiqueta amarela quando falta e enche quando a compra é fechada.
- Cor, desenho e abertura próprios para Despensa, Geladeira, Freezer, Armário de Limpeza e Banheiro.
- "Usei 1" na primeira tela, para os quatro itens mais usados, com desfazer.
- Lista para o corredor: linha grande para marcar, preço ao lado, soma e "Fechar compra" fixos embaixo.
- Itens de peso: em kg, o app pergunta quanto você usou (250 g, 500 g, 1 kg, tudo ou outra quantidade). A baixa, a perda e o "acaba em X dias" usam esse peso.
- Preço da bandeja: você copia o peso e o total da etiqueta, e o app calcula o preço por kg e põe no carrinho.
- Sugestões de um toque na lista: o que está acabando, o que a casa já comprou e o básico que ainda não aparece.
- Fechar compra com aviso de diferença entre o total pago e a soma, e com o que continua na lista.
- Primeiro uso pela lista: a primeira compra fechada monta o estoque, sem cadastrar a casa.
- Antes de apagar, o app diz o que some.
- Privacidade, Termos de uso, Cookies e Licenças, com links no fim de toda tela. Os textos são rascunho.
- Tela de login na primeira abertura: entrar com Google (simulado) ou continuar sem conta. Quem já aceitou os termos não aceita de novo.
- Conta simulada: caixas de aceite desmarcadas, data e versão do aceite guardadas uma vez, aviso quando os termos mudam, sair e excluir conta.
- Aviso de cookies só informativo: o app não tem cookie de análise nem de anúncio, então não há o que recusar.
- Segurança do arquivo: política que só deixa rodar o script da própria página, nenhum pedido à rede, letra Figtree embutida, limite de tamanho em foto, oferta colada e backup.
- Tema claro e escuro, teclado e movimento reduzido.

**Falta fazer**

- Levar o design para `web/`, mantendo login, sincronização, política de privacidade e exclusão de conta. O protótipo não tem conta.
- Ligar "Atualizar ofertas", o radar e as imagens dos folhetos. No protótipo os folhetos são inventados.
- Ligar o compartilhar do celular e os arquivos de planilha, backup e PDF. No protótipo o texto é copiado.
- Levar `usar()` com quantidade para `web/dados.js`, com teste, e aceitar três casas no peso digitado.
- Combinar o desfazer com a sincronização entre aparelhos.
- Guardar se a validade foi informada ou estimada. Hoje o dado não diz, e o protótipo só avisa que pode ser estimativa.
- Guardar a letra Figtree no próprio app, com a licença. O protótipo já faz isso.
- Conferir os navegadores mais antigos: o protótipo usa `light-dark()`, que pede Chrome 123 ou Safari 17.5.
- Testar num celular de verdade, no mercado, com uma mão e sem sinal.

**Privacidade e segurança antes de publicar**

Vem da auditoria de 27/12/2026 e de duas listas de cuidados para apps feitos com IA. Não é parecer jurídico.

- Corrigir a política que está no ar: a resposta do login com Google passa pela Vercel antes de chegar ao Firebase. O texto novo está no protótipo.
- Levar a tela de login, os Termos de uso e o aceite para o login de verdade. Guardar data e versão na conta, e não regravar a cada entrada.
- Enquanto o aceite novo faltar, não enviar nada para a nuvem.
- Decidir se a conta é só para maiores de 18 anos, como está no rascunho.
- Pôr o nome do responsável e o e-mail de contato nos textos.
- Pedir a revisão de um advogado, incluindo os contratos de dados da Vercel e do Google.
- Mudar a hospedagem para o Firebase Hosting e a busca de ofertas para a Cloudflare, como decidido na auditoria. Depois, atualizar a política.
- Desativar o uso do conteúdo para treinar IA na equipe da Vercel.
- Conferir se as regras publicadas no Firestore são iguais às do repositório.
- Escolher a licença do repositório.
- Conferir a permissão para mostrar imagens e nomes dos mercados nos folhetos.

Não se aplica hoje, porque o app é grátis, sem venda e sem envio de propaganda: preço de renovação, cancelar assinatura, reembolso em 7 dias, CNPJ de loja, taxas, avaliações, descadastro de e-mail e aceite de marketing. Se houver plano pago, tudo isso entra.

**Ideias para avaliar**

- Quanto dura de verdade: "abri hoje" e "acabou", opcional em cada item, para saber a duração média e o custo por dia. Serve para café, sabão e creme dental. O Vida Anotada já faz isso.
- Pago no vale ou no cartão: um campo opcional ao fechar a compra, para ver quanto da comida saiu do vale. O Vida Anotada também tem.
- Lista compartilhada entre contas da mesma casa. Hoje cada conta vê só os próprios dados, então isso pede regras novas no Firestore e uma decisão sobre o que se divide.
