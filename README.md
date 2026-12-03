# Career Mentor

An MVP that helps first-year computer science students explore career options and build an editable roadmap.

## Run locally

1. Install Node.js 20 or newer and make sure you have access to the GitHub repository.
2. Run:

   ```sh
   git clone --branch dev https://github.com/JAMM-032/Career-Mentor-GenAI.git
   cd Career-Mentor-GenAI
   npm start
   ```

3. Open [http://127.0.0.1:4173](http://127.0.0.1:4173). Practice mode starts automatically and needs no API key or dependency install. Run `npm test` to check the workflows.

## What works

- Complete a guided interview, then review, edit, add, or remove the details the mentor uses.
- Compare three sample career options, then edit, reject, propose, or select one.
- Create a roadmap, track progress, and preview changes before applying them. Changes appear in the session history.
- Revisit work in the same tab, including after a refresh. **End session** clears it.

## Current limits

- Practice mode uses scripted sample responses. Live OpenRouter responses require a server-side API key. The public site and hosted backend are pending.
- Accounts, long-term saved progress, and cross-device access are outside the MVP.

See [SYSTEM.md](SYSTEM.md) for live-mode configuration, system details, and study walkthroughs. [Project notes](https://docs.google.com/document/d/1fCiAn7rqjsUHjpQD5j2Sla5i1fTZgO8MzunQSpUh6z0/edit?tab=t.0)
