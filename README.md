# Career Mentor

1. Install Node.js 20 or newer.
2. Open a terminal and run:

   ```sh
   git clone --branch dev https://github.com/JAMM-032/Career-Mentor-GenAI.git
   cd Career-Mentor-GenAI
   npm start
   ```

3. Open [Career Mentor](http://127.0.0.1:4173). Practice mode needs no API keys.
4. For live mode, copy `.env.example` to `.env`, fill in `MISTRAL_API_KEY` and `OPENROUTER_API_KEY`, then run `npm run live` in place of `npm start`.

**P.S.** Let's put the final site on GitHub Pages so teammates and markers can open it easily. We'll need somewhere to run the live backend. If you have a Mistral key with enough quota, please add it to the repo's GitHub Actions secrets as `MISTRAL_API_KEY`.
