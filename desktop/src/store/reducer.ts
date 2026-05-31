import type { AppState, Action } from '../types';
import type { ScoreMeta } from '@score-editor/shared';

export const initialState: AppState = {
  scores: [],
  currentScore: null,
  currentNoteType: 'quarter',
  isSaving: false,
  syncStatus: 'disconnected',
  collaborators: new Map(),
};

export function appReducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'SET_SCORES':
      return { ...state, scores: action.payload };

    case 'SET_CURRENT_SCORE':
      return { ...state, currentScore: action.payload };

    case 'ADD_SCORE': {
      const exists = state.scores.some(s => s.id === action.payload.id);
      const newMeta: ScoreMeta = {
        id: action.payload.id,
        title: action.payload.title,
        updatedAt: action.payload.updatedAt as any,
        lastSyncedAt: (action.payload as any).last_synced_at,
      };
      return {
        ...state,
        scores: exists
          ? state.scores.map(s => s.id === action.payload.id ? newMeta : s)
          : [newMeta, ...state.scores],
      };
    }

    case 'UPDATE_SCORE': {
      const newMeta: ScoreMeta = {
        id: action.payload.id,
        title: action.payload.title,
        updatedAt: action.payload.updatedAt as any,
        lastSyncedAt: (action.payload as any).last_synced_at,
      };
      return {
        ...state,
        scores: state.scores.map(s => s.id === action.payload.id ? newMeta : s),
      };
    }

    case 'DELETE_SCORE':
      return {
        ...state,
        scores: state.scores.filter(s => s.id !== action.payload),
      };

    case 'SET_NOTE_TYPE':
      return { ...state, currentNoteType: action.payload };

    case 'SET_SAVING':
      return { ...state, isSaving: action.payload };

    case 'SET_SYNC_STATUS':
      return { ...state, syncStatus: action.payload };

    case 'ADD_COLLABORATOR':
      state.collaborators.set(action.payload.userId, action.payload);
      return { ...state, collaborators: new Map(state.collaborators) };

    case 'REMOVE_COLLABORATOR':
      state.collaborators.delete(action.payload);
      return { ...state, collaborators: new Map(state.collaborators) };

    case 'UPDATE_COLLABORATOR':
      state.collaborators.set(action.payload.userId, action.payload);
      return { ...state, collaborators: new Map(state.collaborators) };

    default:
      return state;
  }
}
