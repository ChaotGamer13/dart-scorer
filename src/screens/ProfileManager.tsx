import React, { useState } from 'react';
import { SpielerProfil } from '../types';
import AddPlayerForm from '../components/AddPlayerForm';
import PlayerCard from '../components/PlayerCard';
import EditPlayerModal from '../components/EditPlayerModal';
import ScreenHeader from '../components/ui/ScreenHeader';

interface ProfileManagerProps {
  players: SpielerProfil[];
  onAddPlayer: (name: string) => string | null;
  onUpdatePlayer: (player: SpielerProfil) => string | null;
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

  const handleUpdate = (player: SpielerProfil): string | null => {
    const err = onUpdatePlayer(player);
    if (!err) {
      setEditingPlayer(null);
    }
    return err;
  };

  return (
    <div className="flex flex-col flex-grow max-w-4xl mx-auto w-full gap-4">
      <ScreenHeader
        backLabel="Menü"
        onBack={onBack}
        title="Spielerprofile"
        rightSlot={
          <span className="text-xs font-bold text-ink-muted tabular-nums">
            {players.length} Profil{players.length === 1 ? '' : 'e'}
          </span>
        }
      />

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
