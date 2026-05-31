import React from 'react';

interface SyncStatusProps {
  status: 'connected' | 'disconnected' | 'syncing';
}

export const SyncStatus: React.FC<SyncStatusProps> = ({ status }) => {
  const statusInfo = {
    connected: { text: 'Online', className: '' },
    disconnected: { text: 'Offline', className: 'offline' },
    syncing: { text: 'Syncing...', className: 'syncing' },
  };

  const info = statusInfo[status];

  return (
    <div className="sync-status">
      <span className={`sync-dot ${info.className}`}></span>
      <span style={{ fontSize: '12px' }}>{info.text}</span>
    </div>
  );
};
