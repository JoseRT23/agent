import { Pool } from 'pg';
import { toSql } from 'pgvector';
import {
  type MemoryStore, 
  type MemoryEntry, 
  type SearchOptions, 
  // type ExtractionConfig, 
  // IntervalTrigger,
  // ModelExtractor 
} from '@strands-agents/sdk';
import { generateEmbedding } from './shared/embedding';

import { OpenAIModel } from '@strands-agents/sdk/models/openai'
// const extractionModel = new OpenAIModel({
//   apiKey: 'ollama',
//   clientConfig: { baseURL: 'http://localhost:11434/v1' },
//   modelId: 'gemma4-agente',
// });

export class PostgresMemoryStore implements MemoryStore {
  private pool: Pool;
  readonly name = 'postgres-memory';
  readonly writable = false;
  // readonly extraction: ExtractionConfig = {
  //   trigger: new IntervalTrigger({ turns: 5 }),
  //   extractor: new ModelExtractor({
  //     model: extractionModel,
  //     systemPrompt: 'Extract only durable personal facts about the USER that will likely remain true in future conversations, such as allergies, chronic conditions, dietary restrictions, or long-term preferences. ' +
  //     'Discard temporary symptoms or needs, purchase intent, questions, and facts about the store, products, or policies. ' +
  //     'Write each fact in Spanish, as a short, self-contained statement.\n\n' +
  //     'Output rules: return exactly one valid JSON array. Each array item must be an object with one string field named "content", for example: [{"content":"Tiene alergia a la penicilina."}]. ' +
  //     'If no facts qualify, return []. Use double quotes and valid JSON escaping. Do not include Markdown, code fences, comments, explanations, or any text before or after the array. ' +
  //     'Do not return multiple arrays.'
  //   }),
  // };

  constructor(connectionString: string) {
    this.pool = new Pool({ connectionString });
  }

  async add(content: string, metadata?: Record<string, any>): Promise<string> {
    console.log("Executing ADD", content);
    // 1. Generar el embedding del contenido de la memoria
    const embedding = await generateEmbedding(content);

    // 2. Insertar contenido y embedding juntos
    const result = await this.pool.query(
      `INSERT INTO agent_memories (content, metadata, embedding) 
       VALUES ($1, $2, $3) 
       RETURNING id`,
      [content, metadata || {}, toSql(embedding)]
    );
    return String(result.rows[0].id);
  }

  async search(query: string, options?: SearchOptions): Promise<MemoryEntry[]> {
    console.log("Executing SEARCH");
    const limit = options?.maxSearchResults ?? 5;

    // 1. Generar el embedding de la consulta de búsqueda
    const queryEmbedding = await generateEmbedding(query);

    // 2. Buscar por similitud semántica usando pgvector
    const result = await this.pool.query(
      `SELECT id, content, metadata, created_at,
              1 - (embedding <=> $1) AS similarity
       FROM agent_memories 
       WHERE embedding IS NOT NULL
       ORDER BY embedding <=> $1 
       LIMIT $2`,
      [toSql(queryEmbedding), limit]
    );

    return result.rows.map((row) => ({
      id: String(row.id),
      content: row.content,
      metadata: { ...row.metadata, _similarity: row.similarity }, // Opcional: incluir el score
      createdAt: row.created_at,
    }));
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}