import { useEffect, useState } from "react";
import { LANG, RTL } from "../story/lang";
import { chooseFull } from "./lite";

// The light tour: the filmed tour (tools/tour-video.mjs) for devices that can't run the live 3D.
// Until the film exists, a short note and the way into the 3D.

const TEXT = {
  en: {
    title: "SANAW · Virtual Farm",
    note: "The live 3D farm needs a laptop or desktop with a dedicated graphics card. Here is the tour as a film.",
    noFilm: "The live 3D farm needs a laptop or desktop with a dedicated graphics card.",
    open: "Open the 3D farm anyway",
  },
  fa: {
    title: "سناو · مزرعهٔ مجازی",
    note: "مزرعهٔ سه‌بعدی زنده به لپ‌تاپ یا رایانه‌ای با کارت گرافیک مجزا نیاز دارد. این تور به صورت فیلم است.",
    noFilm: "مزرعهٔ سه‌بعدی زنده به لپ‌تاپ یا رایانه‌ای با کارت گرافیک مجزا نیاز دارد.",
    open: "باز کردن مزرعهٔ سه‌بعدی",
  },
};

export function LiteTour() {
  const tx = TEXT[LANG];
  const film = `/tour/tour-${LANG}.mp4`;
  // null while checking whether the film has been made yet
  const [hasFilm, setHasFilm] = useState<boolean | null>(null);
  useEffect(() => {
    fetch(film, { method: "HEAD" })
      .then((r) => setHasFilm(r.ok && (r.headers.get("content-type") ?? "").startsWith("video")))
      .catch(() => setHasFilm(false));
  }, [film]);
  return (
    <div className="lite" dir={RTL ? "rtl" : "ltr"}>
      <header className="lite-head">
        <img src="/logo.svg" alt="" width={48} height={24} />
        <span>{tx.title}</span>
      </header>
      {hasFilm && <video className="lite-film" src={film} poster={`/tour/poster-${LANG}.jpg`} autoPlay muted loop playsInline controls />}
      {hasFilm !== null && <p className="lite-note">{hasFilm ? tx.note : tx.noFilm}</p>}
      <button className="lite-open" onClick={chooseFull}>
        {tx.open}
      </button>
    </div>
  );
}
