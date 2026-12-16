import React from 'react';
import { useEchoStore } from '@/store/useEchoStore';
import { IconBook, IconLayers, IconPlus } from './Icons';

export const FloatingDock: React.FC = () => {
  const screen = useEchoStore((s) => s.screen);
  const theaterOpen = useEchoStore((s) => s.theaterOpen);
  const setScreen = useEchoStore((s) => s.setScreen);

  const visible = (screen === 'home' || screen === 'assets') && !theaterOpen;

  return (
    <div className={`dock-wrap ${visible ? '' : 'dock-hidden'}`}>
      <div className="dock-pill">
        <button
          onClick={() => setScreen('home')}
          className={`dock-tab tactile ${screen === 'home' ? 'active' : ''}`}
        >
          <IconBook size={18} />
          <span>书架</span>
        </button>

        <button
          onClick={() => setScreen('wizard')}
          className="dock-plus tactile"
          title="新建故事"
          aria-label="新建故事"
        >
          <IconPlus size={19} />
        </button>

        <button
          onClick={() => setScreen('assets')}
          className={`dock-tab tactile ${screen === 'assets' ? 'active' : ''}`}
        >
          <IconLayers size={18} />
          <span>资产</span>
        </button>
      </div>
    </div>
  );
};
