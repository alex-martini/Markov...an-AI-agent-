import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {
  applyDocumentTheme,
  readInitialChatTheme,
  readInitialThemeMode,
} from './hooks/useThemePreferences';

applyDocumentTheme(readInitialThemeMode(), readInitialChatTheme());

createRoot(document.getElementById('root')!).render(<App />);
