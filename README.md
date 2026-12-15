# Career Mentor

1. Install Node.js 20 or newer.
2. Open a terminal and run:

   ```sh
   git clone --branch dev https://github.com/JAMM-032/Career-Mentor-GenAI.git
   cd Career-Mentor-GenAI
   npm start
   ```

3. Open [Career Mentor](http://127.0.0.1:4173). Practice mode needs no API keys.
4. For live mode, copy `.env.example` to `.env`, set `API_URL` to the full OpenAI-compatible Chat Completions endpoint, then fill in `API_KEY` and `MODEL`. Run `npm run live` in place of `npm start`.

**P.S.** Let's put the final site on GitHub Pages so teammates and markers can open it easily. We'll need somewhere to run the live backend. Configure `API_URL`, `API_KEY` and `MODEL` as secrets or runtime settings on that host.
