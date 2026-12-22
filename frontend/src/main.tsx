import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { isWallDevice } from './wall';
import './styles.css';

// Alleen bij het openen zelf; daarna werkt Inloggen op dit apparaat gewoon.
if (!location.hash && isWallDevice()) location.hash = '/overzicht';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
