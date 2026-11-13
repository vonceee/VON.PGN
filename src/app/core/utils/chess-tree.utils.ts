import { Chess } from '@von/chess';
import { MoveNode, GlyphId } from '../models/study.model';

/**
 * Calculates absolute ply from a FEN string.
 * Ply starts at 0 for initial position (White to move, Fullmove 1).
 * Ply 1 is White's first move, Ply 2 is Black's first move, etc.
 */
export function getPlyFromFen(fen: string): number {
  if (!fen) return 0;
  const parts = fen.split(' ');
  if (parts.length < 6) return 0;

  const fullmove = parseInt(parts[5], 10) || 1;
  const turn = parts[1];

  // Formula: (fullmove - 1) * 2 + (turn === 'w' ? 0 : 1)
  return (fullmove - 1) * 2 + (turn === 'w' ? 0 : 1);
}

/**
 * Validates and normalizes a MoveNode to ensure all properties are correct types
 */
function normalizeMoveNode(node: any): MoveNode {
  if (!node || typeof node !== 'object') {
    throw new Error('Invalid node: must be an object');
  }

  // Ensure all string properties are actually strings
  const san = String(node.san || '');
  const uci = String(node.uci || '');
  const fen = String(node.fen || '');
  const ply = parseInt(String(node.ply || 0), 10);

  // Validate FEN if it exists
  if (fen && fen.trim()) {
    const fenParts = fen.split(' ');
    if (fenParts.length !== 6) {
      console.warn(`[ChessTreeUtils] Invalid FEN: ${fen}`);
      throw new Error(`Invalid FEN format: "${fen}"`);
    }
  }

  // Recursively normalize variations (2D array)
  let variations: MoveNode[][] = [];
  if (Array.isArray(node.variations)) {
    variations = node.variations
      .map((variation: any) => {
        if (!Array.isArray(variation)) return [];
        return variation
          .map((v: any) => normalizeMoveNode(v))
          .filter((v: any) => v !== null);
      })
      .filter((v: any) => v.length > 0);
  }

  return {
    san,
    uci,
    fen,
    ply,
    variations,
    comments: Array.isArray(node.comments) ? node.comments.map(String) : [],
    preComments: Array.isArray(node.preComments) ? node.preComments.map(String) : [],
    preShapes: Array.isArray(node.preShapes) ? node.preShapes : undefined,
    glyphs: Array.isArray(node.glyphs) ? (node.glyphs.map(Number) as GlyphId[]) : [],
    shapes: Array.isArray(node.shapes) ? node.shapes : undefined,
    eval: node.eval,
    forceVariation: node.forceVariation,
    clk: node.clk ? String(node.clk) : undefined,
    preClk: node.preClk ? String(node.preClk) : undefined,
  };
}

/**
 * Updates a specific node in the tree with new properties.
 * Searches by FEN and Ply.
 */
export function updateNodeInTree(
  nodes: MoveNode[],
  fen: string,
  ply: number,
  updates: Partial<MoveNode>,
): MoveNode[] {
  return nodes.map((node) => {
    if (node.fen === fen && node.ply === ply) {
      return { ...node, ...updates };
    }

    if (node.variations && node.variations.length > 0) {
      const updatedVariations = node.variations.map((v) =>
        updateNodeInTree(v, fen, ply, updates),
      );
      return { ...node, variations: updatedVariations };
    }

    return node;
  });
}

/**
 * Sanitizes a PGN string to make it more compatible with the chess.js parser.
 * - Merges adjacent comment blocks (e.g. "} {" -> " ").
 * - Normalizes whitespace and newlines.
 * - Ensures a blank line between tags and moves.
 */
