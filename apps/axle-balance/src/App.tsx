import { Route, Routes } from 'react-router-dom';

import { AboutPage } from './pages/AboutPage';
import { BeamPage } from './pages/BeamPage';
import { LoaderSheetPage } from './pages/LoaderSheetPage';
import { ManifestPage } from './pages/ManifestPage';
import { StopBoardPage } from './pages/StopBoardPage';
import { WeighbridgePage } from './pages/WeighbridgePage';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<BeamPage />} />
      <Route path="/sheet" element={<LoaderSheetPage />} />
      <Route path="/weighbridge" element={<WeighbridgePage />} />
      <Route path="/stops" element={<StopBoardPage />} />
      <Route path="/manifest" element={<ManifestPage />} />
      <Route path="/about" element={<AboutPage />} />
    </Routes>
  );
}
