import { RouterProvider } from 'react-router-dom';
import { router } from './app/routes';
import { GameProvider } from './app/GameProvider';
import { registerAllGames } from './games';

registerAllGames();

function App() {
  return (
    <GameProvider>
      <RouterProvider router={router} />
    </GameProvider>
  );
}

export default App;
