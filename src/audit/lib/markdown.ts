import { Lexer, Marked, Tokenizer, type Token, type Tokens } from 'marked';

// CommonMark permits ASCII spaces and tabs after a closing fence. Keep the
// pinned lexer's opening and nesting rules and amend only its closing tail.
const originalFences = Lexer.rules.block.gfm.fences;
const fences = new RegExp(
  originalFences.source.replace(' *(?=\\n|$)', '[ \\t]*(?=\\n|$)'),
  originalFences.flags,
);
const planningMarked = new Marked({ gfm: true, pedantic: false });
planningMarked.use({
  tokenizer: {
    fences(src) {
      const rules = this.rules;
      this.rules = { ...rules, block: { ...rules.block, fences } };
      try {
        return Tokenizer.prototype.fences.call(this, src);
      } finally {
        this.rules = rules;
      }
    },
  },
});

export function advanceLine(line: number, raw: string): number {
  return line + raw.split('\n').length - 1;
}

/** Lex planning Markdown with the shared closing-fence-patched GFM lexer. */
export function lexPlanningMarkdown(content: string): { rawLines: string[]; tokens: Token[] } {
  if (content === '') return { rawLines: [], tokens: [] };
  const rawLines = content.split('\n').map(line => line.replace(/\r$/, ''));
  const lexSource = rawLines.map(line => line.replace(/\r/g, ' ')).join('\n');
  // Finish lexing before returning, so walkers can be interleaved.
  return { rawLines, tokens: planningMarked.lexer(lexSource) };
}

/** Yield planning text with its original, one-based file coordinates. */
export function* planningLines(
  content: string,
  onHeading?: (lineNo: number, heading: Tokens.Heading) => void,
): Generator<readonly [lineNo: number, line: string]> {
  if (content === '') return;

  const { rawLines, tokens } = lexPlanningMarkdown(content);
  let lastYieldedLine = -1;

  function* walk(blocks: Token[], startLine: number, topLevel = false): Generator<readonly [number, string]> {
    let line = startLine;
    for (const token of blocks) {
      switch (token.type) {
        case 'list': {
          let itemLine = line;
          for (const item of (token as Tokens.List).items) {
            // Empty list items still have a source marker. The Future parser
            // uses it to report a bullet with no title as malformed.
            if (item.tokens.length === 0 && itemLine > lastYieldedLine) {
              lastYieldedLine = itemLine;
              yield [itemLine + 1, rawLines[itemLine]!] as const;
            }
            yield* walk(item.tokens, itemLine);
            itemLine = advanceLine(itemLine, item.raw);
          }
          break;
        }
        case 'blockquote':
          yield* walk((token as Tokens.Blockquote).tokens, line);
          break;
        case 'code':
        case 'html':
        case 'space':
          break;
        default: {
          if (topLevel && token.type === 'heading') onHeading?.(line + 1, token as Tokens.Heading);
          // Keep definitions visible to format checks while skipping their continuation text.
          const end = token.type === 'def' ? line : advanceLine(line, token.raw.replace(/\n+$/, ''));
          // For example, a task checkbox and its text share one source line.
          for (let idx = Math.max(line, lastYieldedLine + 1); idx <= end; idx++) {
            lastYieldedLine = idx;
            yield [idx + 1, rawLines[idx]!] as const;
          }
        }
      }
      line = advanceLine(line, token.raw);
    }
  }

  yield* walk(tokens, 0, true);
}
