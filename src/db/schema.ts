import Dexie, { type EntityTable } from 'dexie';
import type {
  Asset,
  Book,
  GlobalSettings,
  MediaBlobRecord,
  MemoryEntry,
  StoryNode,
  TavernSession,
} from '@/types/models';

export class EchoDatabase extends Dexie {
  books!: EntityTable<Book, 'id'>;
  storyNodes!: EntityTable<StoryNode, 'id'>;
  memories!: EntityTable<MemoryEntry, 'id'>;
  tavernSessions!: EntityTable<TavernSession, 'id'>;
  assets!: EntityTable<Asset, 'id'>;
  mediaBlobs!: EntityTable<MediaBlobRecord, 'id'>;
  settings!: EntityTable<GlobalSettings, 'id'>;

  constructor(name = 'echo_narrative_db') {
    super(name);
    this.version(1).stores({
      books: 'id, updatedAt, createdAt',
      storyNodes: 'id, [bookId+chapterId], bookId, parentId, createdAt',
      memories: 'id, bookId, [bookId+active], createdAt',
      tavernSessions: 'id, [bookId+charId], bookId, updatedAt',
      assets: 'id, type, updatedAt, createdAt',
      mediaBlobs: 'id, createdAt',
      settings: 'id',
    });
  }
}

export const db = new EchoDatabase();
