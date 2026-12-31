import { Chess, DEFAULT_POSITION, validateFen } from 'chess.js';
import { hashString } from '../utils/hash';
import { extractPlies, type Ply } from './PositionExtractor';

export type PgnHeaders = Record<string, string>;
export type GameResult = '1-0' | '0-1' | '1/2-1/2' | '*';

/** One game cut out of a PGN file, not yet validated. Cheap enough for huge files. */
export interface RawGame {
  headers: PgnHeaders;
  moveText: string;
  pgn: string;
}

export interface ParsedGame {
  id: string;
  headers: PgnHeaders;
  result: GameResult;
  startFen: string;
  plies: Ply[];
  /** Comment placed before the first move. */
  startComment?: string;
  hasVariations: boolean;
  /** How the final position ended the game on the board, if it did. */
  ending: 'checkmate' | 'stalemate' | 'insufficient material' | 'threefold repetition' | 'fifty-move rule' | null;
  pgn: string;
}

export class PgnError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PgnError';
  }
}

const TAG_LINE = /^\[\s*([A-Za-z0-9_]+)\s+"((?:\\.|[^"\\])*)"\s*\]/;
const RESULT_TOKEN = /^(1-0|0-1|1\/2-1\/2|\*)(?=[\s{;(]|$)/;

/**
 * Splits a PGN file into games. A new game starts at a tag section that follows
 * moves, or at any move that follows a result. Comments and variations are
 * skipped, so tags, results and brackets inside them do not confuse the split.
 */
export function splitPgn(input: string): RawGame[] {
  const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const games: RawGame[] = [];
  let headers: PgnHeaders = {};
  let moveText = '';
  let gameStart = 0;
  let finished = false;
  let depth = 0;

  const flush = (end: number) => {
    if (Object.keys(headers).length > 0 || moveText.trim()) {
      games.push({ headers, moveText: moveText.trim(), pgn: text.slice(gameStart, end).trim() });
    }
    headers = {};
    moveText = '';
    gameStart = end;
    finished = false;
    depth = 0;
  };

  let i = 0;
  while (i < text.length) {
    const char = text[i]!;
    const lineStart = i === 0 || text[i - 1] === '\n';

    if (lineStart && char === '%') {
      i = endOfLine(text, i);
      continue;
    }
    if (char === '[') {
      const tag = TAG_LINE.exec(text.slice(i, endOfLine(text, i)));
      if (tag) {
        if (moveText.trim()) flush(i);
        headers[tag[1]!] = tag[2]!.replace(/\\(.)/g, '$1').trim();
        i += tag[0].length;
        continue;
      }
    }
    if (char === '{' || char === ';') {
      const close = char === '{' ? text.indexOf('}', i) : endOfLine(text, i) - 1;
      if (close === -1) throw new PgnError('A comment is opened with "{" but never closed.');
      // Kept in brace form so that joining lines cannot swallow moves.
      const body = text.slice(i + 1, char === '{' ? close : close + 1);
      moveText += ` {${body.replace(/[{}]/g, ' ')}} `;
      i = close + 1;
      continue;
    }
    if (depth === 0 && !/\s/.test(char)) {
      if (finished) flush(i);
      const previous = text[i - 1];
      const atTokenStart = previous === undefined || /[\s.})\]]/.test(previous);
      const result = atTokenStart ? RESULT_TOKEN.exec(text.slice(i, i + 8)) : null;
      if (result) {
        moveText += ` ${result[1]} `;
        finished = true;
        i += result[1]!.length;
        continue;
      }
    }
    if (char === '(') depth++;
    if (char === ')') depth = Math.max(0, depth - 1);
    moveText += char;
    i++;
  }
  flush(text.length);
  return games;
}

function endOfLine(text: string, from: number): number {
  const index = text.indexOf('\n', from);
  return index === -1 ? text.length : index;
}

