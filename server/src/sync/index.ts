import { WebSocket } from 'ws';
import * as Y from 'yjs';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as syncProtocol from 'y-protocols/sync';
import { encoding, decoding } from 'lib0';
import type { Database } from '../db';
import type { AwarenessState } from '@score-editor/shared';
import { roomManager } from '../rooms/RoomManager';

interface ConnectedClient {
  userId: string;
  userName: string;
  color: string;
  ws: WebSocket;
  currentDocId: string | null;
}

const messageSync = 0;
const messageAwareness = 1;
const messageCustom = 2;

export class SyncManager {
  private db: Database;
  private clients: Map<string, ConnectedClient> = new Map();
  private activeDocs: Set<string> = new Set();

  constructor(db: Database) {
    this.db = db;
  }

  addConnection(userId: string, userName: string, color: string, ws: WebSocket) {
    this.clients.set(userId, {
      userId,
      userName,
      color,
      ws,
      currentDocId: null,
    });
    this.db.upsertUser(userId, userName, color);
  }

  removeConnection(userId: string) {
    const client = this.clients.get(userId);
    if (client && client.currentDocId) {
      this.leaveDocument(userId, client.currentDocId);
    }
    this.clients.delete(userId);
  }

  getConnectionCount(): number {
    return this.clients.size;
  }

  getActiveDocumentCount(): number {
    return this.activeDocs.size;
  }

  async handleMessage(userId: string, message: any) {
    const client = this.clients.get(userId);
    if (!client) return;

    switch (message.type) {
      case 'hello':
        this.handleHello(client, message);
        break;
      case 'sync':
        this.handleSyncMessage(client, message);
        break;
      case 'awareness':
        this.handleAwarenessMessage(client, message);
        break;
      case 'join':
        await this.handleJoinDocument(client, message);
        break;
      case 'leave':
        this.handleLeaveDocument(client, message);
        break;
      case 'yjs-update':
        this.handleYjsUpdate(client, message);
        break;
      default:
        console.warn(`Unknown message type: ${message.type}`);
    }
  }

  private handleHello(client: ConnectedClient, message: any) {
    client.ws.send(JSON.stringify({
      type: 'hello-ack',
      userId: client.userId,
      timestamp: Date.now(),
    }));
  }

