"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, BookOpen, Target, NotebookPen, Sun, Moon, Image as ImageIcon, Calculator, LogOut, LineChart, Calendar, TrendingUp, Landmark, Sparkles, Globe, Upload, Gauge, Menu, X, Coins } from "lucide-react";
import { useTheme } from "./ThemeProvider";
import { logout } from "../lib/auth";

const GROUPES = [
  { titre: null, liens: [
    { href: "/dashboard", label: "Accueil", icon: LayoutDashboard },
    { href: "/synthese", label: "Synthèse IA", icon: Sparkles },
  ] },
  { titre: "Analyse fondamentale", liens: [
    { href: "/bank-central", label: "Banques centrales", icon: Landmark },
    { href: "/central-bank-calendar", label: "Calendrier économique", icon: Calendar },
    { href: "/cot", label: "COT & positionnement", icon: LineChart },
    { href: "/courbe-de-taux", label: "Courbe des taux", icon: TrendingUp },
    { href: "/or", label: "Or (XAU)", icon: Coins },
    { href: "/actu-geopolitique", label: "Géopolitique", icon: Globe },
  ] },
  { titre: "Trading desk", liens: [
    { href: "/journal", label: "Journal de trading", icon: BookOpen },
    { href: "/screenshots", label: "Screenshots", icon: ImageIcon },
    { href: "/goals", label: "Objectifs", icon: Target },
    { href: "/review", label: "Revue", icon: NotebookPen },
    { href: "/calculator", label: "Calculatrice", icon: Calculator },
    { href: "/outils", label: "Outils", icon: Gauge },
  ] },
  { titre: "Administration", liens: [
    { href: "/admin/categoriser", label: "Méthode gratuite", icon: Upload },
  ] },
];

function Horloge() {
  const [heure, setHeure] = useState("");
  useEffect(() => {
    const maj = () => setHeure(new Date().toLocaleString("fr-FR", { timeZone: "Indian/Antananarivo", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }));
    maj();
    const id = setInterval(maj, 15000);
    return () => clearInterval(id);
  }, []);
  return <span className="topbar__heure">{heure && `${heure} · GMT+3`}</span>;
}

export default function Nav() {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const [ouvert, setOuvert] = useState(false);
  useEffect(() => setOuvert(false), [pathname]);
  const page = GROUPES.flatMap((g) => g.liens).find((l) => l.href === pathname);

  return (
    <>
      <header className="topbar">
        <button className="icone topbar__menu" onClick={() => setOuvert(true)} aria-label="Ouvrir le menu"><Menu size={20} /></button>
        <span className="topbar__titre">{page?.label || "BELIEFX"}</span>
        <Horloge />
        <button className="icone" onClick={toggleTheme} aria-label="Changer de thème">{theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}</button>
        <button className="icone" onClick={() => logout()} aria-label="Se déconnecter" title="Se déconnecter"><LogOut size={17} /></button>
      </header>

      {ouvert && <div className="voile" onClick={() => setOuvert(false)} />}
      <aside className={`sidebar${ouvert ? " sidebar--ouverte" : ""}`}>
        <div className="sidebar__marque">
          <Link href="/dashboard" className="logo" aria-label="BELIEFX, accueil">
            <span className="sidebar__logo">BELIEF<b>X</b></span>
            {/* public/logo.jpg recouvre le nom écrit dès qu'il est présent */}
            <span className="logo__image" />
          </Link>
          <button className="icone topbar__menu" onClick={() => setOuvert(false)} aria-label="Fermer le menu"><X size={18} /></button>
        </div>
        <nav>
          {GROUPES.map((g, i) => (
            <div key={i}>
              {g.titre && <p className="sidebar__groupe">{g.titre}</p>}
              {g.liens.map(({ href, label, icon: Icon }) => (
                <Link key={href} href={href} className={`sidebar__lien${pathname === href ? " actif" : ""}`} aria-current={pathname === href ? "page" : undefined}>
                  <Icon size={16} strokeWidth={1.75} />
                  {label}
                </Link>
              ))}
            </div>
          ))}
        </nav>
      </aside>
    </>
  );
}
