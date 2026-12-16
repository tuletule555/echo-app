import type { NodeVariant, StoryNode, VariantSource } from '@/types/models';

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function getActiveVariant(node: StoryNode): NodeVariant {
  return node.variants[node.activeVariantIdx] ?? node.variants[0];
}

/**
 * Resolve the active linear story path from a chapter's rootNodeId by following
 * `activeChildId` pointers (falling back to the earliest child if pointer is unset).
 */
export function getActivePath(nodes: StoryNode[], rootNodeId: string | null): StoryNode[] {
  if (!nodes.length) return [];

  const byId = new Map<string, StoryNode>();
  const childrenByParent = new Map<string | null, StoryNode[]>();

  for (const n of nodes) {
    byId.set(n.id, n);
    const list = childrenByParent.get(n.parentId) ?? [];
    list.push(n);
    childrenByParent.set(n.parentId, list);
  }

  for (const list of childrenByParent.values()) {
    list.sort((a, b) => a.createdAt - b.createdAt);
  }

  let current: StoryNode | undefined =
    (rootNodeId ? byId.get(rootNodeId) : undefined) ??
    (childrenByParent.get(null) ?? [])[0];

  const path: StoryNode[] = [];
  const visited = new Set<string>();

  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    path.push(current);

    const children: StoryNode[] = childrenByParent.get(current.id) ?? [];
    if (!children.length) break;

    const next: StoryNode | undefined =
      (current.activeChildId ? byId.get(current.activeChildId) : undefined) ??
      children[0];
    if (!next || next.parentId !== current.id) {
      current = children[0];
    } else {
      current = next;
    }
  }

  return path;
}

/**
 * Return sibling StoryNodes sharing the exact same parentId (timeline branches).
 */
export function getSiblingBranches(nodes: StoryNode[], node: StoryNode): StoryNode[] {
  return nodes
    .filter((n) => n.parentId === node.parentId)
    .sort((a, b) => a.createdAt - b.createdAt);
}

/**
 * Return combined branching info for rendering the restrained `1/N` branch pill
 * on any paragraph in the reader.
 */
export interface NodeBranchMeta {
  variantCount: number;
  activeVariantIdx: number;
  siblingCount: number;
  activeSiblingIdx: number;
  siblingIds: string[];
  hasAnyBranch: boolean;
}

export function getNodeBranchMeta(nodes: StoryNode[], node: StoryNode): NodeBranchMeta {
  const siblings = getSiblingBranches(nodes, node);
  const activeSiblingIdx = Math.max(
    0,
    siblings.findIndex((s) => s.id === node.id)
  );
  return {
    variantCount: node.variants.length,
    activeVariantIdx: node.activeVariantIdx,
    siblingCount: siblings.length,
    activeSiblingIdx,
    siblingIds: siblings.map((s) => s.id),
    hasAnyBranch: node.variants.length > 1 || siblings.length > 1,
  };
}

export interface StoryTurnGroup {
  key: string;
  turnId?: string;
  nodes: StoryNode[];
  firstNode: StoryNode;
  lastNode: StoryNode;
  source: VariantSource;
}

/**
 * Group contiguous active-path StoryNodes sharing the same `turnId` so Reader
 * and Tavern can subtly separate different generation turns and attach
 * per-turn actions (Rewrite / Advance / Rewind here).
 */
export function groupPathByTurn(activePath: StoryNode[]): StoryTurnGroup[] {
  const groups: StoryTurnGroup[] = [];
  for (const node of activePath) {
    const v = getActiveVariant(node);
    const prev = groups[groups.length - 1];
    if (
      prev &&
      node.turnId &&
      prev.turnId === node.turnId &&
      prev.source === v.source
    ) {
      prev.nodes.push(node);
      prev.lastNode = node;
    } else {
      groups.push({
        key: node.turnId ? `${node.turnId}:${node.id}` : node.id,
        turnId: node.turnId,
        nodes: [node],
        firstNode: node,
        lastNode: node,
        source: v.source,
      });
    }
  }
  return groups;
}

export function createNode(params: {
  bookId: string;
  chapterId: string;
  turnId?: string;
  parentId: string | null;
  text: string;
  speaker?: string | null;
  charId?: string | null;
  mood?: string;
  rawThinking?: string;
  source?: VariantSource;
}): StoryNode {
  const now = Date.now();
  const variant: NodeVariant = {
    id: makeId('var'),
    text: params.text,
    speaker: params.speaker ?? null,
    charId: params.charId ?? null,
    mood: params.mood,
    rawThinking: params.rawThinking,
    source: params.source ?? 'ai',
    createdAt: now,
  };
  return {
    id: makeId('node'),
    bookId: params.bookId,
    chapterId: params.chapterId,
    turnId: params.turnId,
    parentId: params.parentId,
    activeChildId: null,
    variants: [variant],
    activeVariantIdx: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export function addVariantToNode(
  node: StoryNode,
  variantInput: {
    text: string;
    speaker?: string | null;
    charId?: string | null;
    mood?: string;
    rawThinking?: string;
    source?: VariantSource;
  }
): StoryNode {
  const now = Date.now();
  const nextVariant: NodeVariant = {
    id: makeId('var'),
    text: variantInput.text,
    speaker: variantInput.speaker ?? null,
    charId: variantInput.charId ?? null,
    mood: variantInput.mood,
    rawThinking: variantInput.rawThinking,
    source: variantInput.source ?? 'ai',
    createdAt: now,
  };
  const variants = [...node.variants, nextVariant];
  return {
    ...node,
    variants,
    activeVariantIdx: variants.length - 1,
    updatedAt: now,
  };
}

export function countBranchesInNodes(nodes: StoryNode[]): number {
  if (!nodes.length) return 1;
  let extra = 0;
  const childrenCountByParent = new Map<string, number>();

  for (const n of nodes) {
    if (n.variants.length > 1) {
      extra += n.variants.length - 1;
    }
    const key = n.parentId ?? '__ROOT__';
    childrenCountByParent.set(key, (childrenCountByParent.get(key) ?? 0) + 1);
  }
  for (const cnt of childrenCountByParent.values()) {
    if (cnt > 1) extra += cnt - 1;
  }
  return 1 + extra;
}

export function countWordsInText(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const cjk = (trimmed.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g) || []).length;
  const latinWords = (trimmed.replace(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g, ' ').match(/[A-Za-z0-9_'-]+/g) || []).length;
  return cjk + latinWords;
}

export function countNodesWords(path: StoryNode[]): number {
  return path.reduce((sum, n) => sum + countWordsInText(getActiveVariant(n)?.text ?? ''), 0);
}

export function formatWordCount(count: number): string {
  if (count >= 10000) {
    return `${(count / 10000).toFixed(1)}万字`;
  }
  return `${count.toLocaleString('zh-CN')}字`;
}
