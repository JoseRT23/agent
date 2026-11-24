import 'dotenv/config';
import { Agent, tool, MemoryManager } from '@strands-agents/sdk';
import { OpenAIModel } from '@strands-agents/sdk/models/openai';
import { z } from 'zod';
import { PostgresMemoryStore } from './postgres-memory-store.js';

const model = new OpenAIModel({
  api: 'chat',
  apiKey: process.env.MODEL_API_KEY!,
  clientConfig: {
    baseURL: 'http://localhost:11434/v1',
  },
  modelId: 'gemma4-agente',
  temperature: 0.2,
});

const getCurrentTime = tool({
  name: 'get_current_time',
  description: 'Devuelve la hora actual en formato ISO. Úsala cuando el usuario pregunte qué hora es.',
  inputSchema: z.object({}),
  callback: () => {
    return new Date().toISOString();
  },
});

const memoryStore = new PostgresMemoryStore(
  process.env.DATABASE_URL!
);

const memoryManager = new MemoryManager({ 
  stores: [memoryStore],
  addToolConfig: true,
});

const agent = new Agent({ 
  model,
  tools: [getCurrentTime],
  memoryManager: memoryManager,
});

// console.log('--- Guardando memoria ---');
// await agent.invoke('Hola, mañana tengo reunión a las 5PM, por favor recuerdalo');

console.log('\n--- Consultando memoria ---');
const response = await agent.invoke('¿A que hora es mi reunión de mañana?');
console.log(String(response));

// Cerrar la conexión al terminar
await memoryStore.close();