# MILICA GELUK | Football Tips

Statički sajt za fudbalske tipove. Radi na GitHub Pages bez servera i bez Netlify-ja.
Podatke čuva u Supabase (Auth + Postgres + RLS), a kada Supabase nije podešen radi u lokalnom demo režimu.

## Struktura

| Putanja | Opis |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | Frontend (bez build koraka) |
| `config.js` | Supabase URL, anon ključ i planovi članstva |
| `supabase/migrations/20261220000001_init.sql` | Tabele, RLS pravila, trigeri i početni tipovi |
| `supabase/migrations/20261222000001_vip_tickets.sql` | Tabela `vip_tickets` (VIP tiket sa 2 tipa) |
| `.github/workflows/deploy.yml` | Automatsko objavljivanje na GitHub Pages |
| `tests/mock-supabase-server.mjs` | Mock Supabase server za lokalno testiranje (ne objavljuje se) |

## 1. Povezivanje sa Supabase

1. Napravi projekat na [supabase.com](https://supabase.com) ili otvori postojeći.
2. U **SQL Editor** pokreni ceo fajl `supabase/migrations/20261220000001_init.sql`.
3. U **Authentication → Providers** proveri da je Email uključen.
   - Ako je isključena potvrda emaila (**Confirm email = off**), korisnik se prijavljuje odmah posle registracije.
   - Ako je uključena, korisnik mora da potvrdi email pre prve prijave.
4. U **Project Settings → API** kopiraj:
   - **Project URL** → `SUPABASE_URL` u `config.js`
   - **anon / publishable key** → `SUPABASE_ANON_KEY` u `config.js`
5. **Nikada ne stavljaj `service_role` ključ u `config.js` ni u frontend.** On se ne koristi na sajtu.

### Prvi administrator

1. Registruj se na sajtu sa email-om koji želiš da bude admin.
2. U Supabase SQL Editor-u pokreni:

```sql
update public.profiles set role = 'admin' where email = 'tvoj@email.com';
```

3. Odjavi se i ponovo prijavi. U meniju se pojavljuje **Admin**.

### Kako rade dozvole

- **Registracija** kreira nalog u Supabase Auth. Triger automatski upisuje red u `profiles` sa ulogom `user`.
- **Admin panel** je sakriven običnim korisnicima, a sve izmene tipova i članarina dodatno štiti RLS: samo `profiles.role = 'admin'` može da upisuje, menja i briše.
- **VIP tipovi** se ne šalju neovlašćenim korisnicima. RLS politika `tips_select_allowed` pušta red samo ako je tip besplatan i objavljen, ili je korisnik admin, ili ima članarinu sa statusom `active` i datumom u opsegu `starts_at .. expires_at`.
- **VIP tiketi** (`vip_tickets`) su takođe zaštićeni RLS-om: vide ih admin i članovi sa aktivnom članarinom, a menja ih samo admin.
- **Članarine** vidi samo vlasnik i admin. Korisnik ne može sam sebi da doda članarinu.
- Korisnik ne može sebi da promeni `role` ili `email` u profilu (triger `protect_profile_fields`).

### Edge Functions

Edge Functions nisu potrebne. Sva logika (registracija, prijava, članarine, VIP pristup) radi preko Supabase Auth i PostgREST-a uz RLS pravila u bazi.

## 2. Lokalni demo režim

Ako su `SUPABASE_URL` i `SUPABASE_ANON_KEY` prazni, sajt radi bez servera i sve čuva u `localStorage` pregledača.
Demo nalozi (samo za lokalni demo):

| Uloga | Email | Lozinka |
| --- | --- | --- |
| Admin | `admin@milicageluk.rs` | `MilicaAdmin2026!` |
| VIP član | `clan@milicageluk.rs` | `ClanDemo2026!` |

Ove naloge ne treba koristiti na pravom sajtu. Kada povežeš Supabase, oni ne postoje.

Demo režim oponaša RLS: VIP sadržaj i admin podaci se ne vraćaju neovlašćenom korisniku.

## 3. Objavljivanje na GitHub Pages

1. Napravi novi repozitorijum na GitHub-u (npr. `milica-geluk-tips`).
2. Iz foldera projekta pokreni:

```bash
git add .
git commit -m "MILICA GELUK | Football Tips"
git branch -M main
git remote add origin https://github.com/<tvoj-username>/<repo>.git
git push -u origin main
```

3. U repozitorijumu otvori **Settings → Pages** i pod **Build and deployment → Source** izaberi **GitHub Actions**.
4. Workflow `.github/workflows/deploy.yml` se pokreće sam na svaki push na `main`. Sačekaj da job **Deploy to GitHub Pages** postane zelen.
5. Sajt je dostupan na `https://<tvoj-username>.github.io/<repo>/`.

Sve putanje u sajtu su relativne (`./styles.css`, `./app.js`, `./config.js`), pa rad na GitHub Pages i u podfolderu.
Ako želiš svoj domen, u **Settings → Pages → Custom domain** upiši domen.

### Ažuriranje sajta

Posle izmene fajlova: `git add . && git commit -m "opis izmene" && git push`. GitHub Actions sam objavljuje novu verziju.

## 4. Podaci i pravila

- `tips`: `access` = `free` ili `vip`; `status` = `published` ili `draft`. Nacrti su vidljivi samo adminu.
- `vip_tickets`: VIP tiket (2 tipa) — dva para sa tipom i kvotom, početak meča za svaki tip, ukupna kvota (proizvod kvota) i status (`published`/`draft`). Admin ih pravi u panelu na tabu **VIP tiket**; vreme se povlači iz rasporeda kada se unese par. Prikazuju se u VIP sekciji.
- `memberships`: `plan` = `weekly`, `monthly`; `status` = `active` ili `cancelled`. Članarina važi ako je `active` i ako je današnji datum između `starts_at` i `expires_at`.
- Aktivaciju članarine radi admin u panelu (nema online plaćanja).
- Cene i opisi planova se menjaju u `config.js` (`PLANS`).
- Lozinke i lični podaci se ne popunjavaju unapred u formama.

## 5. Testiranje

### Mock Supabase server (bez prave baze)

```bash
node tests/mock-supabase-server.mjs
```

Otvori `http://127.0.0.1:3000`. Server servira sajt i ugrađuje testne Supabase ključeve u stranu, pa sajt radi u Supabase režimu protiv lažne baze u memoriji (Auth + PostgREST + ista RLS pravila kao u migraciji).

Mock nalozi:

| Uloga | Email | Lozinka |
| --- | --- | --- |
| Admin | `admin@milicageluk.rs` | `MilicaAdmin2026!` |
| VIP član | `clan@milicageluk.rs` | `ClanDemo2026!` |

### Ručna provera kroz sajt

1. Registracija novog korisnika, odjava, ponovna prijava.
2. Prijava kao VIP član: vide se VIP tipovi, admin panel je sakriven.
3. Prijava kao admin: dodavanje besplatnog i VIP tipa, izmena, brisanje, unos članarine.
4. Novi korisnik bez članarine ne vidi VIP sadržaj; posle aktivacije članarine vidi; posle otkazivanja članarine ne vidi.
5. Provera da strana nema horizontalno prelivanje na širini 360–430 px.

Napomena: prava Supabase baza nije bila dostupna pri izradi, pa je rad sa pravom bazom proveren samo kroz mock server i SQL migraciju. Posle povezivanja proveri korake iz sekcije 1.
