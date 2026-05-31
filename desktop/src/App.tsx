import React, { useState, useEffect, useReducer, useCallback, useRef } from 'react';
import { invoke } from '@tauri-apps/api';
import { open, save } from '@tauri-apps/api/dialog';
import { ScoreEditor } from './components/ScoreEditor';
import { PlaybackControls } from './components/PlaybackControls';
import { VersionTimeline } from './components/VersionTimeline';
import { Toolbar } from './components/Toolbar';
import { ScoreList } from './components/ScoreList';
import { NewScoreModal } from './components/NewScoreModal';
import { SyncStatus } from './components/SyncStatus';
import { appReducer, initialState } from './store/reducer';
import { createNewScore } from './utils/scoreUtils';
import { generateId } from '@score-editor/shared';
import { scoreToMusicXML, musicXMLToScore } from '@score-editor/shared';
import type { Score, NoteType } from '@score-editor/shared';
import { midiPlayer } from './utils/midiPlayer';

export default function App() {
  const [state, dispatch] = useReducer(appReducer, initialState);
  const [showNewModal, setShowNewModal] = useState(false);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [syncServerUrl] = useState('ws://localhost:3001');
  const userId = useRef(generateId());

  useEffect(() => {
    midiPlayer.setOnNoteChange((noteId) => {
      setActiveNoteId(noteId);
    });

    midiPlayer.setOnComplete(() => {
      setActiveNoteId(null);
    });

    initApp();
  }, []);

  const initApp = async () => {
    try {
      await invoke('init_database');
      await loadScores();
      await connectToSyncServer();
    } catch (error) {
      console.error('Failed to initialize app:', error);
    }
  };

  const loadScores = async () => {
    try {
      const scores = await invoke('list_scores');
      dispatch({ type: 'SET_SCORES', payload: scores as any });
    } catch (error) {
      console.error('Failed to load scores:', error);
    }
  };

  const connectToSyncServer = async () => {
    try {
      await invoke('connect_sync_server', {
        server_url: syncServerUrl,
        user_id: userId.current,
      });
      dispatch({ type: 'SET_SYNC_STATUS', payload: 'connected' });
    } catch (error) {
      console.warn('Failed to connect to sync server:', error);
      dispatch({ type: 'SET_SYNC_STATUS', payload: 'disconnected' });
    }
  };

  const handleCreateScore = useCallback(async (title: string, timeSig: { beats: number; beatType: number }) => {
    try {
      const newScore = createNewScore(title, timeSig);
      const saved = await invoke('save_score', { score: newScore });
      dispatch({ type: 'ADD_SCORE', payload: saved as Score });
      dispatch({ type: 'SET_CURRENT_SCORE', payload: saved as Score });
      setShowNewModal(false);
      await loadScores();
    } catch (error) {
      console.error('Failed to create score:', error);
    }
  }, []);

  const handleSelectScore = useCallback(async (scoreId: string) => {
    try {
      const score = await invoke('get_score', { id: scoreId });
      if (score) {
        dispatch({ type: 'SET_CURRENT_SCORE', payload: score as Score });
      }
    } catch (error) {
      console.error('Failed to load score:', error);
    }
  }, []);

  const handleDeleteScore = useCallback(async (scoreId: string) => {
    if (!confirm('Are you sure you want to delete this score?')) return;
    try {
      await invoke('delete_score', { id: scoreId });
      dispatch({ type: 'DELETE_SCORE', payload: scoreId });
      if (state.currentScore?.id === scoreId) {
        dispatch({ type: 'SET_CURRENT_SCORE', payload: null });
      }
      await loadScores();
    } catch (error) {
      console.error('Failed to delete score:', error);
    }
  }, [state.currentScore?.id]);

  const handleScoreUpdate = useCallback(async (score: Score) => {
    try {
      dispatch({ type: 'SET_SAVING', payload: true });
      const updatedScore = { ...score, updated_at: Date.now() };
      const saved = await invoke('save_score', { score: updatedScore });
      dispatch({ type: 'UPDATE_SCORE', payload: saved as Score });
      dispatch({ type: 'SET_CURRENT_SCORE', payload: saved as Score });

      try {
        const yjsState = await invoke('get_yjs_state', { score_id: score.id }) as number[];
        await invoke('create_version', {
          score_id: score.id,
          description: `自动保存 - ${score.measures.reduce((acc, m) => acc + m.notes.length, 0)} 个音符`,
          yjs_update: yjsState,
        });
      } catch (versionError) {
        console.warn('Failed to create version snapshot:', versionError);
      }

      await loadScores();
    } catch (error) {
      console.error('Failed to save score:', error);
    } finally {
      dispatch({ type: 'SET_SAVING', payload: false });
    }
  }, []);

  const handleRestoreVersion = useCallback((restoredScore: Score) => {
    dispatch({ type: 'UPDATE_SCORE', payload: restoredScore });
    dispatch({ type: 'SET_CURRENT_SCORE', payload: restoredScore });
  }, []);

  const handleNoteTypeChange = useCallback((noteType: NoteType) => {
    dispatch({ type: 'SET_NOTE_TYPE', payload: noteType });
  }, []);

  const handleExportMusicXML = useCallback(async () => {
    if (!state.currentScore) return;
    try {
      const xml = scoreToMusicXML(state.currentScore);
      const filePath = await save({
        defaultPath: `${state.currentScore.title}.xml`,
        filters: [{ name: 'MusicXML', extensions: ['xml', 'musicxml'] }],
      });
      if (filePath) {
        await invoke('export_musicxml', {
          score: { ...state.currentScore, data: xml },
          output_path: filePath,
        });
      }
    } catch (error) {
      console.error('Failed to export MusicXML:', error);
    }
  }, [state.currentScore]);

  const handleImportMusicXML = useCallback(async () => {
    try {
      const filePath = await open({
        filters: [{ name: 'MusicXML', extensions: ['xml', 'musicxml'] }],
        multiple: false,
      });
      if (filePath && typeof filePath === 'string') {
        const xmlContent = await invoke('import_musicxml', { file_path: filePath });
        const importedScore = musicXMLToScore(xmlContent as string);
        const saved = await invoke('save_score', { score: importedScore });
        dispatch({ type: 'ADD_SCORE', payload: saved as Score });
        dispatch({ type: 'SET_CURRENT_SCORE', payload: saved as Score });
        await loadScores();
      }
    } catch (error) {
      console.error('Failed to import MusicXML:', error);
    }
  }, []);

  const handleExportPDF = useCallback(async () => {
    if (!state.currentScore) return;
    try {
      const scoreData = JSON.stringify({
        title: state.currentScore.title,
        measures: state.currentScore.measures.map(m => ({
          number: m.number,
          notes: m.notes.map(n => ({
            pitch: n.pitch,
            note_type: n.type,
            rest: n.rest,
          })),
        })),
        time_signature: [state.currentScore.timeSignature.beats, state.currentScore.timeSignature.beatType],
        clef: state.currentScore.clef,
      });

      const filePath = await save({
        defaultPath: `${state.currentScore.title}.pdf`,
        filters: [{ name: 'PDF', extensions: ['pdf'] }],
      });

      if (filePath) {
        await invoke('export_pdf', {
          score_data: scoreData,
          title: state.currentScore.title,
          output_path: filePath,
        });
        alert(`PDF exported successfully to ${filePath}`);
      }
    } catch (error) {
      console.error('Failed to export PDF:', error);
      alert('Failed to export PDF');
    }
  }, [state.currentScore]);

  return (
    <div className="app">
      <header className="header">
        <div className="header-left">
          <span className="header-title">🎵 Score Editor</span>
        </div>
        <div className="header-right">
          <button className="btn" onClick={() => setShowNewModal(true)}>
            ➕ New Score
          </button>
          <button className="btn" onClick={handleImportMusicXML}>
            📥 Import
          </button>
          <SyncStatus status={state.syncStatus} />
        </div>
      </header>

      {state.currentScore && (
        <Toolbar
          currentNoteType={state.currentNoteType}
          onNoteTypeChange={handleNoteTypeChange}
          onExportMusicXML={handleExportMusicXML}
          onExportPDF={handleExportPDF}
          isSaving={state.isSaving}
        />
      )}

      {state.currentScore && (
        <PlaybackControls score={state.currentScore} />
      )}

      <div className="main-content">
        <aside className="sidebar">
          <div className="sidebar-header">
            <span>My Scores</span>
            <span className="score-count">{state.scores.length}</span>
          </div>
          <div className="sidebar-content">
            <ScoreList
              scores={state.scores}
              currentScoreId={state.currentScore?.id || null}
              onSelect={handleSelectScore}
              onDelete={handleDeleteScore}
            />
          </div>
          <VersionTimeline
            scoreId={state.currentScore?.id || null}
            onRestore={handleRestoreVersion}
          />
        </aside>

        <div className="editor-container">
          {state.currentScore ? (
            <ScoreEditor
              score={state.currentScore}
              currentNoteType={state.currentNoteType}
              onScoreChange={handleScoreUpdate}
              collaborators={state.collaborators}
              activeNoteId={activeNoteId}
            />
          ) : (
            <div className="empty-state">
              <div className="empty-state-icon">🎼</div>
              <div className="empty-state-text">Select a score or create a new one</div>
              <button className="btn btn-primary" onClick={() => setShowNewModal(true)}>
                Create New Score
              </button>
            </div>
          )}
        </div>
      </div>

      <footer className="status-bar">
        <div className="status-left">
          {state.currentScore && (
            <>
              <span>{state.currentScore.title}</span>
              <span>Measures: {state.currentScore.measures.length}</span>
            </>
          )}
        </div>
        <div className="status-right">
          {state.isSaving && <span>Saving...</span>}
        </div>
      </footer>

      {showNewModal && (
        <NewScoreModal
          onClose={() => setShowNewModal(false)}
          onCreate={handleCreateScore}
        />
      )}
    </div>
  );
}
