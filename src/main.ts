import { createApplication } from './bootstrap/createApplication';

async function start(): Promise<void> {
  const rootElement = document.getElementById('hud-root');
  const canvasElement = document.getElementById('game-canvas');

  if (!(rootElement instanceof HTMLElement) || !(canvasElement instanceof HTMLCanvasElement)) {
    throw new Error('Missing #hud-root or #game-canvas container');
  }

  const kernel = await createApplication({ rootElement, canvasElement });

  const onUnload = () => {
    kernel.dispose();
  };
  window.addEventListener('beforeunload', onUnload, { once: true });
}

void start();
