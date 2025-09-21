// src/ai/flows/suggest-file-reordering.ts
'use server';

/**
 * @fileOverview Analyzes filenames to suggest an optimal merging order.
 *
 * - suggestFileReordering - A function that suggests the order for merging files based on their names.
 * - SuggestFileReorderingInput - The input type for the suggestFileReordering function.
 * - SuggestFileReorderingOutput - The return type for the suggestFileReordering function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const SuggestFileReorderingInputSchema = z.object({
  fileNames: z.array(z.string()).describe('An array of filenames to analyze for merging order.'),
});
export type SuggestFileReorderingInput = z.infer<typeof SuggestFileReorderingInputSchema>;

const SuggestFileReorderingOutputSchema = z.object({
  orderedFileNames: z
    .array(z.string())
    .describe('An array of filenames in the suggested merging order.'),
  reasoning: z
    .string()
    .describe('The AI reasoning behind the suggested file reordering.'),
});
export type SuggestFileReorderingOutput = z.infer<typeof SuggestFileReorderingOutputSchema>;

export async function suggestFileReordering(input: SuggestFileReorderingInput): Promise<SuggestFileReorderingOutput> {
  return suggestFileReorderingFlow(input);
}

const suggestFileReorderingPrompt = ai.definePrompt({
  name: 'suggestFileReorderingPrompt',
  input: {schema: SuggestFileReorderingInputSchema},
  output: {schema: SuggestFileReorderingOutputSchema},
  prompt: `You are an AI assistant that suggests the optimal order for merging files based on their filenames.

  Analyze the following filenames and determine if there's a logical order for merging them (e.g., based on numbering or sequencing cues).
  If a logical order is detected, provide the ordered list of filenames and explain the reasoning behind the suggested order. If there's no clear order, return the original order and indicate that no specific order was detected.

  Filenames:
  {{#each fileNames}}{{@index}}: {{{this}}}
  {{/each}}`,
});

const suggestFileReorderingFlow = ai.defineFlow(
  {
    name: 'suggestFileReorderingFlow',
    inputSchema: SuggestFileReorderingInputSchema,
    outputSchema: SuggestFileReorderingOutputSchema,
  },
  async input => {
    const {output} = await suggestFileReorderingPrompt(input);
    return output!;
  }
);
