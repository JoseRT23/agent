import { InterventionHandler, InterventionActions } from '@strands-agents/sdk';
import type { BeforeToolCallEvent } from '@strands-agents/sdk';

// Mapa de qué tools puede usar cada rol
const TOOL_PERMISSIONS: Record<string, string[]> = {
  client: [
    'search_products_by_description', 
    'search_products_by_price',
    'search_policies',
  ],
  agent: [
    'search_products_by_description', 
    'search_products_by_price', 
    'search_policies',
  ],
  admin: ['*'],
};

export class RoleGuardrail extends InterventionHandler {
  readonly name = 'role-guardrail';

    beforeToolCall(event: BeforeToolCallEvent): 
        ReturnType<typeof InterventionActions.proceed> | ReturnType<typeof InterventionActions.deny> {
        const toolName = event.toolUse.name;
        // Obtenemos el rol desde el estado del agente (lo inyectaremos al invocar)
        const userRole = (event.agent.appState.get('userRole') as string) || 'client';
        const allowedTools: string[] = TOOL_PERMISSIONS[userRole] ?? TOOL_PERMISSIONS.client ?? [];

        // Si el rol tiene acceso total, dejamos pasar
        if (allowedTools.includes('*')) {
            return InterventionActions.proceed();
        }

        // Si la tool no está en la lista permitida, denegamos
        if (!allowedTools.includes(toolName)) {
            return InterventionActions.deny(
                `El rol "${userRole}" no tiene permiso para usar la herramienta "${toolName}".`
            );
        }

        return InterventionActions.proceed();
    }
}