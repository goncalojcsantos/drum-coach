# Cloud sync (Firebase)

Drum Coach can keep a copy of all progress in a Firestore database, so it survives an iPad reset and can be shared between devices or browser apps. It's off until a Firebase project is set up and its ID is put in `js/cloud-config.js`. The app works the same without it.

## How it works

- The app always saves to the device first (`localStorage`). About 15 seconds after a change, and when the app goes to the background, it sends the whole state to the document `sync/{code}`, gzip-compressed.
- **No accounts.** Configurar → "Sincronização na nuvem" → "Ativar" creates a random 20-character code. Other devices connect by typing the code or opening the link `…/#sync=CODE`. The code works like a password, so keep it private.
- Writes use Firestore preconditions (`currentDocument.updateTime`). If another device wrote in the meantime, the app reads that version, merges, and writes again.
- **Merging** (only when two devices changed things without syncing in between), from `storage.js`:
  - practice minutes per day: the larger value;
  - sessions: union of both;
  - lesson and song results: the better one;
  - everything else: from the newer copy;
  - deleted players stay deleted.
- **Device-only settings** aren't copied between devices: latency calibration, click volume, "iPad also plays drum sounds".
- Talks to the Firestore REST API with `fetch`, so there's no Firebase SDK and no build step. Code: `js/cloud.js`.

## Setting up the Firebase project (about 10 minutes)

1. Go to https://console.firebase.google.com and sign in with a Google account.
2. **Create a project** (e.g. `drum-coach`). Google Analytics isn't needed; turn it off.
3. In the left menu: **Build → Firestore Database → Create database**.
   - Location: a European one, e.g. `europe-southwest1` (Madrid) or `eur3`. This can't be changed later.
   - Choose **production mode**.
4. Open the **Rules** tab, replace everything with the rules below, and click **Publish**.
5. Click the gear icon → **Project settings**, and copy the **Project ID**.
6. Put it in `js/cloud-config.js` (`projectId: 'your-project-id'`), bump `VERSION` in `js/main.js`, then commit and push.

The free (Spark) plan is plenty: 50,000 reads and 20,000 writes a day, against a few hundred a day for one family. No billing account is needed.

### Firestore rules

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // One document per sync code. The code is the secret: you can read or write a document only if you know its ID.
    match /sync/{code} {
      allow get: if code.matches('^[A-Z2-9]{20}$');
      allow create, update: if code.matches('^[A-Z2-9]{20}$')
        && request.resource.data.keys().hasOnly(['app', 'v', 'mod', 'enc', 'data'])
        && request.resource.data.app == 'drumcoach'
        && request.resource.data.data.size() < 1000000;
      allow list, delete: if false;   // nobody can list codes or delete data
    }
    match /{document=**} { allow read, write: if false; }
  }
}
```

## Limits and notes

- About 1 MB per document after compression, which fits hundreds of songs with charts. The app shows an error if it's ever exceeded.
- Security model: anyone who knows a code can read and change that data; nobody can list the codes. This is fine for practice progress. Don't store anything sensitive.
- To move to another Firebase project: every device exports a backup (Configurar → "Cópia de segurança"), or simply turns sync on again with the new project (the device's local data is uploaded).