function preprocessPgn(pgn: string): string {
  if (!pgn) return '';

  // 1. Normalize line endings and trim
  let cleaned = pgn.replace(/\r\n/g, '\n').trim();

  // 2. Fix adjacent comment blocks: "} {" -> " "
  // Also handles cases with whitespace between them: "}   {"
  cleaned = cleaned.replace(/\}\s*\{/g, ' ');

  // 3. Fix missing spaces after move numbers: "1.d4" -> "1. d4", "1...Nf6" -> "1... Nf6"
  // This helps the tokenizer separate move numbers from actual SAN moves.
  cleaned = cleaned.replace(/(\d+\.{1,3})([^\s\.])/g, '$1 $2');

  // 4. Ensure a blank line between the last tag and the first move/comment
  // PGN tags end with ] and the body starts with either { or a move like 1.
  if (cleaned.includes(']')) {
    const lastTagIndex = cleaned.lastIndexOf(']');
    const afterTags = cleaned.substring(lastTagIndex + 1);
    // If there's no blank line between tags and moves, add one
    if (afterTags.trim() && !afterTags.startsWith('\n\n')) {
      cleaned = cleaned.substring(0, lastTagIndex + 1) + '\n\n' + afterTags.trim();
    }
  }

  return cleaned;
}

/**
 * Converts a list of moves (either as a flat string array or a nested MoveNode tree)
 * into a standard MoveNode[] tree structure.
 */
