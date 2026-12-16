import { tool } from '@strands-agents/sdk';
import { z } from 'zod';
import { Pool } from 'pg';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export const searchProductsByPrice = tool({
  name: 'search_products_by_price',
  description: 'Busca productos cuyo precio sea menor o igual al monto indicado. Úsala cuando el usuario pregunte por productos por debajo de un presupuesto.',
  inputSchema: z.object({
    maxPrice: z.number().describe('El precio máximo en pesos colombianos'),
  }),
  callback: async ({ maxPrice }) => {
    const result = await pool.query(
      `SELECT nombre, descripcion, precio FROM productos WHERE precio <= $1 ORDER BY precio ASC LIMIT 10`,
      [maxPrice]
    );

    if (result.rows.length === 0) {
      return `No hay productos con precio menor o igual a $${maxPrice}.`;
    }

    return result.rows
      .map((p) => `- ${p.nombre}: $${p.precio}`)
      .join('\n');
  },
});