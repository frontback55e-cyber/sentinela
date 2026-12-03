PROJETO HOSPITAL - PACOTE DE CORREÇÃO PARA RENDER

ESTRUTURA
- api/index.js: servidor Express com rotas /estoque, /medicacoes, /consulta, /triagem etc.
- frontend/almoxarifado.html: tela de almoxarifado.
- frontend/medicacoes.html: tela de medicações prescritas.
- frontend/assets/logo-ultimo-suspiro.webp: imagem enviada nesta conversa.
- backend/db.json: banco inicial vazio (não substitui um banco de produção existente).
- render.yaml: configuração de deploy e disco persistente.

ATENÇÃO: este pacote foi montado com os arquivos e códigos que estavam disponíveis nesta conversa. O ZIP ORIGINAL COMPLETO do repositório não foi enviado; por isso, as demais telas (login, admin, atendimento, triagem, médico, TV e CSS original) não foram reconstruídas nem incluídas. NÃO apague as versões originais dessas telas no GitHub.

COMO APLICAR NO REPOSITÓRIO EXISTENTE
1. Faça backup do repositório e do backend/db.json atual.
2. Copie api/index.js e package.json para a raiz do repositório, substituindo os atuais.
3. Copie frontend/almoxarifado.html e frontend/medicacoes.html para a pasta frontend existente.
4. Mantenha as outras páginas e os arquivos de CSS/imagens originais.
5. Copie render.yaml para a raiz.
6. No Render, Root Directory deve ficar vazio; Build Command: npm install; Start Command: npm start.
7. Garanta um Persistent Disk montado em /var/data e a variável DATA_DIR=/var/data.
8. Faça deploy e teste primeiro https://SEU-SERVICO.onrender.com/health e depois /estoque.

IMPORTANTE SOBRE DADOS:
- O banco JSON é gravado em DATA_DIR/db.json quando DATA_DIR existe.
- O disco persistente do Render é necessário para não perder os dados após reinicializações/deploys.
- Não suba um db.json vazio por cima do banco que já contém seus dados.
- A imagem/logo foi copiada para frontend/assets; ela não altera o funcionamento da API.

OBSERVAÇÃO:
O arquivo vercel.json antigo foi intencionalmente omitido porque este pacote está configurado para Render com um servidor Express persistente. Não use a configuração de Vercel junto com este Start Command.
