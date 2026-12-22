import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

const storageKey = 'treda.theme';
const system = window.matchMedia('(prefers-color-scheme: dark)');
const root = document.documentElement;

function isNight() {
  return root.dataset.theme ? root.dataset.theme === 'night' : system.matches;
}

export function ThemeToggle() {
  const [night, setNight] = useState(isNight);

  useEffect(() => {
    function sync() {
      setNight(isNight());
    }
    function onStorage(event: StorageEvent) {
      if (event.key !== storageKey && event.key !== null) return;
      if (event.newValue === 'day' || event.newValue === 'night') {
        root.dataset.theme = event.newValue;
      } else {
        delete root.dataset.theme;
      }
      sync();
    }
    system.addEventListener('change', sync);
    window.addEventListener('storage', onStorage);
    return () => {
      system.removeEventListener('change', sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  function toggle() {
    const theme = night ? 'day' : 'night';
    root.dataset.theme = theme;
    setNight(theme === 'night');
    try {
      localStorage.setItem(storageKey, theme);
    } catch {
      // The choice still applies for this page when storage is disabled.
    }
  }

  return (
    <button type="button" role="switch" aria-label="Night mode" aria-checked={night}
      title={night ? 'Switch to Day' : 'Switch to Night'}
      onClick={toggle} className="theme-toggle">
      <span aria-hidden="true"><Sun size={18} /><Moon size={18} /></span>
      <span className="hidden xl:inline">{night ? 'Night' : 'Day'}</span>
    </button>
  );
}
