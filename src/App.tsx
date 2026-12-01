import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Auth from "./pages/Auth";
import AppLayout from "./components/AppLayout";
import Chat from "./pages/Chat";
import Dashboard from "./pages/Dashboard";
import DRE from "./pages/DRE";
import Categorias from "./pages/Categorias";
import CentrosCusto from "./pages/CentrosCusto";
import Cartoes from "./pages/Cartoes";
import ContasFixas from "./pages/ContasFixas";
import Orcamentos from "./pages/Orcamentos";
import AuditLogs from "./pages/AuditLogs";
import Usuarios from "./pages/Usuarios";
import Grupos from "./pages/Grupos";
import Empresas from "./pages/Empresas";
import ResetPassword from "./pages/ResetPassword";
import Termos from "./pages/Termos";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/auth" element={<Auth />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/termos" element={<Termos />} />
          <Route path="/" element={<AppLayout />}>
            <Route index element={<Navigate to="/chat" replace />} />
            <Route path="chat" element={<Chat />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="dre" element={<DRE />} />
            <Route path="categorias" element={<Categorias />} />
            <Route path="centros-custo" element={<CentrosCusto />} />
            <Route path="contas-fixas" element={<ContasFixas />} />
            <Route path="cartoes" element={<Cartoes />} />
            <Route path="orcamentos" element={<Orcamentos />} />
            <Route path="usuarios" element={<Usuarios />} />
            <Route path="grupos" element={<Grupos />} />
            <Route path="empresas" element={<Empresas />} />
            <Route path="audit-logs" element={<AuditLogs />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
