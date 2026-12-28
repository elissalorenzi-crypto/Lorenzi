const { DatabaseSync } = require('node:sqlite');
const path = require('path');

function createTenantDb(dbPath, { runElissaCleanups = false } = {}) {

const db = new DatabaseSync(dbPath);

db.exec("PRAGMA journal_mode = WAL");
db.exec("PRAGMA foreign_keys = ON");

const rid = (r) => Number(r.lastInsertRowid);

// Migrações: adiciona colunas novas sem quebrar bancos existentes
const migrations = [
  "ALTER TABLE pacientes ADD COLUMN apelido TEXT",
  "ALTER TABLE contratos ADD COLUMN valor_sessao REAL DEFAULT 0",
  "ALTER TABLE convites ADD COLUMN valor REAL DEFAULT 0",
  "ALTER TABLE convites ADD COLUMN data_inicio TEXT",
  "ALTER TABLE convites ADD COLUMN agendamento_id INTEGER",
  "ALTER TABLE pagamentos ADD COLUMN pago_meses TEXT DEFAULT '[]'",
  // Campos de endereço estruturado para emissão de NFS-e
  "ALTER TABLE pacientes ADD COLUMN nf_logradouro TEXT",
  "ALTER TABLE pacientes ADD COLUMN nf_bairro TEXT",
  "ALTER TABLE pacientes ADD COLUMN nf_cidade TEXT",
  "ALTER TABLE pacientes ADD COLUMN nf_uf TEXT",
  "ALTER TABLE pacientes ADD COLUMN nf_cep TEXT",
  "ALTER TABLE pacientes ADD COLUMN nf_numero TEXT",
  "ALTER TABLE contratos ADD COLUMN end_logradouro TEXT",
  "ALTER TABLE contratos ADD COLUMN end_numero TEXT",
  "ALTER TABLE contratos ADD COLUMN end_bairro TEXT",
  "ALTER TABLE contratos ADD COLUMN end_cidade TEXT",
  "ALTER TABLE contratos ADD COLUMN end_uf TEXT",
  "ALTER TABLE contratos ADD COLUMN end_cep TEXT",
  "ALTER TABLE pacientes ADD COLUMN nf_complemento TEXT",
  "ALTER TABLE contratos ADD COLUMN end_complemento TEXT",
  "ALTER TABLE convites ADD COLUMN hora_inicio TEXT",
  "ALTER TABLE pacientes ADD COLUMN sessao_atual INTEGER DEFAULT 1",
  "ALTER TABLE pacientes ADD COLUMN total_sessoes INTEGER DEFAULT 12",
  "ALTER TABLE pacientes ADD COLUMN hora_sessao TEXT",
  "ALTER TABLE pacientes ADD COLUMN dia_semana INTEGER",
  "ALTER TABLE agendamentos ADD COLUMN data_pagamento TEXT",
  "ALTER TABLE posts_sociais ADD COLUMN formato TEXT DEFAULT 'estatico'",
  "ALTER TABLE ativ_prof_links ADD COLUMN ativo INTEGER DEFAULT 1",
  "ALTER TABLE agendamentos ADD COLUMN nfse_ref TEXT",
  "ALTER TABLE agendamentos ADD COLUMN nfse_numero TEXT",
  "ALTER TABLE agendamentos ADD COLUMN nfse_manual INTEGER DEFAULT 0",
  // Conformidade CFP
  "ALTER TABLE prontuarios ADD COLUMN hipotese_trabalho TEXT",
  "ALTER TABLE prontuarios ADD COLUMN criado_por TEXT",
  "ALTER TABLE pacientes ADD COLUMN data_inicio_acompanhamento TEXT",
  "ALTER TABLE pacientes ADD COLUMN data_encerramento TEXT",
  "ALTER TABLE pacientes ADD COLUMN motivo_encerramento TEXT",
  "ALTER TABLE agendamentos ADD COLUMN modalidade TEXT DEFAULT 'presencial'",
  "ALTER TABLE agendamentos ADD COLUMN consentimento_teleconsulta INTEGER DEFAULT 0",
  "ALTER TABLE agendamentos ADD COLUMN cobranca_enviada_em TEXT",
  "ALTER TABLE agendamentos ADD COLUMN titulo TEXT",
];
for (const m of migrations) {
  try { db.exec(m); } catch(_) {}
}

db.exec(`CREATE TABLE IF NOT EXISTS nfse_meta (
  ref TEXT PRIMARY KEY,
  datas_texto TEXT
)`);

db.exec(`CREATE TABLE IF NOT EXISTS audit_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  acao       TEXT NOT NULL,
  recurso    TEXT,
  recurso_id TEXT,
  ip         TEXT,
  created_at TEXT DEFAULT (datetime('now','localtime'))
)`);

const upsertNfseDatas = (ref, texto) =>
  db.prepare("INSERT OR REPLACE INTO nfse_meta (ref, datas_texto) VALUES (?, ?)").run(ref, texto);

// Limpezas e seeds exclusivos da instância da Elissa (profissional_id=1)
if (runElissaCleanups) {
  try {
    const flag = db.prepare("SELECT valor FROM configuracoes WHERE chave='_convites_limpos_20260624'").get();
    if (!flag) {
      db.prepare("DELETE FROM convites").run();
      db.prepare("INSERT OR REPLACE INTO configuracoes (chave, valor) VALUES ('_convites_limpos_20260624', '1')").run();
    }
  } catch(_) {}

  try {
    const flag = db.prepare("SELECT valor FROM configuracoes WHERE chave='_total_sessoes_reset_20260704'").get();
    if (!flag) {
      db.prepare("UPDATE pacientes SET total_sessoes = NULL WHERE total_sessoes = 12").run();
      db.prepare("INSERT OR REPLACE INTO configuracoes (chave, valor) VALUES ('_total_sessoes_reset_20260704', '1')").run();
    }
  } catch(_) {}

  try {
    const flag = db.prepare("SELECT valor FROM configuracoes WHERE chave='_seed_aline_sessoes_20260706'").get();
    if (!flag) {
      const aline = db.prepare("SELECT id, valor_sessao FROM pacientes WHERE nome LIKE '%Aline Aparecida Santana%' LIMIT 1").get();
      if (aline) {
        const datas = ['2025-12-03','2025-12-11','2025-12-17','2026-01-21','2026-01-28','2026-02-04'];
        const ins = db.prepare("INSERT INTO agendamentos (paciente_id,data,hora,duracao,tipo,status,valor,pago) VALUES (?,?,'20:00',50,'sessao','realizado',?,1)");
        for (const data of datas) {
          const existe = db.prepare("SELECT id FROM agendamentos WHERE paciente_id=? AND data=? AND hora='20:00'").get(aline.id, data);
          if (!existe) ins.run(aline.id, data, aline.valor_sessao || 0);
        }
        db.prepare("INSERT OR REPLACE INTO configuracoes (chave, valor) VALUES ('_seed_aline_sessoes_20260706', '1')").run();
      }
    }
  } catch(_) {}

  try {
    const flag = db.prepare("SELECT valor FROM configuracoes WHERE chave='_seed_aline_sessoes2_20260706'").get();
    if (!flag) {
      const aline = db.prepare("SELECT id, valor_sessao FROM pacientes WHERE nome LIKE '%Aline Aparecida Santana%' LIMIT 1").get();
      if (aline) {
        const datas = ['2026-02-10','2026-02-25','2026-03-04','2026-03-11','2026-03-25','2026-04-04','2026-04-16','2026-05-13','2026-05-27','2026-06-10'];
        const ins = db.prepare("INSERT INTO agendamentos (paciente_id,data,hora,duracao,tipo,status,valor,pago) VALUES (?,?,'20:00',50,'sessao','realizado',?,1)");
        for (const data of datas) {
          const existe = db.prepare("SELECT id FROM agendamentos WHERE paciente_id=? AND data=? AND hora='20:00'").get(aline.id, data);
          if (!existe) ins.run(aline.id, data, aline.valor_sessao || 0);
        }
        db.prepare("INSERT OR REPLACE INTO configuracoes (chave, valor) VALUES ('_seed_aline_sessoes2_20260706', '1')").run();
      }
    }
  } catch(_) {}

  try {
    const cfgRow = db.prepare("SELECT valor FROM configuracoes WHERE chave='modelo_contrato'").get();
    if (cfgRow) {
      let temPlaceholder = false;
      try {
        const modelo = JSON.parse(cfgRow.valor);
        temPlaceholder = (modelo.secoes || []).some(s =>
          (s.itens || []).includes('__VALOR_SESSAO__')
        );
      } catch(_) {}
      if (!temPlaceholder) {
        db.prepare("DELETE FROM configuracoes WHERE chave='modelo_contrato'").run();
      }
    }
  } catch(_) {}
}

// ============================================================
// SCHEMA
// ============================================================
db.exec(`
  CREATE TABLE IF NOT EXISTS pacientes (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    nome              TEXT NOT NULL,
    cpf               TEXT,
    data_nascimento   TEXT,
    sexo              TEXT DEFAULT 'F',
    telefone          TEXT,
    whatsapp          TEXT,
    email             TEXT,
    endereco          TEXT,
    ocupacao          TEXT,
    convenio          TEXT,
    num_convenio      TEXT,
    responsavel       TEXT,
    tel_responsavel   TEXT,
    queixa_principal  TEXT,
    encaminhamento    TEXT,
    valor_sessao      REAL DEFAULT 0,
    obs               TEXT,
    apelido           TEXT,
    ativo             INTEGER DEFAULT 1,
    created_at        TEXT DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS agendamentos (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    paciente_id INTEGER,
    data        TEXT NOT NULL,
    hora        TEXT NOT NULL,
    duracao     INTEGER DEFAULT 50,
    tipo        TEXT DEFAULT 'sessao',
    status      TEXT DEFAULT 'agendado',
    valor       REAL DEFAULT 0,
    pago        INTEGER DEFAULT 0,
    forma_pgto  TEXT,
    obs         TEXT,
    titulo      TEXT,
    created_at  TEXT DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (paciente_id) REFERENCES pacientes(id)
  );

  CREATE TABLE IF NOT EXISTS prontuarios (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    paciente_id     INTEGER NOT NULL,
    agendamento_id  INTEGER,
    data            TEXT NOT NULL,
    conteudo        TEXT,
    humor           TEXT,
    tecnicas        TEXT,
    tarefas         TEXT,
    created_at      TEXT DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (paciente_id) REFERENCES pacientes(id),
    FOREIGN KEY (agendamento_id) REFERENCES agendamentos(id)
  );

  CREATE TABLE IF NOT EXISTS configuracoes (
    chave TEXT PRIMARY KEY,
    valor TEXT
  );

  CREATE TABLE IF NOT EXISTS contratos (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    nome             TEXT NOT NULL,
    data_nascimento  TEXT,
    cpf              TEXT,
    email            TEXT,
    celular          TEXT,
    endereco         TEXT,
    forma_pgto       TEXT,
    nome_responsavel TEXT,
    cpf_responsavel  TEXT,
    arquivo          TEXT,
    origem           TEXT DEFAULT 'online',
    aceite           INTEGER DEFAULT 0,
    created_at       TEXT DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS pagamentos (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    tipo             TEXT NOT NULL DEFAULT 'pessoal',
    descricao        TEXT NOT NULL,
    categoria        TEXT,
    valor            REAL DEFAULT 0,
    data_vencimento  TEXT,
    data_pagamento   TEXT,
    pago             INTEGER DEFAULT 0,
    recorrente       INTEGER DEFAULT 0,
    obs              TEXT,
    created_at       TEXT DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS convites (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    token          TEXT NOT NULL UNIQUE,
    nome_paciente  TEXT,
    expires_at     TEXT NOT NULL,
    usado          INTEGER DEFAULT 0,
    contrato_id    INTEGER,
    created_at     TEXT DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (contrato_id) REFERENCES contratos(id)
  );
`);

// Migração: adiciona coluna visto em contratos se ainda não existir
// Tabela de links de agendamento público
db.exec(`
  CREATE TABLE IF NOT EXISTS links_agendamento (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    token      TEXT NOT NULL UNIQUE,
    dias       TEXT NOT NULL,
    horarios   TEXT NOT NULL,
    semanas    INTEGER DEFAULT 2,
    ativo      INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now','localtime'))
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS notificacoes (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    tipo        TEXT NOT NULL DEFAULT 'zoom_ended',
    mensagem    TEXT,
    dados_json  TEXT,
    lida        INTEGER DEFAULT 0,
    created_at  TEXT DEFAULT (datetime('now','localtime'))
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS posts_sociais (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    rede             TEXT NOT NULL,
    tema             TEXT,
    texto            TEXT,
    hashtags         TEXT,
    data_publicacao  TEXT,
    status           TEXT DEFAULT 'rascunho',
    imagem_url       TEXT,
    imagem_prompt    TEXT,
    created_at       TEXT DEFAULT (datetime('now','localtime'))
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS tarefas (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    titulo       TEXT NOT NULL,
    concluida    INTEGER DEFAULT 0,
    diaria       INTEGER DEFAULT 1,
    data_conclusao TEXT,
    ordem        INTEGER DEFAULT 0,
    created_at   TEXT DEFAULT (datetime('now','localtime'))
  );
`);

// Seed tarefas padrão
try {
  const n = db.prepare("SELECT COUNT(*) as n FROM tarefas").get().n;
  if (n === 0) {
    const ins = db.prepare("INSERT INTO tarefas (titulo, diaria, ordem) VALUES (?,1,?)");
    [
      'Confirmar agendamentos do dia',
      'Enviar lembretes de sessão (WhatsApp)',
      'Registrar anotações de sessões realizadas',
      'Verificar pagamentos pendentes',
      'Responder e-mails e mensagens',
      'Atualizar prontuários',
      'Revisar tarefas propostas aos clientes',
    ].forEach((t, i) => ins.run(t, i));
  }
} catch(_) {}

try { db.prepare('ALTER TABLE contratos ADD COLUMN visto INTEGER DEFAULT 0').run(); } catch(e) {}
try { db.prepare("ALTER TABLE pacientes ADD COLUMN nota_fiscal TEXT DEFAULT 'nao'").run(); } catch(e) {}
try { db.prepare("ALTER TABLE pacientes ADD COLUMN forma_pgto TEXT").run(); } catch(e) {}
try { db.prepare("ALTER TABLE pacientes ADD COLUMN frequencia TEXT").run(); } catch(e) {}
try { db.prepare("ALTER TABLE pacientes ADD COLUMN freq_pgto TEXT").run(); } catch(e) {}

// Sessões autenticadas persistidas no banco (sobrevivem a restarts/deploys)
db.exec(`
  CREATE TABLE IF NOT EXISTS sessions (
    token  TEXT PRIMARY KEY,
    expiry INTEGER NOT NULL
  );
`);
// Limpa sessões expiradas ao iniciar
try { db.prepare("DELETE FROM sessions WHERE expiry < ?").run(Date.now()); } catch(_) {}

// Seed configurações padrão
const cfgCount = db.prepare('SELECT COUNT(*) as n FROM configuracoes').get().n;
if (cfgCount === 0) {
  const ins = db.prepare('INSERT OR IGNORE INTO configuracoes (chave, valor) VALUES (?,?)');
  ins.run('nome_psicologa', '');
  ins.run('crp', '');
  ins.run('valor_sessao_padrao', '0');
  ins.run('duracao_sessao', '50');
  ins.run('horario_inicio', '08:00');
  ins.run('horario_fim', '18:00');
}

// ============================================================
// PACIENTES
// ============================================================
const getPacientes = (todos = false) =>
  db.prepare(todos
    ? 'SELECT * FROM pacientes ORDER BY ativo DESC, nome'
    : 'SELECT * FROM pacientes WHERE ativo=1 ORDER BY nome'
  ).all();

const getPacienteById = (id) =>
  db.prepare('SELECT * FROM pacientes WHERE id=?').get(id);

const getPacienteByCpf = (cpf) =>
  db.prepare('SELECT * FROM pacientes WHERE cpf=? LIMIT 1').get(cpf);

const createPaciente = (data) =>
  rid(db.prepare(`
    INSERT INTO pacientes
      (nome, apelido, cpf, data_nascimento, sexo, telefone, whatsapp, email, endereco,
       ocupacao, convenio, num_convenio, responsavel, tel_responsavel,
       queixa_principal, encaminhamento, valor_sessao, obs)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(
    data.nome, data.apelido || null, data.cpf || null, data.data_nascimento || null, data.sexo || 'F',
    data.telefone || null, data.whatsapp || null, data.email || null, data.endereco || null,
    data.ocupacao || null, data.convenio || null, data.num_convenio || null,
    data.responsavel || null, data.tel_responsavel || null,
    data.queixa_principal || null, data.encaminhamento || null,
    data.valor_sessao || 0, data.obs || null
  ));

const updatePaciente = (id, data) =>
  db.prepare(`
    UPDATE pacientes SET
      nome=?, apelido=?, cpf=?, data_nascimento=?, sexo=?, telefone=?, whatsapp=?, email=?,
      endereco=?, ocupacao=?, convenio=?, num_convenio=?, responsavel=?,
      tel_responsavel=?, queixa_principal=?, encaminhamento=?, valor_sessao=?, obs=?,
      ativo=?, nota_fiscal=?, forma_pgto=?, frequencia=?, freq_pgto=?,
      nf_logradouro=?, nf_numero=?, nf_complemento=?, nf_bairro=?, nf_cidade=?, nf_uf=?, nf_cep=?,
      sessao_atual=?, total_sessoes=?, hora_sessao=?, dia_semana=?
    WHERE id=?
  `).run(
    data.nome, data.apelido || null, data.cpf || null, data.data_nascimento || null, data.sexo || 'F',
    data.telefone || null, data.whatsapp || null, data.email || null, data.endereco || null,
    data.ocupacao || null, data.convenio || null, data.num_convenio || null,
    data.responsavel || null, data.tel_responsavel || null,
    data.queixa_principal || null, data.encaminhamento || null,
    data.valor_sessao || 0, data.obs || null,
    data.ativo ?? 1, data.nota_fiscal || 'nao', data.forma_pgto || null, data.frequencia || null, data.freq_pgto || null,
    data.nf_logradouro || null, data.nf_numero || null, data.nf_complemento || null,
    data.nf_bairro || null, data.nf_cidade || null, data.nf_uf || null, data.nf_cep || null,
    data.sessao_atual || 1, data.total_sessoes || 12,
    data.hora_sessao || null, data.dia_semana != null ? data.dia_semana : null,
    id
  );

const deletePaciente = (id) =>
  db.prepare('UPDATE pacientes SET ativo=0 WHERE id=?').run(id);

// ============================================================
// AGENDAMENTOS
// ============================================================
const getAgendamentos = (filtros = {}) => {
  let sql = `
    SELECT a.*, p.nome as paciente_nome, p.apelido as paciente_apelido, p.whatsapp as paciente_whatsapp,
           p.sessao_atual as paciente_sessao_atual, p.total_sessoes as paciente_total_sessoes,
           p.nota_fiscal as paciente_nota_fiscal,
           (SELECT COUNT(*) FROM agendamentos a2
            WHERE a2.paciente_id = a.paciente_id
              AND a2.id != a.id
              AND a2.status IN ('agendado','confirmado')
              AND (a2.data < a.data OR (a2.data = a.data AND a2.hora < a.hora))
              AND a2.data >= date('now','localtime')
           ) AS sessao_offset
    FROM agendamentos a
    LEFT JOIN pacientes p ON p.id = a.paciente_id
    WHERE 1=1
  `;
  const params = [];
  if (filtros.data)       { sql += ' AND a.data = ?';       params.push(filtros.data); }
  if (filtros.data_de)    { sql += ' AND a.data >= ?';      params.push(filtros.data_de); }
  if (filtros.data_ate)   { sql += ' AND a.data <= ?';      params.push(filtros.data_ate); }
  if (filtros.paciente_id){ sql += ' AND a.paciente_id = ?';params.push(filtros.paciente_id); }
  if (filtros.titulo)     { sql += ' AND a.titulo = ?';     params.push(filtros.titulo); }
  if (filtros.status)     { sql += ' AND a.status = ?';     params.push(filtros.status); }
  sql += ' ORDER BY a.data, a.hora';
  return db.prepare(sql).all(...params);
};

const getAgendamentoById = (id) =>
  db.prepare(`
    SELECT a.*, p.nome as paciente_nome, p.apelido as paciente_apelido, p.whatsapp as paciente_whatsapp,
           p.sessao_atual as paciente_sessao_atual, p.total_sessoes as paciente_total_sessoes,
           p.nota_fiscal as paciente_nota_fiscal,
           (SELECT COUNT(*) FROM agendamentos a2
            WHERE a2.paciente_id = a.paciente_id
              AND a2.id != a.id
              AND a2.status IN ('agendado','confirmado')
              AND (a2.data < a.data OR (a2.data = a.data AND a2.hora < a.hora))
              AND a2.data >= date('now','localtime')
           ) AS sessao_offset
    FROM agendamentos a LEFT JOIN pacientes p ON p.id = a.paciente_id
    WHERE a.id=?
  `).get(id);

try { db.prepare('ALTER TABLE agendamentos ADD COLUMN zoom_link TEXT').run(); } catch(e) {}
try { db.prepare('ALTER TABLE agendamentos ADD COLUMN data_pagamento TEXT').run(); } catch(e) {}

// Migração de frequência: quinzenal → 2x-mes, mensal específicos → 1x-mes, demais → 4x-mes, semanal → 4x-mes
try { db.prepare("UPDATE pacientes SET frequencia='2x-mes' WHERE frequencia='quinzenal'").run(); } catch(e) {}
try { db.prepare("UPDATE pacientes SET frequencia='1x-mes' WHERE frequencia='mensal' AND (apelido='Aninha' OR nome LIKE '%Jo_o Bosco%')").run(); } catch(e) {}
try { db.prepare("UPDATE pacientes SET frequencia='4x-mes' WHERE frequencia='mensal'").run(); } catch(e) {}
try { db.prepare("UPDATE pacientes SET frequencia='4x-mes' WHERE frequencia='semanal'").run(); } catch(e) {}
// Migração freq_pgto: cada4 → fp-mensal
try { db.prepare("UPDATE pacientes SET freq_pgto='fp-mensal' WHERE freq_pgto='cada4'").run(); } catch(e) {}

const createAgendamento = (data) =>
  rid(db.prepare(`
    INSERT INTO agendamentos (paciente_id, data, hora, duracao, tipo, status, valor, pago, forma_pgto, obs, zoom_link, titulo)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(
    data.paciente_id || null, data.data, data.hora,
    data.duracao || 50, data.tipo || 'sessao', data.status || 'agendado',
    data.valor || 0, data.pago || 0, data.forma_pgto || null, data.obs || null, data.zoom_link || null,
    data.titulo || null
  ));

const updateAgendamento = (id, data) =>
  db.prepare(`
    UPDATE agendamentos SET
      paciente_id=?, data=?, hora=?, duracao=?, tipo=?, status=?,
      valor=?, pago=?, forma_pgto=?, obs=?, zoom_link=?, data_pagamento=?, titulo=?
    WHERE id=?
  `).run(
    data.paciente_id || null, data.data, data.hora,
    data.duracao || 50, data.tipo || 'sessao', data.status || 'agendado',
    data.valor || 0, data.pago || 0, data.forma_pgto || null, data.obs || null,
    data.zoom_link || null, data.data_pagamento || null, data.titulo || null, id
  );

const deleteAgendamento = (id) =>
  db.prepare('DELETE FROM agendamentos WHERE id=?').run(id);

// ============================================================
// PRONTUÁRIOS
// ============================================================
const getProntuarios = (paciente_id) =>
  db.prepare(`
    SELECT r.*, a.hora, a.tipo as sessao_tipo
    FROM prontuarios r
    LEFT JOIN agendamentos a ON a.id = r.agendamento_id
    WHERE r.paciente_id=?
    ORDER BY r.data DESC
  `).all(paciente_id);

const createProntuario = (data) =>
  rid(db.prepare(`
    INSERT INTO prontuarios (paciente_id, agendamento_id, data, conteudo, humor, tecnicas, tarefas)
    VALUES (?,?,?,?,?,?,?)
  `).run(
    data.paciente_id, data.agendamento_id || null, data.data,
    data.conteudo || null, data.humor || null, data.tecnicas || null, data.tarefas || null
  ));

const updateProntuario = (id, data) =>
  db.prepare(`
    UPDATE prontuarios SET conteudo=?, humor=?, tecnicas=?, tarefas=? WHERE id=?
  `).run(data.conteudo || null, data.humor || null, data.tecnicas || null, data.tarefas || null, id);

const deleteProntuario = (id) =>
  db.prepare('DELETE FROM prontuarios WHERE id=?').run(id);

// ============================================================
// DASHBOARD
// ============================================================
const getDashboard = (hoje) => {
  const primeiroDia = hoje.slice(0, 7) + '-01';
  const ultimoDia   = hoje.slice(0, 7) + '-31';

  const totalPacientes = db.prepare('SELECT COUNT(*) as n FROM pacientes WHERE ativo=1').get().n;

  const sessoesMes = db.prepare(`
    SELECT COUNT(*) as n FROM agendamentos
    WHERE data >= ? AND data <= ? AND status NOT IN ('cancelado','falta')
  `).get(primeiroDia, ultimoDia).n;

  const faturamentoMes = db.prepare(`
    SELECT COALESCE(SUM(valor),0) as total FROM agendamentos
    WHERE data >= ? AND data <= ? AND status='realizado'
  `).get(primeiroDia, ultimoDia).total;

  const recebidoMes = db.prepare(`
    SELECT COALESCE(SUM(valor),0) as total FROM agendamentos
    WHERE data >= ? AND data <= ? AND status='realizado' AND pago=1
  `).get(primeiroDia, ultimoDia).total;

  const pendenteMes = db.prepare(`
    SELECT COALESCE(SUM(valor),0) as total FROM agendamentos
    WHERE data >= ? AND data <= ? AND status='realizado' AND pago=0
  `).get(primeiroDia, ultimoDia).total;

  const agendaHoje = db.prepare(`
    SELECT a.*, p.nome as paciente_nome, p.apelido as paciente_apelido, p.whatsapp as paciente_whatsapp
    FROM agendamentos a
    LEFT JOIN pacientes p ON p.id = a.paciente_id
    WHERE a.data = ?
    ORDER BY a.hora
  `).all(hoje);

  const proximosDias = db.prepare(`
    SELECT a.*, p.nome as paciente_nome
    FROM agendamentos a
    LEFT JOIN pacientes p ON p.id = a.paciente_id
    WHERE a.data > ? AND a.status IN ('agendado','confirmado')
    ORDER BY a.data, a.hora
    LIMIT 8
  `).all(hoje);

  // Sessões por mês (últimos 6 meses)
  const sessoesGraph = db.prepare(`
    SELECT strftime('%Y-%m', data) as mes,
           COUNT(*) as total,
           COALESCE(SUM(CASE WHEN status='realizado' THEN valor ELSE 0 END),0) as faturamento
    FROM agendamentos
    WHERE data >= date(?, '-5 months', 'start of month')
      AND status != 'cancelado'
    GROUP BY mes
    ORDER BY mes
  `).all(hoje);

  // Aniversariantes do mês
  const mesBD  = hoje.slice(5, 7);
  const diaBD  = hoje.slice(8, 10);
  const aniversariantes = db.prepare(`
    SELECT nome, apelido, data_nascimento, telefone, whatsapp
    FROM pacientes
    WHERE ativo=1 AND strftime('%m', data_nascimento) = ?
    ORDER BY strftime('%d', data_nascimento)
  `).all(mesBD);

  // Aniversariantes de HOJE (para pop-up)
  const aniversariantesHoje = db.prepare(`
    SELECT nome, apelido, data_nascimento, whatsapp
    FROM pacientes
    WHERE ativo=1
      AND strftime('%m', data_nascimento) = ?
      AND strftime('%d', data_nascimento) = ?
  `).all(mesBD, diaBD);

  return {
    totalPacientes, sessoesMes, faturamentoMes,
    recebidoMes, pendenteMes,
    agendaHoje, proximosDias, sessoesGraph, aniversariantes, aniversariantesHoje
  };
};

// ============================================================
// FINANCEIRO
// ============================================================
const getFinanceiro = (ano, mes) => {
  // mes=0 → ano completo
  const de  = mes ? `${ano}-${String(mes).padStart(2,'0')}-01` : `${ano}-01-01`;
  const ate = mes ? `${ano}-${String(mes).padStart(2,'0')}-31` : `${ano}-12-31`;

  const resumo = db.prepare(`
    SELECT
      COUNT(CASE WHEN status='realizado' THEN 1 END) as total_realizadas,
      COUNT(CASE WHEN status='cancelado' THEN 1 END) as total_canceladas,
      COUNT(CASE WHEN status='falta' THEN 1 END) as total_faltas,
      COUNT(CASE WHEN status IN ('agendado','confirmado') THEN 1 END) as total_agendadas,
      COALESCE(SUM(CASE WHEN status='realizado' THEN valor ELSE 0 END),0) as faturado,
      COALESCE(SUM(CASE WHEN status='realizado' AND pago=1 THEN valor ELSE 0 END),0) as recebido,
      COALESCE(SUM(CASE WHEN status='realizado' AND pago=0 THEN valor ELSE 0 END),0) as pendente,
      COALESCE(SUM(CASE WHEN status IN ('agendado','confirmado') THEN valor ELSE 0 END),0) as previsao
    FROM agendamentos WHERE data >= ? AND data <= ?
  `).get(de, ate);

  const porDia = db.prepare(`
    SELECT data,
           COUNT(CASE WHEN status='realizado' THEN 1 END) as realizadas,
           COALESCE(SUM(CASE WHEN status='realizado' THEN valor ELSE 0 END),0) as valor
    FROM agendamentos
    WHERE data >= ? AND data <= ?
    GROUP BY data ORDER BY data
  `).all(de, ate);

  const lista = db.prepare(`
    SELECT a.*, p.nome as paciente_nome, p.nota_fiscal as paciente_nota_fiscal
    FROM agendamentos a
    LEFT JOIN pacientes p ON p.id = a.paciente_id
    WHERE COALESCE(a.data_pagamento, a.data) >= ? AND COALESCE(a.data_pagamento, a.data) <= ? AND a.status = 'realizado'
    ORDER BY COALESCE(a.data_pagamento, a.data), a.hora
  `).all(de, ate);

  const pendentes = db.prepare(`
    SELECT a.*, p.nome as paciente_nome, p.apelido as paciente_apelido,
           p.nota_fiscal as paciente_nota_fiscal, p.whatsapp as paciente_whatsapp
    FROM agendamentos a
    LEFT JOIN pacientes p ON p.id = a.paciente_id
    WHERE a.data >= ? AND a.data <= ? AND a.status = 'realizado' AND a.pago=0
    ORDER BY a.data, a.hora
  `).all(de, ate);

  // Todas as pendências (qualquer mês) — usadas quando a busca por nome está preenchida
  const pendentesTodos = db.prepare(`
    SELECT a.*, p.nome as paciente_nome, p.apelido as paciente_apelido,
           p.nota_fiscal as paciente_nota_fiscal, p.whatsapp as paciente_whatsapp
    FROM agendamentos a
    LEFT JOIN pacientes p ON p.id = a.paciente_id
    WHERE a.status = 'realizado' AND a.pago=0
    ORDER BY a.data, a.hora
  `).all();

  const previsaoLista = db.prepare(`
    SELECT a.*, p.nome as paciente_nome
    FROM agendamentos a
    LEFT JOIN pacientes p ON p.id = a.paciente_id
    WHERE a.data >= ? AND a.data <= ? AND a.status IN ('agendado','confirmado')
    ORDER BY a.data, a.hora
  `).all(de, ate);

  return { resumo, porDia, lista, pendentes, pendentesTodos, previsaoLista };
};

// Painel simplificado de recebimentos (Em aberto / Em atraso / Pagas / Todas)
const getRecebimentos = () => {
  const hoje  = new Date().toISOString().slice(0, 10);
  const anoMes = hoje.slice(0, 7);

  const linhas = db.prepare(`
    SELECT a.*, p.nome as paciente_nome, p.apelido as paciente_apelido,
           p.nota_fiscal as paciente_nota_fiscal, p.whatsapp as paciente_whatsapp
    FROM agendamentos a
    LEFT JOIN pacientes p ON p.id = a.paciente_id
    WHERE a.status IN ('realizado','agendado','confirmado')
    ORDER BY a.data DESC, a.hora DESC
  `).all();

  // Número sequencial da sessão por paciente (1ª, 2ª, 3ª...), em ordem cronológica
  const porPaciente = {};
  linhas.forEach(a => { (porPaciente[a.paciente_id] ??= []).push(a); });
  Object.values(porPaciente).forEach(arr => {
    arr.sort((x, y) => (x.data + x.hora).localeCompare(y.data + y.hora));
    arr.forEach((a, i) => { a.numero_sessao = i + 1; });
  });

  const lista = linhas.map(a => {
    let status_calc;
    if (a.pago === 1) status_calc = 'paga';
    else if (a.status === 'realizado') status_calc = 'atraso';
    else status_calc = a.data < hoje ? 'atraso' : 'aberto'; // agendado/confirmado com data já passada e nunca finalizado
    return { ...a, status_calc };
  });

  const soma = arr => arr.reduce((s, a) => s + (a.valor || 0), 0);

  const recebidoMes = soma(lista.filter(a =>
    a.status_calc === 'paga' && (a.data_pagamento || a.data).slice(0, 7) === anoMes));
  const aReceber = soma(lista.filter(a => a.status_calc === 'aberto'));
  const emAtraso = soma(lista.filter(a => a.status_calc === 'atraso'));

  return { recebidoMes, aReceber, emAtraso, lista };
};

const marcarCobrancaEnviada = (ids) => {
  const agora = new Date().toISOString();
  const stmt = db.prepare('UPDATE agendamentos SET cobranca_enviada_em = ? WHERE id = ?');
  for (const id of ids) stmt.run(agora, id);
  return { ok: true };
};

// ============================================================
// CONFIGURAÇÕES
// ============================================================
const getConfig = () => {
  const rows = db.prepare('SELECT chave, valor FROM configuracoes').all();
  return Object.fromEntries(rows.map(r => [r.chave, r.valor]));
};

const setConfig = (chave, valor) =>
  db.prepare('INSERT OR REPLACE INTO configuracoes (chave, valor) VALUES (?,?)').run(chave, valor);

// ============================================================
// LINKS AGENDAMENTO
// ============================================================
const createLinkAgendamento = ({ token, dias, horarios, semanas }) =>
  rid(db.prepare('INSERT INTO links_agendamento (token,dias,horarios,semanas) VALUES (?,?,?,?)')
    .run(token, JSON.stringify(dias), JSON.stringify(horarios), semanas || 2));

const getLinkAgendamento  = (token) => db.prepare('SELECT * FROM links_agendamento WHERE token=? AND ativo=1').get(token);
const getLinksAgendamento = ()      => db.prepare('SELECT * FROM links_agendamento WHERE ativo=1 ORDER BY created_at DESC').all();
const desativarLinkAgendamento = (id) => db.prepare('UPDATE links_agendamento SET ativo=0 WHERE id=?').run(id);

const getContratosNovos    = () => db.prepare('SELECT * FROM contratos WHERE visto=0 ORDER BY created_at DESC').all();
const marcarContratosVistos = () => db.prepare('UPDATE contratos SET visto=1 WHERE visto=0').run();

// ============================================================
// CONVITES
// ============================================================
const crypto = require('crypto');

const createConvite = (nome_paciente, valor = 0, data_inicio = null, agendamento_id = null, hora_inicio = null) => {
  const token = crypto.randomBytes(16).toString('hex');
  rid(db.prepare(`
    INSERT INTO convites (token, nome_paciente, valor, data_inicio, agendamento_id, hora_inicio, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, datetime('now', '+7 days', 'localtime'))
  `).run(token, nome_paciente || null, valor || 0, data_inicio || null, agendamento_id || null, hora_inicio || null));
  return token;
};

const getConvites = () =>
  db.prepare('SELECT * FROM convites ORDER BY created_at DESC').all();

const getConviteByToken = (token) =>
  db.prepare('SELECT * FROM convites WHERE token=?').get(token);

const usarConvite = (token, contrato_id) =>
  db.prepare('UPDATE convites SET usado=1, contrato_id=? WHERE token=?').run(contrato_id, token);

const deleteConvite = (id) =>
  db.prepare('DELETE FROM convites WHERE id=?').run(id);

// ============================================================
// CONTRATOS
// ============================================================
const getContratos = () =>
  db.prepare(`
    SELECT c.*,
           cv.data_inicio  AS agend_data,
           cv.hora_inicio  AS agend_hora
    FROM contratos c
    LEFT JOIN convites cv ON cv.contrato_id = c.id
    ORDER BY c.created_at DESC
  `).all();

const createContrato = (data) =>
  rid(db.prepare(`
    INSERT INTO contratos (nome, data_nascimento, cpf, email, celular, endereco,
      end_logradouro, end_numero, end_complemento, end_bairro, end_cidade, end_uf, end_cep,
      forma_pgto, nome_responsavel, cpf_responsavel, arquivo, origem, aceite)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(
    data.nome, data.data_nascimento || null, data.cpf || null,
    data.email || null, data.celular || null, data.endereco || null,
    data.end_logradouro || null, data.end_numero || null, data.end_complemento || null,
    data.end_bairro || null, data.end_cidade || null,
    data.end_uf || null, data.end_cep || null,
    data.forma_pgto || null, data.nome_responsavel || null,
    data.cpf_responsavel || null, data.arquivo || null,
    data.origem || 'online', data.aceite || 0
  ));

const updateContrato = (id, data) =>
  db.prepare('UPDATE contratos SET valor_sessao=? WHERE id=?').run(data.valor_sessao ?? 0, id);

const deleteContrato = (id) =>
  db.prepare('DELETE FROM contratos WHERE id=?').run(id);

const getPrevisaoPgto = (hoje) => {
  const d   = new Date(hoje + 'T12:00:00');
  const dow = d.getDay() || 7;
  const seg = new Date(d); seg.setDate(d.getDate() - dow + 1);
  const dom = new Date(seg); dom.setDate(seg.getDate() + 6);
  const semDe  = seg.toISOString().slice(0,10);
  const semAte = dom.toISOString().slice(0,10);
  const ano = d.getFullYear(), mes = d.getMonth() + 1;
  const mesDe  = `${ano}-${String(mes).padStart(2,'0')}-01`;
  const mesAte = `${ano}-${String(mes).padStart(2,'0')}-31`;

  const query = (de, ate, freqs) => db.prepare(`
    SELECT a.data, a.hora, a.valor, a.status, p.nome as paciente_nome, p.freq_pgto
    FROM agendamentos a
    JOIN pacientes p ON p.id = a.paciente_id
    WHERE a.data >= ? AND a.data <= ?
      AND a.status IN ('agendado','confirmado')
      AND p.freq_pgto IN (${freqs.map(()=>'?').join(',')})
    ORDER BY a.data, a.hora
  `).all(de, ate, ...freqs);

  const semanal = query(semDe, semAte, ['fp-semanal','por-sessao']);
  const mensal  = query(mesDe, mesAte, ['fp-mensal','cada4']);

  return {
    semDe, semAte, mesDe, mesAte,
    semanal: { total: semanal.reduce((s,a) => s + (a.valor||0), 0), sessoes: semanal },
    mensal:  { total: mensal.reduce((s,a)  => s + (a.valor||0), 0), sessoes: mensal  },
  };
};

const getProjecaoRecorrente = () => {
  const clientes = db.prepare(`
    SELECT id, nome, frequencia, freq_pgto, valor_sessao, forma_pgto
    FROM pacientes
    WHERE ativo = 1 AND valor_sessao > 0
    ORDER BY frequencia, nome
  `).all();

  const sessMes = { semanal: 4, '1x-mes': 1, '2x-mes': 2, '4x-mes': 4 }; // semanal mantido para retrocompatibilidade

  let totalSemana = 0, totalMes = 0;
  const itens = [];

  for (const c of clientes) {
    const nm = sessMes[c.frequencia] || 0;
    if (!nm) continue;
    const recMes = nm * c.valor_sessao;
    const recSem = recMes / 4;
    // Totais filtrados por freq_pgto
    if (c.freq_pgto === 'fp-semanal' || c.freq_pgto === 'por-sessao') totalSemana += recSem;
    if (c.freq_pgto === 'fp-mensal')  totalMes    += recMes;
    itens.push({
      nome:           c.nome,
      frequencia:     c.frequencia,
      freq_pgto:      c.freq_pgto,
      forma_pgto:     c.forma_pgto,
      valor_sessao:   c.valor_sessao,
      sessoes_mes:    nm,
      receita_semana: recSem,
      receita_mes:    recMes,
    });
  }

  return { totalSemana, totalMes, totalCombinado: totalSemana + totalMes, itens };
};

// ============================================================
// PAGAMENTOS
// ============================================================
const getPagamentos = ({ tipo, ano, mes } = {}) => {
  const tipoFilter = tipo ? "AND tipo = ?" : "";
  const tipoParam  = tipo ? [tipo] : [];

  if (!ano || !mes) {
    const where = tipo ? "WHERE tipo = ?" : "";
    return db.prepare(`SELECT * FROM pagamentos ${where} ORDER BY data_vencimento ASC, id DESC`).all(...tipoParam);
  }

  const mm     = String(mes).padStart(2,'0');
  const mesRef = `${ano}-${mm}`;

  // Pagamentos normais do mês + recorrentes cuja data_vencimento <= último dia do mês consultado
  return db.prepare(`
    SELECT * FROM pagamentos
    WHERE (
      (recorrente = 0 AND strftime('%Y-%m', data_vencimento) = ?)
      OR
      (recorrente = 1 AND (data_vencimento IS NULL OR strftime('%Y-%m', data_vencimento) <= ?))
    )
    ${tipoFilter}
    ORDER BY
      CAST(strftime('%d', data_vencimento) AS INTEGER) ASC,
      id DESC
  `).all(mesRef, mesRef, ...tipoParam);
};

const createPagamento = (d) =>
  rid(db.prepare(`
    INSERT INTO pagamentos (tipo,descricao,categoria,valor,data_vencimento,data_pagamento,pago,recorrente,obs,pago_meses)
    VALUES (?,?,?,?,?,?,?,?,?,?)
  `).run(d.tipo||'pessoal', d.descricao||'', d.categoria||null,
         d.valor||0, d.data_vencimento||null, d.data_pagamento||null,
         d.pago?1:0, d.recorrente?1:0, d.obs||null, d.pago_meses||'[]'));

const updatePagamento = (id, d) =>
  db.prepare(`
    UPDATE pagamentos SET tipo=?,descricao=?,categoria=?,valor=?,
    data_vencimento=?,data_pagamento=?,pago=?,recorrente=?,obs=?,pago_meses=?
    WHERE id=?
  `).run(d.tipo||'pessoal', d.descricao||'', d.categoria||null,
         d.valor||0, d.data_vencimento||null, d.data_pagamento||null,
         d.pago?1:0, d.recorrente?1:0, d.obs||null, d.pago_meses||'[]', id);

const deletePagamento = (id) =>
  db.prepare('DELETE FROM pagamentos WHERE id=?').run(id);

// ============================================================
// RELATÓRIOS
// ============================================================
const getRelatorioFiltrado = ({ paciente_id, data_ini, data_fim, status } = {}) => {
  const conds = [];
  const params = [];
  if (paciente_id) { conds.push('a.paciente_id = ?'); params.push(paciente_id); }
  if (data_ini)    { conds.push('a.data >= ?');        params.push(data_ini); }
  if (data_fim)    { conds.push('a.data <= ?');        params.push(data_fim); }
  if (status)      { conds.push('a.status = ?');       params.push(status); }

  const where = conds.length ? 'WHERE ' + conds.join(' AND ') : '';

  const sessoes = db.prepare(`
    SELECT a.id, a.data, a.hora, a.tipo, a.status, a.valor, a.pago, a.forma_pgto, a.obs,
           p.id as paciente_id, p.nome as paciente_nome, p.apelido as paciente_apelido
    FROM agendamentos a JOIN pacientes p ON a.paciente_id = p.id
    ${where}
    ORDER BY a.data DESC, a.hora DESC
  `).all(...params);

  const totais = {
    total: sessoes.length,
    realizadas: sessoes.filter(s => s.status === 'realizado').length,
    canceladas: sessoes.filter(s => s.status === 'cancelado').length,
    receita_total: sessoes.filter(s => s.status === 'realizado').reduce((s, r) => s + (r.valor || 0), 0),
    receita_paga:  sessoes.filter(s => s.pago).reduce((s, r) => s + (r.valor || 0), 0),
  };

  return { sessoes, totais };
};
const getRelatorios = () => {
  // Sessões por mês (últimos 12)
  const sessoesPorMes = db.prepare(`
    SELECT strftime('%Y-%m', data) as mes, COUNT(*) as total
    FROM agendamentos WHERE status='realizado'
    GROUP BY mes ORDER BY mes DESC LIMIT 12
  `).all().reverse();

  // Receita por mês (últimos 12)
  const receitaPorMes = db.prepare(`
    SELECT strftime('%Y-%m', data) as mes, ROUND(SUM(COALESCE(valor,0)),2) as receita
    FROM agendamentos WHERE pago=1
    GROUP BY strftime('%Y-%m', data) ORDER BY mes DESC LIMIT 12
  `).all().reverse();

  // Sessões por dia da semana (0=dom ... 6=sab)
  const sessoesPorDia = db.prepare(`
    SELECT CAST(strftime('%w', data) AS INTEGER) as dia, COUNT(*) as total
    FROM agendamentos WHERE status='realizado'
    GROUP BY dia ORDER BY dia
  `).all();

  // Sessões por hora
  const sessoesPorHora = db.prepare(`
    SELECT substr(hora,1,2) as hora_n, COUNT(*) as total
    FROM agendamentos WHERE status='realizado' AND hora IS NOT NULL
    GROUP BY hora_n ORDER BY hora_n
  `).all();

  // Status das sessões
  const statusSessoes = db.prepare(`
    SELECT COALESCE(status,'sem status') as status, COUNT(*) as total
    FROM agendamentos GROUP BY status
  `).all();

  // Clientes por gênero
  const porGenero = db.prepare(`
    SELECT COALESCE(sexo,'Não informado') as sexo, COUNT(*) as total
    FROM pacientes WHERE ativo=1 GROUP BY sexo
  `).all();

  // Clientes por faixa etária (baseado em data_nascimento)
  const nascimentos = db.prepare(`
    SELECT data_nascimento FROM pacientes WHERE ativo=1 AND data_nascimento IS NOT NULL AND data_nascimento != ''
  `).all();
  const anoAtual = new Date().getFullYear();
  const faixas = { '0-12': 0, '13-17': 0, '18-29': 0, '30-49': 0, '50-64': 0, '65+': 0 };
  for (const { data_nascimento } of nascimentos) {
    const ano = parseInt((data_nascimento || '').split('-')[0]);
    if (!ano) continue;
    const idade = anoAtual - ano;
    if (idade <= 12) faixas['0-12']++;
    else if (idade <= 17) faixas['13-17']++;
    else if (idade <= 29) faixas['18-29']++;
    else if (idade <= 49) faixas['30-49']++;
    else if (idade <= 64) faixas['50-64']++;
    else faixas['65+']++;
  }
  const porIdade = Object.entries(faixas).map(([faixa, total]) => ({ faixa, total }));

  // Top clientes por sessões (top 10)
  const topClientes = db.prepare(`
    SELECT p.nome, p.apelido, COUNT(a.id) as total_sessoes,
           ROUND(SUM(COALESCE(a.valor,0)),2) as receita_total
    FROM agendamentos a JOIN pacientes p ON a.paciente_id=p.id
    WHERE a.status='realizado'
    GROUP BY a.paciente_id ORDER BY total_sessoes DESC LIMIT 10
  `).all();

  // Sessões por semana (últimas 8)
  const sessoesPorSemana = db.prepare(`
    SELECT strftime('%Y-W%W', data) as semana, COUNT(*) as total,
           ROUND(SUM(COALESCE(valor,0)),2) as receita
    FROM agendamentos WHERE status='realizado'
    GROUP BY semana ORDER BY semana DESC LIMIT 8
  `).all().reverse();

  // Totais gerais
  const totais = db.prepare(`
    SELECT
      COUNT(*) as total_sessoes,
      ROUND(SUM(CASE WHEN pago=1 THEN COALESCE(valor,0) ELSE 0 END),2) as receita_total,
      ROUND(SUM(COALESCE(valor,0)),2) as receita_prevista
    FROM agendamentos WHERE status='realizado'
  `).get();

  const totalClientes = db.prepare(`SELECT COUNT(*) as total FROM pacientes WHERE ativo=1`).get();

  const mediaSemana = db.prepare(`
    SELECT ROUND(AVG(c),2) as media FROM (
      SELECT COUNT(*) as c FROM agendamentos WHERE status='realizado'
      GROUP BY strftime('%Y-%W', data)
    )
  `).get();

  return {
    sessoesPorMes, receitaPorMes, sessoesPorDia, sessoesPorHora,
    statusSessoes, porGenero, porIdade, topClientes, sessoesPorSemana,
    totais, totalClientes: totalClientes.total, mediaSemana: mediaSemana?.media || 0,
  };
};

function limparZoomLinks(id) {
  if (id) return db.prepare('UPDATE agendamentos SET zoom_link = NULL WHERE id = ?').run(id);
  return db.prepare('UPDATE agendamentos SET zoom_link = NULL').run();
}

// ============================================================
// NOTIFICAÇÕES
// ============================================================
const createNotificacao = (tipo, mensagem, dados) =>
  rid(db.prepare('INSERT INTO notificacoes (tipo, mensagem, dados_json) VALUES (?,?,?)')
    .run(tipo, mensagem || null, dados ? JSON.stringify(dados) : null));

const getNotificacoes = (apenasNaoLidas = false) => {
  const rows = apenasNaoLidas
    ? db.prepare('SELECT * FROM notificacoes WHERE lida=0 ORDER BY created_at DESC').all()
    : db.prepare('SELECT * FROM notificacoes ORDER BY created_at DESC LIMIT 50').all();
  return rows.map(r => ({ ...r, dados: r.dados_json ? JSON.parse(r.dados_json) : null }));
};

const marcarNotificacaoLida = (id) =>
  db.prepare('UPDATE notificacoes SET lida=1 WHERE id=?').run(id);

const getAgendamentoByZoomMeetingId = (meetingId) =>
  db.prepare("SELECT * FROM agendamentos WHERE zoom_link LIKE ? LIMIT 1")
    .get(`%/j/${meetingId}%`);

const getNfseData = (pacienteId, ano, mes, ids = null) => {
  const paciente = db.prepare('SELECT * FROM pacientes WHERE id = ?').get(pacienteId);
  let sessoes;
  if (ids && ids.length) {
    const ph = ids.map(() => '?').join(',');
    sessoes = db.prepare(`
      SELECT * FROM agendamentos
      WHERE paciente_id = ? AND id IN (${ph}) AND status = 'realizado'
      ORDER BY data, hora
    `).all(pacienteId, ...ids);
  } else {
    const de  = `${ano}-${String(mes).padStart(2,'0')}-01`;
    const ult = new Date(ano, mes, 0).getDate();
    const ate = `${ano}-${String(mes).padStart(2,'0')}-${String(ult).padStart(2,'0')}`;
    sessoes = db.prepare(`
      SELECT * FROM agendamentos
      WHERE paciente_id = ? AND data >= ? AND data <= ? AND status = 'realizado'
      ORDER BY data, hora
    `).all(pacienteId, de, ate);
  }
  return { paciente, sessoes };
};

// ============================================================
// TAREFAS
// ============================================================
const getTarefas = () => db.prepare('SELECT * FROM tarefas ORDER BY ordem, id').all();

const createTarefa = (titulo, diaria = 1) => {
  const ordem = (db.prepare('SELECT MAX(ordem) as m FROM tarefas').get().m || 0) + 1;
  return rid(db.prepare('INSERT INTO tarefas (titulo, diaria, ordem) VALUES (?,?,?)').run(titulo, diaria ? 1 : 0, ordem));
};

const updateTarefa = (id, data) => {
  const campos = [];
  const vals = [];
  if (data.titulo    !== undefined) { campos.push('titulo=?');        vals.push(data.titulo); }
  if (data.concluida !== undefined) { campos.push('concluida=?');     vals.push(data.concluida ? 1 : 0);
                                       campos.push('data_conclusao=?'); vals.push(data.concluida ? new Date().toISOString().slice(0,10) : null); }
  if (data.diaria    !== undefined) { campos.push('diaria=?');        vals.push(data.diaria ? 1 : 0); }
  if (data.ordem     !== undefined) { campos.push('ordem=?');         vals.push(data.ordem); }
  if (!campos.length) return;
  vals.push(id);
  db.prepare(`UPDATE tarefas SET ${campos.join(',')} WHERE id=?`).run(...vals);
};

const deleteTarefa = (id) => db.prepare('DELETE FROM tarefas WHERE id=?').run(id);

const resetTarefasDiarias = (hoje) => {
  db.prepare("UPDATE tarefas SET concluida=0, data_conclusao=NULL WHERE diaria=1 AND (data_conclusao IS NULL OR data_conclusao < ?)").run(hoje);
};

const deletarSessoesFuturas = (pacienteId, hoje) =>
  db.prepare("UPDATE agendamentos SET status='cancelado' WHERE paciente_id=? AND status='agendado' AND data >= ?")
    .run(pacienteId, hoje).changes;

const restaurarSessoesFuturas = (pacienteId, hoje) =>
  db.prepare("UPDATE agendamentos SET status='agendado' WHERE paciente_id=? AND status='cancelado' AND data >= ?")
    .run(pacienteId, hoje).changes;

// ============================================================
// ATIVIDADE — LISTA DE PROFISSÕES
// ============================================================
db.exec(`
  CREATE TABLE IF NOT EXISTS ativ_prof_links (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    token         TEXT NOT NULL UNIQUE,
    paciente_id   INTEGER NOT NULL,
    paciente_nome TEXT NOT NULL,
    ativo         INTEGER DEFAULT 1,
    created_at    TEXT DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (paciente_id) REFERENCES pacientes(id)
  );
  CREATE TABLE IF NOT EXISTS ativ_prof_respostas (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    token         TEXT NOT NULL,
    paciente_id   INTEGER NOT NULL,
    paciente_nome TEXT NOT NULL,
    profissoes    TEXT NOT NULL,
    created_at    TEXT DEFAULT (datetime('now','localtime'))
  );
`);

const gerarLinkAtivProf = (paciente_id, paciente_nome) => {
  const token = require('crypto').randomBytes(20).toString('hex');
  db.prepare('INSERT INTO ativ_prof_links (token, paciente_id, paciente_nome) VALUES (?,?,?)').run(token, paciente_id, paciente_nome);
  return token;
};

const getLinkAtivProf = (paciente_id) =>
  db.prepare('SELECT * FROM ativ_prof_links WHERE paciente_id=? AND ativo=1 ORDER BY id DESC LIMIT 1').get(paciente_id);

const getInfoAtivProf = (token) =>
  db.prepare('SELECT * FROM ativ_prof_links WHERE token=? AND ativo=1').get(token);

const salvarRespostaAtivProf = (token, profissoes) => {
  const link = db.prepare('SELECT * FROM ativ_prof_links WHERE token=?').get(token);
  if (!link) return null;
  return rid(db.prepare('INSERT INTO ativ_prof_respostas (token, paciente_id, paciente_nome, profissoes) VALUES (?,?,?,?)').run(token, link.paciente_id, link.paciente_nome, JSON.stringify(profissoes)));
};

const getRespostasAtivProf = (paciente_id) => {
  const rows = paciente_id
    ? db.prepare('SELECT * FROM ativ_prof_respostas WHERE paciente_id=? ORDER BY created_at DESC').all(paciente_id)
    : db.prepare('SELECT * FROM ativ_prof_respostas ORDER BY created_at DESC').all();
  return rows.map(r => ({ ...r, profissoes: JSON.parse(r.profissoes || '[]') }));
};

// ============================================================
// ATIVIDADE — MONITORAMENTO DA PERCEPÇÃO DE CAPACIDADE
// ============================================================
db.exec(`
  CREATE TABLE IF NOT EXISTS monit_cap_links (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    token         TEXT NOT NULL UNIQUE,
    paciente_id   INTEGER NOT NULL,
    paciente_nome TEXT NOT NULL,
    ativo         INTEGER DEFAULT 1,
    created_at    TEXT DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (paciente_id) REFERENCES pacientes(id)
  );
  CREATE TABLE IF NOT EXISTS monit_cap_respostas (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    token         TEXT NOT NULL UNIQUE,
    paciente_id   INTEGER NOT NULL,
    paciente_nome TEXT NOT NULL,
    dias          TEXT NOT NULL,
    created_at    TEXT DEFAULT (datetime('now','localtime'))
  );
`);
try { db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_monit_cap_resp_token ON monit_cap_respostas(token)'); } catch(_) {}

const gerarLinkMonitCap = (paciente_id, paciente_nome) => {
  const token = require('crypto').randomBytes(20).toString('hex');
  db.prepare('INSERT INTO monit_cap_links (token, paciente_id, paciente_nome) VALUES (?,?,?)').run(token, paciente_id, paciente_nome);
  return token;
};

const getLinkMonitCap = (paciente_id) =>
  db.prepare('SELECT * FROM monit_cap_links WHERE paciente_id=? AND ativo=1 ORDER BY id DESC LIMIT 1').get(paciente_id);

const getInfoMonitCap = (token) =>
  db.prepare('SELECT * FROM monit_cap_links WHERE token=? AND ativo=1').get(token);

// Salva (ou atualiza, se o link já tinha respostas) o estado atual do preenchimento.
// Assim o link fica sempre com o progresso mais recente da cliente, mesmo que ela
// preencha aos poucos em visitas diferentes.
const salvarRespostaMonitCap = (token, dias) => {
  const link = db.prepare('SELECT * FROM monit_cap_links WHERE token=?').get(token);
  if (!link) return null;
  db.prepare(`
    INSERT INTO monit_cap_respostas (token, paciente_id, paciente_nome, dias)
    VALUES (?,?,?,?)
    ON CONFLICT(token) DO UPDATE SET dias=excluded.dias, created_at=datetime('now','localtime')
  `).run(token, link.paciente_id, link.paciente_nome, JSON.stringify(dias));
  return db.prepare('SELECT id FROM monit_cap_respostas WHERE token=?').get(token).id;
};

const getRespostaPorTokenMonitCap = (token) => {
  const row = db.prepare('SELECT * FROM monit_cap_respostas WHERE token=?').get(token);
  return row ? { ...row, dias: JSON.parse(row.dias || '[]') } : null;
};

const getRespostasMonitCap = (paciente_id) => {
  const rows = paciente_id
    ? db.prepare('SELECT * FROM monit_cap_respostas WHERE paciente_id=? ORDER BY created_at DESC').all(paciente_id)
    : db.prepare('SELECT * FROM monit_cap_respostas ORDER BY created_at DESC').all();
  return rows.map(r => ({ ...r, dias: JSON.parse(r.dias || '[]') }));
};

// ============================================================
// ATIVIDADE — ASSESSMENT PAPEL PROFISSIONAL
// ============================================================
db.exec(`
  CREATE TABLE IF NOT EXISTS assessment_papel_links (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    token         TEXT NOT NULL UNIQUE,
    paciente_id   INTEGER NOT NULL,
    paciente_nome TEXT NOT NULL,
    ativo         INTEGER DEFAULT 1,
    created_at    TEXT DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (paciente_id) REFERENCES pacientes(id)
  );
  CREATE TABLE IF NOT EXISTS assessment_papel_respostas (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    token         TEXT NOT NULL UNIQUE,
    paciente_id   INTEGER NOT NULL,
    paciente_nome TEXT NOT NULL,
    resposta1     TEXT,
    resposta2     TEXT,
    created_at    TEXT DEFAULT (datetime('now','localtime'))
  );
`);

const gerarLinkAssessmentPapel = (paciente_id, paciente_nome) => {
  const token = require('crypto').randomBytes(20).toString('hex');
  db.prepare('INSERT INTO assessment_papel_links (token, paciente_id, paciente_nome) VALUES (?,?,?)').run(token, paciente_id, paciente_nome);
  return token;
};

const getLinkAssessmentPapel = (paciente_id) =>
  db.prepare('SELECT * FROM assessment_papel_links WHERE paciente_id=? AND ativo=1 ORDER BY id DESC LIMIT 1').get(paciente_id);

const getInfoAssessmentPapel = (token) =>
  db.prepare('SELECT * FROM assessment_papel_links WHERE token=? AND ativo=1').get(token);

// Salva (ou atualiza) a reflexão do cliente — permite preencher aos poucos (autosave).
const salvarRespostaAssessmentPapel = (token, resposta1, resposta2) => {
  const link = db.prepare('SELECT * FROM assessment_papel_links WHERE token=?').get(token);
  if (!link) return null;
  db.prepare(`
    INSERT INTO assessment_papel_respostas (token, paciente_id, paciente_nome, resposta1, resposta2)
    VALUES (?,?,?,?,?)
    ON CONFLICT(token) DO UPDATE SET resposta1=excluded.resposta1, resposta2=excluded.resposta2, created_at=datetime('now','localtime')
  `).run(token, link.paciente_id, link.paciente_nome, resposta1 || '', resposta2 || '');
  return db.prepare('SELECT id FROM assessment_papel_respostas WHERE token=?').get(token).id;
};

const getRespostaPorTokenAssessmentPapel = (token) =>
  db.prepare('SELECT * FROM assessment_papel_respostas WHERE token=?').get(token);

const getRespostasAssessmentPapel = (paciente_id) =>
  paciente_id
    ? db.prepare('SELECT * FROM assessment_papel_respostas WHERE paciente_id=? ORDER BY created_at DESC').all(paciente_id)
    : db.prepare('SELECT * FROM assessment_papel_respostas ORDER BY created_at DESC').all();

// ============================================================
// VISION BOARD
// ============================================================
db.exec(`
  CREATE TABLE IF NOT EXISTS vision_boards (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    token         TEXT NOT NULL UNIQUE,
    paciente_id   INTEGER NOT NULL,
    paciente_nome TEXT NOT NULL,
    titulo        TEXT NOT NULL DEFAULT 'Meu Vision Board',
    imagens       TEXT NOT NULL DEFAULT '[]',
    created_at    TEXT DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (paciente_id) REFERENCES pacientes(id)
  );
`);

const parseVB = (r) => r ? { ...r, imagens: JSON.parse(r.imagens || '[]') } : null;

const criarVisionBoard = (paciente_id, paciente_nome, titulo) => {
  const token = require('crypto').randomBytes(20).toString('hex');
  const info = db.prepare('INSERT INTO vision_boards (token, paciente_id, paciente_nome, titulo) VALUES (?,?,?,?)')
    .run(token, paciente_id, paciente_nome, titulo || 'Meu Vision Board');
  return { id: rid(info), token };
};

const getVisionBoard = (id) =>
  parseVB(db.prepare('SELECT * FROM vision_boards WHERE id=?').get(id));

const getVisionBoardPorToken = (token) =>
  parseVB(db.prepare('SELECT * FROM vision_boards WHERE token=?').get(token));

const getVisionBoardsPaciente = (paciente_id) =>
  db.prepare('SELECT * FROM vision_boards WHERE paciente_id=? ORDER BY id DESC').all(paciente_id).map(parseVB);

const updateVisionBoardTitulo = (id, titulo) =>
  db.prepare('UPDATE vision_boards SET titulo=? WHERE id=?').run(titulo, id).changes;

const addImagensVisionBoard = (id, novasImagens) => {
  const board = getVisionBoard(id);
  if (!board) return null;
  const imagens = [...board.imagens, ...novasImagens];
  db.prepare('UPDATE vision_boards SET imagens=? WHERE id=?').run(JSON.stringify(imagens), id);
  return getVisionBoard(id);
};

const removerImagemVisionBoard = (id, index) => {
  const board = getVisionBoard(id);
  if (!board) return null;
  const imagens = board.imagens.filter((_, i) => i !== index);
  db.prepare('UPDATE vision_boards SET imagens=? WHERE id=?').run(JSON.stringify(imagens), id);
  return getVisionBoard(id);
};

const deleteVisionBoard = (id) =>
  db.prepare('DELETE FROM vision_boards WHERE id=?').run(id).changes;

// ============================================================
// GERADOR DE CURRÍCULO
// ============================================================
db.exec(`
  CREATE TABLE IF NOT EXISTS curriculos (
    id                     INTEGER PRIMARY KEY AUTOINCREMENT,
    paciente_id            INTEGER NOT NULL UNIQUE,
    paciente_nome          TEXT NOT NULL,
    token                  TEXT NOT NULL UNIQUE,
    ativo                  INTEGER DEFAULT 1,
    status                 TEXT NOT NULL DEFAULT 'nao_iniciado',
    dados                  TEXT NOT NULL DEFAULT '{}',
    linkedin_arquivo       TEXT,
    linkedin_nome_original TEXT,
    created_at             TEXT DEFAULT (datetime('now','localtime')),
    updated_at             TEXT DEFAULT (datetime('now','localtime')),
    FOREIGN KEY (paciente_id) REFERENCES pacientes(id)
  );
  CREATE TABLE IF NOT EXISTS curriculo_versoes (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    curriculo_id INTEGER NOT NULL,
    dados        TEXT NOT NULL,
    created_at   TEXT DEFAULT (datetime('now','localtime'))
  );
`);

const parseCV = (r) => r ? { ...r, dados: JSON.parse(r.dados || '{}') } : null;

const getCurriculoPaciente = (paciente_id) =>
  parseCV(db.prepare('SELECT * FROM curriculos WHERE paciente_id=?').get(paciente_id));

const getCurriculoById = (id) =>
  parseCV(db.prepare('SELECT * FROM curriculos WHERE id=?').get(id));

const getCurriculoPorToken = (token) =>
  parseCV(db.prepare('SELECT * FROM curriculos WHERE token=? AND ativo=1').get(token));

// Cria o registro na primeira vez; se já existir (mesmo desativado), apenas reativa e mantém os dados.
const ativarCurriculo = (paciente_id, paciente_nome) => {
  const existente = db.prepare('SELECT * FROM curriculos WHERE paciente_id=?').get(paciente_id);
  if (existente) {
    db.prepare('UPDATE curriculos SET ativo=1 WHERE id=?').run(existente.id);
    return getCurriculoById(existente.id);
  }
  const token = require('crypto').randomBytes(20).toString('hex');
  const info = db.prepare('INSERT INTO curriculos (paciente_id, paciente_nome, token) VALUES (?,?,?)')
    .run(paciente_id, paciente_nome, token);
  return getCurriculoById(rid(info));
};

const desativarCurriculo = (id) =>
  db.prepare('UPDATE curriculos SET ativo=0 WHERE id=?').run(id).changes;

// Gera um novo token (invalida o link anterior) e reseta o currículo para começar do zero.
const gerarNovoLinkCurriculo = (id) => {
  const token = require('crypto').randomBytes(20).toString('hex');
  db.prepare(`
    UPDATE curriculos SET
      token=?, ativo=1, status='nao_iniciado', dados='{}',
      linkedin_arquivo=NULL, linkedin_nome_original=NULL,
      updated_at=datetime('now','localtime')
    WHERE id=?
  `).run(token, id);
  return getCurriculoById(id);
};

const salvarDadosCurriculo = (token, dados) => {
  const cv = db.prepare('SELECT * FROM curriculos WHERE token=?').get(token);
  if (!cv) return null;
  const novoStatus = cv.status === 'nao_iniciado' ? 'em_andamento' : cv.status;
  db.prepare(`UPDATE curriculos SET dados=?, status=?, updated_at=datetime('now','localtime') WHERE id=?`)
    .run(JSON.stringify(dados), novoStatus, cv.id);
  return getCurriculoById(cv.id);
};

const salvarLinkedinArquivo = (token, arquivo, nomeOriginal) => {
  const cv = db.prepare('SELECT * FROM curriculos WHERE token=?').get(token);
  if (!cv) return null;
  db.prepare(`UPDATE curriculos SET linkedin_arquivo=?, linkedin_nome_original=?, updated_at=datetime('now','localtime') WHERE id=?`)
    .run(arquivo, nomeOriginal, cv.id);
  return getCurriculoById(cv.id);
};

// Marca como concluído e grava uma versão (snapshot) dos dados no momento do download do PDF final.
const concluirCurriculo = (token) => {
  const cv = db.prepare('SELECT * FROM curriculos WHERE token=?').get(token);
  if (!cv) return null;
  db.prepare(`UPDATE curriculos SET status='concluido', updated_at=datetime('now','localtime') WHERE id=?`).run(cv.id);
  db.prepare('INSERT INTO curriculo_versoes (curriculo_id, dados) VALUES (?,?)').run(cv.id, cv.dados);
  return getCurriculoById(cv.id);
};

const getVersoesCurriculo = (curriculo_id) =>
  db.prepare('SELECT * FROM curriculo_versoes WHERE curriculo_id=? ORDER BY created_at DESC').all(curriculo_id)
    .map(v => ({ ...v, dados: JSON.parse(v.dados || '{}') }));

// ── POSTS SOCIAIS ────────────────────────────────────────────
const getPostsSociais = (rede, status) => {
  let q = 'SELECT * FROM posts_sociais WHERE 1=1';
  const params = [];
  if (rede)   { q += ' AND rede=?';   params.push(rede); }
  if (status) { q += ' AND status=?'; params.push(status); }
  q += ' ORDER BY data_publicacao ASC, created_at DESC';
  return db.prepare(q).all(...params);
};
const getPostSocialById = (id) => db.prepare('SELECT * FROM posts_sociais WHERE id=?').get(id);
const createPostSocial = (d) => rid(db.prepare(
  'INSERT INTO posts_sociais (rede,tema,texto,hashtags,data_publicacao,status,imagem_url,imagem_prompt,formato) VALUES (?,?,?,?,?,?,?,?,?)'
).run(d.rede, d.tema||null, d.texto||null, d.hashtags||null, d.data_publicacao||null, d.status||'rascunho', d.imagem_url||null, d.imagem_prompt||null, d.formato||'estatico'));
const updatePostSocial = (id, d) => { db.prepare(
  'UPDATE posts_sociais SET rede=?,tema=?,texto=?,hashtags=?,data_publicacao=?,status=?,imagem_url=?,imagem_prompt=?,formato=? WHERE id=?'
).run(d.rede, d.tema||null, d.texto||null, d.hashtags||null, d.data_publicacao||null, d.status||'rascunho', d.imagem_url||null, d.imagem_prompt||null, d.formato||'estatico', id); };
const deletePostSocial = (id) => { db.prepare('DELETE FROM posts_sociais WHERE id=?').run(id); };

// ============================================================
// SESSIONS
// ============================================================
const setSession           = (token, expiry) => db.prepare("INSERT OR REPLACE INTO sessions (token, expiry) VALUES (?,?)").run(token, expiry);
const getSession           = (token)         => db.prepare("SELECT expiry FROM sessions WHERE token=?").get(token);
const deleteSession        = (token)         => db.prepare("DELETE FROM sessions WHERE token=?").run(token);
const cleanExpiredSessions = ()              => db.prepare("DELETE FROM sessions WHERE expiry < ?").run(Date.now());

const marcarNfseEmitida = (ids, ref, numero) => {
  if (!ids?.length) return;
  const ph = ids.map(() => '?').join(',');
  db.prepare(`UPDATE agendamentos SET nfse_ref = ?, nfse_numero = ?, nfse_manual = 0 WHERE id IN (${ph})`).run(ref, numero || null, ...ids);
};

const marcarNfseManualmente = (ids, ref) => {
  if (!ids?.length) return;
  const ph = ids.map(() => '?').join(',');
  db.prepare(`UPDATE agendamentos SET nfse_ref = ?, nfse_numero = NULL, nfse_manual = 1 WHERE id IN (${ph})`).run(ref, ...ids);
};

const cancelarNfse = (ref) =>
  db.prepare("UPDATE agendamentos SET nfse_ref = NULL, nfse_numero = NULL, nfse_manual = 0 WHERE nfse_ref = ?").run(ref);

const cancelarNfseSessao = (id) =>
  db.prepare("UPDATE agendamentos SET nfse_ref = NULL, nfse_numero = NULL, nfse_manual = 0 WHERE id = ?").run(id);

const atualizarNfseNumero = (ref, numero) =>
  db.prepare("UPDATE agendamentos SET nfse_numero = ? WHERE nfse_ref = ?").run(numero, ref);

const getNfseEmitidas = () =>
  db.prepare(`
    SELECT
      a.nfse_ref,
      a.nfse_numero,
      p.id   AS paciente_id,
      p.nome,
      p.apelido,
      p.whatsapp,
      p.telefone,
      COUNT(a.id)   AS total_sessoes,
      SUM(a.valor)  AS valor_total,
      MIN(a.data)   AS data_ini,
      MAX(a.data)   AS data_fim,
      (SELECT GROUP_CONCAT(a2.data, ',')
       FROM (SELECT data FROM agendamentos WHERE nfse_ref = a.nfse_ref ORDER BY data) a2
      ) AS datas,
      nm.datas_texto
    FROM agendamentos a
    JOIN pacientes p ON a.paciente_id = p.id
    LEFT JOIN nfse_meta nm ON nm.ref = a.nfse_ref
    WHERE a.nfse_ref IS NOT NULL
    GROUP BY a.nfse_ref
    ORDER BY MAX(a.data) DESC
  `).all();

// ── ENCERRAMENTO DE CASO (CFP Res. 001/2009) ─────────────────
const encerrarCaso = (paciente_id, motivo, data) => {
  const dataEnc = data || new Date().toISOString().slice(0, 10);
  db.prepare("UPDATE pacientes SET data_encerramento=?, motivo_encerramento=?, ativo=0 WHERE id=?").run(dataEnc, motivo, paciente_id);
};

const reabrirCaso = (paciente_id) => {
  db.prepare("UPDATE pacientes SET data_encerramento=NULL, motivo_encerramento=NULL, ativo=1 WHERE id=?").run(paciente_id);
};

// ── AUDIT LOG ────────────────────────────────────────────────
const createAuditLog = (acao, recurso, recurso_id, ip) =>
  db.prepare("INSERT INTO audit_log (acao, recurso, recurso_id, ip) VALUES (?,?,?,?)").run(acao, recurso || null, recurso_id ? String(recurso_id) : null, ip || null);

const getAuditLog = ({ limite = 200, acao } = {}) => {
  if (acao) return db.prepare("SELECT * FROM audit_log WHERE acao = ? ORDER BY id DESC LIMIT ?").all(acao, limite);
  return db.prepare("SELECT * FROM audit_log ORDER BY id DESC LIMIT ?").all(limite);
};

// ── EXCLUSÃO LGPD ────────────────────────────────────────────
const deletarDadosPacienteCompleto = (id) => {
  const p = db.prepare("SELECT nome, cpf FROM pacientes WHERE id = ?").get(id);
  if (!p) throw new Error('Paciente não encontrado');
  db.prepare("DELETE FROM prontuarios WHERE paciente_id = ?").run(id);
  db.prepare("DELETE FROM agendamentos WHERE paciente_id = ?").run(id);
  // Anonimiza — preserva ID para integridade referencial e para o log
  db.prepare(`UPDATE pacientes SET
    nome='[Dados excluídos - LGPD]', apelido=NULL, cpf=NULL, data_nascimento=NULL,
    telefone=NULL, whatsapp=NULL, email=NULL, endereco=NULL, ocupacao=NULL,
    convenio=NULL, num_convenio=NULL, responsavel=NULL, tel_responsavel=NULL,
    queixa_principal=NULL, encaminhamento=NULL, obs=NULL,
    nf_logradouro=NULL, nf_bairro=NULL, nf_cidade=NULL, nf_uf=NULL, nf_cep=NULL, nf_numero=NULL, nf_complemento=NULL,
    ativo=0
    WHERE id = ?`).run(id);
  if (p.cpf) db.prepare("UPDATE contratos SET nome='[Excluído]', cpf=NULL, email=NULL, celular=NULL, endereco=NULL WHERE cpf = ?").run(p.cpf);
  return { nome: p.nome };
};

return {
  getPacientes, getPacienteById, getPacienteByCpf, createPaciente, updatePaciente, deletePaciente,
  getAgendamentos, getAgendamentoById, createAgendamento, updateAgendamento, deleteAgendamento,
  getProntuarios, createProntuario, updateProntuario, deleteProntuario,
  getDashboard, getFinanceiro, getRecebimentos, marcarCobrancaEnviada, getPrevisaoPgto, getProjecaoRecorrente, getRelatorios, getRelatorioFiltrado, getConfig, setConfig,
  getPagamentos, createPagamento, updatePagamento, deletePagamento,
  getContratos, createContrato, updateContrato, deleteContrato, getContratosNovos, marcarContratosVistos,
  createLinkAgendamento, getLinkAgendamento, getLinksAgendamento, desativarLinkAgendamento,
  createConvite, getConvites, getConviteByToken, usarConvite, deleteConvite,
  limparZoomLinks,
  createNotificacao, getNotificacoes, marcarNotificacaoLida, getAgendamentoByZoomMeetingId,
  getNfseData, marcarNfseEmitida, marcarNfseManualmente, getNfseEmitidas, upsertNfseDatas, cancelarNfse, cancelarNfseSessao, atualizarNfseNumero,
  getTarefas, createTarefa, updateTarefa, deleteTarefa, resetTarefasDiarias,
  deletarSessoesFuturas, restaurarSessoesFuturas,
  gerarLinkAtivProf, getLinkAtivProf, getInfoAtivProf, salvarRespostaAtivProf, getRespostasAtivProf,
  gerarLinkMonitCap, getLinkMonitCap, getInfoMonitCap, salvarRespostaMonitCap, getRespostaPorTokenMonitCap, getRespostasMonitCap,
  gerarLinkAssessmentPapel, getLinkAssessmentPapel, getInfoAssessmentPapel, salvarRespostaAssessmentPapel, getRespostaPorTokenAssessmentPapel, getRespostasAssessmentPapel,
  criarVisionBoard, getVisionBoard, getVisionBoardPorToken, getVisionBoardsPaciente, updateVisionBoardTitulo, addImagensVisionBoard, removerImagemVisionBoard, deleteVisionBoard,
  getCurriculoPaciente, getCurriculoById, getCurriculoPorToken, ativarCurriculo, desativarCurriculo, gerarNovoLinkCurriculo, salvarDadosCurriculo, salvarLinkedinArquivo, concluirCurriculo, getVersoesCurriculo,
  getPostsSociais, getPostSocialById, createPostSocial, updatePostSocial, deletePostSocial,
  setSession, getSession, deleteSession, cleanExpiredSessions,
  createAuditLog, getAuditLog, deletarDadosPacienteCompleto,
  encerrarCaso, reabrirCaso
};

} // end createTenantDb

// ── Default instance (Elissa / profissional_id=1) ─────────────
const DB_PATH = process.env.DATABASE_PATH || path.join(__dirname, '..', 'psicologa.db');
const _inst = createTenantDb(DB_PATH, { runElissaCleanups: true });
_inst.createTenantDb = createTenantDb;
module.exports = _inst;
