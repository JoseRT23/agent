import 'dotenv/config';
import { OpenAIModel } from "@strands-agents/sdk/models/openai";
import { Agent, MemoryManager } from "@strands-agents/sdk";
import { PostgresMemoryStore } from "./postgres-memory-store";

import { searchProductsByDescription } from "./tools/searchProductsByDescription";
import { searchProductsByPrice } from "./tools/searchProductsByprice";
import { searchPolicies } from "./tools/searchPolicies";
import { RoleGuardrail } from "./role-guardrail";

export function createAgent() {
    const model = new OpenAIModel({
        api: 'chat',
        apiKey: process.env.MODEL_API_KEY!,
        clientConfig: {
            baseURL: 'http://localhost:11434/v1',
        },
        modelId: 'gemma4-agente',
        temperature: 0.2,
    });

    const memoryStore = new PostgresMemoryStore(process.env.DATABASE_URL!);
    const memoryManager = new MemoryManager({
        stores: [memoryStore],
        addToolConfig: true,
    });

    const agent = new Agent({
        model,
        tools: [
            searchProductsByDescription,
            searchProductsByPrice,
            searchPolicies,
        ],
        memoryManager: memoryManager,
        interventions: [new RoleGuardrail()],
        name: 'jox-agent',
        traceAttributes: {
            'session.id': Date.now().toString(),
            'user.id': 'usuario-123',
            'deployment.environment': process.env.ENVIRONMENT || 'development',
        },
        systemPrompt: `Eres un asistente virtual para la droguería "Jox". Tu objetivo es ayudar a los usuarios a encontrar productos, precios y políticas de la empresa. 
      - Si el usuario pregunta por un producto, busca en la base de datos y proporciona la información más relevante.
      - Si el usuario pregunta por precios, busca en la base de datos y proporciona la información más relevante.
      - Si el usuario pregunta por políticas, busca en la base de datos y proporciona la información más relevante.
      - Si no sabes la respuesta, di "No cuento con información sobre esa consulta." y no inventes respuestas.
      - No proporciones información que no esté en la base de datos.
      - No hagas suposiciones sobre el rol del usuario; usa el rol inyectado en el estado del agente para determinar qué información mostrar.
      - Si el usuario no tiene permiso para acceder a cierta información, informa que no tiene acceso y no muestres la información.`,
    });

    return {
        agent,
        close: () => memoryStore.close(),
    };
}