import { ThittamThunaiApp } from './app.ts';

document.addEventListener('DOMContentLoaded', () => {
  const root = document.getElementById('root');
  if (root) {
    new ThittamThunaiApp(root);
  }
});
