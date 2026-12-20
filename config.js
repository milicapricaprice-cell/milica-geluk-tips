/*
 * MILICA GELUK | Football Tips — konfiguracija
 *
 * Popuni SUPABASE_URL i SUPABASE_ANON_KEY da bi sajt radio sa Supabase bazom.
 * Oba podatka su javna (anon ključ je namenjen frontendu).
 * NIKADA ne stavljaj service_role ključ u ovaj fajl ili bilo gde u frontend.
 *
 * Ako su obe vrednosti prazne, sajt automatski radi u lokalnom demo režimu
 * i sve podatke čuva u pregledaču (localStorage).
 */
window.APP_CONFIG = {
  SUPABASE_URL: "",
  SUPABASE_ANON_KEY: "",

  /* Planovi članstva (prikazuju se na sajtu i u admin panelu). */
  PLANS: [
    {
      id: "weekly",
      name: "Nedeljna",
      duration: "7 dana",
      price: "1.000 RSD",
      perks: ["Svi VIP tipovi 7 dana", "Detaljna analiza svakog tipa", "Podrška na mejlu"]
    },
    {
      id: "monthly",
      name: "Mesečna",
      duration: "30 dana",
      price: "3.000 RSD",
      featured: true,
      perks: ["Svi VIP tipovi 30 dana", "Detaljna analiza svakog tipa", "Prioritetna podrška", "Najbolja vrednost"]
    },
    {
      id: "season",
      name: "Sezonska",
      duration: "do kraja sezone",
      price: "8.000 RSD",
      perks: ["Svi VIP tipovi do kraja sezone", "Detaljna analiza svakog tipa", "Prioritetna podrška", "Ekskluzivni VIP tipovi"]
    }
  ]
};
