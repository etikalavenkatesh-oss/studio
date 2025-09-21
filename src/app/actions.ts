'use server';

import { suggestFileReordering, type SuggestFileReorderingInput, type SuggestFileReorderingOutput } from '@/ai/flows/suggest-file-reordering';

export async function getSuggestedOrder(
  fileNames: string[]
): Promise<SuggestFileReorderingOutput> {
  try {
    const input: SuggestFileReorderingInput = { fileNames };
    const suggestion = await suggestFileReordering(input);
    return suggestion;
  } catch (error) {
    console.error('Error getting file reordering suggestion:', error);
    throw new Error('Failed to get suggestion from AI.');
  }
}
