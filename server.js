import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pg from 'pg';

const { Pool } = pg;
const app = express();
const port = Number(process.env.PORT || 3000);
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const jwtSecret = process.env.JWT_SECRET || 'local-development-secret-change-me';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
app.use(express.json({ limit: '32kb' }));
app.use('/css', express.static(path.join(__dirname, 'css')));
app.use('/js', express.static(path.join(__dirname, 'js')));
app.get('/', (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));

async function initializeDatabase() {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      await pool.query("CREATE TABLE IF NOT EXISTS users (id BIGSERIAL PRIMARY KEY, username VARCHAR(60) NOT NULL, username_key VARCHAR(60) NOT NULL UNIQUE, password_hash TEXT NOT NULL, profile VARCHAR(20) NOT NULL DEFAULT 'personal', plan_id VARCHAR(40) NOT NULL DEFAULT 'p_free', billing VARCHAR(20) NOT NULL DEFAULT 'monthly', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())");
      console.log('PostgreSQL listo');
      return;
    } catch (error) {
      if (attempt === 29) throw error;
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
}
function publicUser(row) {
  return { id: row.id, name: row.username, mode: row.profile, planId: row.plan_id, billing: row.billing };
}
function createToken(row) {
  return jwt.sign({ sub: String(row.id), name: row.username }, jwtSecret, { expiresIn: '7d' });
}
function requireAuth(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'Inicia sesión para continuar.' });
  try { req.auth = jwt.verify(token, jwtSecret); next(); }
  catch { return res.status(401).json({ error: 'La sesión venció. Inicia sesión de nuevo.' }); }
}
async function requirePro(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'Inicia sesión para continuar.' });
  try {
    req.auth = jwt.verify(token, jwtSecret);
    const result = await pool.query('SELECT plan_id FROM users WHERE id = $1', [req.auth.sub]);
    if (result.rows[0]?.plan_id !== 'p_pro') return res.status(403).json({ error: 'El chat financiero está disponible únicamente con la suscripción Pro.' });
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') return res.status(401).json({ error: 'La sesión venció. Inicia sesión de nuevo.' });
    console.error('Verificación de acceso Pro:', error.message);
    res.status(500).json({ error: 'No se pudo verificar tu suscripción. Intenta de nuevo.' });
  }
}

app.get('/api/health', async (_req, res) => {
  try { await pool.query('SELECT 1'); res.json({ ok: true }); }
  catch { res.status(503).json({ ok: false }); }
});
app.post('/api/auth/register', async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const password = String(req.body?.password || '');
  const mode = req.body?.mode === 'business' ? 'business' : 'personal';
  const planId = String(req.body?.planId || 'p_free');
  const billing = req.body?.billing === 'annual' ? 'annual' : 'monthly';
  if (name.length < 2 || name.length > 60 || password.length < 8) return res.status(400).json({ error: 'Usa un nombre de 2 a 60 caracteres y una contraseña de al menos 8 caracteres.' });
  if (!/^(p_free|p_plus|p_pro|b_small|b_medium|b_large)$/.test(planId)) return res.status(400).json({ error: 'Selecciona un plan válido.' });
  try {
    const hash = await bcrypt.hash(password, 12);
    const result = await pool.query('INSERT INTO users (username, username_key, password_hash, profile, plan_id, billing) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, username, profile, plan_id, billing', [name, name.toLocaleLowerCase('es-MX'), hash, mode, planId, billing]);
    res.status(201).json({ user: publicUser(result.rows[0]), token: createToken(result.rows[0]) });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'Ese usuario ya existe. Elige otro nombre.' });
    console.error('Registro:', error.message);
    res.status(500).json({ error: 'No se pudo crear la cuenta. Intenta de nuevo.' });
  }
});
app.post('/api/subscription/demo-checkout', requireAuth, async (req, res) => {
  const planId = String(req.body?.planId || '');
  const billing = req.body?.billing === 'annual' ? 'annual' : 'monthly';
  const validPlans = ['p_free', 'p_plus', 'p_pro', 'b_small', 'b_medium', 'b_large'];
  if (!validPlans.includes(planId)) return res.status(400).json({ error: 'Selecciona un plan válido.' });
  try {
    const profile = planId.startsWith('b_') ? 'business' : 'personal';
    const result = await pool.query('UPDATE users SET plan_id = $1, billing = $2, profile = $3 WHERE id = $4 RETURNING id, username, profile, plan_id, billing', [planId, billing, profile, req.auth.sub]);
    if (!result.rows[0]) return res.status(404).json({ error: 'No se encontró la cuenta.' });
    res.json({ user: publicUser(result.rows[0]) });
  } catch (error) {
    console.error('Cambio de plan demo:', error.message);
    res.status(500).json({ error: 'No se pudo actualizar el plan.' });
  }
});
app.post('/api/auth/login', async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const password = String(req.body?.password || '');
  try {
    const result = await pool.query('SELECT * FROM users WHERE username_key = $1', [name.toLocaleLowerCase('es-MX')]);
    if (!result.rows[0] || !(await bcrypt.compare(password, result.rows[0].password_hash))) return res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
    res.json({ user: publicUser(result.rows[0]), token: createToken(result.rows[0]) });
  } catch (error) {
    console.error('Inicio de sesión:', error.message);
    res.status(500).json({ error: 'No se pudo iniciar sesión.' });
  }
});
function isFinanceRelated(text) {
  const normalize = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const normalized = normalize(text);
  return ["economía","económico","finanzas","financiero","dinero","ahorro","ahorrar","presupuesto","presupuestos","gasto","gastos","gastar","ingreso","ingresos","sueldo","salario","deuda","deudas","crédito","interés","intereses","inversión","invertir","pagos","costo","costos","precio","banca","banco","efectivo","flujo de caja","rentabilidad","negocio","utilidad","consumo","impuestos","renta","opciones","administrar","administración"].some((word) => normalized.includes(normalize(word)));
}