export function buildTreeFromMoves(moves: any, initialFen?: string): MoveNode[] {
  if (!moves) return [];

  let processedMoves = moves;

  // Handle JSON string if coming from a raw database field
  if (typeof moves === 'string' && moves !== '') {
    try {
      processedMoves = JSON.parse(moves);
    } catch (e) {
      console.error('[ChessTreeUtils] Failed to parse moves JSON:', moves);
      return [];
    }
  }

  // 1. Check for PGN object format (highest priority for imported studies)
  if (
    typeof processedMoves === 'object' &&
    processedMoves !== null &&
    'pgn' in processedMoves
  ) {
    const pgnString = preprocessPgn(processedMoves.pgn as string);
    try {
      const pgnBody = pgnString.replace(/^\[.*\]\r?\n?/gm, '').trim();
      const tokens = tokenizePgn(pgnBody);
      return parsePgnToNodes(tokens, initialFen || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    } catch (e) {
      console.error('[ChessTreeUtils] Failed to parse PGN string:', e);
      return [];
    }
  }

  if (!processedMoves || (Array.isArray(processedMoves) && processedMoves.length === 0)) {
    return [];
  }

  // 2. If the first element is already a MoveNode object, normalize and return it
  if (
    Array.isArray(processedMoves) &&
    processedMoves.length > 0 &&
    typeof processedMoves[0] === 'object' &&
    processedMoves[0] !== null &&
    'san' in processedMoves[0]
  ) {
    try {
      return processedMoves.map((node: any) => normalizeMoveNode(node));
    } catch (e) {
      console.error('[ChessTreeUtils] Failed to normalize MoveNode array:', e);
      return [];
    }
  }

  // 3. Convert legacy flat string lists (PGN slices) to the modern tree structure
  const rootNodes: MoveNode[] = [];
  const chess = new Chess(initialFen);
  const startPly = getPlyFromFen(initialFen || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');

  try {
    processedMoves.forEach((san: string, index: number) => {
      try {
        const m = chess.move(san);
        if (m) {
          rootNodes.push({
            san: m.san,
            uci: m.from + m.to,
            fen: chess.fen(),
            ply: startPly + index + 1,
            variations: [],
            comments: [],
          });
        }
      } catch (e) {
        console.warn(`[ChessTreeUtils] Failed to parse move "${san}" at index ${index}:`, e);
      }
    });
  } catch (e) {
    console.error('[ChessTreeUtils] Error processing moves:', e);
    return [];
  }

  return rootNodes;
}
/**
 * Tokenizes a PGN string into moves, comments, brackets, and NAGs.
 */
export function tokenizePgn(pgn: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  while (i < pgn.length) {
    const char = pgn[i];
    if (char === '{') {
      let end = pgn.indexOf('}', i);
      if (end === -1) end = pgn.length;
      tokens.push(pgn.substring(i, end + 1));
      i = end + 1;
    } else if (char === '(' || char === ')') {
      tokens.push(char);
      i++;
    } else if (/\s/.test(char)) {
      i++;
    } else {
      let end = i;
      while (end < pgn.length && !/\s|\(|\)|\{|\}/.test(pgn[end])) {
        end++;
      }
      tokens.push(pgn.substring(i, end));
      i = end;
    }
  }
  return tokens;
}

/**
 * Recursively parses PGN tokens into a MoveNode tree.
 */
export function parsePgnToNodes(tokens: string[], initialFen: string): MoveNode[] {
  const nodes: MoveNode[] = [];
  const chess = new Chess(initialFen);
  let lastNode: MoveNode | null = null;
  let preComment: string | null = null;
  let preClk: string | null = null;
  let preShapes: any[] = [];
  let i = 0;

  while (i < tokens.length) {
    const token = tokens[i++];

    if (token.startsWith('{')) {
      const rawComment = token.slice(1, -1).trim();
      let clk: string | undefined;
      const clkMatch = rawComment.match(/\[?%clk\s+([^\]\}]+)\]?/i);
      if (clkMatch) {
        clk = clkMatch[1].trim();
      }

      const comment = rawComment
        .replace(/\[?%[^\]\}]*\]?/gi, '')
        .replace(/\s+/g, ' ')
        .trim();

      if (lastNode) {
        if (clk) {
          lastNode.clk = clk;
        }
        if (comment) {
          if (!lastNode.comments) lastNode.comments = [];
          lastNode.comments.push(comment);
        }
        const shapes = parseShapesFromComment(rawComment);
        if (shapes.length > 0) {
          lastNode.shapes = [...(lastNode.shapes || []), ...shapes];
        }
      } else {
        if (clk) {
          preClk = clk;
        }
        if (comment) {
          preComment = comment;
        }
        const shapes = parseShapesFromComment(rawComment);
        if (shapes.length > 0) {
          preShapes = [...preShapes, ...shapes];
        }
      }
    } else if (token === '(') {
      let depth = 1;
      const subStart = i;
      while (i < tokens.length) {
        const sub = tokens[i++];
        if (sub === '(') depth++;
        if (sub === ')') depth--;
        if (depth === 0) break;
      }
      const subTokens = tokens.slice(subStart, depth === 0 ? i - 1 : i);
      
      // Variation branches from the position BEFORE the current lastNode
      const parentFen = nodes.length > 1 ? nodes[nodes.length - 2].fen : initialFen;
      const variation = parsePgnToNodes(subTokens, parentFen);
      if (variation.length > 0 && lastNode) {
        if (!lastNode.variations) lastNode.variations = [];
        lastNode.variations.push(variation);
      }
    } else if (token === ')' || /^[0-9]+\.*$/.test(token) || /^(1-0|0-1|1\/2-1\/2|\*)$/.test(token)) {
      continue;
    } else if (token.startsWith('$')) {
      if (lastNode) {
        const nag = parseInt(token.slice(1), 10);
        if (!isNaN(nag)) {
          if (!lastNode.glyphs) lastNode.glyphs = [];
          lastNode.glyphs.push(nag as GlyphId);
        }
      }
    } else {
      // Handle positional symbols that might be independent tokens (e.g., 1. e4 e5 +- )
      const symbolNagMap: Record<string, number> = {
        '=': 10, '∞': 13, '⩲': 14, '⩱': 15, '±': 16, '∓': 17, '+-': 18, '-+': 19,
        '□': 7, '⊙': 22, 'N': 146
      };

      if (symbolNagMap[token]) {
        if (lastNode) {
          if (!lastNode.glyphs) lastNode.glyphs = [];
          if (!lastNode.glyphs.includes(symbolNagMap[token])) {
            lastNode.glyphs.push(symbolNagMap[token] as GlyphId);
          }
        }
        continue;
      }

      // Strip glyphs from SAN if present (e.g. Nf6!, e4??, d4+-)
      const glyphMatch = token.match(/([!?]+|\+\-|\-\+|\±|\∓|\=|\∞)$/);
      const cleanSan = token.replace(/([!?]+|\+\-|\-\+|\±|\∓|\=|\∞)$/, '');
      
      try {
        const move = chess.move(cleanSan);
        if (move) {
          const node: MoveNode = {
            san: move.san,
            uci: move.from + move.to,
            fen: chess.fen(),
            ply: getPlyFromFen(chess.fen()),
            variations: [],
            comments: [],
            preComments: preComment ? [preComment] : [],
            glyphs: []
          };
          if (preClk) {
            node.preClk = preClk;
            node.clk = preClk;
            preClk = null;
          }
          if (preShapes.length > 0) {
            node.preShapes = preShapes;
            preShapes = [];
          }

          if (glyphMatch) {
            const sym = glyphMatch[0];
            const nagMap: Record<string, number> = { 
              '!': 1, '?': 2, '!!': 3, '??': 4, '!?': 5, '?!': 6,
              '=': 10, '∞': 13, '⩲': 14, '⩱': 15, '±': 16, '∓': 17, '+-': 18, '-+': 19
            };
            if (nagMap[sym]) node.glyphs!.push(nagMap[sym] as GlyphId);
          }

          nodes.push(node);
          lastNode = node;
          preComment = null;
        }
      } catch (e) {
        // Not a valid move, ignore
      }
    }
  }
  return nodes;
}

