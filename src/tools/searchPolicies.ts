import { tool } from '@strands-agents/sdk';
import { z } from 'zod';
import { Pool } from 'pg';
import { toSql } from 'pgvector';
import { generateEmbedding } from '../shared/embedding';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export const searchPolicies = tool({
  name: 'search_policies',
  description: 'Busca en las políticas, procedimientos y documentación de la droguería. Úsala para cualquier pregunta sobre reglas, proveedores, horarios o servicios. El sistema filtra automáticamente según los permisos del usuario.',
  inputSchema: z.object({
    query: z.string().describe('La pregunta del usuario sobre políticas o procedimientos'),
  }),
  callback: async ({ query }, context) => {
    // Obtener el rol desde el estado del agente
    const userRole = (context?.agent?.appState?.get('userRole') as string) || 'client';
    
    // Determinar qué niveles de acceso puede ver este rol
    const allowedLevels = userRole === 'client' ? ['public'] : ['public', 'private'];    
    const queryEmbedding = await generateEmbedding(query);

    const result = await pool.query(
      `SELECT content, source, access_level,
              1 - (embedding <=> $1) AS similarity
       FROM documents
       WHERE embedding IS NOT NULL
         AND access_level = ANY ($2)  -- <-- Seguridad a nivel de datos
       ORDER BY embedding <=> $1
       LIMIT 3`,
      [toSql(queryEmbedding), allowedLevels]
    );

    if (result.rows.length === 0) {
      return 'No cuento con información sobre esa consulta.';
    }

    return result.rows
      .map((d, i) => `[Fragmento ${i + 1} de ${d.source}]\n${d.content}`)
      .join('\n\n---\n\n');
  },
});