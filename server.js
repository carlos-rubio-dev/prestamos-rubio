import express from 'express';
import mysql from 'mysql2/promise';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = express();
const port = Number(process.env.PORT || 3000);
const folder = path.dirname(fileURLToPath(import.meta.url));
const emptyState = { prestamos: [], historial: [] };
let pool;

app.use(express.json({ limit: '2mb' }));
app.use(express.static(folder));

async function database() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL no está configurada');
  pool ||= mysql.createPool(process.env.DATABASE_URL);
  return pool;
}

async function ensureTable() {
  const connection = await database();
  await connection.execute('CREATE TABLE IF NOT EXISTS app_state (id INT PRIMARY KEY, data JSON NOT NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)');
  await connection.execute('INSERT INTO app_state (id, data) VALUES (1, ?) ON DUPLICATE KEY UPDATE id = id', [JSON.stringify(emptyState)]);
}

app.get('/api/health', async (_request, response) => {
  try { await ensureTable(); response.json({ ok: true, database: 'connected' }); }
  catch (error) { response.status(503).json({ ok: false, error: error.message }); }
});

app.get('/api/state', async (_request, response) => {
  try {
    await ensureTable();
    const [rows] = await pool.execute('SELECT data FROM app_state WHERE id = 1');
    const data = rows[0]?.data || emptyState;
    response.json(typeof data === 'string' ? JSON.parse(data) : data);
  } catch (error) { response.status(503).json({ error: 'No se pudo consultar la base de datos' }); }
});

app.post('/api/state', async (request, response) => {
  const state = request.body;
  if (!state || !Array.isArray(state.prestamos) || !Array.isArray(state.historial)) return response.status(400).json({ error: 'Formato de datos inválido' });
  try { await ensureTable(); await pool.execute('UPDATE app_state SET data = ? WHERE id = 1', [JSON.stringify(state)]); response.json({ ok: true }); }
  catch (error) { response.status(503).json({ error: 'No se pudo guardar en la base de datos' }); }
});

app.get('*', (_request, response) => response.sendFile(path.join(folder, 'index.html')));
app.listen(port, () => console.log('Préstamos Rubio escuchando en el puerto ' + port));
