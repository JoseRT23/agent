// semantic-cache.ts
import { Pool } from 'pg';
import { toSql } from 'pgvector';
import { generateEmbedding } from './shared/embedding';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const SIMILARITY_THRESHOLD = 0.95;

export async function getCachedResponse(question: string, role: string): Promise<string | null> {
  try {
    const queryEmbedding = await generateEmbedding(question);

    const result = await pool.query(
      `SELECT response, 1 - (embedding <=> $1) AS similarity
       FROM response_cache
       WHERE expires_at > NOW()
         AND role = $2  -- <-- Filtro crítico por rol
       ORDER BY embedding <=> $1
       LIMIT 1`,
      [toSql(queryEmbedding), role]
    );

    if (result.rows.length > 0 && result.rows[0].similarity >= SIMILARITY_THRESHOLD) {
      console.log(`Cache hit para rol "${role}" (similitud: ${result.rows[0].similarity.toFixed(3)})`);
      return result.rows[0].response;
    }
    return null;
  } catch (error) {
    console.error('Error en caché (fail-open):', error);
    return null;
  }
}

export async function setCachedResponse(question: string, response: string, role: string): Promise<void> {
  try {
    const embedding = await generateEmbedding(question);
    const ttlHours = 24;

    await pool.query(
      `INSERT INTO response_cache (question, embedding, response, role, expires_at)
       VALUES ($1, $2, $3, $4, NOW() + INTERVAL '${ttlHours} hours')`,
      [question, toSql(embedding), response, role]
    );
  } catch (error) {
    console.error('Error guardando en caché:', error);
  }
}