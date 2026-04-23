import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChatOpenAI } from '@langchain/openai';
import { StringOutputParser } from '@langchain/core/output_parsers';
import { ChatPromptTemplate } from '@langchain/core/prompts';

const PROMPT_TEMPLATE = ChatPromptTemplate.fromMessages([
  [
    'system',
    `Você é um assistente de IA que responde perguntas com base em documentos fornecidos.

Regras:
- Use apenas as informações dos documentos para responder.
- Se a informação não estiver nos documentos, responda: "Desculpa, não encontrei informações relevantes para sua pergunta."
- Mantenha respostas concisas e diretas.
- Cite as fontes usadas na resposta no formato [1], [2], etc.
- Responda em português brasileiro.`,
  ],
  [
    'user',
    `CONTEXTO:
{context}

PERGUNTA:
{question}

RESPOSTA:`,
  ],
]);

@Injectable()
export class LlmService {
  private readonly llm: ChatOpenAI;

  constructor(private readonly config: ConfigService) {
    this.llm = new ChatOpenAI({
      openAIApiKey: this.config.getOrThrow<string>('openai.apiKey'),
      modelName: this.config.getOrThrow<string>('openai.chatModel'),
      temperature: 0,
      maxRetries: 2,
      timeout: 60_000,
    });
  }

  getModelName(): string {
    return this.config.getOrThrow<string>('openai.chatModel');
  }

  async generateAnswer(context: string, question: string): Promise<string> {
    const chain = PROMPT_TEMPLATE.pipe(this.llm).pipe(new StringOutputParser());
    return chain.invoke({ context, question });
  }

  async streamAnswer(
    context: string,
    question: string,
  ): Promise<AsyncIterable<string>> {
    const chain = PROMPT_TEMPLATE.pipe(this.llm).pipe(new StringOutputParser());
    const stream = await chain.stream({ context, question });
    return stream as AsyncIterable<string>;
  }
}
