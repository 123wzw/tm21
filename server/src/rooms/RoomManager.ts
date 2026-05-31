import Redis from 'ioredis';
import * as Y from 'yjs';
import * as awarenessProtocol from 'y-protocols/awareness';

export interface RoomState {
  docId: string;
  ydoc: Y.Doc;
  awareness: awarenessProtocol.Awareness;
  clients: Set<string>;
  lastUpdated: number;
  awarenessUpdateListener?: any;
}

export class RoomManager {
  private rooms: Map<string, RoomState> = new Map();
  private redis: Redis;
  private cleanupInterval: NodeJS.Timeout;

  constructor(redisUrl?: string) {
    this.redis = new Redis(redisUrl || process.env.REDIS_URL || 'redis://localhost:6379');
    this.cleanupInterval = setInterval(() => this.cleanupEmptyRooms(), 60000);
  }

  async getOrCreateRoom(docId: string): Promise<RoomState> {
    let room = this.rooms.get(docId);

    if (!room) {
      const ydoc = new Y.Doc();

      try {
        const savedState = await this.redis.get(`room:${docId}:state`);
        if (savedState) {
          const stateBuffer = Buffer.from(savedState, 'base64');
          Y.applyUpdate(ydoc, new Uint8Array(stateBuffer));
        }
      } catch (error) {
        console.warn(`Failed to load room ${docId} state from Redis:`, error);
      }

      const awareness = new awarenessProtocol.Awareness(ydoc);
      awareness.setLocalState(null);

      room = {
        docId,
        ydoc,
        awareness,
        clients: new Set(),
        lastUpdated: Date.now(),
      };

      this.rooms.set(docId, room);

      ydoc.on('update', () => {
        room!.lastUpdated = Date.now();
        this.saveRoomState(docId).catch(err =>
          console.error(`Failed to save room ${docId} state:`, err)
        );
      });
    }

    return room;
  }

  private async saveRoomState(docId: string): Promise<void> {
    const room = this.rooms.get(docId);
    if (!room) return;

    const state = Y.encodeStateAsUpdate(room.ydoc);
    const stateBase64 = Buffer.from(state).toString('base64');

    await this.redis.setex(`room:${docId}:state`, 3600 * 24, stateBase64);
  }

  addClient(docId: string, clientId: string): void {
    const room = this.rooms.get(docId);
    if (room) {
      room.clients.add(clientId);
      room.lastUpdated = Date.now();
    }
  }

  removeClient(docId: string, clientId: string): void {
    const room = this.rooms.get(docId);
    if (room) {
      room.clients.delete(clientId);
      room.lastUpdated = Date.now();
    }
  }

  getClientCount(docId: string): number {
    return this.rooms.get(docId)?.clients.size || 0;
  }

  getRoom(docId: string): RoomState | undefined {
    return this.rooms.get(docId);
  }

  hasRoom(docId: string): boolean {
    return this.rooms.has(docId);
  }

  private cleanupEmptyRooms(): void {
    const now = Date.now();
    const timeout = 30 * 60 * 1000;

    for (const [docId, room] of this.rooms.entries()) {
      if (room.clients.size === 0 && now - room.lastUpdated > timeout) {
        this.rooms.delete(docId);
        console.log(`Cleaned up empty room: ${docId}`);
      }
    }
  }

  async getActiveRooms(): Promise<string[]> {
    return Array.from(this.rooms.keys());
  }

  destroy(): void {
    clearInterval(this.cleanupInterval);
    this.redis.disconnect();

    for (const room of this.rooms.values()) {
      room.ydoc.destroy();
    }
    this.rooms.clear();
  }
}

export const roomManager = new RoomManager();