/**
 * Determine current navigation context (current node, next moves, and parent)
 * within a MoveNode tree for a specific FEN.
 */
export function findNodeContext(
  nodes: MoveNode[],
  fen: string,
  parent: MoveNode | null = null,
): { current: MoveNode | null; next: MoveNode[]; parent: MoveNode | null } {
  if (!fen || !nodes) return { current: null, next: [], parent: null };

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (node.fen === fen) {
      let next: MoveNode[] = [];
      if (i + 1 < nodes.length) {
        const nextNode = nodes[i + 1];
        next = [nextNode, ...(nextNode.variations?.map((v) => v[0]) || [])];
      }
      return { current: node, next, parent: i > 0 ? nodes[i - 1] : parent };
    }

    if (node.variations) {
      for (const variation of node.variations) {
        const res = findNodeContext(variation, fen, node);
        if (res.current) return res;
      }
    }
  }
  return { current: null, next: [], parent: null };
}

export function findNodeRecursive(nodes: MoveNode[], fen: string): MoveNode | null {
  for (const node of nodes) {
    if (node.fen === fen) return node;
    if (node.variations) {
      for (const variation of node.variations) {
        const found = findNodeRecursive(variation, fen);
        if (found) return found;
      }
    }
  }
  return null;
}

export function insertNodeDeep(nodes: MoveNode[], parentPly: number, parentFen: string, newNode: MoveNode): MoveNode[] {
  const result: MoveNode[] = nodes.map(node => ({ ...node, variations: node.variations ? node.variations.map(v => [...v]) : [] }));
  for (let i = 0; i < result.length; i++) {
    const node = result[i];
    if (node.ply === parentPly && node.fen === parentFen) {
      if (i === result.length - 1) result.push(newNode);
      else {
        const nextNode = result[i + 1];
        if (nextNode.san !== newNode.san) {
          if (!nextNode.variations) nextNode.variations = [];
          if (!nextNode.variations.find(v => v.length > 0 && v[0].san === newNode.san)) nextNode.variations.push([newNode]);
        }
      }
      return result;
    }
    if (node.variations) {
      for (let j = 0; j < node.variations.length; j++) {
        const updated = insertNodeDeep(node.variations[j], parentPly, parentFen, newNode);
        if (updated.length > 0) { node.variations[j] = updated; return result; }
      }
    }
  }
  return [];
}

