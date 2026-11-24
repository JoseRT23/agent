import { Pool } from 'pg';
import type { MemoryStore, MemoryEntry, SearchOptions } from '@strands-agents/sdk'

export class PostgresMemoryStore implements MemoryStore {
  readonly name = 'postgres-memory';
  readonly writable = true;
  private pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({ connectionString });
  }

  async add(content: string, metadata?: Record<string, any>): Promise<string> {
    const result = await this.pool.query(
      `INSERT INTO agent_memories (content, metadata) 
       VALUES ($1, $2) 
       RETURNING id`,
      [content, metadata || {}]
    );
    return String(result.rows[0].id);
  }

  async search(query: string, options?: SearchOptions): Promise<MemoryEntry[]> {
    const limit = options?.maxSearchResults ?? 5;
    const result = await this.pool.query(
      `SELECT id, content, metadata, created_at 
       FROM agent_memories 
       WHERE content ILIKE $1 
       ORDER BY created_at DESC 
       LIMIT $2`,
      [`%${query}%`, limit]
    );

    return result.rows.map((row) => ({
      id: String(row.id),
      content: row.content,
      metadata: row.metadata,
      createdAt: row.created_at,
    }));
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}