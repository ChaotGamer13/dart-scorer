import React, { useState } from 'react';
import { SpielerProfil } from '../types';
import AddPlayerForm from '../components/AddPlayerForm';
import PlayerCard from '../components/PlayerCard';
import EditPlayerModal from '../components/EditPlayerModal';

interface ProfileManagerProps {
  players: SpielerProfil[];
  onAddPlayer: (name: string) => void;
  onUpdatePlayer: (player: SpielerProfil) => void;
  onDeletePlayer: (id: number) => void;
  onViewStats: (player: SpielerProfil) => void;
  onBack: () => void;
}

const ProfileManager: React.FC<ProfileManagerProps> = ({
  players,
  onAddPlayer,
  onUpdatePlayer,
  onDeletePlayer,
  onViewStats,
  onBack,
}) => {
  const [editingPlayer, setEditingPlayer] = useState<SpielerProfil | null>(null);

  const handleUpdate = (player: SpielerProfil) => {
    onUpdatePlayer(player);
    setEditingPlayer(null);
  };

  return (
    <div className="flex flex-col flex-grow max-w-4xl mx-auto w-full gap-4">
      <div className="flex items-center justify-between border-b border-line pb-3">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 text-sm font-semibold text-ink-muted hover:text-ink transition-colors"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          <span>Menü</span>
        </button>
        <h2 className="text-base sm:text-lg font-black uppercase tracking-wider text-ink">
          Spielerprofile
        </h2>
        <span className="text-xs font-bold text-ink-muted tabular-nums">
          {players.length} Profil{players.length === 1 ? '' : 'e'}
        </span>
      </div>

      <AddPlayerForm onAddPlayer={onAddPlayer} />

      <div className="space-y-2 pb-4">
        {players.map((player) => (
          <PlayerCard
            key={player.id}
            player={player}
            onEdit={setEditingPlayer}
            onDelete={onDeletePlayer}
            onViewStats={onViewStats}
          />
        ))}
      </div>

      {editingPlayer && (
        <EditPlayerModal
          player={editingPlayer}
          onUpdate={handleUpdate}
          onClose={() => setEditingPlayer(null)}
        />
      )}
    </div>
  );
};

export default ProfileManager;
