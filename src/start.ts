/** The page's first script. Small, so that the loading screen is up before the game's own code has arrived. */
import { loadingScreen } from './ui/title/loading-screen.ts';
import { Problem } from './ui/title/problem.ts';

loadingScreen.show();
loadingScreen.progress.begin('page');
import('./main.ts').catch((error: unknown) => {
  console.error(error);
  loadingScreen.fail(new Problem('The game could not be loaded', ['Check that the Command Prompt window with the game is still open.', 'Then reload this page.']));
});
