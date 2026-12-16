"use client";

import { useEffect, useState } from "react";
import { BOARD_BG } from "@/lib/boardBackground";
import { getHomeView, subscribeHomeView, type HomeView } from "@/lib/homeView";
import SearchBar from "./SearchBar";

type Props = {
  onSearch: () => void;
};

export default function Landing({ onSearch }: Props) {
  const [homeView, setHomeView] = useState<HomeView>(getHomeView);

  useEffect(() => subscribeHomeView(setHomeView), []);

  return (
    <section id="landing" className="landing" aria-label="MSU-IIT Lost and Found">
      <header className="landing-top">
        <div className="landing-logo-clip" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/landing/logo.svg"
            alt=""
            className="landing-logo"
            draggable={false}
          />
        </div>

        {homeView === "landing" && (
          <SearchBar variant="landing" onSearchAction={onSearch} />
        )}

        <h1 className="landing-title">
          <span className="landing-title-top">MSU - IIT’s</span>
          <span className="landing-title-main">LOST AND FOUND</span>
        </h1>
      </header>

      <div className="landing-scene" style={{ background: BOARD_BG }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/campus.svg"
          alt=""
          aria-hidden="true"
          className="landing-campus"
          draggable={false}
        />

        <p className="landing-tagline">EVERY LOST ITEM DESERVES A WAY HOME!</p>

        <p className="landing-copy">
          Lost &amp; Found is a dedicated digital hub for the MSU-IIT community, bringing
          students, faculty, and staff together to reunite misplaced belongings with their
          rightful owners. Whether an item was lost somewhere around the campus or found along
          the way, members of the IIT community can easily post, browse, and search
          listings—because every lost item deserves a way home!
        </p>

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/landing/mascot.svg"
          alt="Lost and Found cat mascot holding a magnifying glass"
          className="landing-mascot"
          draggable={false}
        />
      </div>
    </section>
  );
}