export function deleteFromHereRecursive(nodes: MoveNode[], target: MoveNode): MoveNode[] {
  const index = nodes.findIndex(n => n.fen === target.fen && n.ply === target.ply);
  if (index !== -1) return nodes.slice(0, index);
  return nodes.map(node => {
    if (!node.variations?.length) return node;
    const updatedVariations = node.variations.map(v => deleteFromHereRecursive(v, target)).filter(v => v.length > 0);
    return (updatedVariations.length !== node.variations.length || updatedVariations.some((v, i) => v !== node.variations![i])) ? { ...node, variations: updatedVariations } : node;
  });
}

export function findVariationBranch(
  nodes: MoveNode[],
  targetFen: string,
  targetPly: number
): { parentList: MoveNode[]; variationIndex: number; branchIndex: number } | null {
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (node.variations) {
      for (let j = 0; j < node.variations.length; j++) {
        const variation = node.variations[j];
        const foundIdx = variation.findIndex(n => n.fen === targetFen && n.ply === targetPly);
        if (foundIdx !== -1) {
          return { parentList: nodes, variationIndex: i, branchIndex: j };
        }
        const res = findVariationBranch(variation, targetFen, targetPly);
        if (res) return res;
      }
    }
  }
  return null;
}

function parseShapesFromComment(comment: string): any[] {
  const shapes: any[] = [];
  const cslMatch = comment.match(/\[%csl\s+([^\]]+)\]/);
  if (cslMatch) {
    const items = cslMatch[1].split(',');
    for (let item of items) {
      item = item.trim();
      if (item.length >= 3) {
        const colorCode = item.charAt(0);
        const square = item.substring(1, 3);
        shapes.push({ orig: square, brush: getBrushColor(colorCode) });
      }
    }
  }
  const calMatch = comment.match(/\[%cal\s+([^\]]+)\]/);
  if (calMatch) {
    const items = calMatch[1].split(',');
    for (let item of items) {
      item = item.trim();
      if (item.length >= 5) {
        const colorCode = item.charAt(0);
        const orig = item.substring(1, 3);
        const dest = item.substring(3, 5);
        shapes.push({ orig, dest, brush: getBrushColor(colorCode) });
      }
    }
  }
  return shapes;
}

function getBrushColor(code: string): string {
  switch (code.toUpperCase()) {
    case 'G': return 'green';
    case 'R': return 'red';
    case 'Y': return 'yellow';
    case 'B': return 'blue';
    default: return 'green';
  }
}

/**
 * Serializes an array of Chessground shapes into standard PGN [%csl] and [%cal] comment annotations.
 * Example: [{ orig: 'e4', brush: 'green' }, { orig: 'e2', dest: 'e4', brush: 'yellow' }] -> "[%csl Ge4] [%cal Ye2e4]"
 */
export function serializeShapesToComment(shapes: any[]): string {
  if (!shapes || !Array.isArray(shapes) || shapes.length === 0) return '';
  const csl: string[] = [];
  const cal: string[] = [];

  for (const s of shapes) {
    if (!s || !s.orig) continue;
    const colorChar = getBrushCode(s.brush);
    if (s.dest && s.dest !== s.orig) {
      cal.push(`${colorChar}${s.orig}${s.dest}`);
    } else {
      csl.push(`${colorChar}${s.orig}`);
    }
  }

  const parts: string[] = [];
  if (csl.length > 0) parts.push(`[%csl ${csl.join(',')}]`);
  if (cal.length > 0) parts.push(`[%cal ${cal.join(',')}]`);
  return parts.join(' ');
}

function getBrushCode(brush: string): string {
  switch (brush?.toLowerCase()) {
    case 'green': return 'G';
    case 'red': return 'R';
    case 'yellow': return 'Y';
    case 'blue': return 'B';
    default: return 'G';
  }
}

