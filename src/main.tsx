// Fonts: only the Latin sets. latin-ext carries the peso sign, and comes first so that
// the plain Latin file is tried before it.
import '@fontsource/belleza/latin-ext-400.css';
import '@fontsource/belleza/latin-400.css';
import '@fontsource/nunito-sans/latin-ext-400.css';
import '@fontsource/nunito-sans/latin-400.css';
import '@fontsource/nunito-sans/latin-ext-600.css';
import '@fontsource/nunito-sans/latin-600.css';
import '@fontsource/nunito-sans/latin-ext-700.css';
import '@fontsource/nunito-sans/latin-700.css';
import './styles/base.css';
import './styles/parts.css';
import './styles/shells.css';
import './styles/catalogue.css';
import './styles/hours.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';
import { ConfigProblem } from './app/ConfigProblem.tsx';
import { readConfig } from './auth/config.ts';

/** What is wrong with the public settings, or null. It names settings, never values. */
function configProblem(): string | null {
  try {
    readConfig(import.meta.env);
    return null;
  } catch (error) {
    console.error(error);
    return error instanceof Error ? error.message : 'The public settings could not be read.';
  }
}

const problem = configProblem();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {problem ? <ConfigProblem message={import.meta.env.DEV ? problem : null} /> : <App />}
  </StrictMode>,
);
