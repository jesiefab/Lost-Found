export default function Landing() {
  return (
    <section id="landing" className="landing" aria-label="MSU-IIT Lost and Found">
      <header className="landing-topbar">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/landing/logo.svg"
          alt="Lost and Found cat mascot peeking out of a box"
          className="landing-logo"
          draggable={false}
        />
        <p className="landing-kicker">a university-based lost and found digital hub</p>
      </header>

      <div className="landing-hero">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/campus.svg"
          alt=""
          aria-hidden="true"
          className="landing-campus"
          draggable={false}
        />

        <h1 className="landing-title">
          <span className="landing-title-top">MSU - IIT’s</span>
          <span className="landing-title-card">
            <span>LOST</span>
            <span>AND</span>
            <span>FOUND</span>
          </span>
        </h1>

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/landing/mascot.svg"
          alt="Lost and Found cat mascot holding a magnifying glass"
          className="landing-mascot"
          draggable={false}
        />

        <p className="landing-tagline">
          <span>EVERY LOST ITEM DESERVES</span>
          <span>A WAY HOME!</span>
        </p>

        <p className="landing-copy">
          Lost &amp; Found is a dedicated digital hub for the MSU-IIT community, bringing
          students, faculty, and staff together to reunite misplaced belongings with their
          rightful owners. Whether an item was lost somewhere around the campus or found along
          the way, members of the IIT community can easily post, browse, and search
          listings—because every lost item deserves a way home!
        </p>
      </div>
    </section>
  );
}
