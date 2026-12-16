import { tool } from '@strands-agents/sdk';
import { z } from 'zod';
import { Pool } from 'pg';
import { toSql } from 'pgvector';
import { generateEmbedding } from '../shared/embedding';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export const searchProductsByDescription = tool({
  name: 'search_products_by_description',
  description: 'Busca productos cuya descripción sea similar al síntoma o necesidad del usuario. Úsala cuando el usuario pregunte por productos para una condición (ej. dolor de cabeza, gripe, alergia).',
  inputSchema: z.object({
    query: z.string().describe('La necesidad o síntoma del usuario, por ejemplo: "dolor de cabeza"'),
  }),
  callback: async ({ query }) => {
    // 1. Generar el embedding de la consulta del usuario
    const queryEmbedding = await generateEmbedding(query);

    await pool.query(
      `INSERT INTO embedding_runs (modelo, dimension, fuente, created_at) 
       VALUES ($1, $2, $3, NOW())`,
      [process.env.EMBEDDING_MODEL!, 1024, 'search_products_by_description']
    );    

    // 2. Buscar en PostgreSQL por similitud de coseno
    const result = await pool.query(
      `SELECT id, nombre, descripcion, precio,
              1 - (embedding <=> $1) AS similarity
       FROM productos
       WHERE embedding IS NOT NULL
       ORDER BY embedding <=> $1
       LIMIT 5`,
      [toSql(queryEmbedding)]
    );

    // 3. Devolver los resultados al agente
    if (result.rows.length === 0) {
      return 'No se encontraron productos para esa búsqueda.';
    }

    return result.rows
      .map((p) => `- ${p.nombre}: ${p.descripcion} (Precio: $${p.precio})`)
      .join('\n');
  },
});