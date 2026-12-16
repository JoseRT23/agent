import 'dotenv/config';
import { shutdownTelemetry } from './telemetry';
import express, { type Request, type Response } from 'express';
import { createAgent } from './agent';
import { getCachedResponse, setCachedResponse } from './semantic-cache';

const app = express();
app.use(express.json());
const { agent, close: closeAgent } = createAgent();

app.post('/chat', async (req: Request, res: Response) => {
  const { message, userRole } = req.body;
  const role = userRole || 'client';
  
  if (!message) {
    return res.status(400).json({ error: 'message is required' });
  }

  const input = message.trim();

  const cached = await getCachedResponse(input, role);
  if (cached) {
    return res.json({ reply: cached, cached: true });
  }

  // Inyectar el rol en el estado del agente
  // ⚠️ En producción, el rol debe venir de un JWT verificado, NO del body
  agent.appState.set('userRole', role);

  try {
    const response = await agent.invoke(input);
    const reply = String(response);
    
    await setCachedResponse(input, reply, role);

    res.json({ reply, cached: false});
  } catch (error) {
    console.error('Error en /chat:', error);
    res.status(500).json({ error: 'Error al procesar la consulta' });
  }
});

app.post('/chat/stream', async (req: Request, res: Response) => {
  const { message, userRole } = req.body;

  if (!message) {
    return res.status(400).json({ error: 'message is required' });
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const abortController = new AbortController();
  req.on('close', () => abortController.abort());

  // Inyectar el rol en el estado del agente
  // ⚠️ En producción, el rol debe venir de un JWT verificado, NO del body
  agent.appState.set('userRole', userRole || 'client');

  try {
    const stream = agent.stream(message);

    for await (const event of stream) {
      const chunk: any = event;

      if (chunk.type === 'modelStreamUpdateEvent' && chunk.event.delta?.text) {
        res.write(`data: ${JSON.stringify({ reply: chunk.event.delta.text })}\n\n`);
      }

      if (chunk.type === 'beforeToolCallEvent' && chunk.toolUse) {
        res.write(
          `event: tool\ndata: ${JSON.stringify({ tool: chunk.toolUse.name })}\n\n`
        );
      }

      if (chunk.type === 'toolResultEvent') {
        res.write(
          `event: tool\ndata: ${JSON.stringify({ tool: chunk.result.status })}\n\n`
        );
      }
    }

    // Señal de cierre limpio para el cliente
    res.write('event: done\ndata: [DONE]\n\n');
    res.end();
  } catch (error: any) {
    if (error.name !== 'AbortError') {
      console.error('Error en el stream del agente:', error);
      res.write(
        `event: error\ndata: ${JSON.stringify({ error: error.message })}\n\n`
      );
      res.end();
    }
  }
});

// Health check para saber si el servidor está vivo
app.get('/ping', (_req: Request, res: Response) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

const server = app.listen(3000, () => {
  console.log('Servidor de prueba en http://localhost:3000');
});

// Apagado graceful: flush de Langfuse y cierre del servidor
async function gracefulShutdown(signal: string) {
  console.log(`\nRecibida señal ${signal}. Iniciando apagado...`);

  // Dejar de aceptar nuevas conexiones
  server.close(async () => {
    console.log('Servidor HTTP cerrado.');

    try {
      await shutdownTelemetry();
      // Cerrar la conexión a Postgres
      await closeAgent();
      console.log('Conexión a Postgres cerrada.');

      process.exit(0);
    } catch (error) {
      console.error('Error durante el apagado:', error);
      process.exit(1);
    }
  });

  // Si después de 10 segundos el servidor no se ha cerrado, forzar salida
  setTimeout(() => {
    console.error('Timeout de apagado. Forzando salida.');
    process.exit(1);
  }, 10000);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));