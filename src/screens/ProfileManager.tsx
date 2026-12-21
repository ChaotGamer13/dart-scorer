import React, { useState } from 'react';
import { SpielerProfil } from '../types';
import AddPlayerForm from '../components/AddPlayerForm';
import PlayerCard from '../components/PlayerCard';
import EditPlayerModal from '../components/EditPlayerModal';
import ScreenHeader from '../components/ui/ScreenHeader';
import { useI18n } from '../hooks/useI18n';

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
  const { t } = useI18n();

  const handleUpdate = (player: SpielerProfil): string | null => {
    const err = onUpdatePlayer(player);
    if (!err) {
      setEditingPlayer(null);
    }
    return err;
  };

  return (
    <div className="setup-shell flex flex-col flex-1 min-h-0 gap-4 lg:gap-5">
      <ScreenHeader
        backLabel={t('common.menu')}
        onBack={onBack}
        title={t('profiles.title')}
        rightSlot={
          <span className="text-xs font-bold text-ink-muted tabular-nums">
            {t(players.length === 1 ? 'common.profileOne' : 'common.profileMany', {
              count: players.length,
            })}
          </span>
        }
      />

      <AddPlayerForm onAddPlayer={onAddPlayer} />

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 xl:gap-5 pb-2 pr-0.5 lg:flex-1 lg:min-h-0 lg:overflow-y-auto lg:content-start">
        {players.map((player, index) => (
          <PlayerCard
            key={player.id}
            player={player}
            colorIndex={index}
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
