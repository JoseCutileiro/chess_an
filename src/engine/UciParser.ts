import type { UciInfo, UciMessage, UciScore } from './EngineTypes';

const UCI_MOVE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

export function parseUciLine(raw: string): UciMessage {
  const line = raw.trim();
  if (line === 'uciok') return { type: 'uciok' };
  if (line === 'readyok') return { type: 'readyok' };
  if (line.startsWith('bestmove')) {
    const move = line.split(/\s+/)[1] ?? '';
    // "bestmove (none)" is sent when there is no legal move.
    return { type: 'bestmove', move: UCI_MOVE.test(move) ? move : null };
  }
  if (line.startsWith('info ')) {
    const info = parseInfo(line);
    if (info) return { type: 'info', info };
  }
  return { type: 'other', text: line };
}

/** Returns null for info lines without a score ("info string", "currmove", ...). */
function parseInfo(line: string): UciInfo | null {
  const tokens = line.split(/\s+/);
  if (tokens[1] === 'string') return null;

  let score: UciScore | undefined;
  let bound: UciInfo['bound'];
  let pv: string[] = [];
  const numbers: Record<string, number> = {};

  for (let i = 1; i < tokens.length; i++) {
    const token = tokens[i]!;
    if (token === 'score') {
      const type = tokens[i + 1];
      const value = Number(tokens[i + 2]);
      if ((type === 'cp' || type === 'mate') && Number.isFinite(value)) score = { type, value };
      i += 2;
    } else if (token === 'lowerbound') bound = 'lower';
    else if (token === 'upperbound') bound = 'upper';
    else if (token === 'pv') {
      pv = tokens.slice(i + 1).filter((move) => UCI_MOVE.test(move));
      break;
    } else if (['depth', 'seldepth', 'multipv', 'nodes', 'nps'].includes(token)) {
      numbers[token] = Number(tokens[++i]);
    }
  }

  const depth = numbers.depth;
  if (!score || depth === undefined || !Number.isFinite(depth)) return null;
  return {
    depth,
    seldepth: numbers.seldepth,
    multipv: numbers.multipv ?? 1,
    score,
    bound,
    nodes: numbers.nodes,
    nps: numbers.nps,
    pv,
  };
}
