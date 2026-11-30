import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './app/App';
import './app/ionic';
import './theme/variables.css';
import './services/i18n';
import './appearance/controls.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
