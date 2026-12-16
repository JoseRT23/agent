const OLLAMA_URL = 'http://localhost:11434/v1/embeddings';
const MODEL = 'qwen3-embedding:8b';
const DIMENSIONS = 1024;

export const generateEmbedding = async (text: string): Promise<number[]> => {
  const response = await fetch(OLLAMA_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      input: text,
      dimensions: DIMENSIONS, // Truncamiento Matryoshka
    }),
  });
  
  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Ollama embedding failed: ${response.status} - ${error}`);
  }
  
  const data = await response.json();
  const embedding = data.data[0].embedding;

  // Verificación crítica: la longitud debe coincidir con tu columna vector(N)
  if (embedding.length !== DIMENSIONS) {
    throw new Error(
      `Dimensión inesperada: ${embedding.length}. Se esperaban ${DIMENSIONS}. ` +
      `Revisa que Ollama esté aplicando el truncamiento Matryoshka.`
    );
  }

  return embedding;
}