/** Fully validates one game. Throws PgnError with a message meant for the user. */
export function parseGame(raw: RawGame): ParsedGame {
  const { headers } = raw;
  const variant = headers.Variant?.toLowerCase();
  if (variant && !['standard', 'chess', 'from position'].includes(variant)) {
    throw new PgnError(`"${headers.Variant}" games are not supported, only standard chess.`);
  }

  const startFen = headers.FEN ? validateStartFen(headers.FEN) : DEFAULT_POSITION;
  const mainLine = stripVariations(raw.moveText);
  const movesOnly = mainLine.replace(/\{[^}]*\}/g, ' ');
  if (/(^|[\s.])(--|Z0)(?=\s|$)/.test(movesOnly)) {
    throw new PgnError('This game contains null moves ("--"), which cannot be analysed.');
  }

  const chess = new Chess();
  // Tags are parsed above; chess.js only gets what it needs to replay the moves.
  const setup = headers.FEN ? `[SetUp "1"]\n[FEN "${startFen}"]\n\n` : '';
  const cleaned = mainLine.replace(/\{[^}]*\}|\s*e\.p\./g, (match) => (match.startsWith('{') ? match : ''));
  try {
    chess.loadPgn(setup + cleaned);
  } catch (error) {
    throw new PgnError(describeParseError(error));
  }

  const { plies, startComment } = extractPlies(chess, startFen);
  if (plies.length === 0) throw new PgnError('No chess moves were found in this PGN.');

  const token = /(1-0|0-1|1\/2-1\/2|\*)\s*$/.exec(movesOnly.trim())?.[1];
  const declared = [headers.Result, token].find((r) => r && /^(1-0|0-1|1\/2-1\/2)$/.test(r));

  return {
    id: hashString(raw.pgn),
    headers,
    result: (declared as GameResult | undefined) ?? '*',
    startFen,
    plies,
    startComment,
    hasVariations: mainLine !== raw.moveText,
    ending: chess.isCheckmate()
      ? 'checkmate'
      : chess.isStalemate()
        ? 'stalemate'
        : chess.isInsufficientMaterial()
          ? 'insufficient material'
          : chess.isThreefoldRepetition()
            ? 'threefold repetition'
            : chess.isDrawByFiftyMoves()
              ? 'fifty-move rule'
              : null,
    pgn: raw.pgn,
  };
}

/** Only the main line is analysed. The variations stay available in the original PGN. */
function stripVariations(moveText: string): string {
  let depth = 0;
  let result = '';
  // Comments are matched whole, so brackets inside them do not count.
  for (const [part] of moveText.matchAll(/\{[^}]*\}|[()]|[^{}()]+/g)) {
    if (part === '(') depth++;
    else if (part === ')') depth--;
    else if (depth === 0) result += part;
    if (depth < 0) break;
  }
  if (depth !== 0) throw new PgnError('A variation has an opening or closing bracket missing.');
  return result;
}

/** Convenience for text that should contain at least one game. */
export function splitPgnOrThrow(text: string): RawGame[] {
  if (!text.trim()) throw new PgnError('Paste a PGN or choose a .pgn file first.');
  const games = splitPgn(text);
  if (games.length === 0) throw new PgnError('No chess game was found in this text.');
  return games;
}

function validateStartFen(fen: string): string {
  const check = validateFen(fen);
  if (!check.ok) throw new PgnError(`The starting position is not valid: ${check.error}.`);
  const [board = '', turn] = fen.split(' ');
  // Positions chess.js accepts but an engine cannot handle safely.
  if (board.replace(/[^A-Z]/g, '').length > 16 || board.replace(/[^a-z]/g, '').length > 16) {
    throw new PgnError('The starting position is not valid: a side has more than 16 pieces.');
  }
  const chess = new Chess(fen);
  const waiting = turn === 'w' ? 'b' : 'w';
  const king = chess.findPiece({ type: 'k', color: waiting })[0];
  if (king && chess.isAttacked(king, waiting === 'w' ? 'b' : 'w')) {
    throw new PgnError('The starting position is not valid: the side that just moved is in check.');
  }
  return chess.fen();
}

function describeParseError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const illegal = /Invalid move in PGN: (.+)/.exec(message)?.[1];
  if (illegal) return `"${illegal}" is not a legal move in this game. Check the PGN around that move.`;
  return 'This text is not valid PGN. Check for typing errors or missing brackets.';
}