  private async handleJoinDocument(client: ConnectedClient, message: any) {
    const { docId } = message;
    if (!docId) return;

    if (client.currentDocId && client.currentDocId !== docId) {
      this.leaveDocument(client.userId, client.currentDocId);
    }

    client.currentDocId = docId;
    await this.db.updateUserActivity(docId, client.userId);

    const room = await roomManager.getOrCreateRoom(docId);
    roomManager.addClient(docId, client.userId);
    this.activeDocs.add(docId);

    const score = await this.db.getScore(docId);
    if (score && score.yjs_state && score.yjs_state.length > 0) {
      try {
        Y.applyUpdate(room.ydoc, score.yjs_state);
      } catch (error) {
        console.error('Failed to apply stored Yjs state:', error);
      }
    }

    if (!room.awarenessUpdateListener) {
      room.awarenessUpdateListener = ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }) => {
        const changedClients = added.concat(updated).concat(removed);
        const encoder = encoding.createEncoder();
        encoding.writeVarUint(encoder, messageAwareness);
        encoding.writeVarUint8Array(
          encoder,
          awarenessProtocol.encodeAwarenessUpdate(room.awareness, changedClients)
        );
        const buff = encoding.toUint8Array(encoder);
        this.broadcastToDocument(docId, buff, null);
      };
      room.awareness.on('update', room.awarenessUpdateListener);
    }

    const stateVector = Y.encodeStateVector(room.ydoc);
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, messageSync);
    syncProtocol.writeSyncStep1(encoder, room.ydoc);
    client.ws.send(encoding.toUint8Array(encoder));

    const collaborators = await this.db.getCollaborators(docId);
    client.ws.send(JSON.stringify({
      type: 'collaborators',
      docId,
      collaborators,
    }));

    console.log(`User ${client.userId} joined room ${docId} - ${room.clients.size} users in room`);
  }

  private handleLeaveDocument(client: ConnectedClient, message: any) {
    const { docId } = message;
    if (docId) {
      this.leaveDocument(client.userId, docId);
      client.currentDocId = null;
    }
  }

  private leaveDocument(userId: string, docId: string) {
    const room = roomManager.getRoom(docId);
    if (!room) return;

    roomManager.removeClient(docId, userId);

    const awarenessStates = room.awareness.getStates();
    awarenessStates.forEach((_, clientId) => {
      const state = room.awareness.meta.get(clientId) as { userId?: string } | null;
      if (state && state.userId === userId) {
        awarenessProtocol.removeAwarenessStates(room.awareness, [clientId], null);
      }
    });

    const clientCount = roomManager.getClientCount(docId);
    if (clientCount === 0) {
      this.activeDocs.delete(docId);
    }

    console.log(`User ${userId} left room ${docId} - ${clientCount} users remaining`);
  }

  private handleSyncMessage(client: ConnectedClient, message: any) {
    const { docId, data } = message;
    const room = roomManager.getRoom(docId);
    if (!room) return;

    try {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, messageSync);
      const decoder = decoding.createDecoder(new Uint8Array(data));
      const messageType = decoding.readVarUint(decoder);

      if (messageType === messageSync) {
        syncProtocol.readSyncMessage(decoder, encoder, room.ydoc, null);

        if (encoding.length(encoder) > 1) {
          client.ws.send(encoding.toUint8Array(encoder));
        }
      }

      this.broadcastToDocument(docId, new Uint8Array(data), client.userId);
    } catch (error) {
      console.error('Error handling sync message:', error);
    }
  }

  private handleAwarenessMessage(client: ConnectedClient, message: any) {
    const { docId, awareness } = message;
    const room = roomManager.getRoom(docId);
    if (!room) return;

    const states = room.awareness.getStates();
    let clientId: number | null = null;

    states.forEach((state, id) => {
      if (state.userId === client.userId) {
        clientId = id;
      }
    });

    if (clientId === null) {
      clientId = Math.floor(Math.random() * 0xFFFFFFFF);
    }

    awarenessProtocol.applyAwarenessUpdate(
      room.awareness,
      new Uint8Array(awareness),
      client.userId
    );

    this.broadcastToDocument(docId, JSON.stringify({
      type: 'awareness-update',
      docId,
      userId: client.userId,
      awareness,
      timestamp: Date.now(),
    }), client.userId);
  }

  private handleYjsUpdate(client: ConnectedClient, message: any) {
    const { docId, update } = message;
    const room = roomManager.getRoom(docId);
    if (!room) return;

    try {
      Y.applyUpdate(room.ydoc, new Uint8Array(update));
      this.persistDocument(docId);
      this.broadcastToDocument(docId, new Uint8Array(update), client.userId);
    } catch (error) {
      console.error('Error applying Yjs update:', error);
    }
  }

  private broadcastToDocument(docId: string, data: Uint8Array | string, excludeUserId: string | null) {
    const room = roomManager.getRoom(docId);
    if (!room) return;

    room.clients.forEach(userId => {
      if (userId === excludeUserId) return;
      const client = this.clients.get(userId);
      if (client && client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(data);
      }
    });
  }

  private async persistDocument(docId: string) {
    const room = roomManager.getRoom(docId);
    if (!room) return;

    try {
      const yjsState = Y.encodeStateAsUpdate(room.ydoc);
      const score = await this.db.getScore(docId);

      if (score) {
        await this.db.saveScore({
          id: docId,
          title: score.title,
          composer: score.composer,
          data: score.data,
          yjs_state: Buffer.from(yjsState),
          updated_at: new Date(),
          last_synced_at: new Date(),
        });
      }
    } catch (error) {
      console.error('Error persisting document:', error);
    }
  }

  broadcastAwarenessUpdate(awareness: AwarenessState) {
    this.clients.forEach((client) => {
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(JSON.stringify({
          type: 'awareness-broadcast',
          awareness,
          timestamp: Date.now(),
        }));
      }
    });
  }

  getActiveCollaborators(docId: string): AwarenessState[] {
    const room = roomManager.getRoom(docId);
    if (!room) return [];

    const collaborators: AwarenessState[] = [];
    const states = room.awareness.getStates();

    states.forEach((state) => {
      if (state.userId) {
        collaborators.push({
          userId: state.userId,
          userName: state.userName || 'Unknown',
          color: state.color || '#888888',
          cursor: state.cursor,
          selection: state.selection,
        });
      }
    });

    return collaborators;
  }

  getClientCountForRoom(docId: string): number {
    return roomManager.getClientCount(docId);
  }

  destroy() {
    roomManager.destroy();
    this.clients.forEach((client) => {
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.close();
      }
    });
    this.clients.clear();
  }
}
