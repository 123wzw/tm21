import React, { useState, useEffect } from 'react';
import type { Score } from '@score-editor/shared';
import { midiPlayer } from '../utils/midiPlayer';

interface PlaybackControlsProps {
  score: Score;
}

export const PlaybackControls: React.FC<PlaybackControlsProps> = ({ score }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMidiReady, setIsMidiReady] = useState(false);
  const [bpm, setBpm] = useState(120);

  useEffect(() => {
    const initMidi = async () => {
      const ready = await midiPlayer.init();
      setIsMidiReady(ready);
    };

    initMidi();

    midiPlayer.setOnComplete(() => {
      setIsPlaying(false);
    });

    return () => {
      midiPlayer.destroy();
    };
  }, []);

  useEffect(() => {
    midiPlayer.setBpm(bpm);
  }, [bpm]);

  const handlePlay = () => {
    if (!isMidiReady) {
      alert('MIDI 设备未就绪，请确保系统有可用的 MIDI 输出');
      return;
    }
    midiPlayer.play(score);
    setIsPlaying(true);
  };

  const handlePause = () => {
    midiPlayer.pause();
    setIsPlaying(false);
  };

  const handleStop = () => {
    midiPlayer.stop();
    setIsPlaying(false);
  };

  const handleBpmChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newBpm = parseInt(e.target.value, 10);
    setBpm(newBpm);
  };

  return (
    <div className="playback-controls" style={{
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
      padding: '8px 16px',
      background: '#f5f5f5',
      borderBottom: '1px solid #e0e0e0',
    }}>
      <div className="playback-buttons" style={{ display: 'flex', gap: '8px' }}>
        <button
          onClick={isPlaying ? handlePause : handlePlay}
          disabled={!isMidiReady}
          style={{
            padding: '6px 16px',
            fontSize: '14px',
            cursor: isMidiReady ? 'pointer' : 'not-allowed',
            background: isMidiReady ? '#4a90d9' : '#ccc',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
          }}
        >
          {isPlaying ? '⏸ 暂停' : '▶ 播放'}
        </button>
        <button
          onClick={handleStop}
          disabled={!isMidiReady}
          style={{
            padding: '6px 16px',
            fontSize: '14px',
            cursor: isMidiReady ? 'pointer' : 'not-allowed',
            background: isMidiReady ? '#666' : '#ccc',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
          }}
        >
          ⏹ 停止
        </button>
      </div>

      <div className="bpm-control" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <label htmlFor="bpm-slider" style={{ fontSize: '13px', color: '#666' }}>
          BPM:
        </label>
        <input
          id="bpm-slider"
          type="range"
          min="40"
          max="200"
          value={bpm}
          onChange={handleBpmChange}
          style={{ width: '100px' }}
        />
        <span style={{ fontSize: '13px', fontWeight: 'bold', minWidth: '40px' }}>
          {bpm}
        </span>
      </div>

      {!isMidiReady && (
        <span style={{ fontSize: '12px', color: '#999', marginLeft: '8px' }}>
          ⚠ MIDI 输出不可用
        </span>
      )}
    </div>
  );
};
