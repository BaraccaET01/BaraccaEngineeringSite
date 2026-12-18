# Attivazione dell'area staff BET

## 1. Crea il primo account admin

1. Crea un progetto Supabase e apri **Authentication → Settings**. Disattiva la registrazione pubblica degli utenti.
2. In **Authentication → Users**, usa **Add user** per creare l'account iniziale dell'amministratore.
3. Apri **SQL Editor**, incolla tutto `staff-portal.sql` e avvialo.
4. Nello stesso SQL Editor, esegui la query di bootstrap in fondo a `staff-portal.sql`, sostituendo `admin@example.com` con l'email dell'account creato.

La query assegna il ruolo admin al primo utente. Non eseguire il bootstrap prima di creare l'utente Auth: in quel caso non troverebbe alcun profilo.

## 2. Collega il sito

1. Apri le impostazioni API del progetto e copia **Project URL** e la chiave **Publishable** (`sb_publishable_...`).
2. Inseriscili in `staff-config.js`. Questa chiave è pubblica per definizione; non inserirci mai la chiave **Secret** o `service_role`.
3. Pubblica il contenuto della cartella `outputs` su un host HTTPS. L'area staff e gli articoli Supabase non funzionano come sito pubblicato se si apre il file HTML con `file://`.
4. In Supabase, imposta l'URL del sito nelle impostazioni di Authentication se vuoi definire il dominio pubblico del progetto.

## 3. Distribuisci la funzione admin

Installa Supabase CLI, apri un terminale nella cartella `outputs`, quindi esegui:

```sh
supabase login
supabase link --project-ref IL_TUO_PROJECT_REF
supabase functions deploy admin-users
```

La funzione usa le chiavi Secret/Publishable fornite nell'ambiente Supabase Edge Functions. Il segreto resta sul server e non va mai copiato in HTML o JavaScript del browser. La funzione verifica il token dell'utente e poi controlla che il profilo corrispondente sia un admin attivo prima di listare, creare o modificare account.

## Accesso e articoli

- Vai a `/staff.html` e accedi con un account esistente. Non c'è un modulo di registrazione pubblica.
- Lo staff attivo può creare articoli, scegliere data, categoria, riepilogo, testo, link immagine e stato pubblicazione.
- Gli articoli pubblicati vengono letti dalla Home e dalla pagina News e aggiornati in tempo reale mentre la pagina è aperta. Se Supabase non è ancora configurato, il sito continua a usare le notizie HTML già presenti.
- Solo l'admin può creare account o cambiarne nome, email, password, ruolo e stato.
- RLS permette a tutti di leggere gli articoli pubblicati, limita gli articoli non pubblicati allo staff e impedisce agli utenti di modificare direttamente i profili.
