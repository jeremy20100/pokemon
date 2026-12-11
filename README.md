# Pokédex Vente

PWA qui transforme des photos de cartes Pokémon en annonces eBay.fr publiées (V1).

- **App** : `index.html`, `app.js`, `style.css` servis par GitHub Pages → https://jeremy20100.github.io/pokemon/
- **Back** : Supabase (`supabase/`) : base, stockage des photos (WebP), Edge Functions, cron horaire.
- **Identification** : Claude Haiku 5.5 (Sonnet 5.5 en renfort si incertain).
- **Prix** : Cardmarket via TCGdex (gratuit) + annonces actives eBay.fr.

## Mise en route

### 1. GitHub Pages
Settings → Pages → Source : `Deploy from a branch`, branche `main`, dossier `/ (root)`.

### 2. Déploiement Supabase automatique
Settings → Secrets and variables → Actions → ajouter :
- `SUPABASE_ACCESS_TOKEN` : https://supabase.com/dashboard/account/tokens
- `SUPABASE_DB_PASSWORD` : mot de passe de la base (Project Settings → Database)

Puis Actions → « Déployer Supabase » → Run workflow. Chaque push dans `supabase/` redéploie.

### 3. Secrets des Edge Functions
Supabase → Edge Functions → Secrets :

| Nom | Valeur |
| --- | --- |
| `ANTHROPIC_API_KEY` | clé https://console.anthropic.com |
| `EBAY_CLIENT_ID` | App ID (Production) |
| `EBAY_CLIENT_SECRET` | Cert ID (Production) |
| `EBAY_RUNAME` | RuName (User Tokens → « Get a Token from eBay via Your Application ») |
| `EBAY_VERIFICATION_TOKEN` | jeton de 32 à 80 caractères, le même que dans le portail eBay |

### 4. Portail eBay Developer
- **RuName** → « Your auth accepted URL » : `https://sbldykpfdgiwhyoeklay.supabase.co/functions/v1/ebay-auth`
- **Alerts & Notifications → Marketplace Account Deletion** :
  - Endpoint : `https://sbldykpfdgiwhyoeklay.supabase.co/functions/v1/ebay-account-deletion`
  - Verification token : la valeur de `EBAY_VERIFICATION_TOKEN`

### 5. Sécurité
Après avoir créé ton compte dans l'app : Supabase → Authentication → Sign In / Providers → désactiver « Allow new users to sign up ». Toute personne connectée a accès aux données.

### 6. Dans l'app
Réglages → Connecter eBay → Charger mes politiques → choisir catégorie → adresse d'expédition → Enregistrer.

## Fonctionnement
1. Photo (convertie en WebP 1600 px dans le navigateur) → Supabase Storage.
2. `process-card` : identification IA → prix → titre, description, caractéristiques.
3. Aiguillage : < 2 € = lot · 5 premières cartes de la session = revue · ensuite publication automatique (les cartes attendent la fin de la revue).
4. `publish-card` : publie via l'Inventory API. Les corrections faites en revue sont réutilisées par l'IA.
5. `ebay-sync` (toutes les heures) : vues et ventes.
