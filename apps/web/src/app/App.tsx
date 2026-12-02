import { Link, BrowserRouter, Route, Routes } from "react-router-dom";

import { ClaimPage } from "../features/claims/ClaimPage";
import { FileClaim } from "../features/claims/FileClaim";
import { InsurerConsole } from "../features/console/InsurerConsole";
import { Dashboard } from "../features/dashboard/Dashboard";
import { Home } from "../features/home/Home";
import { BuyPolicy } from "../features/policies/BuyPolicy";
import { Layout } from "./Layout";

function NotFound() {
  return (
    <section className="shell py-20 text-center sm:py-28">
      <p className="eyebrow-accent m-0">[ 404 ]</p>
      <h1 className="display m-0 mt-4 text-[4rem] sm:text-[7rem]">Not here.</h1>
      <p className="mx-auto mt-5 max-w-md text-[17px] leading-7 text-muted">This page doesn't exist. Nothing was sent and nothing was paid.</p>
      <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row sm:gap-8">
        <Link to="/" className="btn-primary no-underline">
          Back to Maat
        </Link>
        <Link to="/dashboard" className="link">
          See the live claims →
        </Link>
      </div>
    </section>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="cover" element={<BuyPolicy />} />
          <Route path="claim" element={<FileClaim />} />
          <Route path="claims/:id" element={<ClaimPage />} />
          <Route path="insurer" element={<InsurerConsole />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
