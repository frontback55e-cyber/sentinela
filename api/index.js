const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');

const app = express();
app.disable('x-powered-by');
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');
const DEFAULT_DB = path.join(__dirname, '..', 'backend', 'db.json');
const DB_FILE = process.env.DB_FILE || path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'backend'), 'db.json');

function emptyDB() {
  return { usuarios: [], pacientes: [], triagens: [], consultas: [], estoque: [] };
}
function readDB() {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  if (!fs.existsSync(DB_FILE) && fs.existsSync(DEFAULT_DB) && path.resolve(DEFAULT_DB) !== path.resolve(DB_FILE)) {
    fs.copyFileSync(DEFAULT_DB, DB_FILE);
  }
  if (!fs.existsSync(DB_FILE)) return emptyDB();
  const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  const db = parsed && typeof parsed === 'object' ? parsed : emptyDB();
  for (const key of ['usuarios', 'pacientes', 'triagens', 'consultas', 'estoque']) {
    if (!Array.isArray(db[key])) db[key] = [];
  }
  return db;
}
function writeDB(data) {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  const temp = `${DB_FILE}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(temp, DB_FILE);
}
function asyncRoute(handler) {
  return (req, res) => {
    try { handler(req, res); }
    catch (err) {
      console.error(`Erro ${req.method} ${req.path}:`, err);
      res.status(500).json({ erro: 'Erro interno do servidor.' });
    }
  };
}

app.get('/health', asyncRoute((req, res) => {
  readDB();
  res.json({ status: 'ok', dbFile: DB_FILE, plataforma: process.env.RENDER ? 'render' : 'local' });
}));

app.post('/login', asyncRoute((req, res) => {
  const db = readDB();
  const usuario = String(req.body.usuario || '').trim();
  const senha = String(req.body.senha || '');
  const user = db.usuarios.find(u => u.usuario === usuario && u.senha === senha);
  if (!user) return res.status(401).json({ erro: 'Login inválido' });
  res.json(user);
}));

app.post('/atendimento', asyncRoute((req, res) => {
  const db = readDB();
  const paciente = {
    id: Date.now(), nome: req.body.nome, cpf: req.body.cpf,
    tipo: req.body.tipo, status: 'triagem', createdAt: new Date().toISOString()
  };
  db.pacientes.push(paciente); writeDB(db); res.status(201).json(paciente);
}));

app.post('/triagem', asyncRoute((req, res) => {
  const db = readDB();
  let risco = req.body.risco;
  const temperatura = Number(req.body.temperatura);
  if (temperatura >= 39) risco = 'vermelho';
  else if (temperatura >= 38) risco = 'amarelo';
  else if (!risco) risco = 'verde';
  const triagem = {
    id: Date.now(), nome: req.body.nome, sintoma: req.body.sintoma,
    temperatura: req.body.temperatura, alergia: req.body.alergia,
    observacao: req.body.observacao, risco, status: 'aguardando_medico',
    createdAt: new Date().toISOString()
  };
  db.triagens.push(triagem); writeDB(db); res.status(201).json(triagem);
}));

app.get('/triagens', asyncRoute((req, res) => res.json(readDB().triagens)));
app.get('/lista-medicacoes', asyncRoute((req, res) => {
  const db = readDB();
  res.json(db.estoque.filter(i => Number(i.quantidade) > 0).map(i => ({
    id: i.id, nome: i.nome, quantidade: Number(i.quantidade), unidade: i.unidade || 'Unidades'
  })));
}));

app.post('/consulta', asyncRoute((req, res) => {
  const db = readDB();
  let prescricoes = req.body.medicacao;
  if (typeof prescricoes === 'string') {
    prescricoes = prescricoes.trim() ? [{ nome: prescricoes, quantidade: Number(req.body.quantidadePrescrita) || 1 }] : [];
  }
  if (!Array.isArray(prescricoes) || !prescricoes.length) {
    return res.status(400).json({ erro: 'Selecione pelo menos um medicamento.' });
  }
  const processados = [];
  for (const p of prescricoes) {
    const nome = String(p.nome || '').trim();
    const quantidade = Number(p.quantidade);
    if (!nome || !Number.isInteger(quantidade) || quantidade <= 0) {
      return res.status(400).json({ erro: 'Informe uma quantidade válida para a medicação.' });
    }
    const item = db.estoque.find(m => (p.id != null && String(m.id) === String(p.id)) || String(m.nome || '').toLocaleLowerCase('pt-BR') === nome.toLocaleLowerCase('pt-BR'));
    if (!item) return res.status(404).json({ erro: `Medicamento "${nome}" não encontrado no estoque.` });
    const disponivel = Number(item.quantidade) || 0;
    if (quantidade > disponivel) return res.status(400).json({ erro: `Estoque insuficiente de ${item.nome}. Disponível: ${disponivel} ${item.unidade || 'unidades'}.` });
    processados.push({ item, quantidade, nome: item.nome });
  }
  for (const p of processados) p.item.quantidade = (Number(p.item.quantidade) || 0) - p.quantidade;
  const consulta = {
    id: Date.now(), paciente: req.body.paciente, diagnostico: req.body.diagnostico,
    medicacao: processados.map(p => ({ nome: p.nome, quantidade: p.quantidade })),
    obs: req.body.obs, createdAt: new Date().toISOString()
  };
  db.consultas.push(consulta); writeDB(db);
  res.status(201).json({ mensagem: 'Consulta salva e estoque atualizado.', consulta });
}));

app.get('/medicacoes', asyncRoute((req, res) => res.json(readDB().consultas)));
app.get('/estoque', asyncRoute((req, res) => res.json(readDB().estoque)));

app.post('/estoque', asyncRoute((req, res) => {
  const nome = String(req.body.nome || '').trim();
  const quantidade = Number(req.body.quantidade);
  if (!nome) return res.status(400).json({ erro: 'Informe o nome do medicamento.' });
  if (!Number.isInteger(quantidade) || quantidade <= 0) return res.status(400).json({ erro: 'Informe uma quantidade válida.' });
  const db = readDB();
  const medicamento = {
    id: Date.now(), nome, quantidade,
    unidade: String(req.body.unidade || 'Unidades'),
    categoria: String(req.body.categoria || 'Geral'),
    createdAt: new Date().toISOString()
  };
  db.estoque.push(medicamento); writeDB(db);
  res.status(201).json({ mensagem: 'Medicamento salvo com sucesso!', medicamento });
}));

app.patch('/estoque/:id', asyncRoute((req, res) => {
  const db = readDB();
  const medicamento = db.estoque.find(i => String(i.id) === String(req.params.id));
  if (!medicamento) return res.status(404).json({ erro: 'Medicamento não encontrado.' });
  const adicionar = Number(req.body.quantidade);
  if (!Number.isInteger(adicionar)) return res.status(400).json({ erro: 'Quantidade inválida.' });
  const novoTotal = (Number(medicamento.quantidade) || 0) + adicionar;
  if (novoTotal < 0) return res.status(400).json({ erro: 'Estoque insuficiente.' });
  medicamento.quantidade = novoTotal; writeDB(db);
  res.json({ mensagem: 'Estoque atualizado com sucesso!', medicamento });
}));

app.delete('/estoque/:id', asyncRoute((req, res) => {
  const db = readDB();
  const index = db.estoque.findIndex(i => String(i.id) === String(req.params.id));
  if (index < 0) return res.status(404).json({ erro: 'Medicamento não encontrado.' });
  db.estoque.splice(index, 1); writeDB(db);
  res.json({ mensagem: 'Medicamento removido com sucesso!' });
}));

// Arquivos estáticos são servidos depois das rotas da API para não responder HTML em /estoque.
app.use(express.static(FRONTEND_DIR));
app.get('/', (req, res) => res.sendFile(path.join(FRONTEND_DIR, 'index.html'), err => {
  if (err && !res.headersSent) res.status(404).send('Página inicial não encontrada. Confira frontend/index.html.');
}));
app.use((req, res) => {
  if (req.path.startsWith('/api/') || ['GET','POST','PATCH','DELETE'].includes(req.method)) {
    return res.status(404).json({ erro: `Rota não encontrada: ${req.method} ${req.path}` });
  }
  res.status(404).send('Página não encontrada.');
});

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => console.log(`Servidor Hospital Pro rodando na porta ${PORT}`));
}
module.exports = app;
