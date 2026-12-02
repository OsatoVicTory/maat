import { BrowserRouter, Route, Routes } from "react-router-dom";

import { FileClaim } from "../features/claims/FileClaim";
import { InsurerConsole } from "../features/console/InsurerConsole";
import { Dashboard } from "../features/dashboard/Dashboard";
import { BuyPolicy } from "../features/policies/BuyPolicy";
import { Layout } from "./Layout";

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<BuyPolicy />} />
          <Route path="claim" element={<FileClaim />} />
          <Route path="insurer" element={<InsurerConsole />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="*" element={<p>This page doesn't exist.</p>} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
