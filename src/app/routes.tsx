import { createHashRouter } from 'react-router-dom';
import { AppShell } from './AppShell';
import { HomeScreen } from '../screens/HomeScreen';
import { SetupScreen } from '../screens/SetupScreen';
import { PlayScreen } from '../screens/PlayScreen';
import { ResultScreen } from '../screens/ResultScreen';
import { ParentScreen } from '../screens/ParentScreen';

export const router = createHashRouter([
  {
    element: <AppShell />,
    children: [
      { path: '/', element: <HomeScreen /> },
      { path: '/setup', element: <SetupScreen /> },
      { path: '/play', element: <PlayScreen /> },
      { path: '/result', element: <ResultScreen /> },
      { path: '/parent', element: <ParentScreen /> },
    ],
  },
]);