export function findPathToFen(
  nodes: MoveNode[],
  targetFen: string,
  currentPath: MoveNode[] = []
): MoveNode[] | null {
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const path = [...currentPath, node];
    if (node.fen === targetFen) {
      return path;
    }
    
    if (node.variations) {
      for (const variation of node.variations) {
        const varPath = findPathToFen(variation, targetFen, currentPath);
        if (varPath) return varPath;
      }
    }
    
    currentPath = [...currentPath, node];
  }
  return null;
}

export interface ParsedPgnGame {
  headers: Record<string, string>;
  name: string;
  initialFen: string;
  orientation: 'white' | 'black';
  moves: string[];
  nodes: MoveNode[];
  rawPgn: string;
}

/**
 * Robustly splits and parses a PGN string containing one or multiple games into structured games.
 */
export function parsePgnGames(pgnText: string): ParsedPgnGame[] {
  if (!pgnText || !pgnText.trim()) return [];
  const text = pgnText.replace(/\r\n/g, '\n').trim();

  // Split multi-game PGN by [Event tag
  let rawChunks = text.split(/\n\s*(?=\[Event\s+)/i);
  if (rawChunks.length <= 1) {
    // Fallback: check if multiple [White tags exist
    const whiteChunks = text.split(/\n\s*(?=\[White\s+)/i);
    if (whiteChunks.length > 1) {
      rawChunks = whiteChunks;
    }
  }

  const results: ParsedPgnGame[] = [];
  let carryOverHeaders: Record<string, string> = {};

  rawChunks.forEach((chunk, index) => {
    const trimmed = chunk.trim();
    if (!trimmed) return;

    // Parse headers and movetext
    const lines = trimmed.split('\n');
    const headers: Record<string, string> = { ...carryOverHeaders };
    const movetextLines: string[] = [];
    let readingHeaders = true;

    for (const line of lines) {
      const lineTrim = line.trim();
      if (readingHeaders) {
        const match = lineTrim.match(/^\s*\[([A-Za-z0-9_]+)\s+"([^"]*)"\]\s*$/);
        if (match) {
          headers[match[1]] = match[2];
          continue;
        } else if (lineTrim === '') {
          readingHeaders = false;
          continue;
        } else {
          readingHeaders = false;
        }
      }
      movetextLines.push(line);
    }

    const movetext = movetextLines.join(' ').trim();
    const cleanMovetext = movetext.replace(/(?:1-0|0-1|1\/2-1\/2|\*)\s*$/, '').trim();
    const hasCustomFen = headers['FEN'] && headers['FEN'] !== 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

    // If chunk has no moves and no custom FEN, and there are more chunks following:
    // it's an orphaned/duplicate header block! Carry over headers to the next game.
    if (!cleanMovetext && !hasCustomFen && index < rawChunks.length - 1) {
      carryOverHeaders = { ...headers };
      return;
    }

    carryOverHeaders = {};

    const initialFen = headers['FEN'] || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const orientation: 'white' | 'black' = headers['Black'] && !headers['White'] ? 'black' : 'white';

    let name = '';
    if (headers['White'] && headers['Black']) {
      name = `${headers['White']} vs ${headers['Black']}`;
    } else if (headers['ChapterName'] && !headers['ChapterName'].match(/^(Chapter|Game)\s+\d+$/i)) {
      name = headers['ChapterName'];
    } else if (headers['Event'] && headers['Event'] !== '?' && !headers['Event'].toLowerCase().includes('untitled')) {
      name = headers['Event'];
    } else if (headers['ChapterName']) {
      name = headers['ChapterName'];
    } else if (headers['White']) {
      name = headers['White'];
    } else {
      name = `Game ${results.length + 1}`;
    }

    const nodes = movetext ? parsePgnToNodes(tokenizePgn(movetext), initialFen) : [];
    const moves = nodes.map((n) => n.san);

    results.push({
      headers,
      name,
      initialFen,
      orientation,
      moves,
      nodes,
      rawPgn: trimmed,
    });
  });

  return results;
}
