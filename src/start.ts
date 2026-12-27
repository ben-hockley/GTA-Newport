/** The page's first script. Small, so that the loading screen is up before the game's own code has arrived. */
import { loadingScreen } from './ui/title/loading-screen.ts';

loadingScreen.show();
import('./main.ts').catch((error: unknown) => {
  console.error(error);
  loadingScreen.fail();
  const status = document.querySelector('#status');
  if (status) status.textContent = 'The game could not be loaded. Reload the page to try again.';
});