app.post('/api/chat', requirePro, async (req, res) => {
  const message = String(req.body?.message || '').trim();
  if (!message || message.length > 2000) return res.status(400).json({ error: 'Escribe una pregunta de hasta 2,000 caracteres.' });
  if (!isFinanceRelated(message)) return res.status(422).json({ error: 'Puedo ayudarte con economía y manejo del dinero. Pregunta sobre ahorro, presupuesto, ingresos, gastos, deudas, costos u opciones financieras.' });
  const history = Array.isArray(req.body?.history) ? req.body.history.slice(-8) : [];
  const context = req.body?.context && typeof req.body.context === 'object' ? JSON.stringify(req.body.context).slice(0, 3000) : '';
  const messages = [
    { role: 'system', content: 'Eres Balancea, un asistente educativo de finanzas personales y administración básica para pequeños negocios en México. Responde siempre en español claro, cálido y práctico. Haz preguntas breves cuando falten datos; ayuda a armar presupuestos, priorizar gastos, crear ahorro y entender flujo de efectivo. No prometas rendimientos ni des recomendaciones personalizadas de inversión, crédito, impuestos o productos financieros; invita a consultar a un profesional cuando la decisión sea de alto impacto. Distingue orientación general de asesoría profesional. Si recibes contexto de presupuesto, úsalo solo para esta respuesta. Contexto financiero proporcionado: ' + context },
    ...history.filter((m) => ['user', 'assistant'].includes(m?.role)).map((m) => ({ role: m.role, content: String(m.content || '').slice(0, 2000) })),
    { role: 'user', content: message }
  ];
  try {
    const response = await fetch(process.env.AI_BASE_URL + '/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'ministral-balancea', messages, temperature: 0.4, max_tokens: 500 }) });
    if (!response.ok) throw new Error('AI HTTP ' + response.status);
    const data = await response.json();
    const answer = data.choices?.[0]?.message?.content?.trim();
    if (!answer) throw new Error('La IA no devolvió respuesta');
    res.json({ answer });
  } catch (error) {
    console.error('Chat IA:', error.message);
    res.status(503).json({ error: 'El asistente aún está iniciando o no está disponible. Intenta de nuevo en un momento.' });
  }
});

initializeDatabase().then(() => app.listen(port, '0.0.0.0', () => console.log('Balancea disponible en :' + port))).catch((error) => { console.error('No se pudo conectar a PostgreSQL:', error); process.exit(1); });
