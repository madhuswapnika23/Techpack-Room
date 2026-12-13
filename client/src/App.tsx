import { BrowserRouter, Route, Routes } from "react-router-dom";

function PlaceholderPage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-900">
      <div className="text-center space-y-2 p-8">
        <h1 className="text-3xl font-bold tracking-tight">TechPack Room</h1>
        <p className="text-sm text-slate-600">Garment spec workspace</p>
      </div>
    </main>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="*" element={<PlaceholderPage />} />
      </Routes>
    </BrowserRouter>
  );
}
